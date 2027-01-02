import {Fragment, useEffect, useRef, useState} from 'react';
import type {FormEvent, KeyboardEvent, ReactNode} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {ACCENTS, SAMPLE, deviceKind, backgroundNotes, defaultAddons, startsOn, switchesOf, TROUBLE_QUIET, FOR_YOU_KINDS, said, budgetOf, shareLimit, KEEPS_ROWS, isPlace, orderOf, allServices, signUp, defaultRows, defaultSettings, groupRows, isTrakt, newPerson, placed, TRAKT_IDS, withKids, withForYou, START, anyChange, groupChanges, hubChanges, hubHome, ownChanges, placedAfter, whence, onceOn, quietOf, sharesOn, personRows, fromShare, linkedOf, needOf, waitingRows, resolve, newGroupId, traktRows, pillOf, SHELF_TITLES, watchedReach, watchedTitles} from './data';
import type {Accent, Circle, CircleTv, Device, DeviceKind, Group, HomeChange, Hub, Level, Person, Settings} from './data';
import {waitsOf} from './graph';
import type {NodeId} from './graph';
import {Activity, PeoplePick, Picker, daysAgo, heardNow, span, weeksInBrief} from './activity';
import {YearCard} from './year';
import {FindMe, TogetherBar, TogetherCard, WithAsks} from './together';
import {LEFT_SAID, MDBLIST_REFUSED, MEMBER_KINDS, STARTING_BUDGET, STEP_JOBS, TRAKT_REFUSED, addonTroubleSaid, addonWhen, backSaid, hubNear, hubNearSaid, hubNeedsOf, hubReached, inGroups, leftOf, needsOf, paceSaid, readsToday, refusedOf} from './data';
import {BUSY_SEEN, keyedFor, leadOf, leadSaid, leadTo, pinWaitSaid, playingOf, playsAnywhere, waitSaid} from './data';
import type {AddonTrouble, Lead, Left, Need, OwnNeed} from './data';
import type {Noted} from './activity';
import {DragDropProvider} from '@dnd-kit/react';
import {isSortableOperation, useSortable} from '@dnd-kit/react/sortable';
import {GroupOrder, Grip, HomeEditor, moved} from './home';
import type {AppRowsRead} from './home';
import {Bring, BringCard, BringStep, bringing} from './bring';
import {Catalogs, DailyLimit, ForYouEditor, HomeHint, NumberField, PlaybackEditor, SourcesEditor, WhereYouWatch} from './settings';
import type {EditorProps} from './settings';
import {addPasskey, beAs, canPasskey, hubCode, leave, leaveAs, outside, own, passkeyOffer, picture, resetIn, usePasskey} from './live';
import type {Live} from './live';
import {offered, open as openBackup, seal as sealBackup, strong} from './backup';
import type {Backup} from './backup';
import {AddButton, AddRow, Avatar, Confirm, FromPill, NameField, Secret, Segments, Setting, Sheet, Switch, Tabs, addReal, copyText, fail, goingOf, showGoing, useInPlace} from './ui';
import {AVATAR_GALLERY_PAGE, AVATAR_GALLERY_URL, AVATAR_PACKS_URL, AVATAR_SOURCES_MAX, isAvatarUrl, mergePacks, readManifest, sourceLabel, unreadLine} from './avatars';
import type {AvatarPack, PackItem} from './avatars';
import type {Going, Toast} from './ui';
import {PushOffer, RecentNotes, SignedInOn, TheirNotifications, ThisDevice, agoSaid, pushSupport} from './push';

/* `live`: the hub behind the page (src/live.ts). */
export interface PageProps {hub: Hub; go: (to: string) => void; update: (change: (hub: Hub) => void) => void; toast: Toast; live: Live}
const HUB = 'Everyone';
/* A content limit as Playback names it. */
const LIMIT_NAMES: Record<Settings['limit'], string> = {kids: 'Kids', teen: 'Teens', all: 'Everything'};

/* A person's sign-in details, fetched for one person at a time, only when a page shows them. */
interface Creds {username: string; password: string; link: string}
function useCreds({live}: PageProps, person: Person): [Creds | null, () => void] {
  // Kept with whose they are: another person's page shows nothing until its own have come, never the last person's.
  const [creds, setCreds] = useState<{id: string; creds: Creds} | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    void live.call<Creds>('GET', `/api/people/${person.id}/signin`).then(found => {if (on) setCreds({id: person.id, creds: found});}, () => {});
    return () => {on = false;};
    // (Again on a rename: their login follows their name, and the card shows the new one.)
  }, [live, person.id, person.name, turn]);
  return [creds?.id === person.id ? creds.creds : null, () => setTurn(turn + 1)];
}
function PasswordSheet({onClose, onSave, toast}: {onClose: () => void; onSave: (old: string, next: string) => Promise<unknown>; toast: Toast}) {
  const [old, setOld] = useState(''), [next, setNext] = useState(''), [busy, setBusy] = useState(false);
  return <Sheet title="Change password" onClose={onClose}><form className="stack" onSubmit={event => {event.preventDefault(); if (next.length < 8) return toast('The new password needs at least 8 characters'); if (busy) return; setBusy(true); void onSave(old, next).then(() => {toast('Password changed'); onClose();}, error => {fail(toast)(error); setBusy(false);});}}>
    <label htmlFor="pw-old">Current password</label><input id="pw-old" type="password" value={old} onChange={event => setOld(event.target.value)} autoComplete="current-password" autoFocus/>
    <label htmlFor="pw-new">New password</label><input id="pw-new" type="password" value={next} onChange={event => setNext(event.target.value)} autoComplete="new-password" />
    <p className={`small ${next && next.length < 8 ? 'warn' : 'muted'}`}>At least 8 characters{next && next.length < 8 ? `: ${8 - next.length} more to go` : ''}.</p>
    <button className="primary" disabled={busy || !old || !next}>{busy ? 'Changing…' : 'Change password'}</button>
  </form></Sheet>;
}

/* One set of editor props for any level. Changing a value stores it at that level; reset drops it again. */
function editor({hub, update, toast, live}: PageProps, group?: Group, person?: Person, mine?: boolean): EditorProps {
  const level = person ? 'own' : group ? 'group' : 'hub';
  const target = (next: Hub) => person ? next.people.find(item => item.id === person.id)!.settings : group ? next.groups.find(item => item.id === group.id)!.settings : next.defaults;
  return {
    hub, update, toast, live, mine, resolved: resolve(hub, group, person), scope: {level, names: {hub: HUB, group: group?.name ?? ''}},
    set: (key, value, note = 'Saved') => {update(next => {(target(next) as Partial<Settings>)[key] = value;}); toast(note);},
    // At the hub level there is no level above: the value goes back to the default this site ships with.
    reset: key => {update(next => {if (level === 'hub') (target(next) as Partial<Settings>)[key] = defaultSettings()[key] as never; else delete (target(next) as Partial<Settings>)[key];}); toast(level === 'hub' ? 'Back to the default' : `Following ${person ? group!.name : HUB} again`);},
    // A kind of pick is kept at this level only while switched here: back to the level above's (or at the hub to how it starts), it
    // is dropped. A list saved here before (forYouOff, forYouOn) becomes this level's switches as it is read, and is not kept.
    switchKind: (id, on, note) => {update(next => {
      const own = target(next) as Partial<Settings>, kinds = switchesOf(own);
      if (on === null || level === 'hub' && on === startsOn(id)) delete kinds[id]; else kinds[id] = on;
      delete own.forYouOff; delete own.forYouOn;
      if (Object.keys(kinds).length) own.forYouKinds = kinds; else delete own.forYouKinds;
    }); toast(note);},
    // This level's places in the order of kinds, kept even when empty: it then follows the order above for every kind (data.ts, placesFrom).
    placeKinds: (places, note) => {update(next => {(target(next) as Partial<Settings>).forYouPlaces = places;}); toast(note);},
    resetKind: (id, places, note) => {update(next => {
      const own = target(next) as Partial<Settings>, kinds = switchesOf(own);
      delete kinds[id]; delete own.forYouOff; delete own.forYouOn;
      if (Object.keys(kinds).length) own.forYouKinds = kinds; else delete own.forYouKinds;
      own.forYouPlaces = places;
    }); toast(note);},
  };
}
function copyOf(hub: Hub, source: Person, name: string, groupId = source.groupId): Person {
  const copy = newPerson(hub, name, groupId);
  // Their Home's changes, settings and permissions come along. Connections, sign-in and devices never do, nor what their own accounts
  // fill (their own rows and lists).
  copy.home = ownChanges(hub, source).filter(change => !TRAKT_IDS.has(change.id) && !(change.added && (isTrakt(change.added) || change.added.source.endsWith('your list'))));
  copy.settings = structuredClone(source.settings); copy.can = {...source.can};
  return copy;
}

/* ---------- passkeys: the manager's on their account page, a person's on their own page ---------- */
const notAdded = (error: Error) => error.name === 'NotAllowedError' ? 'No passkey was added' : error.name === 'InvalidStateError' ? 'This device already has a passkey here' : error.message;
/* `person`: the person whose own page this is; without it, the manager's account. hub.me.passkeys holds the passkeys of whoever
   is signed in. */
function Passkeys({page: {hub, live, toast}, person}: {page: PageProps; person?: string}) {
  const [ask, setAsk] = useState<{title: string; body: string; yes: () => void} | null>(null), [adding, setAdding] = useState(false);
  const at = person ? `/api/people/${encodeURIComponent(person)}/passkeys` : '/api/account/passkeys';
  if (!canPasskey()) return null;
  return <><h3 className="sub">Passkeys</h3>
    {ask && <Confirm title={ask.title} body={ask.body} action="Remove" onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
    {hub.me.passkeys.length > 0 && <ul className="accounts">{hub.me.passkeys.map(key => <li key={key.id}><div><h3>{key.name}</h3><p>Added {key.added}</p></div><button type="button" className="ghost small" onClick={() => setAsk({title: `Remove the passkey on ${key.name}?`, body: 'That device can no longer sign in with it. Your password and other passkeys still work.', yes: () => void live.call('DELETE', `${at}/${encodeURIComponent(key.id)}`).then(() => live.reload()).then(() => toast('Passkey removed'), fail(toast))})}>Remove</button></li>)}</ul>}
    {/* The list's add, the same dashed button as every list's (learned:D-UI-6). It has no form: the browser's own prompt is the form, so it
        asks at once. What a passkey does, under it. */}
    <AddButton label="Add a passkey" busy={adding} onClick={() => {setAdding(true); void addPasskey(person).then(() => {passkeyOffer.done(hub.code, person ?? ''); return live.reload();}).then(() => toast('Passkey added'), (error: Error) => toast(notAdded(error))).finally(() => setAdding(false));}}/>
    <p className="muted small under">{person ? 'Sign in with your fingerprint, face or screen lock on this device, with no password to type.' : 'Sign in with your fingerprint, face or screen lock on this device, with no hub code to type.'} Optional; the password always works. A passkey works only at this site’s address. If the site ever moves to a new one, sign in with your password and add a passkey again.</p></>;
}
/* The offer to add one: a line on their page after they sign in with a password, once on a device for each person or manager
   (src/live.ts, passkeyOffer). Never where the browser cannot make one, or for someone who has one. */
function PasskeyOffer({page: {hub, live, toast}, person}: {page: PageProps; person?: string}) {
  const who = person ?? '', [gone, setGone] = useState(false), [busy, setBusy] = useState(false);
  if (gone || !canPasskey() || hub.me.passkeys.length || !passkeyOffer.asked(hub.code, who)) return null;
  return <div className="notice offer"><span>Skip the password next time. Add a passkey to sign in with your fingerprint, face or screen lock.</span>
    <span className="offer-actions"><button type="button" className="ghost small" disabled={busy} onClick={() => {setBusy(true); void addPasskey(person).then(() => {passkeyOffer.done(hub.code, who); return live.reload();}).then(() => toast('Passkey added'), (error: Error) => toast(notAdded(error))).finally(() => setBusy(false));}}>Add a passkey</button>
      <button type="button" className="link" onClick={() => {passkeyOffer.done(hub.code, who); setGone(true);}}>Not now</button></span></div>;
}

/* ---------- profile circles: a person's own circles and PIN, and the manager's admin cleanup ---------- */
/* A profile circle is a shared app sign-in gate: one login, only its own people in the app's picker, and each person keeps their own
   profile, PIN, history and devices. Members see its credentials and can approve Quick Connect through it; whoever manages the circle
   (its owner, or the manager for every circle) can add or remove people, reorder them, invite people, share or rotate its link and
   password, and delete it. The manager sees and can administer every circle. */
const personName = (person: {name: string; alias?: string}, own: boolean) => own ? person.alias || person.name : person.alias && person.alias !== person.name ? `${person.name} (${person.alias})` : person.name;
/* `asked`: a count that, when it goes up, opens the PIN to be set or changed and brings it into view (Connect's "Wasn’t you?" link). */
function ProfilePin({page, person, mine, asked = 0}: {page: PageProps; person: Person; mine: boolean; asked?: number}) {
  const [pin, setPin] = useState(''), [busy, setBusy] = useState(false), [removing, setRemoving] = useState(false), [changing, setChanging] = useState(false), has = !!person.pin;
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {if (!asked) return; setPin(''); setChanging(true); const timer = window.setTimeout(() => {field.current?.scrollIntoView({block: 'center'}); field.current?.focus();}, 0); return () => window.clearTimeout(timer);}, [asked]);
  const save = () => {const value = pin; if (!/^\d{4,32}$/.test(value) || busy) return; setBusy(true); void page.live.call('PUT', `/api/people/${encodeURIComponent(person.id)}/pin`, {pin: value}).then(() => page.live.reload()).then(() => {setPin(''); setChanging(false); page.toast(has ? 'Profile PIN changed' : 'Profile PIN set');}, fail(page.toast)).finally(() => setBusy(false));};
  const remove = () => {setBusy(true); void page.live.call('DELETE', `/api/people/${encodeURIComponent(person.id)}/pin`).then(() => page.live.reload()).then(() => {setChanging(false); setRemoving(false); page.toast('Profile PIN removed');}, fail(page.toast)).finally(() => setBusy(false));};
  const editing = !has || changing;
  const hint = has ? (mine ? 'PIN is set. It is asked before your profile opens inside a circle.' : 'PIN is set. It is asked before their profile opens inside a circle.') : (mine ? 'Anyone in a circle can open your profile. Protect it with a PIN of 4 or more digits.' : 'No PIN set. Anyone in a circle can open their profile. Set a PIN of 4 or more digits, or leave it to them.');
  return <Setting column={editing} title="Profile PIN" hint={hint}>
    {editing
      ? <div className="pin-actions">
        <form className="field-row" onSubmit={event => {event.preventDefault(); save();}}>
          <input ref={field} aria-label="Profile PIN" inputMode="numeric" placeholder={has ? 'New PIN' : '4+ digits'} maxLength={32} value={pin} autoComplete="off" autoFocus={changing} onChange={event => setPin(event.target.value.replace(/\D/g, ''))}/>
          <button type="submit" className="ghost small" disabled={busy || !/^\d{4,32}$/.test(pin)}>{has ? 'Save' : 'Set'}</button>
        </form>
        {has && <button type="button" className="ghost small risky" disabled={busy} onClick={() => setRemoving(true)}>Remove</button>}
      </div>
      : <div className="pin-actions">
        <button type="button" className="ghost small" disabled={busy} onClick={() => {setPin(''); setChanging(true);}}>Manage</button>
      </div>}
    {removing && <Confirm title={mine ? 'Remove your profile PIN?' : `Remove ${person.name}’s profile PIN?`} body={mine ? 'You can then be picked in a circle without entering a PIN, unless you set one again.' : `${person.name} can then be picked in a circle without entering a PIN, unless one is set again.`} action="Remove PIN" plain onClose={() => setRemoving(false)} onYes={remove}/>}
  </Setting>;
}
const PACK_PAGE = 120;
/* The hub's avatar sources read together (learned:D-PX-2): its list, then every manifest at once through the hub (worker/api.ts), each
   read and merged here in the list's order (src/avatars.ts, mergePacks). A source that can't be read is left out and named. */
interface PackData {packs: AvatarPack[]; failed: string[]; sources: number; read: number}
/* Each source's own name as last read on this page (its manifest's `name`, '' for none or one that couldn't be used), so the list under
   Hub, General names a source as the Picture sheet does (src/avatars.ts, sourceLabel) without reading it again on every visit. */
const sourceNames = new Map<string, string>();
async function readSource(url: string) {
  try {
    const res = await own(`${AVATAR_PACKS_URL}?url=${encodeURIComponent(url)}`, {signal: AbortSignal.timeout(15000)});
    const manifest = res.ok ? readManifest(await res.text(), url) : null;
    if (manifest) sourceNames.set(url, manifest.name);
    return {url, manifest};
  } catch {return {url, manifest: null};}
}
async function loadPacks(): Promise<PackData> {
  const listed = await own(`${AVATAR_PACKS_URL}/sources`, {signal: AbortSignal.timeout(15000)});
  if (!listed.ok) throw new Error('packs');
  const got = await listed.json().catch(() => null) as {sources?: unknown} | null;
  const sources = Array.isArray(got?.sources) ? got.sources.filter((one): one is string => typeof one === 'string') : [];
  const read = await Promise.all(sources.map(readSource));
  return {...mergePacks(read), sources: sources.length};
}
/* The packs to choose a picture from. A picture tapped in a grid, or one Choose for me rolls from what is in view, fills the one preview at
   the top; nothing is saved until Use this picture (learned:D-PX-3). The preview stays while the person browses on, until Cancel. */
function PackBrowser({current, busy, onPick, onNone}: {current?: string; busy: boolean; onPick: (url: string) => void; onNone: () => void}) {
  const [data, setData] = useState<PackData | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [source, setSource] = useState(''), [packId, setPackId] = useState(''), [category, setCategory] = useState('all'), [query, setQuery] = useState(''), [shown, setShown] = useState(PACK_PAGE);
  const [preview, setPreview] = useState<{pack: AvatarPack; item: PackItem} | null>(null), previewRef = useRef<HTMLDivElement>(null);
  // A picture tapped far down a grid fills the preview above it: brought into view, so what was tapped is seen with Use this picture.
  // (In braces: Chrome's scrollIntoView answers a promise, which React would take for the effect's cleanup and throw on.)
  useEffect(() => {previewRef.current?.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});}, [preview]);
  useEffect(() => {
    let alive = true;
    setFailed(false); setData(null);
    void loadPacks().then(got => {
      if (!alive) return;
      setData(got);
      if (!got.sources) onNone();
      const first = got.packs[0];
      if (first) setSource(first.source || first.name);
    }).catch(() => {if (alive) setFailed(true);});
    return () => {alive = false;};
  }, [attempt]);
  useEffect(() => setShown(PACK_PAGE), [source, packId, category, query]);
  const sources = data ? [...new Set(data.packs.map(pack => pack.source || pack.name))] : [];
  const packs = data ? data.packs.filter(pack => (pack.source || pack.name) === source) : [];
  const activePack = packs.find(pack => pack.id === packId);
  const wanted = query.trim().toLowerCase(), searching = !!wanted;
  const catsOf = (pack: AvatarPack) => [...new Set(pack.items.map(item => item.category).filter((value): value is string => !!value))];
  const matches = (pack: AvatarPack, item: PackItem) => !wanted || `${item.name} ${item.file ?? ''} ${item.category ?? ''} ${pack.name}`.toLowerCase().includes(wanted);
  const itemsOf = (pack: AvatarPack, categoryOnly: boolean) => pack.items.filter(item => (!categoryOnly || category === 'all' || item.category === category) && matches(pack, item));
  const found = searching ? packs.flatMap(pack => pack.items.filter(item => matches(pack, item)).map(item => ({pack, item}))) : [];
  const chooseSource = (next: string) => {setSource(next); setPackId(''); setCategory('all'); setQuery('');};
  const choosePack = (next: string) => {setPackId(next); setCategory('all');};
  const back = () => {setPackId(''); setCategory('all');};
  const chooseCategory = (next: string) => setCategory(next);
  const rollEntries = activePack ? itemsOf(activePack, true).map(item => ({pack: activePack, item}))
    : packs.length === 1 ? itemsOf(packs[0], !searching).map(item => ({pack: packs[0], item}))
    : searching ? found
    : packs.flatMap(pack => pack.items.map(item => ({pack, item})));
  const rollName = activePack ? activePack.name : packs.length === 1 ? packs[0]?.name ?? '' : searching ? `${source} search` : source;
  const rollScope = `${rollName} · ${rollEntries.length} ${rollEntries.length === 1 ? 'picture' : 'pictures'}`;
  const roll = () => {
    if (!rollEntries.length) return;
    const avoid = new Set([current, preview?.item.url].filter((url): url is string => !!url));
    const pool = rollEntries.filter(({item}) => !avoid.has(item.url));
    const from = pool.length ? pool : rollEntries, pick = new Uint32Array(1);
    crypto.getRandomValues(pick);
    setPreview(from[pick[0] % from.length]);
  };
  // The one picture marked in a grid: the one in the preview, else the one they have now.
  const marked = preview?.item.url ?? current;
  const several = (data?.read ?? 0) > 1, fromLine = (pack: AvatarPack) => several ? <p className="muted small pack-from">From {pack.from}</p> : null;
  const creditLine = (pack: AvatarPack) => pack.credit || pack.creditUrl ? <p className="muted small pack-credit">{pack.credit}{pack.credit && pack.creditUrl ? ' · ' : ''}{pack.creditUrl && <a className="link" href={pack.creditUrl} target="_blank" rel="noreferrer">{pack.source?.startsWith('DiceBear') ? 'Open DiceBear' : 'Source'}</a>}</p> : null;
  const grid = (entries: {pack: AvatarPack; item: PackItem}[]) => {
    const visible = entries.slice(0, shown);
    return <>
      {entries.length ? <div className="avatar-grid">{visible.map(({pack, item}) => <button key={`${pack.id}:${item.url}`} type="button" className={`avatar-choice${marked === item.url ? ' on' : ''}`} aria-label={item.name} aria-pressed={marked === item.url} title={`${pack.name} · ${item.name}`} disabled={busy} onClick={() => setPreview({pack, item})}><img src={item.url} alt="" loading="lazy"/></button>)}</div>
        : <p className="muted small">No pictures match that.</p>}
      {shown < entries.length && <button type="button" className="ghost small pack-more" disabled={busy} onClick={() => setShown(count => count + PACK_PAGE)}>Show more</button>}
    </>;
  };
  const countLine = (count: number) => <p className="muted small pack-count">{count} {count === 1 ? 'picture' : 'pictures'}{shown < count ? ` · showing ${Math.min(shown, count)}` : ''}</p>;
  const chooseRow = <div className="pack-choose-row">
    <button type="button" className="ghost small pack-choose" disabled={busy || !rollEntries.length} onClick={roll}>Choose for me</button>
    <span className="muted small">from {rollScope}</span>
  </div>;
  return <div className="pack-browser">
    <div className="chips pack-sources" role="group" aria-label="Avatar sources">
      {sources.map(name => <button key={name} type="button" className={source === name ? 'on' : ''} aria-pressed={source === name} onClick={() => chooseSource(name)}>{name}</button>)}
    </div>
    {preview && <div className="pack-roll" ref={previewRef} role="region" aria-label="Preview" aria-live="polite">
      <img className="pack-roll-picture" src={preview.item.url} alt=""/>
      <strong className="pack-roll-name">{preview.item.name}</strong>
      <p className="muted small pack-roll-from">{preview.pack.name}{several ? ` · ${preview.pack.from}` : ''}</p>
      <div className="pack-roll-actions">
        <button type="button" className="ghost" onClick={() => setPreview(null)}>Cancel</button>
        <button type="button" className="primary" disabled={busy} onClick={() => onPick(preview.item.url)}>Use this picture</button>
      </div>
    </div>}
    <input type="search" className="pack-search" aria-label="Search avatars" placeholder={`Search ${source}`} value={query} onChange={event => {setQuery(event.target.value); setCategory('all');}} autoComplete="off"/>
    {data && data.read > 0 && data.failed.length > 0 && <p className="muted small pack-unread">{unreadLine(data.failed)}</p>}
    {failed || (data && data.sources > 0 && !data.read) ? <p className="muted small">{data?.failed.length ? unreadLine(data.failed) : 'Couldn’t load the packs just now.'} <button type="button" className="link" onClick={() => setAttempt(count => count + 1)}>Try again</button>, or switch to Link to paste a picture URL.</p>
      : !data ? <p className="muted small">Loading pictures…</p>
      : !data.sources ? <p className="muted small">This hub has no avatar packs. Switch to Link to paste a picture URL.</p>
      : !packs.length ? <p className="muted small">No packs here.</p>
      : packs.length === 1 ? (() => {
        const pack = packs[0], cats = catsOf(pack), items = itemsOf(pack, !searching), entries = items.map(item => ({pack, item}));
        return <>
          {fromLine(pack)}
          {creditLine(pack)}
          {!searching && cats.length > 1 && <div className="chips pack-groups" role="group" aria-label="Categories">
            {['all', ...cats].map(id => <button key={id} type="button" className={category === id ? 'on' : ''} aria-pressed={category === id} onClick={() => chooseCategory(id)}>{id === 'all' ? 'All' : `${id.charAt(0).toUpperCase()}${id.slice(1)}`}</button>)}
          </div>}
          {countLine(items.length)}
          {chooseRow}
          {grid(entries)}
        </>;
      })() : searching ? <>
        {countLine(found.length)}
        {chooseRow}
        {grid(found)}
      </> : activePack ? (() => {
        const cats = catsOf(activePack), items = itemsOf(activePack, true), entries = items.map(item => ({pack: activePack, item}));
        return <>
          <div className="pack-detail-head">
            <button type="button" className="ghost small pack-back" aria-label="Back to packs" onClick={back}>‹ Packs</button>
            <div className="pack-detail-title"><strong>{activePack.name}</strong><span className="muted small">{activePack.items.length} {activePack.items.length === 1 ? 'picture' : 'pictures'}</span></div>
          </div>
          {fromLine(activePack)}
          {creditLine(activePack)}
          {cats.length > 1 && <div className="chips pack-groups" role="group" aria-label="Categories">
            {['all', ...cats].map(id => <button key={id} type="button" className={category === id ? 'on' : ''} aria-pressed={category === id} onClick={() => chooseCategory(id)}>{id === 'all' ? 'All' : `${id.charAt(0).toUpperCase()}${id.slice(1)}`}</button>)}
          </div>}
          {countLine(items.length)}
          {chooseRow}
          {grid(entries)}
        </>;
      })() : <>{chooseRow}<div className="pack-cards">{packs.map(pack => {
        const count = pack.items.length;
        return <button key={pack.id} type="button" className="pack-card" aria-label={`${pack.name}, ${count} ${count === 1 ? 'picture' : 'pictures'}`} onClick={() => choosePack(pack.id)}>
          <span className="pack-mosaic" aria-hidden="true">{pack.items.slice(0, 4).map(item => <img key={item.url} src={item.url} alt="" loading="lazy"/>)}</span>
          <span className="pack-card-body"><strong>{pack.name}</strong><small>{count} {count === 1 ? 'picture' : 'pictures'}{several ? ` · ${pack.from}` : ''}</small></span>
        </button>;
      })}</div></>}
  </div>;
}
function ProfileName({page, person, manager = false}: {page: PageProps; person: Person; manager?: boolean}) {
  const [alias, setAlias] = useState(person.alias ?? ''), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false);
  const cancel = useRef(false);
  useEffect(() => {if (!editing) setAlias(person.alias ?? '');}, [person.alias, editing]);
  const save = () => {
    if (busy) return;
    const value = alias.trim();
    if (value === (person.alias ?? '')) {setEditing(false); return;}
    setBusy(true);
    void page.live.call('PUT', `/api/people/${encodeURIComponent(person.id)}/alias`, {name: value}).then(async () => {
      await page.live.reload();
      setEditing(false);
      page.toast(value ? 'Display name saved' : 'Display name cleared');
    }, error => {setBusy(false); fail(page.toast)(error);});
  };
  const finish = () => {if (cancel.current) {cancel.current = false; setAlias(person.alias ?? ''); setEditing(false); return;} save();};
  return <div className="profile-name">
    {editing
      ? <input aria-label="Display name" className="profile-name-input" value={alias} maxLength={40} placeholder={person.name} autoComplete="off" autoFocus disabled={busy} onChange={event => setAlias(event.target.value)} onBlur={finish} onKeyDown={event => {
        if (event.key === 'Enter') {event.preventDefault(); event.currentTarget.blur();}
        else if (event.key === 'Escape') {event.preventDefault(); cancel.current = true; event.currentTarget.blur();}
      }}/>
      : <button type="button" className="profile-name-button" aria-label="Edit display name" onClick={() => setEditing(true)}>
        <span>{person.alias?.trim() || person.name}</span>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>
      </button>}
    <p className="muted small">{editing ? (manager ? 'Shown to other people in the hub and in apps. Their app login doesn’t change with it; it’s on Connect.' : 'Shown to other people in the hub and in apps. Your app login doesn’t change with it; it’s on Connect.') : (manager ? 'Shown to other people in the hub and in apps.' : 'This is you in the hub.')}</p>
  </div>;
}
function PictureSheet({page, person, onClose}: {page: PageProps; person: Person; onClose: () => void}) {
  // (A hub with no avatar sources offers a link alone: PackBrowser says so once it has read the list.)
  const [view, setView] = useState<'packs' | 'link'>('packs'), [busy, setBusy] = useState(false), [noPacks, setNoPacks] = useState(false);
  const [url, setUrl] = useState(person.avatar && isAvatarUrl(person.avatar) ? person.avatar : '');
  const choose = (avatar: string) => {
    if (busy) return;
    setBusy(true);
    void page.live.call('PUT', `/api/people/${encodeURIComponent(person.id)}/avatar`, {avatar}).then(async () => {
      await page.live.reload();
      onClose();
      page.toast(avatar ? 'Picture saved' : 'Picture cleared');
    }, error => {fail(page.toast)(error);}).finally(() => setBusy(false));
  };
  const saveUrl = (event: FormEvent) => {event.preventDefault(); const value = url.trim(); if (!isAvatarUrl(value) || busy) return; choose(value);};
  return <div className="picture-sheet">
    <div className="picture-now">
      <Avatar name={person.alias?.trim() || person.name} avatar={person.avatar} size={56}/>
      <div className="picture-now-text"><strong>Current picture</strong><p className="muted small">{person.avatar ? 'Custom' : 'Default'}</p></div>
      {person.avatar && <button type="button" className="ghost small quiet" disabled={busy} onClick={() => choose('')}>Remove picture</button>}
    </div>
    {!noPacks && <Segments label="Picture source" value={view} options={[{value: 'packs', label: 'Browse packs'}, {value: 'link', label: 'Link'}]} onChange={value => setView(value)}/>}
    {view === 'packs' && <PackBrowser current={person.avatar} busy={busy} onPick={choose} onNone={() => {setNoPacks(true); setView('link');}}/>}
    {view === 'link' && <form className="picture-url" onSubmit={saveUrl}>
      <input aria-label="Picture URL" placeholder="https://..." maxLength={2048} value={url} autoComplete="off" onChange={event => setUrl(event.target.value)}/>
      <button type="submit" className="ghost" disabled={busy || !isAvatarUrl(url.trim()) || url.trim() === (person.avatar ?? '')}>Use link</button>
    </form>}
  </div>;
}
function ProfilePicture({page, person}: {page: PageProps; person: Person}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="avatar-edit" aria-label="Edit picture" onClick={() => setOpen(true)}>
      <Avatar name={person.alias?.trim() || person.name} avatar={person.avatar} size={64}/>
      <span className="avatar-edit-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg></span>
    </button>
    {open && <Sheet title="Picture" wide onClose={() => setOpen(false)}><PictureSheet page={page} person={person} onClose={() => setOpen(false)}/></Sheet>}
  </>;
}
function QuickConnect({page, person, own = false, circle}: {page: PageProps; person?: Person; own?: boolean; circle?: Circle}) {
  const {toast, live} = page, [code, setCode] = useState(''), [busy, setBusy] = useState(false), [asId, setAsId] = useState(circle?.members[0]?.id ?? '');
  const target = person ?? circle?.members.find(member => member.id === asId) ?? circle?.members[0], targetId = target?.id;
  const codeId = circle ? `quick-code-${circle.id}` : 'quick-code';
  const approve = (event: FormEvent) => {
    event.preventDefault();
    if (busy || code.length !== 6 || !targetId) return;
    setBusy(true);
    void live.call('POST', `/api/people/${encodeURIComponent(targetId)}/quick`, {code, ...(circle ? {circle: circle.id} : {})}).then(async () => {
      setCode(''); await live.reload(); toast('Quick Connect approved. It signs in within a few seconds.');
    }, fail(toast)).finally(() => setBusy(false));
  };
  if (circle && !person && !circle.members.length) return <div className="card quick"><div><h3>Quick Connect</h3><p>Add someone to this circle first, then a device can sign in through it.</p></div></div>;
  return <form className="card quick" onSubmit={approve}>
    <div><h3>Quick Connect</h3><p>{circle ? `Choose Quick Connect in the app, then type the code it shows to sign the device in through ${circle.name}. It can then switch to other people in this circle.` : 'Choose Quick Connect in an app on any device (TV, phone or computer), then type the 6-digit code it shows.'}</p></div>
    {circle && !person && circle.members.length > 1 && <>
      <label htmlFor={`quick-as-${circle.id}`}>Approve as</label>
      <select id={`quick-as-${circle.id}`} value={targetId ?? ''} onChange={event => setAsId(event.target.value)}>{circle.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>
    </>}
    <label htmlFor={codeId}>Code from the device</label>
    <div className="field-row"><input id={codeId} aria-label="Quick Connect code" inputMode="numeric" placeholder="6-digit code" maxLength={6} value={code} autoComplete="off" onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/><button className="primary" disabled={busy || code.length !== 6 || !targetId}>Approve</button></div>
  </form>;
}
/* The icon for a device's kind (deviceKind, src/data.ts), on both of Connect's lists: a circle's devices and their own sign-ins. Quiet,
   and only a picture: the name beside it says what it is. */
const DEVICE_SHAPES: Record<DeviceKind, ReactNode> = {
  tv: <><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/></>,
  laptop: <><rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/></>,
  phone: <><rect x="7.5" y="3" width="9" height="18" rx="2"/><path d="M11 18h2"/></>,
  tablet: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/></>,
  browser: <><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.6 5.2 3.6 8.5s-1.1 6.1-3.6 8.5M12 3.5c-2.5 2.4-3.6 5.2-3.6 8.5s1.1 6.1 3.6 8.5"/></>,
  screen: <><rect x="3.5" y="5" width="17" height="12" rx="2"/><path d="M9 20h6"/></>,
};
export function DeviceIcon({app, name}: {app: string; name?: string}) {
  const kind = deviceKind(app, name);
  return <span className={`device-icon ${kind}`} aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{DEVICE_SHAPES[kind]}</svg></span>;
}
/* A hub's address as a login card shows it: it may wrap on a phone, but only where it reads naturally, before "/h/" and its code first,
   then after "https://" or before a dot of the host; never inside a word or the code (owner, 27 Dec). */
export function Address({url}: {url: string}) {
  const [, scheme = '', host = url, path = ''] = /^(https?:\/\/)([^/]+)(.*)$/.exec(url) ?? [];
  const parts = [scheme, ...host.split(/(?=\.)/), path].filter(Boolean);
  return <code className="address">{parts.map((part, n) => <Fragment key={n}>{n > 0 && <wbr/>}<span>{part}</span></Fragment>)}</code>;
}
/* `tvs`: the circle's TVs as they stand for the person whose Connect it is, under its people across the whole card (one circle, one place). */
function CircleRow({circle, onOpen, showManage = true, under, tvs}: {circle: Circle; onOpen: () => void; showManage?: boolean; under?: ReactNode; tvs?: ReactNode}) {
  const names = circle.members.map(member => member.name).join(', ');
  const count = `${circle.members.length} ${circle.members.length === 1 ? 'person' : 'people'}`;
  return <li className={tvs ? 'with-tvs' : undefined}>
    <div><h3>{circle.name}{showManage && circle.canManage && <em className="tag">You manage this</em>}</h3><p>{count}{names ? `: ${names}` : ''}</p>{under}</div>
    <button type="button" className="ghost small" aria-label={`Open ${circle.name}`} onClick={onOpen}>Open</button>
    {tvs}
  </li>;
}
/* What a new circle is made from: its name and, for whoever runs the hub, who is in it from the start. People's + New circle (CirclesAdmin)
   holds these in the shared add's sheet; a person's own page, in its own sheet (NewCircleSheet). `make` gives the new circle's id, or throws what went wrong. */
function useNewCircle({hub, live, toast}: PageProps, manager: boolean, initialMembers: string[] = []) {
  const people = hub.people.filter(person => !person.left), start = () => initialMembers.filter(id => people.some(person => person.id === id));
  const [name, setName] = useState(''), [members, setMembers] = useState<string[]>(start);
  const toggle = (id: string, on: boolean) => setMembers(was => on ? [...new Set([...was, id])] : was.filter(one => one !== id));
  const lead = manager ? 'A circle gets its own app username and password. Choose who should be in it now; you can add or remove people later from the circle.' : 'A circle gets its own app username and password, shared only with the people you invite. Everyone you invite joins and still picks their own profile, with their own PIN.';
  const fields = <>
    <label htmlFor="circle-name">Circle name</label><input id="circle-name" value={name} onChange={event => setName(event.target.value)} autoComplete="off" placeholder="e.g. Family TV"/>
    {manager && <fieldset className="circle-people"><legend>People in this circle</legend>
      {people.length ? <div className="people-pick">{people.map(person => <label key={person.id}><input type="checkbox" checked={members.includes(person.id)} onChange={event => toggle(person.id, event.target.checked)}/><span>{personName(person, false)}</span></label>)}</div> : <p className="muted small">Nobody is in the hub yet. Add someone first.</p>}
      <p className="muted small">{members.length ? `${members.length} ${members.length === 1 ? 'person' : 'people'} chosen.` : 'You can leave this empty and add people later.'}</p>
    </fieldset>}
  </>;
  const make = () => live.call<{circle: {id: string; name: string}}>('POST', '/api/circles', manager ? {name: name.trim(), members} : {name: name.trim()}).then(async got => {await live.reload(); toast(`${got.circle.name} made`); return got.circle.id;});
  return {ready: !!name.trim(), lead, fields, make, clear: () => {setName(''); setMembers(start());}};
}
function NewCircleSheet({page, manager, initialMembers = [], onClose, onMade}: {page: PageProps; manager: boolean; initialMembers?: string[]; onClose: () => void; onMade: (id: string) => void}) {
  const circle = useNewCircle(page, manager, initialMembers), [busy, setBusy] = useState(false);
  useEffect(() => {document.getElementById('circle-name')?.focus();}, []);
  return <Sheet title="New circle" onClose={onClose}><form className="stack" onSubmit={event => {event.preventDefault(); if (!circle.ready || busy) return; setBusy(true); void circle.make().then(onMade, fail(page.toast)).finally(() => setBusy(false));}}>
    <p className="muted small">{circle.lead}</p>
    {circle.fields}
    <button className="primary" disabled={busy || !circle.ready}>{busy ? 'Making…' : 'Make circle'}</button>
  </form></Sheet>;
}
function MemberLine({member, index, circle, reorder, busy, canManage, lastManager, mayRemove, onRemove, onManager}: {member: Circle["members"][number]; index: number; circle: Circle; reorder: boolean; busy: boolean; canManage: boolean; lastManager: boolean; mayRemove: boolean; onRemove: () => void; onManager: () => void}) {
  const sortable = useSortable({id: member.id, index, disabled: !reorder});
  const role = member.manager
    ? (canManage ? <button type="button" className="role-pill manager" aria-label={`Remove ${member.name} as manager`} title={lastManager ? 'A circle needs at least one manager' : `Remove ${member.name} as manager`} disabled={busy || lastManager} onClick={onManager}>Manager ×</button> : <em className="tag">Manager</em>)
    : (canManage ? <button type="button" className="role-pill" aria-label={`Make ${member.name} a manager`} aria-pressed="false" disabled={busy} onClick={onManager}>+ Manager</button> : null);
  return <li ref={sortable.ref} className={sortable.isDragging ? 'dragging' : ''}>
    {reorder && <Grip handleRef={sortable.handleRef} label={`Move ${member.name}`}/>}
    <div className="member-who"><h3>{member.name}</h3></div>
    {(role || mayRemove) && <div className="member-actions">{role}{mayRemove && <button type="button" className="ghost small" aria-label={`Remove ${member.name} from ${circle.name}`} disabled={busy} onClick={onRemove}>Remove</button>}</div>}
  </li>;
}
function CircleSheet({page, circle, person, own = false, manager = false, onClose}: {page: PageProps; circle: Circle; person?: Person; own?: boolean; manager?: boolean; onClose: () => void}) {
  const {hub, toast, live} = page, at = `/api/circles/${encodeURIComponent(circle.id)}`, canManage = circle.canManage;
  const [creds, setCreds] = useState<{username: string; password: string} | null>(null), [credsFailed, setCredsFailed] = useState(false);
  const [link, setLink] = useState(''), [code, setCode] = useState(''), [codeExpires, setCodeExpires] = useState(0), [clock, setClock] = useState(() => Math.floor(Date.now() / 1000)), [linkBusy, setLinkBusy] = useState(false), [busy, setBusy] = useState(false);
  const [view, setView] = useState<'access' | 'people'>('access'), [picked, setPicked] = useState<string[]>([]);
  const [ask, setAsk] = useState<{title: string; body: string; action: string; yes: () => void} | null>(null);
  useEffect(() => {
    let on = true;
    void live.call<{username: string; password: string}>('GET', `${at}/credentials`).then(got => {if (on) setCreds(got);}, () => {if (on) setCredsFailed(true);});
    return () => {on = false;};
  }, [at, live]);
  useEffect(() => {
    if (!canManage) return;
    let on = true;
    void live.call<{link: string; code: string; expires: number}>('GET', `${at}/link`).then(got => {if (on) {setLink(got.link); setCode(got.code); setCodeExpires(got.expires ?? 0); setClock(Math.floor(Date.now() / 1000));}}, () => {});
    return () => {on = false;};
  }, [canManage, at, live]);
  useEffect(() => {if (!canManage || !code) return; const timer = window.setInterval(() => setClock(Math.floor(Date.now() / 1000)), 1000); return () => window.clearInterval(timer);}, [canManage, code]);
  const codeLeft = code && codeExpires ? Math.max(0, codeExpires - clock) : 0;
  const rename = (name: string) => {
    const next = name.trim();
    if (busy || !next || next === circle.name) return;
    setBusy(true);
    // (Its username follows the name: the one shown is the circle's new one.)
    void live.call<{username?: string}>('PUT', at, {name: next}).then(async got => {if (got.username) setCreds(was => was && {...was, username: got.username!}); await live.reload(); toast('Circle renamed');}, fail(toast)).finally(() => setBusy(false));
  };
  const act = (work: Promise<unknown>, note: string, close = false) => {setBusy(true); void work.then(async () => {await live.reload(); toast(note); if (close) onClose();}, fail(toast)).finally(() => setBusy(false));};
  const rotate = () => {setBusy(true); void live.call<{username: string; password: string}>('POST', `${at}/rotate`, {}).then(async got => {setCreds({username: got.username, password: got.password}); await live.reload(); toast('New circle password made.');}, fail(toast)).finally(() => setBusy(false));};
  const newLink = () => {setLinkBusy(true); void live.call<{link: string; code: string; expires: number}>('POST', `${at}/link`, {}).then(got => {setLink(got.link); setCode(got.code); setCodeExpires(got.expires ?? 0); setClock(Math.floor(Date.now() / 1000)); toast('New invite link and code made. The old ones no longer work.');}, fail(toast)).finally(() => setLinkBusy(false));};
  const newCode = () => {setLinkBusy(true); void live.call<{link: string; code: string; expires: number}>('POST', `${at}/code`, {}).then(got => {setLink(got.link); setCode(got.code); setCodeExpires(got.expires ?? 0); setClock(Math.floor(Date.now() / 1000)); toast('New join code made. The old code no longer works.');}, fail(toast)).finally(() => setLinkBusy(false));};
  const copy = (text: string, note = 'Copied') => copyText(text, toast, note);
  const invites = circle.invites ?? [];
  const candidates = canManage ? hub.people.filter(who => !who.left && !circle.members.some(member => member.id === who.id)) : [];
  const choices = candidates.map(who => ({id: who.id, name: personName(who, false), ...(who.avatar ? {avatar: who.avatar} : {})}));
  const cancelInvite = (invite: {id: string; name: string}) => act(live.call('DELETE', `${at}/invites/${encodeURIComponent(invite.id)}`), `Invitation for ${invite.name} canceled`);
  // From the shared add (AddRow): what was refused is thrown, for the form to say.
  const chosen = picked.filter(id => candidates.some(who => who.id === id));
  const addOrInvite = (invite: boolean) => Promise.all(chosen.map(id => live.call('POST', invite ? `${at}/invites` : `${at}/members`, {person: id}))).then(async () => {
    const names = chosen.map(id => hub.people.find(who => who.id === id)?.name ?? '').filter(Boolean);
    await live.reload();
    toast(invite ? `Invited ${names.length === 1 ? names[0] : `${names.length} people`}` : names.length === 1 ? `${names[0]} added to ${circle.name}` : `${names.length} people added to ${circle.name}`);
  });
  // (A circle the hub made needs no manager of its own: whoever runs the hub manages it. learned:D-PE-12)
  const managerCount = circle.members.filter(member => member.manager).length, lastManager = circle.owner !== '#hub' && managerCount <= 1;
  // Its TVs, for whoever manages it: who each is on now, Switch profile on one (it goes to choosing who’s watching, as the TV’s own
  // Switch profile does), or one signed out of the circle altogether here (learned:D-PE-10, D-PE-11).
  const tvs = canManage ? circle.tvs ?? [] : [];
  // (On the viewer themselves, "you": only on their own page; whoever runs the hub sees each person by name.)
  const onMe = (tv: CircleTv) => !!own && !!tv.on && tv.on === person?.id;
  const onNow = (tv: CircleTv) => onMe(tv) ? 'On you now' : tv.on ? `On ${tv.onName ?? 'someone'} now` : tv.picker ? 'At the profile picker' : 'In use';
  const tvSaid = (tv: CircleTv) => tv.on && tv.seen ? `${onNow(tv)} · Used ${agoSaid(tv.seen)}` : onNow(tv);
  const switchProfile = (tv: CircleTv) => setAsk({title: `Switch profile on ${tv.name}?`, body: `${onMe(tv) ? 'You’re' : `${tv.onName ?? 'Someone'} is`} on it now. It goes to choosing who’s watching.`, action: 'Switch profile', yes: () => act(live.call('POST', `${at}/picker/${encodeURIComponent(tv.id)}`, {}), `${tv.name} is choosing who’s watching`)});
  const signTvOut = (tv: {id: string; name: string}) => setAsk({title: `Sign ${tv.name} out of ${circle.name}?`, body: `${tv.name} has to sign in again with ${circle.name}’s login before anyone can pick a profile on it. Anyone who knows the circle’s password can sign it in again; Rotate changes the password.`, action: 'Sign out', yes: () => act(live.call('DELETE', `${at}/tvs/${encodeURIComponent(tv.id)}`), `${tv.name} signed out of ${circle.name}`)});
  const selfMember = own && person ? circle.members.find(member => member.id === person.id) : undefined;
  const leaveBlocked = !!selfMember?.manager && lastManager && circle.members.length > 1;
  const changeManager = (member: {id: string; name: string}, make: boolean) => {setBusy(true); void live.call(make ? 'POST' : 'DELETE', make ? `${at}/managers` : `${at}/managers/${encodeURIComponent(member.id)}`, make ? {person: member.id} : undefined).then(async () => {await live.reload(); toast(make ? `${member.name} is now a manager of ${circle.name}` : `${member.name} is no longer a manager of ${circle.name}`);}, fail(toast)).finally(() => setBusy(false));};
  const toggleManager = (member: Circle['members'][number]) => {
    if (!member.manager) return changeManager(member, true);
    setAsk({title: `Remove ${member.name} as manager?`, body: `${member.name} stays in ${circle.name} and keeps their profile, but loses control of its login, invites, roster and cleanup.`, action: 'Remove manager', yes: () => changeManager(member, false)});
  };
  const removeMember = (member: {id: string; name: string; manager?: boolean}) => setAsk({title: `Remove ${member.name} from ${circle.name}?`, body: `${member.manager ? 'They manage this circle and lose that role. ' : ''}Their devices go back to this circle’s profile picker, so whoever else uses them can pick a profile. To cut a device off completely, change the circle password with Rotate. They stay in the hub.`, action: 'Remove', yes: () => act(live.call('DELETE', `${at}/members/${encodeURIComponent(member.id)}`), `${member.name} removed from ${circle.name}`)});
  const deleteCircle = () => setAsk({title: `Delete ${circle.name}?`, body: 'Its app sign-in and invite link stop working, and every device signed in through it is signed out. The people stay in the hub.', action: 'Delete', yes: () => act(live.call('DELETE', at), 'Circle deleted', true)});
  const leaveBody = circle.members.length === 1 && circle.owner !== '#hub' ? 'You are the only member, so the circle is deleted.' : 'Your devices go back to this circle’s profile picker, so whoever else uses them can pick a profile. To sign a device out of the circle completely, ask whoever manages it. You can join again with a link or an invitation.';
  const leaveCircle = () => setAsk({title: `Leave ${circle.name}?`, body: leaveBody, action: 'Leave', yes: () => act(live.call('POST', `${at}/leave`, {}), `Left ${circle.name}`, true)});
  const reorder = canManage && circle.members.length > 1;
  return <>
    <Sheet title={circle.name} onClose={onClose}>
      <div className="stack">
        <Segments label="Circle sections" value={view} options={[{value: 'access', label: 'Access'}, {value: 'people', label: 'People'}]} onChange={setView}/>
        {view === 'access' ? <>
          <p className="muted small">Use this login in the app, then pick your profile. Quick Connect works too.</p>
          <dl className="card creds">
            <div><dt>Server</dt><dd><Address url={`${location.origin}/h/${hub.code}`}/><button type="button" className="ghost small" onClick={() => copy(`${location.origin}/h/${hub.code}`)}>Copy</button></dd></div>
            <div><dt>Username</dt><dd><code>{circle.username ?? creds?.username ?? '…'}</code><button type="button" className="ghost small" disabled={!creds?.username && !circle.username} onClick={() => copy(circle.username ?? creds?.username ?? '')}>Copy</button></dd></div>
            <div><dt>Password</dt><dd>{creds ? <Secret value={creds.password} label="Circle password" onCopy={() => toast('Copied')}/> : <span className="muted small">{credsFailed ? 'Couldn’t load the password. Open the circle again.' : 'Loading…'}</span>}</dd></div>
          </dl>
          {/* Rotate is a link under the card, as on Connect: each row of the card stays a label over a value and its copy. */}
          {canManage && <p className="muted small connect-note"><button type="button" className="link" disabled={busy} onClick={() => setAsk({title: `Rotate ${circle.name}’s password?`, body: 'The old password stops working, and every device signed in through this circle is signed out. The username stays the same; everyone signs in again with the new password.', action: 'Rotate', yes: rotate})}>Rotate the password</button> to sign every device on this login out.</p>}
          {canManage && <div className="card settings gap">
            <Setting title="Circle name" hint="Its app username follows the name. Devices already signed in stay signed in."><NameField label="Circle name" value={circle.name} maxLength={60} onSave={rename}/></Setting>
          </div>}
          <QuickConnect page={page} person={person} own={own} circle={circle}/>
          {canManage && <>
            <h3 className="sheet-sub">Signed in</h3>
            {tvs.length ? <ul className="feed circle-tvs">{tvs.map(tv => <li key={tv.id}><div className="quiet-name"><strong>{tv.name}</strong><small>{tv.app} · {tvSaid(tv)}</small></div>
              <div className="row-actions">{tv.on && <button type="button" className="ghost small" disabled={busy} aria-label={`Switch profile on ${tv.name}`} onClick={() => switchProfile(tv)}>Switch profile</button>}
              <button type="button" className="ghost small" disabled={busy} aria-label={`Sign ${tv.name} out of ${circle.name}`} onClick={() => signTvOut(tv)}>Sign out</button></div></li>)}</ul>
              : <p className="muted small">No device is signed in with this circle’s login yet.</p>}
          </>}
          {manager ? <>
            <h3 className="sheet-sub">Cleanup</h3>
            <div className="card settings">
              <Setting title="Delete circle" hint="Its app sign-in and invite link stop working, and every device signed in through it is signed out. The people stay in the hub."><button type="button" className="ghost small risky" disabled={busy} onClick={deleteCircle}>Delete</button></Setting>
            </div>
          </> : <div className="card settings">
            <Setting title="Leave circle" hint={leaveBlocked ? 'You are the last manager. Make someone else a manager before you leave.' : leaveBody}>
              <button type="button" className="ghost small" disabled={busy || leaveBlocked} onClick={leaveCircle}>Leave</button>
            </Setting>
            {canManage && <Setting title="Delete circle" hint="Its app sign-in and invite link stop working, and every device signed in through it is signed out. The people stay in the hub."><button type="button" className="ghost small risky" disabled={busy} onClick={deleteCircle}>Delete</button></Setting>}
          </div>}
        </> : <>
          <h3 className="sheet-sub first">Members</h3>
          {circle.members.length ? <DragDropProvider onDragEnd={event => {
            if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
            const from = circle.members.findIndex(member => member.id === String(event.operation.source!.id)), to = event.operation.source.index;
            if (from >= 0 && from !== to) {const next = moved(circle.members, from, to); setBusy(true); void live.call('POST', `${at}/order`, {members: next.map(member => member.id)}).then(async () => {await live.reload(); toast('Order saved');}, fail(toast)).finally(() => setBusy(false));}
          }}><ul className="accounts member-list">{circle.members.map((member, index) => <MemberLine key={member.id} member={member} index={index} circle={circle} reorder={reorder} busy={busy} canManage={canManage} lastManager={lastManager} mayRemove={canManage && !(own && member.id === person?.id)} onRemove={() => removeMember(member)} onManager={() => toggleManager(member)}/>)}</ul></DragDropProvider>
            : <p className="muted small">No one is in this circle yet.</p>}
          {reorder && <p className="muted small under">Drag people into the order you want them in the app’s profile picker. The top one is first. Use the Manager pill to add or remove a manager.</p>}
          {canManage && <>
            {/* The shared add, opened in place in this sheet (learned:D-UI-6), right under Members, where whoever it adds lands; the
                invitations it sends wait beside it. The link and code, for people to join on their own, come after. Pressed, it opens
                straight onto the people to pick; Add now and Send invite show once someone is picked, inside the pick, so pressing one
                doesn't fold the list under the finger. With nobody picked, the list closed (Escape, a tap away) or the last one unpicked,
                it is the button again. Add now is the hub manager's alone (worker/api.ts, circle members): a circle manager asks with an
                invitation. Everyone in the hub in it already: nothing to add, so no button. */}
            {candidates.length > 0 && <AddRow label={manager ? 'Add or invite from the hub' : 'Invite from the hub'} hint={manager ? 'Pick people already in the hub. Add puts them in the circle now; Send invite asks them first.' : 'Pick people already in the hub. They join once they accept the invitation on their page.'}
              submit={manager ? 'Add now' : 'Send invite'} also={manager ? {label: 'Send invite', onAdd: () => addOrInvite(true)} : undefined} ready={!!chosen.length} holdsActions onAdd={() => addOrInvite(!manager)} onClose={() => setPicked([])}>
              {(_run, _busy, {close, actions}) => <PeoplePick people={choices} picked={chosen} onChange={setPicked} label={manager ? 'People to add or invite' : 'People to invite'} none="Pick people" opened actions={chosen.length ? actions : undefined} onIdle={close}/>}
            </AddRow>}
            {invites.length > 0 && <div className="card settings">
              {invites.map(waiting => <Setting key={waiting.id} title={waiting.name} hint="Invitation waiting on their page.">
                <button type="button" className="ghost small" disabled={busy} aria-label={`Cancel invitation for ${waiting.name}`} onClick={() => cancelInvite(waiting)}>Cancel</button>
              </Setting>)}
            </div>}
            <h3 className="sheet-sub">Share a link or code</h3>
            <div className="card share">
              <div className={`qr${link ? '' : ' wait'}`}>{link && <QRCodeSVG value={link} size={112} bgColor="#ffffff" fgColor="#111111" marginSize={2}/>}</div>
              <div className="share-text">
                <p>Share this link or code. Anyone signed in to the hub can join {circle.name}. The code works for 10 minutes from when it is made, and can be used more than once until it expires. The link stays until you make a new one.</p>
                <code className={link ? '' : ' wait'} aria-busy={!link}>{link}</code>
                <div className="share-actions"><button type="button" className="primary" disabled={!link} onClick={() => copy(link, 'Link copied')}>Copy link</button><button type="button" className="ghost" disabled={linkBusy} onClick={newLink}>New link</button></div>
                {code && <div className="join-code-line">
                  <div className="join-code-head">
                    <span className="join-code-label">Join code</span>
                    <span className={`join-code-timer${codeLeft ? '' : ' expired'}`}>{codeLeft > 0 ? `Expires in ${Math.floor(codeLeft / 60)}:${String(codeLeft % 60).padStart(2, '0')}` : 'Expired'}</span>
                  </div>
                  <div className="join-code-main">
                    <code className={codeLeft ? '' : 'expired'}>{code}</code>
                    <div className="join-code-actions">
                      {codeLeft > 0 && <button type="button" className="ghost small" onClick={() => copy(code, 'Code copied')}>Copy code</button>}
                      <button type="button" className={codeLeft ? 'ghost small' : 'primary small'} disabled={linkBusy} onClick={newCode}>New code</button>
                    </div>
                  </div>
                </div>}
              </div>
            </div>
          </>}
        </>}
      </div>
    </Sheet>
    {ask && <Confirm title={ask.title} body={ask.body} action={ask.action} onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
  </>;
}
function CircleInviteBar({page, invites}: {page: PageProps; invites: NonNullable<Hub['circleInvites']>}) {
  return <>{invites.map(invite => <div key={invite.id} className="notice" role="status"><span>{invite.by ? <><strong>{invite.by}</strong> invited you to join the circle <strong>{invite.circle.name}</strong>.</> : <>You’re invited to join the circle <strong>{invite.circle.name}</strong>.</>} Joining adds you to its app picker.</span><span className="notice-actions">
    <button type="button" className="primary small" onClick={() => void page.live.call('POST', `/api/circles/${encodeURIComponent(invite.circle.id)}/join`, {}).then(async () => {page.toast(`Joined ${invite.circle.name}`); await page.live.reload();}, fail(page.toast))}>Join</button>
    <button type="button" className="ghost small" onClick={() => void page.live.call('POST', `/api/circles/${encodeURIComponent(invite.circle.id)}/decline`, {}).then(async () => {page.toast('Invitation declined'); await page.live.reload();}, fail(page.toast))}>Not now</button>
  </span></div>)}</>;
}
/* A shared circle link, opened by a signed-in hub person: shows the circle's name and joins on a tap. No roster is shown. */
export function CircleJoinGate({token, live, toast, onIn}: {token: string; live: Live; toast: Toast; onIn: () => void}) {
  const [info, setInfo] = useState<{circle: {id: string; name: string}; member: boolean} | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {let on = true; void live.call<{circle: {id: string; name: string}; member: boolean}>('POST', '/api/circles/link', {token}).then(got => {if (on) setInfo(got);}, (failure: Error) => {if (on) setError(failure.message);}); return () => {on = false;};}, [token, live]);
  if (error) return <div className="empty"><p>{error}</p><p><a className="link" href="#/">Go to your page</a></p></div>;
  if (!info) return <p className="empty">Opening…</p>;
  const join = () => {setBusy(true); void live.call('POST', '/api/circles/link/join', {token}).then(() => {toast(`Joined ${info.circle.name}`); onIn();}, fail(toast)).finally(() => setBusy(false));};
  return <div className="setup stack gate center">
    <Avatar name={info.circle.name} size={84}/>
    <h1>{info.member ? `You’re in ${info.circle.name}` : `Join ${info.circle.name}?`}</h1>
    <p className="muted">A circle for AIOStreams apps. Joining adds you to its profile picker; your own login, PIN, history and devices stay yours.</p>
    {info.member ? <button type="button" className="primary big" onClick={onIn}>Open Connect</button> : <button type="button" className="primary big" disabled={busy} onClick={join}>Join circle</button>}
    <a className="link center-text" href="#/me/connect">Not now</a>
  </div>;
}
/* The manager's list on People: every circle, a new one they run, reordering, and full administration of every circle. */
function CirclesAdmin({page}: {page: PageProps}) {
  const circles = page.hub.circles ?? [], [openId, setOpenId] = useState<string | null>(null), [reordering, setReordering] = useState(false), open = circles.find(circle => circle.id === openId);
  const making = useNewCircle(page, true);
  return <section className="group circles-admin">
    <div className="group-head"><h2>Circles</h2><span className="group-links">{circles.length > 1 && <button type="button" className="link" onClick={() => setReordering(true)}>Reorder circles</button>}<span className="muted small">{circles.length ? `${circles.length} ${circles.length === 1 ? 'circle' : 'circles'}` : 'None yet'}</span></span></div>
    {circles.length ? <ul className="accounts">{circles.map(circle => <CircleRow key={circle.id} circle={circle} showManage={false} onOpen={() => setOpenId(circle.id)}/>)}</ul>
      : <p className="muted small circles-none">People make their own circles from Connect. You can make one here for a shared device or app sign-in.</p>}
    {/* People are picked in it, so it opens in a sheet (learned:D-UI-6). Made, the circle opens, for its login and its people. */}
    <AddRow sheet label="New circle" hint={making.lead} submit="Make circle" busyLabel="Making…" ready={making.ready} onAdd={() => making.make().then(setOpenId)} onClose={making.clear}>{making.fields}</AddRow>
    {open && <CircleSheet key={open.id} page={page} circle={open} manager onClose={() => setOpenId(null)}/>}
    {reordering && <Sheet title="Reorder circles" onClose={() => setReordering(false)}>
      <p className="muted small">Drag a circle to where it should be. This is the order on every Connect page.</p>
      <GroupOrder groups={circles.map(circle => ({id: circle.id, name: circle.name}))} onChange={(from, to) => {
        const next = moved(circles, from, to);
        page.update(hub => {hub.circles = next;});
        void page.live.call('PUT', '/api/circle-order', {order: next.map(circle => circle.id)}).then(() => {page.toast('Order saved'); return page.live.reload();}, fail(page.toast));
      }}/>
    </Sheet>}
  </section>;
}

/* ---------- people ---------- */
/* Under each name, how lately they used the hub, and a dot that says the same at a glance: green while they watch, grey when they
   watched or downloaded something today, none before that. The words say what: watching now, watched or downloaded (whichever was
   later) today, yesterday, a number of days up to 30, or longer ago; then how long they watched this week, if at all. Days are this device's own (as on Activity). */
type Seen = {now: number; watching: Set<string>; paused: Map<string, number>; left: Left[]; last: Record<string, number>; down: Record<string, number>; week: Record<string, string>; sittings: Noted[]};
function lately(seen: Seen, id: string): {text: string; dot: '' | 'ok' | 'today'} {
  if (seen.watching.has(id)) return {text: 'Watching now', dot: 'ok'};
  // A player left paused, still on (as Activity says it: paused for so long), is not someone watching.
  const since = seen.paused.get(id);
  if (since !== undefined) return {text: since ? `Paused for ${span(seen.now - since)}` : 'Paused', dot: 'today'};
  const played = seen.last[id] ?? 0, got = seen.down[id] ?? 0, at = Math.max(played, got), did = got > played ? 'Downloaded' : 'Watched', last = got > played ? 'Last downloaded' : 'Last watched';
  if (!at) return {text: 'Nothing watched yet', dot: ''};
  const days = daysAgo(new Date(at * 1000), seen.now);
  return {text: days <= 0 ? `${did} today` : days === 1 ? `${did} yesterday` : days <= 30 ? `${last} ${span(days * 86400)} ago` : `${last} over a month ago`, dot: days <= 0 ? 'today' : ''};
}
/* Needs a look (src/data.ts, needsOf: the one rule, the Worker's too, worker/needs.ts): a person's name once, with each of their lines
   beneath it, each its own link; a line for today's limit has Add 10% today beside it (AddToday). First, the hub's own line when it reached
   its daily budget, or else when it is near it (src/data.ts, hubNear: the same rule as the notification), each with Add 10% today (HubBudget). On Status, the servers' lines too (worker/failover.ts, needsOf), under Servers, and each stream source
   having trouble (`addons`: worker/addons.ts; learned:D-AD-2), by its name with its line beneath, opening Sources. A person or the hub given
   more today keeps a line saying so, with Add 10% more, once their own line has gone: it is said where it was pressed. */
function NeedsLook({needs, hub, servers = [], addons = [], live, toast, update}: {needs: Need<Person>[]; hub?: Hub; servers?: string[]; addons?: AddonTrouble[]; live: Live; toast: Toast; update?: PageProps['update']}) {
  const [added, setAdded] = useState<Record<string, {name: string; said: string}>>({}), [hubSaid, setHubSaid] = useState('');
  const people = [...new Map(needs.map(need => [need.person.id, need.person])).values()], gave = (person: {id: string; name: string}) => (said: string) => setAdded(was => ({...was, [person.id]: {name: person.name, said}}));
  const after = Object.entries(added).filter(([id]) => !people.some(person => person.id === id)), reached = !!hub?.reached || !!hubSaid;
  // Near the budget (the manager's own: Today's count against the budget with what was added for today), until it is reached.
  const used = (hub?.today?.apps ?? []).reduce((sum, app) => sum + app.count, 0), whole = hub && budgetOf(hub) > 0 ? budgetOf(hub) + (hub.today?.extra ?? 0) : 0, near = !reached && hubNear(used, whole);
  // The hub's own lines, after its budget's (src/data.ts, hubNeedsOf): its database past 70% of today's reads, old setups still there past
  // 30 days, a backup due (none downloaded in 7).
  const own = hub ? hubNeedsOf({late: [...new Map((hub.leaving ?? []).filter(one => one.late).map(one => [one.host, {host: one.host, name: one.name || one.host}])).values()], backupAt: hub.jobs?.backupAt, made: hub.jobs?.made, reads: hub.reads?.past ? {share: hub.reads.share, when: resetIn()} : null, traktApp: hub.traktApp, plays: playsAnywhere(hub, hub.groups, hub.people)}, Date.now()) : [];
  if (!reached && !near && !own.length && !people.length && !servers.length && !addons.length && !after.length) return null;
  return <div className="card needs"><h3>Needs a look</h3><ul>{(reached || near) && <HubBudget line={reached ? hubReached(resetIn(), !!hub?.today?.extra) : hubNearSaid(used, whole, resetIn())} said={hubSaid} live={live} toast={toast} onAdded={setHubSaid}/>}{own.map(line => <li key={line.key}><a href={line.to}>{line.text}</a></li>)}{people.map(person => <li key={person.id}><strong>{person.name}</strong>
    <ul>{needs.filter(need => need.person.id === person.id).map(need => <li key={need.key} className={need.extra || need.left ? 'with-action' : undefined}>{need.extra && added[person.id] ? <span role="status">{added[person.id].said}</span> : <a href={need.to}>{need.text}</a>}{need.extra && <AddToday person={person} live={live} toast={toast} again={!!added[person.id]} onAdded={gave(person)}/>}{need.left && <LeftActions person={person} live={live} toast={toast} update={update}/>}</li>)}</ul></li>)}
    {after.map(([id, one]) => <li key={id}><strong>{one.name}</strong><ul><li className="with-action"><span role="status">{one.said}</span><AddToday person={{id, name: one.name}} live={live} toast={toast} again onAdded={gave({id, name: one.name})}/></li></ul></li>)}
    {addons.map(one => <li key={`addon ${one.id}`}><strong>{one.name}</strong><ul><li><a href="#/hub/sources">{addonTroubleSaid(one, addonWhen(one.since * 1000))}</a></li></ul></li>)}
    {servers.length > 0 && <li><strong>Servers</strong><ul>{servers.map(line => <li key={line}><button type="button" className="link" onClick={() => document.getElementById('servers')?.scrollIntoView({behavior: 'smooth'})}>{line}</button></li>)}</ul></li>}</ul></div>;
}
/* A member's own Needs a look, at the top of their own page (worker/api.ts, state, ownNeeds; owner, 25 Dec: learned:D-NT-8): the manager's
   card, with only their own lines, each one theirs to put right, under what it is about. Their PIN waiting in a circle, with Clear it (as
   Add 10% today is: a ghost small button after its line); the rest the words their notifications say (worker/members.ts), each a link to
   where it is put right. Nothing when nothing needs them. */
const OWN_GROUPS: [string, OwnNeed['kind'][]][] = [['Your profile', ['pin']], ['Trakt', ['trakt', 'refused']], ['Your apps', ['silent', 'paused']]];
/* (Watched with's asks waiting on them come first, under Your history, with their two answers: src/together.tsx, WithAsks; learned:D-WT-2.) */
function OwnNeeds({page, person}: {page: PageProps; person: Person}) {
  const {hub, live, toast} = page, lines = hub.ownNeeds ?? [], [busy, setBusy] = useState(false), asks = hub.together?.asks ?? [];
  if (!lines.length && !asks.length) return null;
  const clear = (circle: string) => {setBusy(true); void live.call('DELETE', `/api/people/${encodeURIComponent(person.id)}/pin-tries/${encodeURIComponent(circle)}`).then(async () => {await live.reload(); toast('Wait cleared. Your PIN opens your profile again.');}, fail(toast)).finally(() => setBusy(false));};
  return <div className="card needs own-needs"><h3>Needs a look</h3><ul>{!!asks.length && <li key="history"><strong>Your history</strong><ul><WithAsks hub={hub} live={live} toast={toast}/></ul></li>}{OWN_GROUPS.map(([title, kinds]) => {const these = lines.filter(line => kinds.includes(line.kind)); return these.length ? <li key={title}><strong>{title}</strong>
    <ul>{these.map(line => line.kind === 'pin' ? <li key={line.key} className="with-action"><a href="#/me/connect">{pinWaitSaid(line.until - Date.now() / 1000, line.tv, line.wrong)}</a><button type="button" className="ghost small" disabled={busy} onClick={() => clear(line.circle)}>Clear it</button></li>
      : <li key={line.key}><a href={line.open}>{line.text}</a></li>)}</ul></li> : null;})}</ul></div>;
}
/* Someone who left the hub (worker/api.ts, leave), on their Needs a look line and their page: Bring back turns their access on again
   (playing, syncing, the background work), and says their apps sign in again, as their app password was replaced as they left; Remove,
   where it is given `update`, is today's remove, asked first. The manager's alone. */
const REMOVE_SAID = 'Their Home, connections, sign-in and devices are deleted, with what they watched in their apps: their history and Activity. Adding them again starts them fresh. Nothing is removed from their own Trakt or MDBList.';
function LeftActions({person, live, toast, update}: {person: {id: string; name: string}; live: Live; toast: Toast; update?: PageProps['update']}) {
  const [busy, setBusy] = useState(false), [removing, setRemoving] = useState(false);
  return <><button type="button" className="ghost small" disabled={busy} aria-label={`Bring ${person.name} back`} onClick={() => {setBusy(true); void live.call('POST', `/api/people/${person.id}/back`, {}).then(() => {toast(backSaid(person.name)); return live.reload();}, fail(toast)).finally(() => setBusy(false));}}>Bring back</button>
    {update && <button type="button" className="ghost small risky" disabled={busy} aria-label={`Remove ${person.name}`} onClick={() => setRemoving(true)}>Remove</button>}
    {removing && update && <Confirm title={`Remove ${person.name}?`} body={REMOVE_SAID} action="Remove" onClose={() => setRemoving(false)} onYes={() => {setRemoving(false); update(next => {next.people = next.people.filter(item => item.id !== person.id);}); toast(`${person.name} removed`);}}/>}</>;
}
/* Add 10% today (worker/api.ts, extraToday): a tenth more of that person's daily limit, for today only (it goes at the reset), as often
   as it is pressed. The manager's alone. Said in place: how much was added and how much of today's now is used ("Added 800 for today: 8,460
   of 8,800 used"), and the button is then Add 10% more. */
const addedSaid = (got: {added: number; used?: number; limit: number; extra: number}) => `Added ${got.added.toLocaleString()} for today: ${got.used !== undefined ? `${got.used.toLocaleString()} of ` : ''}${(got.limit + got.extra).toLocaleString()}${got.used !== undefined ? ' used' : ' in all'}`;
function AddToday({person, live, toast, again = false, onAdded}: {person: {id: string; name: string}; live: Live; toast: Toast; again?: boolean; onAdded?: (said: string) => void}) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  return <>{said && !onAdded && <span className="small added-today" role="status">{said}</span>}<button type="button" className="ghost small" disabled={busy} aria-label={`${again || said ? 'Add 10% more' : 'Add 10% today'} for ${person.name}`} onClick={() => {setBusy(true); void live.call<{added: number; used?: number; limit: number; extra: number}>('POST', `/api/people/${person.id}/extra`, {}).then(got => {const line = addedSaid(got); setSaid(line); onAdded?.(line); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));}}>{again || said ? 'Add 10% more' : 'Add 10% today'}</button></>;
}
/* The hub at its daily budget (src/data.ts, hubReached; worker/requests.ts, the cap): plays wait until the reset, said as how long until then;
   or near it (hubNearSaid), `line` either way. Its link goes to the budget (Hub, Status, Today), with Add 10% today for the hub beside it
   (AddHubToday). The manager's alone. Said in place as a person's is, and the button is then Add 10% more. */
function HubBudget({line, said, live, toast, onAdded}: {line: string; said: string; live: Live; toast: Toast; onAdded: (said: string) => void}) {
  return <li className="with-action">{said ? <span role="status">{said}</span> : <a href="#/hub/status">{line}</a>}<AddHubToday live={live} toast={toast} again={!!said} onAdded={onAdded}/></li>;
}
/* Add 10% today for the hub (worker/api.ts, hubExtra): a tenth of its budget more, for today only, as often as it is pressed. Offered under
   Needs a look (HubBudget) and on Today, beside the hub's own count, by the same rule (near it or at it). `onAdded` gets what to say in
   place ("Added 2,000 to today's budget: 21,000 of 22,000 used"); `again`, once it has been pressed: Add 10% more. */
function AddHubToday({live, toast, again, onAdded}: {live: Live; toast: Toast; again: boolean; onAdded: (said: string) => void}) {
  const [busy, setBusy] = useState(false), word = again ? 'Add 10% more' : 'Add 10% today';
  return <button type="button" className="ghost small" disabled={busy} aria-label={`${word} for the hub`} onClick={() => {setBusy(true); void live.call<{added: number; used: number; budget: number; extra: number}>('POST', '/api/hub/extra', {}).then(got => {onAdded(`Added ${got.added.toLocaleString()} to today’s budget: ${got.used.toLocaleString()} of ${(got.budget + got.extra).toLocaleString()} used`); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));}}>{word}</button>;
}
/* A server having trouble right now (worker/servers.ts), said plainly above the list of people: nobody here needs to act. On a
   clock of its own, so it stops being said on a page left open too. */
function ServerTrouble({hub}: {hub: Hub}) {
  const [now, setNow] = useState(Date.now()); useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer);}, []);
  return <>{(['aiostreams', 'aiometadata'] as const).map(id => {const span = troubleOf(hub, id, now); return span?.on && <p key={id} className="server-trouble" role="status"><span className="dot bad" aria-hidden="true"/><span>{SERVER_NAMES[id]}’s server has been having trouble since {clock(span.since * 1000)}.</span></p>;})}</>;
}
// Whether they ever played or downloaded anything, as far as the hub noted it.
const lastOf = (seen: Seen | null, id: string) => seen?.last[id] || seen?.down[id] || seen?.watching.has(id) || seen?.paused.has(id);
/* Each person's lead (src/data.ts, leadOf; owner, 30 Dec: learned:D-CO-7), on the manager's page: from today's counts with their last
   hours (as of when they were read, `today.at`), their limit with what was added today, the sittings Activity reads, and their apps seen
   lately. Only someone with a limit, playing on (not paused, not left), and not past it. */
function leadsOf(hub: Hub, seen: Seen | null): Map<string, Lead> {
  const leads = new Map<string, Lead>(), budget = budgetOf(hub), at = hub.today?.at ?? (seen?.now ?? 0);
  if (!seen || !budget || !at) return leads;
  for (const row of hub.today?.people ?? []) {
    const person = hub.people.find(one => one.id === row.id), group = person && hub.groups.find(one => one.id === person.groupId);
    if (!person || person.left || person.paused || group?.paused) continue;
    const own = shareLimit(resolve(hub, group, person).values.dailyShare ?? 0, budget), limit = own ? own + (row.extra ?? 0) : 0;
    const [now, last, before] = row.hours ?? [0, 0, 0], devices = person.devices.filter(device => at - device.used < BUSY_SEEN).map(device => [device.app, device.name].filter(Boolean).join(' · '));
    const lead = leadOf({count: row.count, limit, hours: {now, last, before, at}, plays: seen.sittings.filter(play => play.person === row.id), seen: devices}, at);
    if (lead) leads.set(row.id, lead);
  }
  return leads;
}
/* The Needs a look line for someone whose play now likely runs out their limit before it ends (their lead, playing: leadsOf), with Add 10%
   today (owner, 30 Dec: learned:D-CO-7). On the page alone: no notification to the manager until it has come up for real a few times
   (Fable, 30 Dec). It goes as the play ends, enough is added, or the day starts again. */
const lastNeeds = (hub: Hub, leads: Map<string, Lead>): Need<Person>[] => [...leads].flatMap(([id, lead]) => {const person = hub.people.find(one => one.id === id); return person && lead.kind === 'playing' && lead.out ? [{person, key: 'last', text: `Last play today, likely: their limit runs out before ${lead.title || 'it'} ends.`, to: '#/hub/status', extra: true}] : [];});
/* How lately each person used the hub (lately, above), from the same answer Activity reads: watching now (playing, and still on as
   Activity counts it), paused with the player still on, or when they last played or downloaded (`last` and `down`, worker/api.ts).
   Until it comes, the line is left blank rather than saying they never watched. With it, the paused players Needs a look says. */
function useSeen(live: Live, v: number | undefined): Seen | null {
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => {void live.call<{now: number; sittings: Noted[]; last?: Record<string, number>; down?: Record<string, number>}>('GET', '/api/activity').then(found => {
    // A pause under ten minutes is a short break: still watching.
    const on = found.sittings.filter(play => heardNow(play, found.now)), held = (play: typeof on[number]) => !!play.paused && found.now - (play.since ?? found.now) >= 600, watching = new Set(on.filter(play => !held(play)).map(play => play.person));
    setSeen({now: found.now, watching, paused: new Map(on.filter(play => held(play) && !watching.has(play.person)).map(play => [play.person, play.since ?? 0])), left: leftOf(found.sittings, found.now), last: found.last ?? {}, down: found.down ?? {}, week: weeksInBrief(found.sittings, found.now), sittings: found.sittings});
  }, () => {});}, [live, v]);
  return seen;
}
/* People whose plays the gate turned away today: one line each, with how often and when they last tried. The manager's alone, for
   knowing who may come ask why. Never what they tried to play. */
export function PeoplePage(page: PageProps) {
  const {hub, go, update, toast} = page;
  const [adding, setAdding] = useState<string | null>(null), [name, setName] = useState(''), [from, setFrom] = useState(''), [ordering, setOrdering] = useState(false);
  // A new group's own name and where it starts from, apart from Add someone's.
  const [groupName, setGroupName] = useState(''), [groupFrom, setGroupFrom] = useState('');
  const seen = useSeen(page.live, hub.v), needs = [...needsOf(hub.people, seen?.left ?? [], seen ? seen.now * 1000 : Date.now(), hub.groups), ...lastNeeds(hub, leadsOf(hub, seen))];
  // Each group's + Add someone opens the Add someone sheet; closed (or someone added), focus goes back to the button it came from, as every
  // add's does (learned:D-UI-6).
  const openers = useRef(new Map<string, HTMLButtonElement>()), came = useRef<string | null>(null);
  useEffect(() => {if (adding) came.current = adding; else if (came.current) {openers.current.get(came.current)?.focus(); came.current = null;}}, [adding]);
  return <>
    <PasskeyOffer page={page}/>
    <div className="page-head"><div className="title-row"><h1>People</h1>{hub.groups.length > 1 && <button type="button" className="link" onClick={() => setOrdering(true)}>Reorder groups</button>}</div><p className="muted">Everyone you share streaming with. Each person gets their own Home.</p></div>
    <ServerTrouble hub={hub}/>
    <NeedsLook needs={needs} hub={hub} live={page.live} toast={toast} update={update}/>
    {hub.groups.map(group => {
      const people = hub.people.filter(person => person.groupId === group.id);
      return <section key={group.id} className="group">
        <div className="group-head"><h2>{group.name}{group.paused && <em className="tag">Paused</em>}</h2><span className="group-links"><a className="link" href={`#/group/${group.id}`}>Group settings</a></span></div>
        {people.length > 0 && <ul className="people">{people.map(person => <li key={person.id}><a href={`#/person/${person.id}`}>
          <Avatar name={person.name} avatar={person.avatar}/>
          {(() => {const using = person.joined || person.devices.length > 0 || !!lastOf(seen, person.id), now = !person.left && !person.paused && !group.paused && using && seen ? lately(seen, person.id) : null; return <>
            <span className="person-text"><strong>{personName(person, false)}</strong><small>{person.left ? 'Left' : person.paused || group.paused ? 'Paused' : person.over ? 'Past today’s limit' : !using ? 'Hasn’t joined yet' : !now ? '\u00a0' : !person.devices.length && !lastOf(seen, person.id) ? 'Joined · no app yet' : `${now.text}${seen?.week[person.id] ? ` · ${seen.week[person.id]}` : ''}${anyChange(ownChanges(hub, person)) || Object.keys(person.settings).length ? ' · personalized' : ''}`}</small></span>
            {now?.dot && <span className={`dot ${now.dot}`} aria-hidden="true"/>}</>;})()}
        </a></li>)}</ul>}
        {/* At the end of the group's people, the same dashed button as every list's add (learned:D-UI-6); its form stays in its sheet. */}
        <AddButton ref={node => {if (node) openers.current.set(group.id, node); else openers.current.delete(group.id);}} sheet label={`Add someone to ${group.name}`} onClick={() => {setAdding(group.id); setName(''); setFrom('');}}/>
      </section>;
    })}
    {/* Made, its page opens, for its Home and settings. */}
    <AddRow sheet label="New group" submit="Create group" ready={!!groupName.trim()} onClose={() => {setGroupName(''); setGroupFrom('');}} onAdd={() => {
      const text = groupName.trim(), id = newGroupId(hub), source = hub.groups.find(item => item.id === groupFrom);
      update(next => {next.groups.push({id, name: text, rows: null, home: source ? structuredClone(groupChanges(hub, source)) : [], settings: source ? structuredClone(source.settings) : {}});});
      toast(`${text} added`); go(`/group/${id}`);
    }}>
      <label htmlFor="group-name">Name</label><input id="group-name" value={groupName} onChange={event => setGroupName(event.target.value)} autoComplete="off" placeholder="e.g. Cousins"/>
      <label htmlFor="group-from">Start from</label><select id="group-from" value={groupFrom} onChange={event => setGroupFrom(event.target.value)}><option value="">The hub’s Home and settings</option>{hub.groups.map(item => <option key={item.id} value={item.id}>A copy of {item.name}</option>)}</select>
    </AddRow>
    <CirclesAdmin page={page}/>
    {adding && <Sheet title="Add someone" onClose={() => setAdding(null)}>
      <form className="stack" onSubmit={event => {
        event.preventDefault(); const text = name.trim(); if (!text) return;
        const source = hub.people.find(item => item.id === from), person = source ? copyOf(hub, source, text, adding) : newPerson(hub, text, adding);
        update(next => {next.people.push(person);}); setAdding(null); go(`/person/${person.id}/settings`);
      }}>
        <label htmlFor="person-name">Their name</label><input id="person-name" value={name} onChange={event => setName(event.target.value)} autoFocus autoComplete="off" placeholder="e.g. Sam"/>
        {!!hub.people.length && <><label htmlFor="person-from">Start from</label><select id="person-from" value={from} onChange={event => setFrom(event.target.value)}><option value="">The group’s Home and playback</option>{inGroups(hub.groups, hub.people, item => <option key={item.id} value={item.id}>A copy of {item.name}’s setup</option>, (group, options) => <optgroup key={group.id} label={group.name}>{options}</optgroup>)}</select></>}
        <p className="muted small">{from ? 'Copies their Home, playback and permissions. Their accounts, devices and history stay theirs.' : 'You’ll get a link to send them.'}</p>
        <button className="primary" disabled={!name.trim()}>Add and get link</button>
      </form>
    </Sheet>}
    {ordering && <Sheet title="Reorder groups" onClose={() => setOrdering(false)}>
      <p className="muted small">Drag a group to where it should be.</p>
      <GroupOrder groups={hub.groups} onChange={(from, to) => update(next => {next.groups = moved(next.groups, from, to);})}/>
    </Sheet>}
  </>;
}

/* ---------- a person: shared by the manager's view and the person's own page ---------- */
/* Where a device was last seen from, said after when it was last used: " · last seen in Lagos, NG · SpaceX Services, Inc." */
const seenAt = (device: Device) => {
  const at = device.place ? [`in ${device.place}`, device.net].filter(Boolean).join(' · ') : device.net ? `on ${device.net}` : '';
  return at ? ` · ${device.seen === 'Now' ? '' : 'last seen '}${at}` : '';
};
/* AIOStreams' own web player: what the site links to unless it names another (WEB_PLAYER, worker/util.ts). */
const AIOSTREAMS_PLAYER = 'https://web.aiostreams.org';
/* The docs, on the public site, by their lasting /go/ addresses (site/docs-map.mjs, GO), so a hub of any age keeps landing on the page that
   holds it now: a member's own two, on their You and Connect, and the manager's Help on their account page. Each opens in a new tab.
   Written out whole, so tests/docs.mjs can hold that each key has a page. */
const Doc = ({href, children}: {href: string; children: ReactNode}) => <a className="link" href={href} target="_blank" rel="noreferrer">{children}</a>;
const Guides = () => <p className="muted small guides"><Doc href="https://aiohub.pages.dev/go/first-day">What to expect</Doc> · <Doc href="https://aiohub.pages.dev/go/apps">Set up your app</Doc></p>;
/* Each platform's apps, best first, as four rows so the card is two by two: Apple's screens as one, as the same apps cover them (owner, 1 Jan
   2027). The AIOStreams app and Nuvio on Apple devices, and both on Samsung and LG TVs, are installed outside the stores: each links to
   its own guide, which says how, and on Apple devices they come after the apps from the App Store ("link it but downweight"). */
const APP_PICKS: [string, [string, string][]][] = [
  ['Apple TV · iPhone · iPad · Mac', [['Odin', 'https://odinapp.dev/'], ['Strand', 'https://watchstrand.app/'], ['AIOStreams', 'https://aiostreams.org/apps/'], ['Nuvio', 'https://nuvio.tv/']]],
  ['Android TV · Android', [['AIOStreams', 'https://aiostreams.org/apps/android/'], ['Nuvio', 'https://nuvio.tv/'], ['Strand', 'https://watchstrand.app/']]],
  ['Samsung · LG TV', [['AIOStreams', 'https://aiostreams.org/apps/smart-tv/'], ['Nuvio', 'https://github.com/NuvioMedia/NuvioTVSmart#readme']]],
];
function AppGuide({hub, toast}: {hub: Hub; toast: Toast}) {
  const copy = () => copyText(`${location.origin}/h/${hub.code}`, toast, 'Server address copied');
  return <div className="card settings app-guide">
    {APP_PICKS.map(([platform, apps]) => <div className="app-platform" key={platform}>
      <div><h3>{platform}</h3><p>{apps.map(([name, href], n) => <span key={name}>{n > 0 && ' · '}<a className="link" href={href} target="_blank" rel="noreferrer">{name}</a></span>)}</p></div>
    </div>)}
    {hub.webPlayer && <div className="app-platform"><div><h3>Browser</h3><p>No app needed. Copies the server address when you open it.</p></div><a className="ghost small button" href={hub.webPlayer} target="_blank" rel="noreferrer" onClick={copy}>Watch in a browser</a></div>}
  </div>;
}
/* A wait on a profile PIN (worker/front.ts, pinOpens; learned:D-PE-9), as Connect says what is left of it (src/data.ts, waitSaid). */
const waitLeft = (until: number) => waitSaid(until - Date.now() / 1000);
/* Connect is three sections, each headed as a Hub tab's sections are (section-head, h2 and a lead line), so a section's heading sits clearly
   above its cards: getting into the apps (what a newcomer needs first, the apps guide among it); their profile circles, each card with its
   TVs (one circle, one place), then the PIN (asked only inside a circle, so with no circle it is one quiet line); and last their own
   login's sign-ins, the one list that grows (owner, 27 Dec). Taking someone off a circle TV is Switch profile here, as
   on the circle's card and the TV itself (learned:D-UI-3). */
function Connect({page, person, mine}: {page: PageProps; person: Person; mine: boolean}) {
  const {hub, toast, live} = page;
  const [ask, setAsk] = useState<{title: string; body: string; action: string; yes: () => void} | null>(null);
  const [creds, refresh] = useCreds(page, person), at = `/api/people/${person.id}`;
  const [busy, setBusy] = useState(false), [pinAsked, setPinAsked] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null), [making, setMaking] = useState(false), [joiningCode, setJoiningCode] = useState(false), [joinCode, setJoinCode] = useState(''), [joining, setJoining] = useState(false);
  const circles = (hub.circles ?? []).filter(item => mine || item.members.some(member => member.id === person.id));
  const joinWithCode = (event: FormEvent) => {event.preventDefault(); const value = joinCode.trim(); if (!value || joining) return; setJoining(true); void live.call<{circle: {name: string}}>('POST', '/api/circles/code', {code: value}).then(async got => {setJoinCode(''); setJoiningCode(false); await live.reload(); toast(`Joined ${got.circle.name}`);}, fail(toast)).finally(() => setJoining(false));};
  const open = circles.find(item => item.id === openId);
  const act = (work: Promise<unknown>, note: string) => {setBusy(true); void work.then(async () => {await live.reload(); refresh(); toast(note);}, fail(toast)).finally(() => setBusy(false));};
  const copy = (text: string) => copyText(text, toast);
  const rotate = () => {setBusy(true); void live.call('POST', `${at}/rotate`, {}).then(async () => {await live.reload(); refresh(); toast(person.devices.length ? 'New app password made. Every app is signed out.' : 'New app password made.');}, fail(toast)).finally(() => setBusy(false));};
  const who = mine ? 'you' : person.name, whose = mine ? 'your' : `${person.name}’s`, Whose = mine ? 'Your' : `${person.name}’s`;
  // Their own sign-ins, apart from the TVs signed in with a circle's login (learned:D-PE-10): those are on each circle's card, whether or not
  // the TV is on them now, so they can see everywhere their profile can be opened. Those used this week show; the rest fold under one row
  // (owner, 27 Dec: a long list of sign-ins pushed their circles far down the page).
  // By when each was last used in seconds (Device.used), never the words the page shows for it.
  // Whoever runs the hub, on someone's page: Add to a circle, from the hub's circles they're not in, as the circle's own sheet adds
  // (worker/api.ts, circle members: the name check there, learned:D-PE-17, refuses with its own words).
  const others = mine ? [] : (hub.circles ?? []).filter(item => !item.members.some(member => member.id === person.id));
  const [adding, setAdding] = useState(false), [addPicked, setAddPicked] = useState<string[]>([]);
  const addTo = () => {
    const chosen = others.filter(item => addPicked.includes(item.id)); if (busy || !chosen.length) return;
    setBusy(true);
    void (async () => {
      const done: string[] = [];
      try {for (const item of chosen) {await live.call('POST', `/api/circles/${encodeURIComponent(item.id)}/members`, {person: person.id}); done.push(item.name);}}
      catch (error) {toast((error as Error).message, true);}
      // (Those added leave the list, being theirs now; one refused stays picked, to try again once the name is sorted.)
      await live.reload(); refresh();
      if (done.length) toast(`${person.name} added to ${done.length === 1 ? done[0] : `${done.length} circles`}`);
      if (done.length === chosen.length) {setAdding(false); setAddPicked([]);}
    })().finally(() => setBusy(false));
  };
  const own = person.devices.filter(device => !device.circle).sort((a, b) => b.used - a.used), [olderOpen, setOlderOpen] = useState(false);
  const weekAgo = Date.now() / 1000 - 7 * 86400, recent = own.filter(device => device.used > weekAgo), folded = recent.length ? own.length - recent.length : 0, shown = olderOpen || !folded ? own : recent;
  // The PIN is asked only when someone is picked inside a circle: in none, it is one quiet line until they open it.
  const [pinOpen, setPinOpen] = useState(false), pinCard = circles.length > 0 || pinOpen;
  const openPin = () => {setPinOpen(true); setPinAsked(n => n + 1);};
  // Taking themselves off a circle TV on them: Switch profile, the one name for it (learned:D-UI-3). It is their own sign-out of that TV
  // (worker/api.ts, signedOut), so it is theirs, or whoever runs the hub's, whether or not they manage the circle (learned:D-PE-11).
  const switchProfile = (tv: CircleTv) => setAsk({title: `Switch profile on ${tv.name}?`, body: mine ? 'It goes to choosing who’s watching.' : `${person.name} is on it now. It goes to choosing who’s watching.`, action: 'Switch profile', yes: () => act(live.call('DELETE', `${at}/devices/${tv.id}`), `${tv.name} is choosing who’s watching`)});
  // A circle's TVs on its card, each as it stands for them: on them now, with Switch profile (it goes to the circle's profile picker, still
  // signed in to the circle: worker/api.ts, signedOut, learned:D-PE-11); last on them, with a quiet way to their PIN on their own page if
  // that wasn't them (owner, 25 Dec: learned:D-PE-10); or not yet.
  // Set apart from the circles around it (owner, 27 Dec): a small caption, then compact rows on a quieter inset, each with its kind's icon,
  // its name and how it stands on one line.
  const circleTvs = (tvs: CircleTv[]) => <div className="card-tvs"><p className="card-tvs-cap">Devices signed in with its login</p><ul>{tvs.map(tv => {const on = tv.on === person.id, last = tv.last?.[person.id]; return <li key={tv.id}>
    {/* (The icon sits with the text, on its first line; the pair and the button are centred on each other. With the icon a sibling of the
        button instead, a row with Switch profile, taller, centred its text and left the icon above it.) */}
    <div className="tv-main"><DeviceIcon app={tv.app} name={tv.name}/>
    <div className="tv-line"><span className="tv-name">{tv.name}</span><small>{tv.app} · {on ? `On ${who} now` : last ? `Last on ${who} ${agoSaid(last)}` : `Not on ${who} yet`}</small>
      {mine && !on && !!last && <button type="button" className="link small wasnt-you" onClick={openPin}>{person.pin ? 'Wasn’t you? Change your PIN' : 'Wasn’t you? Set a PIN'}</button>}</div></div>
    {on && <button type="button" className="ghost small" disabled={busy} aria-label={`Switch profile on ${tv.name}`} onClick={() => switchProfile(tv)}>Switch profile</button>}</li>;})}</ul></div>;
  return <div className="connect-page">
    {!person.ready && <div className="notice"><span>{mine ? 'Your' : `${person.name}’s`} apps can’t sign in yet. {mine && !hub.manager ? 'It’s still being set up. If this lasts, let the manager know.' : 'It is being set up on the hub’s servers; if this stays, check that Hub, Sources has something that can play.'}</span></div>}
    <section className="connect-apps">
      <div className="section-head"><div><h2>Getting into the apps</h2><p className="muted">{`${mine ? 'Your' : `${person.name}’s`} login for any app, Quick Connect for a TV, and which app to get for each screen.`}</p></div></div>
      <h3 className="sub first">{Whose} app login</h3>
      <dl className="card creds">
        <div><dt>Server</dt><dd><Address url={`${location.origin}/h/${hub.code}`}/><button type="button" className="ghost small" onClick={() => copy(`${location.origin}/h/${hub.code}`)}>Copy</button></dd></div>
        {/* Their login as the hub keeps it, never their name: what is copied here is what signs an app in (owner, 27 Dec: learned:D-PE-18). */}
        <div><dt>Username</dt><dd><code>{creds?.username ?? '…'}</code><button type="button" className="ghost small" disabled={!creds?.username} onClick={() => copy(creds?.username ?? '')}>Copy</button></dd></div>
        <div><dt>Password</dt><dd><Secret value={creds?.password ?? ''} label="Password" onCopy={() => toast('Copied')}/></dd></div>
      </dl>
      <p className="muted small connect-note">Capitals don’t matter. This password is only for apps, separate from the one {mine ? 'you use' : 'they use'} on this site. <button type="button" className="link" disabled={busy} onClick={() => setAsk({title: `Rotate ${whose} app password?`, body: `Every app signed in as ${who} is signed out, and a circle’s device on ${mine ? 'you' : 'them'} now goes back to its profile picker. The old password stops working, and the username stays the same. Sign in again with the new password.`, action: 'Rotate', yes: rotate})}>Rotate the password</button> to sign every app out.</p>
      <QuickConnect page={page} person={person}/>
      <details className="where-watch card">
        <summary><span className="where-watch-title"><span className="sub-head">Where to watch</span><span className="muted small">Apps for your platform</span></span></summary>
        <AppGuide hub={hub} toast={toast}/>
      </details>
      {mine && <Guides/>}
    </section>
    <section className="connect-circles">
      <div className="section-head"><div><h2>{mine ? 'Your circles' : `${person.name}’s circles`}</h2><p className="muted">{mine ? 'A circle shares one app login among people who watch on the same device. Each of you still picks your own profile, with your own Home.' : `A circle shares one app login among people who watch on the same device. ${person.name} still picks their own profile in each.`}</p></div></div>
      {circles.length ? <ul className="accounts circle-cards">{circles.map(item => {const until = item.pinWaits?.[person.id]; return <CircleRow key={item.id} circle={item} showManage={mine} onOpen={() => setOpenId(item.id)}
        under={until ? <p className="warn small pin-wait">{mine ? 'After wrong PINs on your profile here' : `After wrong PINs on ${person.name}’s profile here`}, its devices wait {waitLeft(until)} before the next try. <button type="button" className="link" disabled={busy} onClick={() => act(live.call('DELETE', `${at}/pin-tries/${encodeURIComponent(item.id)}`), mine ? 'Wait cleared. Your PIN opens your profile again.' : `Wait cleared. ${person.name}’s PIN opens their profile again.`)}>Clear it</button></p> : undefined}
        tvs={item.tvs?.length && item.members.some(member => member.id === person.id) ? circleTvs(item.tvs) : undefined}/>;})}</ul>
        : <p className="muted small circles-none">{mine ? 'No circle yet. Make one for people who share a device or app sign-in, or join one with a code.' : `${person.name} isn’t in any circle.`}</p>}
      <div className="circle-action-row">
        {/* Paired as the member's own are (New circle, Join with a code): on someone's page, Add to a circle (when there is one to add
            them to) and a new circle with them in it. */}
        <div className="circle-split" role="group" aria-label="Circles">
          {!mine && others.length > 0 && <button type="button" className="ghost small" aria-expanded={adding} onClick={() => {setAdding(!adding); setAddPicked([]);}}>Add to a circle</button>}
          <button type="button" className="ghost small" onClick={() => setMaking(true)}>{mine ? '+ New circle' : `+ New circle with ${person.name}`}</button>
          {mine && <button type="button" className="ghost small" aria-expanded={joiningCode} onClick={() => setJoiningCode(!joiningCode)}>Join with a code</button>}
        </div>
        {!mine && adding && others.length > 0 && <div className="card circle-pick circle-add">
          <Picker label={`Circles to add ${person.name} to`} none="Pick circles" search="Search circles" opened onClear={() => setAddPicked([])}
            actions={<button type="button" className="primary" disabled={busy || !addPicked.length} onClick={addTo}>{`Add ${person.name}`}</button>}
            chips={others.filter(item => addPicked.includes(item.id)).map(item => ({key: item.id, name: item.name, remove: () => setAddPicked(addPicked.filter(id => id !== item.id))}))}>{match => {
              const shown = others.filter(item => match(item.name));
              return shown.length ? <ul>{shown.map(item => {const count = `${item.members.length} ${item.members.length === 1 ? 'person' : 'people'}`; return <li key={item.id}><label>
                <input type="checkbox" aria-label={`${item.name}, ${count}`} checked={addPicked.includes(item.id)} onChange={() => setAddPicked(addPicked.includes(item.id) ? addPicked.filter(id => id !== item.id) : [...addPicked, item.id])}/><span className="show-name">{item.name}</span><small>{count}</small></label></li>;})}</ul> : null;
            }}</Picker>
        </div>}
        {mine && joiningCode && <form className="circle-join-inline" onSubmit={joinWithCode}>
          <label htmlFor="circle-join-code">Join with a code</label>
          <input id="circle-join-code" aria-label="Circle join code" inputMode="numeric" placeholder="6-digit code" maxLength={6} autoComplete="off" autoFocus value={joinCode} onChange={event => setJoinCode(event.target.value.replace(/\D/g, ''))}/>
          <button type="submit" className="ghost small" disabled={joining || joinCode.length !== 6}>Join</button>
        </form>}
      </div>
      {pinCard ? <div className="card settings circles-pin"><ProfilePin page={page} person={person} mine={mine} asked={pinAsked}/></div>
        : <p className="muted small pin-line">{person.pin ? `${Whose} profile PIN is set. It’s asked only on a circle’s devices.` : `A profile PIN keeps ${mine ? 'your' : 'their'} profile closed on shared devices.`} <button type="button" className="link" onClick={openPin}>{person.pin ? 'Change it' : 'Set a PIN'}</button></p>}
    </section>
    {/* Last, as the one list that grows: their own login's apps, those used this week first and the rest folded under one row. */}
    <section className="connect-signed">
      <div className="section-head"><div><h2>{mine ? 'Your sign-ins' : `${person.name}’s sign-ins`}</h2><p className="muted">{`Every app signed in with ${mine ? 'your' : 'their'} own login, the most recently used first.`}</p></div></div>
      {own.length ? <ul className="feed own-devices">{shown.map(device => <li key={device.id}><DeviceIcon app={device.app} name={device.name}/><div className="quiet-name"><NameField label={`Name of ${device.name}`} value={device.name} onSave={value => act(live.call('PUT', `${at}/devices/${device.id}`, {name: value}), 'Renamed')}/><small>{device.app} · {device.seen === 'Now' ? 'active now' : `last used ${device.seen.toLowerCase()}`}{seenAt(device)}</small>{KEEPS_ROWS.some(app => device.app.toLowerCase().includes(app.toLowerCase())) && <small className="keeps-rows">This app only shows new rows after its libraries are refreshed.{hub.setupPage?.startsWith('https://') && <> <a className="link" href={hub.setupPage} target="_blank" rel="noopener noreferrer">Set up automatic refresh</a></>}</small>}</div><button type="button" className="ghost small" disabled={busy} onClick={() => setAsk({title: `Sign out ${device.name}?`, body: `The app on ${device.name} has to sign in again before it plays anything. Nothing else changes.`, action: 'Sign out', yes: () => act(live.call('DELETE', `${at}/devices/${device.id}`), `${device.name} signed out`)})}>Sign out</button></li>)}
        {folded > 0 && <li className="fold-row"><button type="button" className="link" aria-expanded={olderOpen} onClick={() => setOlderOpen(!olderOpen)}>{olderOpen ? `Hide the ${folded} not used this week` : `${folded} more, not used this week`}</button></li>}</ul>
        : <p className="muted small none-yet">{`No app signed in with ${whose} own login yet.`}</p>}
    </section>
    {open && <CircleSheet key={open.id} page={page} circle={open} person={person} own={mine} manager={!mine} onClose={() => setOpenId(null)}/>}
    {making && <NewCircleSheet page={page} manager={!mine} initialMembers={mine ? [] : [person.id]} onClose={() => setMaking(false)} onMade={id => {setMaking(false); setOpenId(id);}}/>}
    {ask && <Confirm title={ask.title} body={ask.body} action={ask.action} onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
  </div>;
}
/* Which account is connected, on its own line under the name: a long username is cut short there, not mid-sentence. */
const Who = ({name}: {name: string}) => <p className="who" title={name || undefined}>{name ? <>Connected as <strong>{name}</strong></> : 'Connected'}</p>;
/* What the Accounts tab says, and the Worker does (trakt.ts, sync.ts, hearts.ts, native.ts):
   - Connect means the hub reads from an account, for its rows on Home. It never writes to it. What connecting gives
     is said before it is connected; after, it waits with Disconnect behind Manage.
   - Sync is what writes: three switches, each on the card of its account, under who it is connected as. Trakt sync and MDBList sync, each "what you do in your apps
     reaches" that account (watching, ticks and un-ticks, the watchlist, drops, clearing Continue Watching: front.ts for Trakt,
     their own setup for MDBList, native.ts), and the one extra, "Sync my watchlist too" (hearts.ts), the only one
     that writes into their own server.
   - What is removed is only ever in answer to what they did in an app (front.ts): an un-tick, a title taken off the watchlist, an
     un-drop, something cleared from Continue Watching.
   - Whose they are (api.ts, `theirs`): once a person has joined, their accounts and their sync are theirs alone. Their manager
     sees whether each account is connected and how each switch stands, and can change none of it: the cards have no buttons,
     and one line at the top says so. For someone who has not joined, the manager connects accounts with them and sets MDBList
     sync and the Trakt watchlist in their apps; Trakt sync waits for them.
   What each switch drives has one owner, made here once (useTraktSync, useListsSync) and read by the cards: the page's rounds of
   catching up must never run twice. */
function Accounts({page, person, mine, base}: {page: PageProps; person: Person; mine: boolean; base: string}) {
  const {hub} = page, group = hub.groups.find(item => item.id === person.groupId)!;
  // Bring your history (src/bring.tsx): its steps in place of the tab, from its card. Theirs, or their manager's before they join.
  if (bringing() && (mine || !person.joined)) return <Bring key={person.id} page={page} person={person} mine={mine} base={base}/>;
  const trakt = useTraktSync(page, person, mine), lists = useListsSync(page, person, mine || !person.joined);
  const linked = !!person.history || person.lists || !!person.listsKept || !!person.moving, sync = {page, person, mine, trakt, lists};
  return <section>
    <div className="section-head"><div><h2>Accounts</h2><p className="muted">{mine ? 'Connect your own accounts. Connecting only reads. Sync is what writes.' : person.joined ? `${person.name} manages their own accounts and sync.` : <>{person.name} can connect their own accounts, or you can do it here with them. Connecting only reads. Sync is what writes.</>}</p></div></div>
    {/* A card an account: who it is connected as, then everything that can be set about it. */}
    <ul className="accounts apart">
      <Trakt page={page} person={person} mine={mine}>{linked && <SyncRows part="trakt" {...sync}/>}</Trakt>
      <MdbList page={page} person={person} mine={mine} sync={lists}>{linked && <SyncRows part="mdblist" {...sync}/>}</MdbList>
    </ul>
    {linked && <SyncRows part="foot" {...sync}/>}
    {/* What they watched elsewhere, brought into their history here (src/bring.tsx). */}
    <BringCard page={page} person={person} mine={mine} base={base}/>
    {/* A member is not told which service streams come through (no servers or debrid in their words: owner, 11 Dec). */}
    {/* The account their streams play through, when they have one; else the sources that play for them without one (learned:D-AD-6). */}
    <p className="muted small foot">{mine && !hub.manager ? 'Streams are taken care of by the manager. Nothing to set up.' : (values => keyedFor(hub.services, values.debrid, hub.defaults.debrid)
      ? `Streams play through the shared ${hub.services.includes(values.debrid) ? values.debrid : hub.defaults.debrid} account. Nothing to set up.`
      : playingOf(hub, values).length ? 'Streams come from the hub’s sources added by link. Nothing to set up.' : 'Nothing can play here yet. Connect a debrid account or add a source under Hub, Sources.')(resolve(hub, group, person).values)}</p>
  </section>;
}
/* Trakt: one connection, the hub's own. Connecting gives the Trakt rows on Home and nothing else. Connecting is Trakt's own
   sign-in (OAuth with PKCE), done by this page with Trakt directly: Trakt turns away the
   shared addresses the hub calls from for a while at times, and a browser is not affected. The proof that finishes the sign-in
   stays in this tab; the hub only gets the finished login, to keep and renew. */
const TRAKT_AUTH = 'https://auth.trakt.tv', TRAKT_API = 'https://api.trakt.tv', SIGNING = 'trakt-signing';
interface Signing {state: string; verifier: string; person: string; hub: string; back: string}
let returned: {code: string; state: string; error: string} | null = null, lost = '';
const packed = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const signing = () => {try {return JSON.parse(sessionStorage.getItem(SIGNING) ?? 'null') as Signing | null;} catch {return null;}};
/* Back from Trakt's sign-in (the hub sends it on to #/trakt?code=…&state=…): what Trakt sent is set aside for the Trakt card and
   the address goes back to where Connect was pressed, before anything reads it. Run once, as the page loads. */
export function backFromTrakt() {
  if (!location.hash.startsWith('#/trakt?')) return;
  const got = new URLSearchParams(location.hash.slice(8)), saved = signing();
  if (saved) returned = {code: got.get('code') ?? '', state: got.get('state') ?? '', error: got.get('error') ?? ''};
  else lost = 'Trakt’s sign-in came back to a different tab or browser. Connect again from here.';
  history.replaceState(null, '', location.pathname + location.search + (saved?.back || '#/'));
}
/* Said once the hub has loaded, if Trakt's sign-in could not be finished here. */
export const lostTrakt = () => {const note = lost; lost = ''; return note;};
/* Asks Trakt again while it is busy (429, a fault on its side, no answer), as long as it says to wait, for about a minute. */
async function patiently(ask: () => Promise<Response>, waiting: () => void): Promise<Response | null> {
  for (let tries = 0; ; tries++) {
    const answer = await ask().catch(() => null);
    if (answer && answer.status !== 429 && answer.status < 500) return answer;
    if (tries === 4) return null;
    waiting();
    await new Promise(resolve => setTimeout(resolve, Math.min(30, Number(answer?.headers.get('retry-after')) || 2 ** (tries + 1)) * 1000));
  }
}
/* A time as the page says it: "10:42 PM" for today, or the date with it. */
const whenOf = (ms: number) => {const date = new Date(ms), today = new Date().toDateString() === date.toDateString(); return today ? clock(ms) : `${date.toLocaleDateString(undefined, {day: 'numeric', month: 'short'})} at ${clock(ms)}`;};
const dateOf = (ms: number) => new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short', ...(new Date(ms).getFullYear() === new Date().getFullYear() ? {} : {year: 'numeric'})});
/* What the page says while Trakt has asked the hub to wait (it says for how long; the hub asks nothing of theirs until then). */
const toldToWait = (until: number) => `Trakt asked us to wait until ${clock(until * 1000)}.`;
const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;
// Three days without a good pass (or a call waiting that long for Trakt) is when sync says it is stuck; a page-open pass runs
// when the last good one is older than AGAIN_PASS. QUEUED: how long a call may wait for Trakt before the line says Trakt is not
// answering.
const STUCK = 3 * 86400, AGAIN_PASS = 600, QUEUED = 600;
/* What an account gives, as short lines: the same before and after connecting, so the reasons stay in sight. */
const Gains = ({lines}: {lines: string[]}) => <div className="gains">{lines.map(line => <p key={line}>{line}</p>)}</div>;
/* The Trakt card: Connect gives its rows; its switches and the lists shared with the hub sit under it (SyncRows, SharedLists). The hub fills the Trakt rows on Home from the connection
   (rows.ts) and writes nothing to Trakt until a switch is on.
   Connecting is Trakt's own sign-in (OAuth with PKCE), done by this page with Trakt directly: Trakt turns away the shared
   addresses the hub calls from for a while at times, and a browser is not affected. The proof that finishes the sign-in stays in
   this tab; the hub only gets the finished login, to keep and renew. */
function Trakt({page, person, mine, children}: {page: PageProps; person: Person; mine: boolean; children?: ReactNode}) {
  const {hub, toast, live} = page, at = `/api/people/${person.id}/scrobble`, link = person.history;
  const [phase, setPhase] = useState<'' | 'going' | 'connecting' | 'busy'>(''), busy = !!phase, [dropping, setDropping] = useState(false);
  const [managing, setManaging] = useState(false);
  const their = mine ? 'your' : 'their', client = hub.traktClient ?? '';
  // The sign-in Trakt just sent back here, if it was for this person: the code is exchanged for the login, once.
  useEffect(() => {
    const back = returned, saved_ = signing();
    if (!back || saved_?.person !== person.id || saved_.hub !== hub.code) return;
    returned = null; sessionStorage.removeItem(SIGNING);
    if (back.error || !back.code) return void toast(back.error === 'access_denied' ? 'Trakt wasn’t connected.' : 'Trakt didn’t finish signing in. Connect again.');
    if (back.state !== saved_.state) return void toast('That Trakt sign-in wasn’t started here. Connect again.');
    void finish(back.code, saved_.verifier);
  }, []);
  const finish = async (code: string, verifier: string) => {
    setPhase('connecting');
    const redirect = `${location.origin}/api/trakt/callback`, waiting = () => setPhase('busy');
    // Trakt's sign-in host allows only plain headers from a page; the API host wants its own.
    const token = await patiently(() => outside(`${TRAKT_AUTH}/oauth/token`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({code, client_id: client, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier})}), waiting);
    const said = token ? await token.json().catch(() => null) as {access_token?: string; refresh_token?: string; expires_in?: number; created_at?: number; error?: string} | null : null, got = token?.ok ? said : null;
    // Trakt's own reason (its status and error name, never anything secret) goes in the message, so a failure can be told apart.
    if (!got?.access_token || !got.refresh_token) {setPhase(''); return toast(token ? `Trakt didn’t accept that sign-in (${token.status}${said?.error ? ` ${String(said.error).slice(0, 40)}` : ''}). Connect again.` : 'Trakt isn’t answering right now. Connect again in a few minutes.');}
    const me = await patiently(() => outside(`${TRAKT_API}/users/settings`, {headers: {'content-type': 'application/json', 'trakt-api-version': '2', 'trakt-api-key': client, authorization: `Bearer ${got.access_token}`}}), waiting);
    // Their username to show, and Trakt's own stable name for the account (its slug), so the hub knows the same account connected again.
    const user = (me?.ok ? await me.json().catch(() => null) as {user?: {username?: string; ids?: {slug?: string}}} | null : null)?.user, username = String(user?.username ?? ''), slug = String(user?.ids?.slug ?? '');
    setPhase('connecting');
    await live.call('POST', `${at}/link`, {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username, slug, redirect})
      .then(() => {toast(username ? `Trakt connected as ${username}` : 'Trakt connected'); live.apps(); void live.reload();}, fail(toast));
    setPhase('');
  };
  // What connecting gives. Nothing here needs sync, and only what truly needs Trakt is said:
  // - For you works without Trakt, from what was watched here (or their MDBList); with it, their whole Trakt history is read too
  //   (foryou.ts, gather).
  // - Up Next and New for you work without Trakt, from what was watched here (ahead.ts); with it they are Trakt's own (rows.ts,
  //   fill), which knows what was watched anywhere.
  // - Only their Trakt lists need Trakt. The Watchlist comes with MDBList alone too, Recommended is worked out from what was
  //   watched, and Recently Watched from MDBList or here.
  const gains = [`${mine ? 'Your' : 'Their'} daily rows also learn from what ${mine ? 'you' : 'they'} watch on Trakt.`,
    `Up Next and New for you follow ${their} Trakt, so they include what ${mine ? 'you' : 'they'} watch anywhere.`, `Adds ${their} Trakt lists to Home.`];
  // Once they have joined, their accounts are theirs alone: their manager sees who it is connected as, and no buttons.
  const on = !!link && !link.again, shown = !mine && person.joined;
  // Saved once the hub answers; the apps catch up in the background.
  const work = (call: Promise<unknown>, note: string) => {setPhase('going'); void call.then(() => {toast(note); live.apps(); return live.reload();}, fail(toast)).finally(() => setPhase(''));};
  const connect = async () => {
    setPhase('going');
    const verifier = packed(crypto.getRandomValues(new Uint8Array(48))), state = packed(crypto.getRandomValues(new Uint8Array(16)));
    const challenge = packed(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    sessionStorage.setItem(SIGNING, JSON.stringify({state, verifier, person: person.id, hub: hub.code, back: location.hash} satisfies Signing));
    // Connecting for someone else, this browser may be signed in to Trakt as someone else: Trakt then asks who is signing in.
    const ask = new URLSearchParams({response_type: 'code', client_id: client, redirect_uri: `${location.origin}/api/trakt/callback`, state, code_challenge: challenge, code_challenge_method: 'S256', ...(mine ? {} : {prompt: 'login'})});
    leave(`${TRAKT_AUTH}/oauth/authorize?${ask}`);
  };
  if (shown) return <li className="stacked"><div className="account-row"><div><h3>Trakt <span className="free">Free</span></h3>{on ? <Who name={link!.username}/> : <p className="who">Not connected</p>}</div></div>
    {link?.again && <p className="small status-line" role="status"><span className="dot off" aria-hidden="true"/><span>Trakt needs {person.name} to sign in again.</span></p>}{children}</li>;
  return <li className="stacked"><div className="account-row"><div><h3>Trakt <span className="free">Free</span></h3>{on && <Who name={link!.username}/>}</div>
    {!hub.scrobble || !client ? <span className="pill">Not on this site</span>
      : on ? <button type="button" className="ghost small" aria-expanded={managing} aria-label={managing ? 'Done with Trakt' : 'Manage Trakt'} onClick={() => setManaging(!managing)}>{managing ? 'Done' : 'Manage'}</button>
      : <button type="button" className="primary small" disabled={busy} onClick={() => void connect()}>Connect</button>}</div>
    {(!on || managing) && <Gains lines={gains}/>}
    {on && managing && <button type="button" className="ghost small alone" disabled={busy} onClick={() => setDropping(true)}>Disconnect</button>}
    {phase === 'connecting' || phase === 'busy' ? <p className="muted small" role="status">{phase === 'busy' ? 'Trakt asked us to wait a moment. Still connecting…' : 'Connecting to Trakt…'}</p>
      : link?.again ? <p className="small status-line" role="status"><span className="dot off" aria-hidden="true"/><span>{mine ? 'Trakt needs you to sign in again.' : `Trakt needs ${person.name} to sign in again.`}</span></p>
      : !on && !mine && hub.scrobble && client ? <p className="muted small">Trakt asks who’s signing in, so {person.name} can use their own Trakt account.</p> : null}
    {children}
    {on && mine && hub.scrobble && <SeeNow page={page} person={person}/>}
    {on && mine && hub.scrobble && <SharedLists page={page} person={person}/>}
    {dropping && <Confirm title="Disconnect Trakt?" body={`${mine ? 'Your' : 'Their'} Trakt rows leave ${mine ? 'your' : 'their'} apps and sync stops. Anything still waiting to be sent to Trakt is dropped. Nothing on Trakt itself changes, and connecting again brings the rows back.`} action="Disconnect" onYes={() => {setDropping(false); work(live.call('DELETE', at), 'Trakt disconnected');}} onClose={() => setDropping(false)}/>}
  </li>;
}
/* The see-now list (worker/seenow.ts, learned:D-RW-3), on the Trakt card of their own Accounts page only: which of their own Trakt
   lists leads their Watchlist row, with Change, or Off and Choose. The sheet lists their own Trakt lists (never ones they liked) as
   it opens, a Use on each, Make one called See now (a private list on their Trakt) unless they have one so named, and a way to stop.
   Trakt's list limit says so plainly (the hub's message). What starting a title does depends on their Trakt sync, so it says that. */
function SeeNow({page, person}: {page: PageProps; person: Person}) {
  const {toast, live} = page, chosen = person.seeNow ?? null, synced = !!person.matching?.on;
  const [open, setOpen] = useState(false), [lists, setLists] = useState<Found[] | null>(null), [late, setLate] = useState<number | null>(null), [busy, setBusy] = useState('');
  const show = () => {setOpen(true); void live.call<{lists: Found[]; partial?: boolean; until?: number}>('GET', `/api/people/${person.id}/lists`).then(got => {setLate(got.partial ? got.until ?? 0 : null); setLists(got.lists.filter(item => item.id.startsWith('trakt-mine.')));}, error => {setOpen(false); toast((error as Error).message, true);});};
  const set = (body: Record<string, unknown>, what: string) => {
    setBusy(what);
    void live.call<{seeNow?: {name: string}}>('POST', `/api/people/${person.id}/seenow`, body).then(got => {toast(got.seeNow ? `“${got.seeNow.name}” is your see-now list` : 'You have no see-now list now'); setOpen(false); live.apps(); return live.reload();}, fail(toast)).finally(() => setBusy(''));
  };
  const titles = (n: number) => `${n} ${n === 1 ? 'title' : 'titles'}`, named = !!lists?.some(item => item.title.trim().toLowerCase() === 'see now');
  const leaves = synced ? 'Once you start one, it leaves the list.' : 'With Trakt sync on, a title leaves the list once you start it.';
  return <div className="see-now">
    <div className="share-line">{chosen ? <span>Your see-now list: <strong>{chosen.name}</strong> · {titles(chosen.count)}</span> : <span><strong>See now list</strong> <span className="muted">· Off</span></span>}
      <button type="button" className="ghost small" aria-label={chosen ? 'Change your see-now list' : 'Choose a see-now list'} onClick={show}>{chosen ? 'Change' : 'Choose'}</button></div>
    <span className="muted small">{chosen ? `Its titles come first in your Watchlist row. ${leaves}` : 'Pick one of your Trakt lists to come first in your Watchlist row.'}</span>
    {open && <Sheet title="See now list" onClose={() => setOpen(false)}>
      <p className="muted sheet-lead">Its titles come first in your Watchlist row, in the list’s own order, then the rest of your watchlist. Once you start one, the hub takes it off the list on Trakt, and Continue Watching or Next Up carries it from there.{synced ? '' : ' That needs Trakt sync on: with it off, titles stay on the list until you take them off.'}</p>
      {!lists ? <div aria-busy="true"><p className="muted small" role="status">Reading your lists from Trakt…</p><div className="card settings loading-lines" aria-hidden="true">{[0, 1, 2].map(n => <span key={n}/>)}</div></div>
        : <>{lists.length ? <div className="card settings">{lists.map(item => {const using = chosen?.list === item.id; return <Setting key={item.id} title={item.title} hint={using ? 'Your see-now list' : item.kind.replace(/^List · /, '')}>
            <button type="button" className="ghost small" disabled={!!busy || using} aria-label={using ? `${item.title} is your see-now list` : `Use ${item.title} as your see-now list`} onClick={() => set({list: item.id}, item.id)}>{using ? 'In use' : 'Use'}</button></Setting>;})}</div>
          : <p className="muted small">{late === null ? 'No lists on your Trakt yet.' : late ? `${toldToWait(late)} Your lists show then.` : 'Trakt isn’t answering just now. Open this again in a few minutes.'}</p>}
          {!named && <div className="card settings"><Setting title="A new list" hint="A private list on your Trakt, for what you want to see next."><button type="button" className="primary small" disabled={!!busy} onClick={() => set({make: true}, 'make')}>Make one called See now</button></Setting></div>}
          {chosen && <button type="button" className="ghost small alone" disabled={!!busy} onClick={() => set({off: true}, 'off')}>Stop using a see-now list</button>}</>}
    </Sheet>}
  </div>;
}
/* Lists shared with the hub (worker/shared.ts), on the Trakt card of their own Accounts page only: how many, and Change, which
   opens their own Trakt lists and the ones they liked there, a switch for each. Everyone else in the hub gets one row of them,
   "Shared by" and their name, to add to their Home; they see each list's name and titles and nothing else of theirs. Their lists
   are read when the sheet opens, so nothing here waits on a row being on their Home. */
function SharedLists({page, person}: {page: PageProps; person: Person}) {
  const {hub, toast, live} = page, [open, setOpen] = useState(false), [lists, setLists] = useState<Found[] | null>(null), [late, setLate] = useState<number | null>(null), [busy, setBusy] = useState('');
  const shared = new Set((hub.shared ?? []).find(item => item.by === person.id)?.lists.flatMap(list => list.list ? [list.list] : []) ?? []);
  // (Opened again, what was read last shows while it is read afresh.)
  const show = () => {setOpen(true); void live.call<{lists: Found[]; partial?: boolean; until?: number}>('GET', `/api/people/${person.id}/lists`).then(got => {setLate(got.partial ? got.until ?? 0 : null); setLists(got.lists.filter(item => /^trakt-(mine|liked)\./.test(item.id)));}, error => {setOpen(false); toast((error as Error).message, true);});};
  const flip = (item: Found, on: boolean) => {
    setBusy(item.id);
    void live.call('POST', `/api/people/${person.id}/share`, {list: item.id, on}).then(() => {toast(on ? `Shared “${item.title}” with the hub` : `Stopped sharing “${item.title}”`); return live.reload();}, fail(toast)).finally(() => setBusy(''));
  };
  const group = (title: string, items: Found[]) => !!items.length && <><h3 className="sheet-sub">{title}</h3><div className="card settings">{items.map(item => <Setting key={item.id} title={item.title} hint={shared.has(item.id) ? 'Shared with the hub' : item.kind.replace(/^List · /, '')}>
    <Switch checked={shared.has(item.id)} disabled={busy === item.id} label={`Share ${item.title} with the hub`} onChange={on => flip(item, on)}/></Setting>)}</div></>;
  const count = shared.size ? `${shared.size} ${shared.size === 1 ? 'list' : 'lists'}` : 'None';
  return <div className="shared-lists"><button type="button" className="share-open" aria-label={`Shared with the hub: ${count}`} onClick={show}>
      <span className="share-line"><strong>Shared with the hub</strong><span className="muted">{count} <span aria-hidden="true">›</span></span></span>
      <span className="muted small">Lists of yours everyone here can add to their Home.</span></button>
    {open && <Sheet title="Shared with the hub" onClose={() => setOpen(false)}>
      <p className="muted sheet-lead">Everyone here can add the lists you share to their Home, as one row named for you. They see each list’s name and titles, and nothing else of yours.</p>
      {!lists ? <div aria-busy="true"><p className="muted small" role="status">Reading your lists from Trakt…</p><div className="card settings loading-lines" aria-hidden="true">{[0, 1, 2, 3].map(n => <span key={n}/>)}</div></div> : !lists.length ? <p className="muted small">{late === null ? 'No lists on your Trakt yet.' : late ? `${toldToWait(late)} Your lists show then.` : 'Trakt isn’t answering just now. Open this again in a few minutes.'}</p>
        : <>{group('My lists', lists.filter(item => item.id.startsWith('trakt-mine.')))}{group('Lists I liked', lists.filter(item => item.id.startsWith('trakt-liked.')))}</>}
    </Sheet>}
  </div>;
}
/* Trakt sync as the page drives it (sync.ts), strictly off until the person turns it on, on their own page: on, what is watched
   here goes to Trakt as it plays and what is watched in other Trakt apps comes back (plays and paused spots, nothing removed);
   off, nothing moves either way. A manager is never offered any of it. One owner (Accounts), so a round of catching up never
   runs twice.
   - `turn`: the switch, and the answer to the one question asked right after their own sign-in. `early`: with sync on, also
     send what they watched here before it was turned on (the one bulk write Trakt cannot undo in one go).
   - `earlier`: what their history has that Trakt lacks and that goes only once they say yes, for the one-off line under the
     switch (worker/level.ts, offered: their MDBList's history too while MDBList sync is on). Asked for only with sync on, once
     their history has been brought in, while they have neither agreed to send them nor said "Not now" (`later`, kept by the hub
     for that set). Each comes with its key: Add them sends the ones still ticked, and the hub leaves out for good any unticked
     (`leave`, worker/drift.ts skip), so those are never sent or offered again.
   - `catching`: a round of catching up under way from this page: how many went to Trakt of about how many. */
type Early = {n: number; plays: {key: string; title: string; detail: string; at: number}[]};
function useTraktSync(page: PageProps, person: Person, mine: boolean) {
  const {hub, toast, live} = page, link = person.history, matching = person.matching ?? null, on = !!link && !link.again, whose = `${hub.code}/${person.id}`;
  const [catching, setCatching] = useState<{sent: number; total: number} | null>(null), running = useRef(false), planned = useRef(0), [busy, setBusy] = useState(false);
  // Kept with whose they are: another person's page never shows the last person's.
  const [early, setEarly] = useState<{who: string; found: Early} | null>(null);
  // Not while their history is being brought in: that is what counts it, so it is asked for again once that is done.
  const offered = mine && on && !!matching?.on && !matching.earlier && !matching.passed && !person.level;
  useEffect(() => {
    if (!offered) return;
    let gone = false;
    void live.call<{earlier: number; plays: Early['plays']}>('GET', `/api/people/${person.id}/matching`).then(got => {if (!gone) setEarly({who: whose, found: {n: got.earlier, plays: got.plays ?? []}});}, () => {});
    return () => {gone = true;};
  }, [whose, offered]);
  // Passes of catching up, from this page and only with sync on, until there is no more: what was watched here that Trakt lacks,
  // and what Trakt has that is missing here. `loud`: said when it fails (a press of Try again); otherwise the cron tries again by itself.
  const catchUp = async (loud: boolean, total = 0) => {
    if (running.current) return;
    running.current = true;
    let sent = 0; setCatching({sent, total});
    try {
      for (let pass = 0; pass < 30; pass++) {
        const got = await live.call<{trakt: number; home: number; left: number; more: boolean}>('POST', `/api/people/${person.id}/matching/pass`, {});
        sent += got.trakt; setCatching({sent, total: Math.max(total, sent + got.left)});
        if (!got.more) break;
      }
      if (loud) toast(sent ? `Added ${things(sent)} to Trakt` : 'Nothing needed adding');
    } catch (error) {const until = (error as {until?: number}).until ?? 0; if (loud) toast(until ? toldToWait(until) : (error as Error).message, true);} finally {running.current = false; setCatching(null); await live.reload();}
  };
  // On their own page, with sync on: one round of catching up when the page opens or it is turned on, unless one just ran or Trakt
  // has asked the hub to wait.
  useEffect(() => {if (mine && on && matching?.on && Date.now() / 1000 - matching.good > AGAIN_PASS && !((matching.until ?? 0) > Date.now() / 1000)) {const total = planned.current; planned.current = 0; void catchUp(false, total);}}, [person.id, matching?.on]);
  const found = offered && early?.who === whose && early.found.n ? early.found : null;
  const turn = async (yes: boolean, add = false, leave: string[] = []) => {
    if (busy) return;
    const was = !!matching?.on, agreed = yes && add ? Math.max(0, (found?.n ?? 0) - leave.length) : 0;
    setBusy(true);
    // Once agreed to, earlier plays stay agreed to while sync stays on.
    try {await live.call('POST', `/api/people/${person.id}/matching`, {on: yes, earlier: yes && (add || (was && !!matching?.earlier)), ...(add && leave.length ? {leave} : {})});} catch (error) {setBusy(false); return toast((error as Error).message, true);}
    setBusy(false);
    // Not now, at the question after connecting; or turned off, which stops both directions at once.
    if (!yes) {toast(was ? 'Trakt sync is off. Nothing is sent to Trakt and nothing comes back.' : 'Trakt sync is off. You can turn it on here any time.'); return void live.reload();}
    // Caught up by the page-open round above, which starts as it turns on.
    planned.current = agreed; toast(was ? `Adding ${things(agreed)} to Trakt` : 'Trakt sync is on'); await live.reload();
    // Already on (earlier plays agreed to): that round does not start again by itself.
    if (was) {const total = planned.current; planned.current = 0; await catchUp(false, total);}
  };
  const later = () => {setBusy(true); void live.call('POST', `/api/people/${person.id}/matching/later`, {}).then(() => live.reload(), fail(toast)).finally(() => setBusy(false));};
  // Every play listed unticked: all of them left off Trakt for good (worker/api.ts, 'matching/leave'), nothing sent.
  const leaveAll = () => {setBusy(true); void live.call<{left: number}>('POST', `/api/people/${person.id}/matching/leave`, {}).then(got => {toast(`${things(got.left)} left off Trakt`); return live.reload();}, fail(toast)).finally(() => setBusy(false));};
  return {catching, catchUp, turn, later, leaveAll, earlier: found, busy};
}
/* MDBList sync as the page drives it. Underneath, MDBList becomes where their progress is kept and AIOMetadata tracks it there
   itself (worker/native.ts): turning it on copies what was watched here that MDBList lacks, then switches; turning it off copies
   back what only MDBList has, then switches back (places.ts), so nothing is lost either way. Where progress is kept is never
   said on the page. The page drives the copying, a pass at a time, and picks it up again if it was left part way; while it
   runs, in either direction, the line reads "Catching up. You can keep watching." The manager's switch, and Disconnect while
   sync is on (the MDBList card), go the same way, and only while the person has not joined (`sets`: the switch is theirs, or their
   manager's until they join; the hub refuses anyone else). One owner (Accounts): the copying must never run twice. */
function useListsSync(page: PageProps, person: Person, sets: boolean) {
  const {toast, live} = page, at = `/api/people/${person.id}/mdblist`, moving = person.moving ?? null;
  // A switch under way: which way, how many copied of about how many. Then why it stopped, if it did.
  const [copying, setCopying] = useState<{to: 'mdblist' | 'here'; done: number; total: number} | null>(null), [stopped, setStopped] = useState(''), [busy, setBusy] = useState(false);
  const target = moving === 'mdblist' ? true : moving === 'here' ? false : person.lists;
  const done = async (note: string) => {toast(note); live.apps(); await live.reload();};
  // Copies what the other side lacks, a pass at a time, and switches once it is all across. True when it switched.
  const move = async (to: 'mdblist' | 'here') => {
    setCopying({to, done: 0, total: 0}); setStopped('');
    try {
      if (to === 'mdblist' && moving !== 'mdblist') {await live.call('POST', at, {reuse: true, moving: true}); await live.reload();}
      // Back here: their setup stops passing plays on to MDBList first, so what is ticked here echoes nowhere.
      if (to === 'here') {if (moving !== 'here') {await live.call('POST', `/api/people/${person.id}/moving`, {to: 'here'}); await live.reload();} await live.sync();}
      let added = 0, switched = false;
      for (let pass = 0; pass < 30 && !switched; pass++) {
        const got = await live.call<{added: number; left: number; more: boolean; switched: boolean}>('POST', `/api/people/${person.id}/compare/${to === 'mdblist' ? 'here-mdblist' : 'mdblist-here'}`, {switch: true});
        added += got.added; switched = got.switched; setCopying({to, done: added, total: added + (got.left ?? 0)});
        if (!got.more && !switched) break;
      }
      if (switched) {await live.sync(); await done(to === 'mdblist' ? 'MDBList sync is on' : 'MDBList sync is off. Nothing was lost.');}
      return switched;
    } catch (error) {setStopped((error as Error).message); await live.reload(); return false;} finally {setCopying(null);}
  };
  // Left part way (the page was closed): picked up again when it opens.
  useEffect(() => {if (sets && moving && !copying) void move(moving === 'here' ? 'here' : 'mdblist');}, [person.id]);
  // The switch: on copies then switches; off while copying over undoes it at once (nothing switched yet).
  const flip = (on: boolean) => {
    if (copying || busy || !sets) return;
    if (on && moving === 'here') {setBusy(true); void live.call('POST', `/api/people/${person.id}/moving`, {to: null}).then(() => {setStopped(''); return done('MDBList sync stays on');}, fail(toast)).finally(() => setBusy(false)); return;}
    if (!on && moving === 'mdblist') {setBusy(true); void live.call('DELETE', at).then(() => {setStopped(''); return done('MDBList sync stays off');}, fail(toast)).finally(() => setBusy(false)); return;}
    void move(on ? 'mdblist' : 'here');
  };
  return {copying, stopped, setStopped, busy, setBusy, target, done, move, flip};
}
/* Under the line that says how many changes are waiting for Trakt: a thin bar from when the oldest began waiting to the time
   Trakt named (only when it named one), and, on their own page (`list`), the list itself, asked for only when opened (api.ts,
   'waiting'): each title with what it is. Their manager sees the line and the bar, never the titles. */
function Waiting({page, person, list, from, until}: {page: PageProps; person: Person; list: boolean; from?: number; until?: number}) {
  const {live} = page, [open, setOpen] = useState(false), [got, setGot] = useState<{title: string; detail: string; what: string}[] | null>(null), [now, setNow] = useState(Date.now() / 1000);
  useEffect(() => {if (!until) return; const timer = window.setInterval(() => setNow(Date.now() / 1000), 1000); return () => window.clearInterval(timer);}, [until]);
  useEffect(() => {
    if (!open) return;
    let gone = false;
    void live.call<{waiting: {title: string; detail: string; what: string}[]}>('GET', `/api/people/${person.id}/matching/waiting`).then(found => {if (!gone) setGot(found.waiting);}, () => {if (!gone) setGot([]);});
    return () => {gone = true;};
  }, [open, person.id, person.matching?.queued]);
  const share = from && until && until > from ? Math.min(1, Math.max(0, (now - from) / (until - from))) : null;
  return <div className="waiting">
    {share !== null && <span className="wait-bar" role="progressbar" aria-label="Until it goes" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{width: `${share * 100}%`}}/></span>}
    {list && <button type="button" className="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide them' : 'Show them'}</button>}
    {list && open && (got ? <div className="listed">{got.map((item, n) => <p key={n}><strong>{item.title}</strong>{item.detail ? ` · ${item.detail}` : ''} · {item.what}</p>)}</div> : <p className="muted small">Loading…</p>)}
  </div>;
}
/* What was synced: the foot of Accounts offers one short list of what the hub
   did for them lately (the `sent` ledger: what it is called, where it went, when), newest first; a paused spot that took the
   place of an earlier one reads as updated rather than added. Asked for only when opened, and
   only on their own page. A title they marked unwatched in an app reads "removed from Trakt"; a tick taken back whose play
   Trakt did not have reads "not found on Trakt, so nothing was removed". One Trakt does not answer for is tried again and says
   nothing meanwhile; only if it is given up on a week later does it read "Trakt didn’t answer, so nothing was removed". */
interface Sync {title: string; detail: string; to: 'trakt' | 'here' | 'mdblist'; spot: boolean; updated?: boolean; removed?: boolean; missed?: boolean; unasked?: boolean; at: number}
function Synced({page, person}: {page: PageProps; person: Person}) {
  const {live, hub} = page, whose = `${hub.code}/${person.id}`;
  const [open, setOpen] = useState(false), [got, setGot] = useState<{who: string; list: Sync[] | null; failed: boolean}>({who: '', list: null, failed: false});
  useEffect(() => {
    if (!open) return;
    let gone = false;
    void live.call<{synced: Sync[]}>('GET', `/api/people/${person.id}/matching/synced`).then(found => {if (!gone) setGot({who: whose, list: found.synced, failed: false});}, () => {if (!gone) setGot({who: whose, list: null, failed: true});});
    return () => {gone = true;};
  }, [whose, open, person.matching?.good]);
  const list = got.who === whose ? got.list : null, to = {trakt: ['to Trakt', 'on Trakt'], here: ['here', 'here'], mdblist: ['to your MDBList', 'in your MDBList']};
  return <div className="synced">
    <button type="button" className="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide what was synced' : 'What was synced'}</button>
    {open && (list ? list.length ? <div className="listed">{list.map((item, n) => <p key={n}><strong>{item.title}</strong> · {item.detail ? `${item.detail} · ` : ''}{item.spot ? 'paused spot ' : ''}{item.missed ? 'not found on Trakt, so nothing was removed' : item.unasked ? 'Trakt didn’t answer, so nothing was removed' : item.removed ? 'removed from Trakt' : item.updated ? `updated ${to[item.to][1]}` : `added ${to[item.to][0]}`} · {dateOf(item.at * 1000)}</p>)}</div>
      : <p className="muted small">Nothing has needed syncing yet.</p> : <p className="muted small">{got.failed && got.who === whose ? 'Couldn’t load the list just now.' : 'Loading…'}</p>)}
  </div>;
}
/* Everything that writes to an account, in three parts (`part`), shown once any account is connected. Under Trakt on its own card:
   Sync, and "Sync my watchlist too" when the hub says it can be had (`hearts`: Trakt connected and a setup of their own). Under
   MDBList on its card: Sync. Then one card at the foot, while either sync is on: What sync does, folded (what reaches the accounts
   that are on; with Trakt sync on, what comes back, and what is not synced on purpose: changes on Trakt's own site stay there,
   apart from new watches and the watchlist option; with MDBList sync on too, what they save or drop on MDBList's site reaches
   Trakt within the hour (listmoves.ts); their apps read MDBList directly), and What
   was synced. Nothing explains sync twice.
   - A row a switch. What it does is said while it is off, to decide by; on, the folded part at the foot says it.
   - Under a switch: normally "Last checked 6:20 PM" (Trakt) or nothing. A status line speaks only when something is unusual
     (catching up, told to wait, not answering, sign in again, stopped), one short sentence each.
   - The one question, right after their own Trakt sign-in: answering it sets the Trakt switch, and it is never asked again.
   - Two one-off offers, each one line with what can be done, and a small confirm before anything is added: what they watched
     before turning Trakt sync on that Trakt lacks (counted as their history is brought in), and, with Trakt sync on too, titles
     they had saved that their Trakt watchlist lacks (counted by the cron).
   - Who sets what (the API holds the same rule: api.ts, `theirs`): they set all three from their own page. Their manager sets
     none of them once they have joined (each shows as it is; the line at the top of the tab says so); for someone who has not joined, the
     manager sets MDBList sync and the Trakt watchlist in their apps, and Trakt sync waits for them (only they can turn it on,
     from their own page).
   Where their progress is kept is not said here. */
function SyncRows({part, page, person, mine, trakt, lists}: {part: 'trakt' | 'mdblist' | 'foot'; page: PageProps; person: Person; mine: boolean; trakt: ReturnType<typeof useTraktSync>; lists: ReturnType<typeof useListsSync>}) {
  const {hub, toast, live} = page, link = person.history, matching = person.matching ?? null;
  const [listing, setListing] = useState(false), [going, setGoing] = useState(false), [sure, setSure] = useState<'' | 'plays' | 'saves' | 'leave'>('');
  // The earlier plays unticked in the list: Add them leaves them out for good. All ticked to start with.
  const [unticked, setUnticked] = useState<Set<string>>(new Set()), tick = (key: string, on: boolean) => {const next = new Set(unticked); if (on) next.delete(key); else next.add(key); setUnticked(next);};
  const you = mine ? 'you' : 'they', your = mine ? 'your' : 'their', keep = `${mine ? 'You' : 'They'} can keep watching.`;
  // Theirs to set, or their manager's while they have not joined. Trakt sync is theirs alone.
  const sets = mine || !person.joined;
  const hasTrakt = !!link, on = !!link && !link.again;
  const hasLists = person.lists || !!person.listsKept || !!person.moving;
  const watching = on && !!matching?.on;
  const hearts = person.hearts ?? null;
  const {catching, earlier} = trakt, {copying, stopped} = lists;
  // Of the earlier plays, those unticked in the list as it is now, and how many Add them sends.
  const leave = earlier ? earlier.plays.filter(play => unticked.has(play.key)).map(play => play.key) : [], adding = earlier ? earlier.n - leave.length : 0, noneTicked = !!earlier?.plays.length && leave.length === earlier.plays.length;
  // After their own sign-in, until they turn sync on: the Trakt row carries a Recommended tag (never on their manager's view).
  const asking = mine && on && !!matching?.ask && !matching.on;
  /* Under the Trakt switch. Unusual: told to wait (by Trakt, with the time), not answering, their MDBList key or their Trakt account refused, nothing
     taken for three days (with Try again), or paused until Trakt is signed in to again. Otherwise only when it last checked. */
  const time = Date.now() / 1000, since = Math.min(matching?.failing ?? Infinity, matching?.waiting ?? Infinity), stuck = since < Infinity && time - since > STUCK;
  // Calls of theirs waiting for Trakt for a while (it keeps turning them away): not answering, though no look has failed.
  const queued = !!matching?.waiting && time - matching.waiting > QUEUED;
  const day = (s: number) => new Date(s * 1000).toLocaleDateString(undefined, {weekday: 'long'}), why = matching?.failing ? matching.why ?? '' : '';
  // What of theirs is waiting for Trakt: how many, said in the line, with the list and a bar under it (Waiting).
  const held = matching?.queued ?? 0, changes = `${held} ${held === 1 ? 'change' : 'changes'} waiting for Trakt.`;
  const odd: {dot: 'wait' | 'off'; text: ReactNode; waiting?: boolean} | null = !matching || asking ? null
    : link?.again ? matching.on ? {dot: 'off', text: mine ? 'Paused. Sign in to Trakt again, above.' : 'Paused until they sign in to Trakt again.'} : null
    : catching && (catching.total || catching.sent) ? {dot: 'wait', text: `Catching up. ${keep}`}
    : !matching.on ? null
    // Changes of theirs Trakt refused and holds until it takes them (worker/trakt.ts, HOLDS): their account (TRAKT_REFUSED), said as
    // it is, with how many wait; the hub's own app, which is the manager's to put right (its own line under Needs a look).
    : matching.refusing && TRAKT_REFUSED[matching.refusing] ? {dot: 'off', text: `${changes} ${TRAKT_REFUSED[matching.refusing].why}`, waiting: true}
    : matching.refusing === 403 ? {dot: 'wait', text: `${changes} They go once Trakt takes the hub’s calls again.`, waiting: true}
    // Trakt refusing the account itself (src/data.ts, TRAKT_REFUSED): said as it is, whatever else, never as Trakt not answering.
    : refusedOf(why) ? {dot: 'off', text: why}
    : (matching.until ?? 0) > time ? held ? {dot: 'wait', text: `${changes} Going at ${clock(matching.until! * 1000)}.`, waiting: true} : {dot: 'wait', text: toldToWait(matching.until!)}
    // MDBList refusing their key (src/data.ts, MDBLIST_REFUSED); MDBList not answering is said as it is, and goes by itself.
    : why === MDBLIST_REFUSED ? {dot: 'off', text: `MDBList isn’t accepting ${your} key. Connect MDBList again with a new one.`}
    : why.startsWith('MDBList') ? {dot: 'wait', text: why}
    : stuck ? {dot: 'off', text: <>Trakt hasn’t answered since {day(since)}. {mine && <button type="button" className="link small" disabled={!!catching} onClick={() => void trakt.catchUp(true)}>Try again</button>}</>}
    : why.startsWith('Trakt') || (queued && !why) ? {dot: 'wait', text: `${held ? `${changes} ` : ''}Trakt isn’t answering. We’ll try again within the hour.`, waiting: !!held}
    : why ? {dot: 'wait', text: why}
    : null;
  const checked = on && !asking && !!matching?.on && !odd && !!matching.good ? `Last checked ${whenOf(matching.good * 1000)}` : '';
  // Leaving watched titles out of every row takes two choices: MDBList sync (here), and Watched titles Left out everywhere (under Playback).
  const hiding = watchedTitles(resolve(hub, hub.groups.find(item => item.id === person.groupId), person).values) !== 'suggestions', playback = mine ? '#/me/playback' : `#/person/${person.id}/playback`;
  // (Why catching up stopped is the hub's own words: only their first sentence is said here, to keep the line short.)
  // "Trakt watchlist in your apps" and its offer: saved once the hub answers. Their setup does not change with it.
  const ask = (path: string, body: unknown, note: (got: {added?: number; more?: boolean}) => string) => {setGoing(true); void live.call<{added?: number; more?: boolean}>('POST', `/api/people/${person.id}/favorites${path}`, body).then(got => {toast(note(got)); return live.reload();}, fail(toast)).finally(() => setGoing(false));};
  // The offer writes to Trakt, so only with Trakt sync on.
  const extra = mine && hearts?.on && watching ? hearts.extra ?? 0 : 0;
  const shown = `Sync ${mine ? 'my' : 'their'} watchlist too`;
  // What reaches the accounts whose sync is on, said once at the foot while either is on (front.ts for Trakt; their own setup for
  // MDBList). With Trakt sync on, what is not synced on purpose: changes on Trakt's own site, apart from new watches and the
  // watchlist option. MDBList is not named there: their apps read it directly while MDBList sync is on.
  // (Looked at about every 20 minutes while they are about, hourly otherwise: worker/trakt.ts, lively.)
  const back = `What ${you} watch elsewhere and record on Trakt shows as watched in ${your} apps within about ${hub.syncEvery ?? 20} minutes while ${mine ? 'you’re' : 'they’re'} using them, and within about an hour otherwise.`;
  const anySync = watching || person.lists, reaches = watching && person.lists ? 'Trakt and MDBList both get it' : watching ? 'Trakt gets it' : 'MDBList gets it';
  if (part === 'foot') return !anySync && !person.level && !person.historyOwed ? null : <div className="card settings sync-card">
    {person.level && <Levelling level={person.level} mine={mine} person={person} page={page}/>}
    {/* Their history, kept by the hub, owed for over a day to their setup made again (worker/history.ts). */}
    {!!person.historyOwed && <p className="status-line"><span className="dot wait" aria-hidden="true"/><span>{mine ? 'Some of your history isn’t back in your apps yet. It keeps trying by itself.' : `Some of their history isn’t back in their apps yet, since ${new Date(person.historyOwed * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'short'})}. It keeps trying by itself.`}</span></p>}
    {anySync && <div className="setting column sync-foot">
      <details><summary>What sync does</summary>
        <p>Watch, mark watched or unwatched, add to or take off {your} watchlist, drop or un-drop a show, or clear something from Continue Watching in any app: {reaches}.</p>
        {watching && <><p>{back}</p>
          {person.lists && matching?.moves && <p>What {you} save or drop on MDBList’s own site reaches Trakt within about an hour.</p>}
          <p>Changes made directly on Trakt’s own site stay there, apart from new watches{matching?.moves ? hearts ? ', drops' : ' and drops' : ''}{hearts ? ` and, if ${you} turned it on, ${your} Trakt watchlist` : ''}. An un-watch made there can’t be followed, because Trakt keeps no list of them.</p>
          {person.lists && <p>What {you} take off or undo on MDBList’s own site doesn’t reach Trakt.</p>}</>}</details>
      {mine && on && matching?.on && <Synced page={page} person={person}/>}
    </div>}
  </div>;
  if (part === 'mdblist') return !hasLists ? null : <div className="sync-card part">
    <div className="sync-row">
      <div className="switch-row"><h4>Sync</h4><Switch checked={copying ? copying.to === 'mdblist' : lists.target} disabled={!sets || lists.busy} onChange={lists.flip} label="MDBList sync"/></div>
      {!person.lists && <p>What {you} do in {your} apps reaches MDBList, starting with what {you} watched and saved before.</p>}
      {copying ? <p className="status-line" role="status"><span className="dot wait" aria-hidden="true"/><span>Catching up. {keep}</span></p>
        : stopped ? <p className="status-line" role="status"><span className="dot off" aria-hidden="true"/><span>Catching up stopped. {/^[^.]*\./.exec(stopped)?.[0] ?? stopped} {sets && <button type="button" className="link small" onClick={() => void lists.move(person.moving === 'here' ? 'here' : 'mdblist')}>Try again</button>}</span></p>
        : person.lists && !hiding ? <p className="quiet">Want watched titles left out of every row? Choose Left out everywhere under <a className="link" href={playback}>Playback</a>.</p> : null}
    </div>
  </div>;
  return !hasTrakt && !hearts ? null : <div className="sync-card part">
    {hasTrakt && <div className="sync-row">
      {/* Just connected and not yet turned on: the row itself says sync is the suggested choice, until they turn it on. */}
      <div className="switch-row"><h4>Sync{asking && <em className="tag">Recommended</em>}</h4><Switch checked={watching} disabled={!mine || !on || trakt.busy} label="Trakt sync" onChange={value => void trakt.turn(value)}/></div>
      {!watching && <><p>What {you} do in {your} apps reaches Trakt.</p><p>{back}</p></>}
      {odd ? <><p className="status-line" role="status"><span className={`dot ${odd.dot}`} aria-hidden="true"/><span>{odd.text}</span></p>
        {odd.waiting && <Waiting page={page} person={person} list={mine} from={matching?.waiting ?? undefined} until={(matching?.until ?? 0) > time ? matching!.until : undefined}/>}</>
        : checked ? <p className="quiet">{checked}</p>
        : !mine && sets ? <p className="quiet">Only {person.name} can turn this on, from their own page.</p> : null}
      {/* Once, with sync on: what they watched before turning it on that Trakt lacks. Never part of turning sync on itself. */}
      {earlier && !catching && <div className="offer">
        <p>{things(earlier.n)} you’ve watched {earlier.n === 1 ? 'isn’t' : 'aren’t'} on Trakt.</p>
        <div className="offer-actions"><button type="button" className="link small" aria-expanded={listing} onClick={() => setListing(!listing)}>{listing ? 'Hide them' : 'Show them'}</button>
          {/* With every play listed unticked, the choice is to leave them all off, not one that does nothing. */}
          {noneTicked ? <button type="button" className="link small" disabled={trakt.busy} onClick={() => setSure('leave')}>Leave these off</button>
            : <button type="button" className="link small" disabled={trakt.busy || !adding} onClick={() => setSure('plays')}>Add them</button>}
          <button type="button" className="link small" disabled={trakt.busy} onClick={() => {setListing(false); trakt.later();}}>Not now</button></div>
        {/* Each ticked to start with: one unticked is left off Trakt for good, and not offered again. */}
        {listing && <div className="listed">{earlier.plays.map(play => <label key={play.key} className="pick-play"><input type="checkbox" checked={!unticked.has(play.key)} onChange={event => tick(play.key, event.target.checked)}/>
          <span><strong>{play.title}</strong> · {play.detail}{play.at ? ` · ${dateOf(play.at * 1000)}` : ''}</span></label>)}{earlier.n > earlier.plays.length && <p>and {earlier.n - earlier.plays.length} more</p>}
          {!!leave.length && <p className="muted">{things(leave.length)} unticked {leave.length === 1 ? 'stays' : 'stay'} off Trakt and won’t be offered again.</p>}</div>}
      </div>}
      {sure === 'leave' && earlier && <Confirm plain title={`Leave ${things(earlier.n)} off Trakt?`} body="They won’t be sent to Trakt or offered again." action="Leave them off" onYes={() => {setSure(''); setListing(false); trakt.leaveAll();}} onClose={() => setSure('')}/>}
      {sure === 'plays' && earlier && <Confirm plain title={`Add ${things(adding)} to Trakt?`} body="Trakt can’t undo this in one go." action="Add them" onYes={() => {setSure(''); setListing(false); void trakt.turn(true, true, leave);}} onClose={() => setSure('')}/>}
    </div>}
    {/* The Trakt watchlist in their apps (worker/hearts.ts): only offered when it can be had (the hub says). */}
    {hearts && <div className="sync-row under">
      <div className="switch-row"><h4>{shown}</h4><Switch checked={hearts.on} disabled={!sets || going} label={shown} onChange={value => ask('', {on: value}, () => value ? `${mine ? 'Your' : 'Their'} Trakt watchlist changes ${your} apps too` : `${mine ? 'Your' : 'Their'} Trakt watchlist no longer changes ${your} apps. Nothing was removed.`)}/></div>
      <p>Titles {you} add or take off on Trakt change in {your} apps{watching ? ` too. What ${you} save in ${your} apps already reaches Trakt.` : '. The other way needs Sync on.'}</p>
      {/* Once: titles already on their watchlist in the apps that their Trakt watchlist lacks. Never added by itself. */}
      {extra > 0 && <div className="offer">
        <p>{hearts.more ? 'More than ' : ''}{extra} {extra === 1 ? 'title' : 'titles'} on your watchlist in the apps {extra === 1 ? 'isn’t' : 'aren’t'} on your Trakt watchlist.</p>
        <div className="offer-actions"><button type="button" className="link small" disabled={going} onClick={() => setSure('saves')}>Add them</button>
          <button type="button" className="link small" disabled={going} onClick={() => ask('/later', {}, () => 'Left as they are')}>Not now</button></div>
      </div>}
      {sure === 'saves' && <Confirm plain title={`Add ${extra} ${extra === 1 ? 'title' : 'titles'} to your watchlist?`} body="They go on your Trakt watchlist. You can take any of them off later." action="Add them" onYes={() => {setSure(''); ask('/add', {}, got => got.more ? `Adding ${got.added} to your watchlist. The rest are offered after the next check.` : `Adding ${got.added} to your watchlist`);}} onClose={() => setSure('')}/>}
    </div>}
  </div>;
}
/* While anyone's history is being brought in (`level` is there only while it runs, worker/api.ts), the hub is read again every
   30 seconds, so the bars and counts move without a reload. Never while the page is hidden; it stops once none is running. Keyed
   on whether any runs, not on the hub itself, which is a new object after every read. */
const CATCHING_UP_EVERY = 30_000;
function useCatchingUp(hub: Hub, live: Live) {
  const running = hub.people.some(person => person.level);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {if (!document.hidden) void live.reload();}, CATCHING_UP_EVERY);
    return () => window.clearInterval(timer);
  }, [running, live]);
}
/* Bringing their places level (worker/level.ts), while it is under way: one line that says so, a bar, and how far it has got.
   With a long way still to go to their own server (`suggest`) and MDBList sync off, one more line says MDBList would be quicker
   (MDBList takes hundreds at a time, their server one by one) and keeps their watched marks through a move to another server.
   Turning MDBList sync on midway takes over the rest. When it cannot go on just now, why, in the hub's own words. */
/* Which places the catch-up copies between, named: "Copying what you’ve watched between Trakt and your apps, so both have it all." */
const copying = (mine: boolean, person: Person) => {
  const places = [...(person.history ? ['Trakt'] : []), ...(person.lists ? ['MDBList'] : []), `${mine ? 'your' : 'their'} apps`];
  const named = places.length > 1 ? `${places.slice(0, -1).join(', ')} and ${places[places.length - 1]}` : places[0];
  return `Copying what ${mine ? 'you’ve' : 'they’ve'} watched between ${named}, so ${places.length > 2 ? 'each' : 'both'} ${places.length > 2 ? 'has' : 'have'} it all.`;
};
function Levelling({level, mine, person, page}: {level: NonNullable<Person['level']>; mine: boolean; person: Person; page: PageProps}) {
  useCatchingUp(page.hub, page.live);
  const share = level.total ? Math.min(100, Math.round(level.done / level.total * 100)) : 0, count = (n: number) => n.toLocaleString();
  return <div className="setting column sync-row levelling" role="status">
    <h3>Copying {mine ? 'your' : 'their'} watch history</h3>
    <p>{copying(mine, person)} Nothing is removed. {mine ? 'You' : 'They'} can keep watching.</p>
    <span className="bar" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={`${share}% done`}><i style={{width: `${share}%`}}/></span>
    <p className="quiet">{level.total ? `${count(level.done)} of ${count(level.total)} done` : 'Getting started'}</p>
    {level.failing && level.why ? <p className="status-line"><span className="dot wait" aria-hidden="true"/><span>{level.why}</span></p> : null}
    {level.suggest && !person.lists && <p className="quiet">{person.listsKept ? `Turning on MDBList sync above would finish this sooner. MDBList keeps a copy of ${mine ? 'your' : 'their'} watched marks too.`
      : `Connecting MDBList above would finish this sooner. MDBList keeps a copy of ${mine ? 'your' : 'their'} watched marks too.`}</p>}
  </div>;
}
/* The MDBList card: Connect gives its rows; its switch sits under it (SyncRows). Optional and free. Connecting saves their own key (checked
   with MDBList, kept in the vault); it reads their lists from then on and writes nothing. Whether their watching is synced with
   it is that switch (useListsSync). Disconnect while sync is on turns it off the same way first, so nothing is lost.
   For someone who has joined, their manager sees only who it is connected as.
   Another MDBList account is Disconnect, then Connect. */
function MdbList({page, person, mine, sync, children}: {page: PageProps; person: Person; mine: boolean; sync: ReturnType<typeof useListsSync>; children?: ReactNode}) {
  const {hub, toast, live} = page, at = `/api/people/${person.id}/mdblist`;
  const [keying, setKeying] = useState(false), [own, setOwn] = useState(''), [dropping, setDropping] = useState(false), [anyway, setAnyway] = useState(false), [managing, setManaging] = useState(false);
  const their = mine ? 'your' : 'their', moving = person.moving ?? null, connected = person.lists || !!person.listsKept || !!moving;
  const {busy, setBusy, copying, setStopped, done, move} = sync;
  // The key's field closes as a form in place does (learned:D-UI-6), with no Cancel: Escape, or a tap or Tab away while it is empty.
  const connect = useRef<HTMLButtonElement>(null), keyForm = useInPlace(keying, () => {setKeying(false); setOwn('');}, {empty: !own.trim(), busy, back: () => connect.current});
  // What connecting gives: their MDBList watchlist in the Watchlist row (rows.ts, fill) and their own MDBList lists to add as
  // rows (api.ts, ownLists). Hiding what was watched is said too, with what it needs (native.ts, hideWatchedMdblist).
  // rows (api.ts, ownLists); with apps on their own setup, also as tiles in My lists and Lists I liked (shelf.ts).
  // For you: what they watched on MDBList is read with their own key only while Trakt is not connected to the hub (rows.ts,
  // fill: Recently Watched is Trakt's then, and MDBList's history is not asked for), whether MDBList sync is on or off.
  const gains = [`Adds ${their} MDBList watchlist to Watchlist, and ${their} MDBList lists to My lists and Add a row.`,
    `${mine ? 'Your' : 'Their'} daily rows also learn from what ${mine ? 'you' : 'they'} watch on MDBList, while Trakt isn’t connected.`, `Rows can hide what ${mine ? 'you’ve' : 'they’ve'} watched, once MDBList sync is on.`];
  // Once they have joined, their accounts are theirs alone: their manager sees who it is connected as, and no buttons.
  if (!mine && person.joined) return <li className="stacked"><div className="account-row"><div><h3>MDBList <span className="free">Free</span></h3>{connected ? <Who name={person.listsName ?? ''}/> : <p className="who">Not connected</p>}</div></div>{children}</li>;
  const save = () => {
    setBusy(true); void live.call<{username: string}>('POST', at, {key: own, ...(person.lists ? {} : {keep: true})}).then(found => {
      toast(found.username ? `MDBList connected as ${found.username}` : 'MDBList connected');
      setKeying(false); setOwn(''); live.apps(); return live.reload();
    }, fail(toast)).finally(() => setBusy(false));
  };
  const forget = () => {setAnyway(false); setBusy(true); void live.call('DELETE', `${at}/key`).then(() => {setStopped(''); return done('MDBList disconnected');}, fail(toast)).finally(() => setBusy(false));};
  // Disconnect while sync is on: what only MDBList has comes back here first, the same way as the switch going off. If that can't be done (often
  // why someone disconnects: MDBList stopped taking their key), they can disconnect anyway.
  const drop = async () => {setDropping(false); if (person.lists || moving === 'here') {if (await move('here')) forget(); else setAnyway(true);} else forget();};
  return <li className="stacked"><div className="account-row"><div><h3>MDBList <span className="free">Free</span></h3>{connected && <Who name={person.listsName ?? ''}/>}</div>
    {connected ? <button type="button" className="ghost small" aria-expanded={managing} aria-label={managing ? 'Done with MDBList' : 'Manage MDBList'} onClick={() => setManaging(!managing)}>{managing ? 'Done' : 'Manage'}</button>
      : !keying && <button ref={connect} type="button" className="primary small" disabled={busy} onClick={() => setKeying(true)}>Connect</button>}</div>
    {(!connected || managing) && <Gains lines={gains}/>}
    {connected && managing && <button type="button" className="ghost small alone" disabled={busy || !!copying} onClick={() => setDropping(true)}>Disconnect</button>}
    {children}
    {keying && <form {...keyForm.props} className="stack link-back" onSubmit={event => {event.preventDefault(); save();}}>
      <p className="muted small">Paste {their} own MDBList API key. It is at <a className="link" href="https://mdblist.com/preferences/" target="_blank" rel="noreferrer">mdblist.com, Preferences, API Access</a>. One key per person: a shared key would mix everyone’s watching together.</p>
      <div className="field-row"><input type="password" aria-label="MDBList API key" placeholder="API key" autoComplete="off" autoFocus value={own} onChange={event => setOwn(event.target.value)}/><button className="primary" disabled={busy || !own.trim()}>Save</button></div>
    </form>}
    {dropping && <Confirm title="Disconnect MDBList?" body={person.lists || moving === 'here' ? `Sync is turned off first: what only MDBList has is copied back here, so nothing is lost. Then ${their} MDBList lists stop showing. Nothing in ${their} MDBList account changes.` : `${mine ? 'Your' : 'Their'} MDBList lists stop showing here. Nothing in ${their} MDBList account changes.`} action="Disconnect" onYes={() => void drop()} onClose={() => setDropping(false)}/>}
    {anyway && <Confirm title="Disconnect anyway?" body={`What only MDBList has couldn’t be copied back just now. Disconnecting anyway leaves those plays in MDBList. Everything else stays as it is.`} action="Disconnect anyway" onYes={forget} onClose={() => setAnyway(false)}/>}
  </li>;
}
type Found = {id: string; title: string; kind: string; source: string};
/* What only the person themselves sees in Add row on their own Home: their own Trakt and MDBList lists, and the suggestions their
   watching points to. Kept with whose they are, so a view of someone else never shows them. */
function useOwnPicks(page: PageProps, person: Person, mine: boolean) {
  const [own, setOwn] = useState<{who: string; lists: Found[]; because: Record<string, string>}>({who: '', lists: [], because: {}});
  const connected = (!!person.history && !person.history.again) || person.lists, who = `${page.hub.code}/${person.id}`;
  useEffect(() => {
    if (!mine) return;
    let gone = false;
    void Promise.all([connected ? page.live.call<{lists: Found[]}>('GET', `/api/people/${person.id}/lists`).then(got => got.lists, () => []) : Promise.resolve([]), page.live.call<{because: Record<string, string>}>('GET', `/api/people/${person.id}/because`).then(got => got.because, () => ({}))])
      .then(([lists, because]) => {if (!gone) setOwn({who, lists, because});});
    return () => {gone = true;};
  }, [who, mine, connected]);
  return own.who === who && mine ? own : {lists: [] as Found[], because: {} as Record<string, string>};
}
function PersonSections({page, person, tab, mine, base = `/person/${person.id}`}: {page: PageProps; person: Person; tab: string; mine: boolean; base?: string}) {
  const {hub, update, toast} = page, group = hub.groups.find(item => item.id === person.groupId)!, own = useOwnPicks(page, person, mine);
  const edit = (change: (person: Person) => void, note: string, undo?: () => void) => {update(next => change(next.people.find(item => item.id === person.id)!)); toast(note, false, undo);};
  const props = editor(page, group, person, mine), rows = personRows(hub, person), order = props.resolved.values.forYouOrder;
  // Their Home's changes, and the levels above with theirs, for each part's pill (home.tsx; data.ts, whence).
  const changes = ownChanges(hub, person), groupHome = groupRows(hub, group), above: [Level, HomeChange[]][] = [['hub', hubChanges(hub)], ['group', groupChanges(hub, group)]];
  // Adding a row changes Home, which the hub allows only with arranging on too (someone saved before that was enforced may have add alone).
  const canArrange = !mine || person.can.arrange, canAdd = !mine || person.can.arrange && person.can.add;
  // Work their Home asks the hub for on the next run; the page reads again either way, so the row says where it stands.
  const ask = (action: string, note: string) => void page.live.call('POST', `/api/people/${person.id}/${action}`, {}).then(() => toast(note), fail(toast)).then(() => page.live.reload());
  // What they would gain with an account: their own rows that wait for one (the Watchlist and the rows of their lists) and are not on
  // their Home, for Add row to list greyed. One on their Home waits there and says so itself, with the way to connect (waits). The rows
  // of their lists are collections, which only apps on their own AIOMetadata setup show.
  const has = linkedOf(hub, person), needs = [...traktRows().map(row => ({id: row.id, title: row.title, needs: needOf(row.id, has)})),
    {id: 'trakt-lists', title: SHELF_TITLES['trakt-lists'], needs: has.trakt || has.lists ? '' : 'Trakt or MDBList'}, {id: 'trakt-liked-lists', title: SHELF_TITLES['trakt-liked-lists'], needs: has.trakt || has.lists ? '' : 'Trakt or MDBList'}].filter(item => item.needs && !rows.some(row => row.id === item.id));
  // Their rows with nothing for them yet, each saying why and what fills it (data.ts, waitingRows; learned:D-RW-4).
  const waits = waitingRows(rows, has, mine, {at: person.shelfAt, tiles: person.shelfTiles});
  // What was shared in the hub, their own lists once on their Home (data.ts, onceOn): their lists rows show a Trakt list only while the
  // hub reads their Trakt.
  const once = onceOn(hub.shared, person.id, rows, person.history && !person.history.again ? person.shelfTiles : [], person.seeNow?.list);
  return <>
    {tab === 'home' && <HomeEditor toast={page.toast} find={link => page.live.call('POST', '/api/lists', {link})} mine={mine} person={person.id} level="own" rows={rows} canAdd={canAdd} canArrange={canArrange}
      // Continue Watching, Next Up and Upcoming, as their own server has them, read when one is opened (learned:D-HM-4): each title's picture
      // as Activity draws it.
      appRows={() => page.live.call<AppRowsRead>('GET', `/api/firstrows?person=${encodeURIComponent(person.id)}`).then(read => {
        const pictured = (list: AppRowsRead['nextUp']) => list?.map(item => item.art ? {...item, poster: picture(hub.code, item.art)} : item) ?? null;
        return {...read, continueWatching: pictured(read.continueWatching), nextUp: pictured(read.nextUp), upcoming: pictured(read.upcoming)};
      })}
      // Their own page, without the permission: said where the button would be, rather than nothing there.
      addHint={!mine || canAdd ? undefined : person.can.add ? 'Changing Home is turned off for you. Your manager can turn it on.' : 'Adding rows is turned off for you. Your manager can turn it on.'}
      // A row from their own account or watching says so in a pill (pillOf); "Yours" is for a row they added themselves, and
      // gives way to it (home.tsx, lineOf).
      tag={row => row.origin === 'own' && !row.core && !fromShare(row.id) ? (mine ? 'Yours' : 'Personal') : undefined} pill={row => pillOf(row, mine)}
      needs={needs} accounts={`#${base}/accounts`}
      lists={own.lists}
      because={own.because} limit={props.resolved.values.limit} listsOk={!!hub.mdblist || person.lists} keyHint={mine ? 'Your own MDBList key, under Accounts, works too.' : <>It goes under <a className="link" href="#/hub/home">Hub, Home</a>.</>}
      // Their changes to their group's Home (learned:D-HM-1): what they did not change follows it, part by part.
      changes={changes} base={groupHome} onChanges={(next, note, undo) => edit(target => {target.home = next;}, note, undo)} scope={props.scope} from={(id, part) => whence(above, id, part)}
      // Less and Don't pick change the kinds of pick, which go with arranging their Home (learned:D-PE-5).
      onMute={canArrange ? kind => props.switchKind(kind, false, `${FOR_YOU_KINDS.find(item => item.id === kind)?.title ?? 'That kind'} won’t be picked`) : undefined}
      // "Less" from a row: that kind one step down the order of kinds (a little less weight), so it is picked a little less from the next pick.
      order={props.resolved.values.forYouOrder ?? []} onLess={canArrange ? kind => {const all = orderOf(order), at = all.indexOf(kind);
        props.placeKinds(placedAfter(props.resolved.places, kind, all[at + 1], at ? all[at - 1] : null), `${FOR_YOU_KINDS.find(item => item.id === kind)?.title ?? 'That kind'} moves down. Picks change in a few minutes.`);} : undefined}
      times={hub.forYouHour !== undefined ? {hour: hub.forYouHour, pickedAt: person.pickedAt, shelfAt: person.shelfAt, tiles: person.shelfTiles, picking: person.picking, empty: person.empty} : undefined} shared={once} notes={quietOf(rows, has, once, mine)} waits={waits} onRefresh={page.live.reload}
      forYou={person.forYouDetail}
      onPlace={(place, asked, note) => void page.live.call('POST', `/api/people/${person.id}/foryou/${place}`, asked).then(() => toast(note), fail(toast)).then(() => page.live.reload())}
      onCheckLists={() => ask('shelf', mine ? 'Checking your lists. Your apps have them in a few minutes.' : 'Checking their lists. Their apps have them in a few minutes.')}
      onFollow={canArrange ? () => edit(target => {target.home = [];}, `Back to ${group.name}’s Home`) : undefined} followLabel={`Go back to ${group.name}’s Home`}
      above={anyChange(above[1][1]) ? `the ${group.name} group’s Home` : 'the hub’s Home'}/>}
    {tab === 'home' && <ForYouEditor {...props} locked={!canArrange} never={person.forYouDetail?.never} detail={person.forYouDetail} pickedAt={person.pickedAt} places={rows.filter(row => row.on && isPlace(row.id)).map(row => row.id)}
      onForget={canArrange ? item => void page.live.call('POST', `/api/people/${person.id}/foryou/never`, {seed: item.seed}).then(() => toast(`“${item.title}” can come back in ${mine ? 'your' : 'their'} daily rows`), fail(toast)).then(() => page.live.reload()) : undefined}/>}
    {tab === 'home' && (!mine || person.can.playback) && <HomeHint playback={`#${base}/playback`}/>}
    {tab === 'playback' && <PlaybackEditor {...props} kept={!!person.lists} reach={watchedReach(person)} limitSet={mine && !person.can.limit}/>}
    {tab === 'sources' && <SourcesEditor {...props}/>}
    {/* Their year in review, above what they watched lately, from 26 Dec to 31 Jan (src/year.tsx; learned:D-YR-1). */}
    {tab === 'activity' && <YearCard live={page.live} person={person.id} mine={mine}/>}
    {tab === 'activity' && <Activity hub={hub} personId={person.id} toast={toast} live={page.live}/>}
    {tab === 'connect' && <Connect page={page} person={person} mine={mine}/>}
    {tab === 'accounts' && <Accounts page={page} person={person} mine={mine} base={base}/>}
  </>;
}
/* New link (worker/api.ts, newInvite): for a link that went somewhere it shouldn't. The old one stops opening anything; their password,
   passkeys and sign-ins stay. Reset (Forgotten password) makes a new one too. */
function Invite({page, person}: {page: PageProps; person: Person}) {
  const [creds, refresh] = useCreds(page, person), link = creds?.link ?? '', [asking, setAsking] = useState(false), [busy, setBusy] = useState(false);
  const replace = () => {setBusy(true); void page.live.call('POST', `/api/people/${person.id}/invite`, {}).then(() => {refresh(); page.toast('New link made. The old one no longer works.');}, fail(page.toast)).finally(() => setBusy(false));};
  return <div className="card share"><div className={`qr${link ? '' : ' wait'}`}>{link && <QRCodeSVG value={link} size={112} bgColor="#ffffff" fgColor="#111111" marginSize={2}/>}</div>
    {asking && <Confirm title="Make a new link?" body={`The link ${person.name} has now stops working.${person.joined ? ` To open their page on a new device they need the new one; their password, passkeys and the devices they are signed in on stay as they are.` : ' Send them the new one.'}`} action="Make a new link" onClose={() => setAsking(false)} onYes={() => {setAsking(false); replace();}}/>}
    <div className="share-text"><p>{person.joined ? `${person.name} has joined. The link still opens their page on a new device.` : `Send ${person.name} this link, or let them scan the code. They choose a password and set up their own side. Setting it up for them? Open the link here and choose the password yourself.`}</p><code className={link ? '' : 'wait'} aria-busy={!link}>{link}</code>
      <div className="share-actions"><button type="button" className="primary" disabled={!link} onClick={() => copyText(link, page.toast, 'Link copied')}>Copy link</button>{/* Opened here, it asks for the page's password like anywhere else, unless this browser holds their sign-in already (JoinGate). */}{link && <a className="ghost" href={link}>Open link</a>}<button type="button" className="ghost" disabled={!link || busy} onClick={() => setAsking(true)}>New link</button></div></div></div>;
}
export function PersonPage(page: PageProps & {id: string; tab: string}) {
  const {hub, go, update, toast, id, tab: asked, live} = page, tab = asked === 'devices' ? 'connect' : asked;
  const [copying, setCopying] = useState(false), [name, setName] = useState(''), [removing, setRemoving] = useState(false);
  const person = hub.people.find(item => item.id === id);
  // Their own rows (Trakt, lists, a Home of their own) get real posters too, from the setup they are on.
  const [, redraw] = useState(0);
  useEffect(() => {
    let on = true, again: number | undefined;
    // (A row just saved is pictured once it can be asked for: `again`, worker/native.ts, SETTLE.)
    const look = () => void live.call<{rows: Record<string, string[]>; again?: number}>('GET', `/api/previews?person=${encodeURIComponent(id)}`).then(found => {if (on) {addReal(found.rows, id); redraw(count => count + 1); clearTimeout(again); if (found.again) again = window.setTimeout(look, found.again * 1000);}}, () => {});
    addReal({}, id); look();
    // Once the apps are brought in step, their setup may hold something else: looked at again.
    window.addEventListener('aiohub-synced', look);
    return () => {on = false; clearTimeout(again); window.removeEventListener('aiohub-synced', look);};
  }, [id, person?.v]);
  // (An address that is no one's: mistyped, or someone removed.)
  if (!person) return <p className="empty">No one in the hub has this address. <a className="link" href="#/">Back to people</a></p>;
  const group = hub.groups.find(item => item.id === person.groupId)!;
  const edit = (change: (person: Person) => void, note: string) => {update(next => change(next.people.find(item => item.id === id)!)); toast(note);};
  return <>
    <a className="back" href="#/">← People</a>
    <div className="person-head"><Avatar name={person.name} avatar={person.avatar} size={64}/><div><h1>{personName(person, false)}</h1><p className="muted">{group.name} · {person.left ? 'left the hub' : person.paused ? 'playing paused' : person.joined ? `joined${person.devices.length ? '' : ' · no app yet'}` : person.devices.length ? 'uses the apps · hasn’t joined yet' : 'hasn’t joined yet'}</p></div></div>
    {/* Left the hub (worker/api.ts, leave): said first, with Bring back. Remove is at the foot of Settings, as for anyone. */}
    {person.left && <div className="notice left-notice"><span>{person.name} left the hub. Nothing plays or syncs for them, and nothing of theirs is deleted, until you bring them back or remove them.</span><span className="notice-actions"><LeftActions person={person} live={live} toast={toast}/></span></div>}
    <Tabs base={`/person/${id}`} tab={tab} tabs={[['home', 'Home'], ['playback', 'Playback'], ['sources', 'Sources'], ['activity', 'Activity'], ['connect', 'Connect'], ['accounts', 'Accounts'], ['settings', 'Settings']]}/>
    <PersonSections page={page} person={person} tab={tab} mine={false}/>
    {tab === 'settings' && <section className="you-page manager-settings">
      <div className="card settings you-profile">
        <div className="you-id"><ProfilePicture page={page} person={person}/><ProfileName page={page} person={person} manager/></div>
      </div>
      <h3 className="sub">Profile</h3>
      <div className="card settings">
        <Setting title="Name" hint="Their app login is made from it, so a new name makes a new login. Connect shows it."><NameField label="Name" value={person.name} onSave={value => edit(target => {target.name = value;}, 'Renamed')}/></Setting>
        {hub.groups.length > 1 && <Setting title="Group" hint="Moving keeps their own changes and follows the new group for the rest."><select aria-label="Group" value={person.groupId} onChange={event => edit(target => {target.groupId = event.target.value;}, 'Moved')}>{hub.groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Setting>}
      </div>
      <h3 className="sub">What they can change</h3>
      <div className="card settings">
        <Setting title="Arrange their Home" hint="Reorder rows, turn them on or off, and rank their kinds of pick."><Switch label="Arrange their Home" checked={person.can.arrange} onChange={value => edit(target => {target.can.arrange = value; if (!value) target.can.add = false;}, 'Saved')}/></Setting>
        {/* Adding a row changes Home, so it goes with arranging, as the hub holds it. */}
        <Setting title="Add their own rows" hint={person.can.arrange ? 'Paste list links and pick ready-made rows.' : 'Turn on Arrange their Home first.'}><Switch label="Add their own rows" checked={person.can.arrange && person.can.add} disabled={!person.can.arrange} onChange={value => edit(target => {target.can.add = value;}, 'Saved')}/></Setting>
        <Setting title="Change playback" hint="Quality, languages, subtitles, and what shows up."><Switch label="Change playback" checked={person.can.playback} onChange={value => edit(target => {target.can.playback = value; if (!value) target.can.limit = false;}, 'Saved')}/></Setting>
        {/* The limit itself is set under Playback (it may come from the group): named here, with the way there. */}
        {person.can.playback && <Setting title="Change their content limit" hint={<>Now {LIMIT_NAMES[resolve(hub, group, person).values.limit]}. Set it under <a className="link" href={`#/person/${id}/playback`}>Playback</a>.</>}><Switch label="Change their content limit" checked={!!person.can.limit} onChange={value => edit(target => {target.can.limit = value;}, 'Saved')}/></Setting>}
      </div>
      <h3 className="sub">Watching</h3>
      <div className="card settings">
        {/* Theirs to turn on, under You (learned:D-PE-16): shown here, never changed (worker/api.ts refuses the manager's PUT). */}
        {person.joined && <Setting title="Anyone in the hub can find them"><span className="setting-value together-open">{person.findable ? 'On' : 'Off'}</span></Setting>}
        {/* Theirs to choose too, and the manager's alone while a content limit applies to them (learned:D-RC-3). */}
        <WhereYouWatch hub={hub} person={person} live={live} toast={toast}/>
        <Setting title="Pause playing" hint={group.paused && !person.paused ? `All of ${group.name} is paused, ${person.name} with them. Turn it off in the group’s settings.` : person.paused ? `${person.name} can browse and search, but nothing new plays. Whatever they were watching plays on to the end of that film or episode, on that device.` : 'They can still browse and search, but nothing new plays. Their history, settings and devices stay as they are.'}><Switch label="Pause playing" checked={!!person.paused} onChange={value => edit(target => {target.paused = value;}, value ? `${person.name} is paused` : `${person.name} can play again`)}/></Setting>
        <DailyLimit {...editor(page, group, person)}/>
      </div>
      <h3 className="sub">Invite</h3>
      <Invite page={page} person={person}/>
      <h3 className="sub">Access &amp; lifecycle</h3>
      <div className="card settings">
        {/* On how many devices they have notifications on: a count, never where they are signed in (src/push.tsx). */}
        {person.joined && MEMBER_KINDS.length > 0 && <TheirNotifications live={live} id={id}/>}
        {person.joined && <Setting title="Forgotten password" hint={`Makes a new invite link, through which ${person.name} chooses a new password for their page. The old link stops working.${person.passkeys ? ` Their ${person.passkeys === 1 ? 'passkey is' : `${person.passkeys} passkeys are`} removed too.` : ''} Their apps stay signed in.`}><button type="button" className="ghost small" onClick={() => void live.call('POST', `/api/people/${id}/reset`, {}).then(() => live.reload()).then(() => toast('Send them the new link above. They choose a new password with it.'), fail(toast))}>Reset</button></Setting>}
        <Setting title="Make a copy" hint="A new person with the same Home, playback and permissions. Accounts and devices are not copied."><button type="button" className="ghost small" onClick={() => {setCopying(true); setName('');}}>Copy</button></Setting>
      </div>
      <button type="button" className="danger" onClick={() => setRemoving(true)}>Remove {person.name}</button>
    </section>}
    {copying && <Sheet title={`Copy ${person.name}`} onClose={() => setCopying(false)}>
      <form className="stack" onSubmit={event => {event.preventDefault(); const text = name.trim(); if (!text) return; const copy = copyOf(hub, person, text); update(next => {next.people.push(copy);}); setCopying(false); toast(`${text} added`); go(`/person/${copy.id}/settings`);}}>
        <label htmlFor="copy-name">Name for the new person</label><input id="copy-name" value={name} onChange={event => setName(event.target.value)} autoFocus autoComplete="off"/>
        <button className="primary" disabled={!name.trim()}>Create copy</button>
      </form>
    </Sheet>}
    {removing && <Confirm title={`Remove ${person.name}?`} body="Their Home, connections, sign-in and devices are deleted, with what they watched in their apps: their history and Activity. Adding them again starts them fresh. Nothing is removed from their own Trakt or MDBList." action="Remove" onClose={() => setRemoving(false)} onYes={() => {update(next => {next.people = next.people.filter(item => item.id !== id);}); toast(`${person.name} removed`); go('/');}}/>}
  </>;
}

/* ---------- a group ---------- */
export function GroupPage(page: PageProps & {id: string; tab: string}) {
  const {hub, go, update, toast, id, tab} = page;
  const [removing, setRemoving] = useState(false);
  const group = hub.groups.find(item => item.id === id);
  if (!group) return <p className="empty">No group in the hub has this address. <a className="link" href="#/">Back to people</a></p>;
  const edit = (change: (group: Group) => void, note: string, undo?: () => void) => {update(next => change(next.groups.find(item => item.id === id)!)); toast(note, false, undo);};
  const members = hub.people.filter(person => person.groupId === id), custom = members.filter(person => anyChange(ownChanges(hub, person)) || Object.keys(person.settings).length).length;
  const props = editor(page, group);
  return <GroupView {...page} group={group} members={members} custom={custom} props={props} removing={removing} setRemoving={setRemoving} edit={edit}/>;
}
function GroupView(page: PageProps & {id: string; tab: string; group: Group; members: Person[]; custom: number; props: ReturnType<typeof editor>; removing: boolean; setRemoving: (on: boolean) => void; edit: (change: (group: Group) => void, note: string, undo?: () => void) => void}) {
  const {hub, go, update, toast, id, tab, live, group, members, custom, props, removing, setRemoving, edit} = page;
  // Its Home with the posters someone in it starts with (see /api/previews): kept apart from any person's own posters.
  const [, redraw] = useState(0), key = `#g:${id}`;
  useEffect(() => {
    let on = true, again: number | undefined;
    const look = () => void live.call<{rows: Record<string, string[]>; again?: number} & Going>('GET', `/api/previews?group=${encodeURIComponent(id)}`).then(found => {if (on) {addReal(found.rows, key); showGoing(key, found); redraw(count => count + 1); clearTimeout(again); if (found.again) again = window.setTimeout(look, found.again * 1000);}}, () => {});
    look(); window.addEventListener('aiohub-synced', look);
    return () => {on = false; clearTimeout(again); window.removeEventListener('aiohub-synced', look);};
  }, [id, group.v]);
  return <>
    <a className="back" href="#/">← People</a>
    <div className="page-head"><h1>{group.name}</h1><p className="muted">Everyone in this group starts here. {members.length} {members.length === 1 ? 'person' : 'people'}{custom ? `, ${custom} with their own changes` : ''}.</p></div>
    <Tabs base={`/group/${id}`} tab={tab} tabs={[['home', 'Home'], ['playback', 'Playback'], ['sources', 'Sources'], ['activity', 'Activity'], ['settings', 'Settings']]}/>
    {tab === 'home' && <HomeEditor toast={page.toast} find={link => page.live.call('POST', '/api/lists', {link})} level="group" limit={props.resolved.values.limit} listsOk={!!hub.mdblist} keyHint={<>It goes under <a className="link" href="#/hub/home">Hub, Home</a>.</>} rows={withForYou(withKids(placed(sharesOn(groupRows(hub, group), hub.shared)), props.resolved.values.limit === 'kids'))} shared={hub.shared} person={key} order={props.resolved.values.forYouOrder} tag={row => row.origin === 'group' ? 'This group' : undefined}
      // The group's changes to the hub's Home (learned:D-HM-1).
      changes={groupChanges(hub, group)} base={hubHome(hub)} onChanges={(home, note, undo) => edit(target => {target.home = home;}, note, undo)} scope={props.scope} from={(row, part) => whence([['hub', hubChanges(hub)]], row, part)}
      onFollow={() => edit(target => {target.home = [];}, 'Back to the hub’s Home')} followLabel="Use the hub’s Home again" above="the hub’s Home"/>}
    {tab === 'home' && <><ForYouEditor {...props} going={goingOf(key).going} goingOff={goingOf(key).off} places={withForYou(withKids(placed(groupRows(hub, group)), props.resolved.values.limit === 'kids')).filter(row => row.on && isPlace(row.id)).map(row => row.id)}/><HomeHint playback={`#/group/${id}/playback`}/></>}
    {tab === 'playback' && <PlaybackEditor {...props}/>}
    {tab === 'sources' && <SourcesEditor {...props}/>}
    {tab === 'activity' && <Activity hub={hub} groupId={id} toast={toast} live={page.live}/>}
    {tab === 'settings' && <section>
      <div className="card settings">
        <Setting title="Name"><NameField label="Group name" value={group.name} onSave={value => edit(target => {target.name = value;}, 'Renamed')}/></Setting>
        <Setting title="Pause playing" hint={group.paused ? `Nobody in ${group.name} can start anything new. They can still browse and search, and whatever they were watching plays on to the end of that film or episode, on that device.` : 'Everyone in this group can still browse and search, but nothing new plays. Their history, settings and devices stay as they are.'}><Switch label="Pause playing for the group" checked={!!group.paused} onChange={value => edit(target => {target.paused = value;}, value ? `${group.name} is paused` : `${group.name} can play again`)}/></Setting>
        <DailyLimit {...props}/>
        <Setting title="Make a copy" hint="A new group with the same Home, playback and sources. No people."><button type="button" className="ghost small" onClick={() => {const next = newGroupId(hub); update(draft => {draft.groups.push({id: next, name: `${group.name} copy`, rows: null, home: structuredClone(groupChanges(hub, group)), settings: structuredClone(group.settings)});}); toast('Group copied'); go(`/group/${next}/settings`);}}>Copy</button></Setting>
      </div>
      <button type="button" className="danger" disabled={!!members.length || hub.groups.length < 2} onClick={() => setRemoving(true)}>Remove this group</button>
      {hub.groups.length < 2 ? <p className="muted small">It’s the hub’s only group, and a hub needs one. Add another group first.</p> : !!members.length && <p className="muted small">Move or remove its people first.</p>}
    </section>}
    {removing && <Confirm title={`Remove ${group.name}?`} body="The group and its settings are deleted." action="Remove" onClose={() => setRemoving(false)} onYes={() => {update(next => {next.groups = next.groups.filter(item => item.id !== id);}); toast('Group removed'); go('/');}}/>}
  </>;
}

/* ---------- defaults for everyone ---------- */
/* The Home a new hub starts with (defaultRows), and whether the hub's own differs from it: then it can go back to it, after a
   confirm that says what is replaced. One meaning per level: the hub goes back to the starting Home, a group to the hub's, a person
   to their group's. */
const BACK_TO_START = 'The hub’s Home is replaced by the one a new hub starts with: its rows, in their order, with their names and folders. Rows added here go, and rows switched off come back on as they first were. Groups and people who follow the hub’s Home see it too; a Home with its own changes keeps them.';
export function HubPage(page: PageProps & {tab: string}) {
  const {hub, update, toast, tab} = page, props = editor(page);
  const following = hub.groups.filter(group => !anyChange(groupChanges(hub, group))).length;
  return <>
    <a className="back" href="#/">← People</a>
    <div className="page-head"><h1>Hub</h1><p className="muted">What every group starts with, where things play from, and the hub’s own setup. A group or a person can change anything for themselves.</p></div>
    <Tabs base="/hub" tab={tab} tabs={[['home', 'Home'], ['playback', 'Playback'], ['sources', 'Sources'], ['status', 'Status'], ['general', 'General']]}/>
    {/* The two keys the rows are built from sit above them (Catalogs). What the MDBList one adds is said there, so nothing
        below repeats it. */}
    {tab === 'home' && <><Catalogs hub={hub} live={page.live} toast={toast}/><HomeEditor toast={page.toast} find={link => page.live.call('POST', '/api/lists', {link})} level="hub" limit={hub.defaults.limit} listsOk={!!hub.mdblist} keyHint="It goes under Catalogs, above the rows." rows={withForYou(placed(sharesOn(hubHome(hub), hub.shared)))} shared={hub.shared} order={props.resolved.values.forYouOrder} tag={() => undefined}
      // The hub's changes to the starting Home (learned:D-HM-1).
      changes={hubChanges(hub)} base={START()} onChanges={(home, note, undo) => {update(next => {next.home = home;}); toast(note, false, undo);}} scope={props.scope} from={() => 'hub'}
      onFollow={() => {update(next => {next.home = [];}); toast('Back to the starting Home');}} followLabel="Back to the starting Home" followBody={BACK_TO_START}/><p className="muted small foot">{following} of {hub.groups.length} groups follow this Home.</p><ForYouEditor {...props} going={goingOf('').going} goingOff={goingOf('').off} places={withForYou(placed(hubHome(hub))).filter(row => row.on && isPlace(row.id)).map(row => row.id)}/><HomeHint playback="#/hub/playback"/></>}
    {tab === 'playback' && <PlaybackEditor {...props}/>}
    {tab === 'sources' && <SourcesEditor {...props}/>}
    {/* Status: how it all stands and what needs a look, with today's use and the daily budget (it was called Health until 9 Dec;
        #/hub/health still opens it). General: the hub's own settings. */}
    {tab === 'status' && <Status hub={hub} live={page.live} toast={toast} update={page.update} props={props}/>}
    {tab === 'general' && <><ServerName hub={hub} update={update} toast={toast}/><AvatarPacks hub={hub} update={update} toast={toast}/><Sleeve hub={hub} live={page.live} toast={toast}/><BackupCard hub={hub} live={page.live} toast={toast}/><Advanced live={page.live} toast={toast}/></>}
  </>;
}

/* Which AIOStreams and AIOMetadata servers the hub's setups live on. The site checks an address before keeping it. */
/* The way into the hub's own setups on AIOStreams and AIOMetadata, behind the manager's password. */
interface Door {open: string; id: string; password: string}
// Every person's own setup comes with its way in, joined or not: whoever runs the hub keeps it working (worker/api.ts, ownDoors).
interface Doors {aiostreams: Door | null; aiometadata: Door | null; own?: (Partial<Door> & {name: string; group: boolean; player?: boolean})[]}
function Advanced({live, toast}: {live: Live; toast: Toast}) {
  const [asking, setAsking] = useState(false), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [doors, setDoors] = useState<Doors | null>(null);
  const copy = (text: string) => copyText(text, toast);
  // One line a setup: what it is and a way in, its keys folded away until asked for.
  const [keys, setKeys] = useState<string | null>(null);
  const door = (key: string, title: string, found: Door | null, note: string, closed = 'Not made yet. It appears once the hub has its keys.') => <Fragment key={key}>
    <Setting title={title} hint={found ? note || undefined : closed}>
      {found && <div className="door-actions"><button type="button" className="ghost small" aria-expanded={keys === key} onClick={() => setKeys(keys === key ? null : key)}>{keys === key ? 'Hide keys' : 'Keys'}</button>
        <a className="ghost small button" href={found.open} target="_blank" rel="noreferrer" aria-label={`Open ${title}`}>Open</a></div>}</Setting>
    {found && keys === key && <dl className="creds inner door-keys"><div><dt>ID</dt><dd><code>{found.id}</code><button type="button" className="ghost small" onClick={() => copy(found.id)}>Copy</button></dd></div>
      <div><dt>Password</dt><dd><Secret value={found.password} label={`${title} password`} onCopy={() => toast('Copied')}/></dd></div></dl>}
  </Fragment>;
  const groupsOwn = (doors?.own ?? []).filter(found => found.group), peopleOwn = (doors?.own ?? []).filter(found => !found.group);
  return <section>
    <div className="section-head"><div><h2>Advanced</h2><p className="muted">Step into the setups behind your hub, on AIOStreams and AIOMetadata themselves, for anything this site doesn’t offer.</p></div></div>
    {!doors ? <div className="card settings"><Setting column title="Open the setups" hint="These are the real keys to your hub’s setups, so your password is asked for again. Anyone holding them can change the setups directly.">
      {asking ? <form className="field-row" onSubmit={event => {event.preventDefault(); setBusy(true); void live.call<Doors>('POST', '/api/hub/advanced', {password: pass}).then(found => {setDoors(found); setPass('');}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));}}>
        <input type="password" aria-label="Your password" placeholder="Your password" autoComplete="current-password" autoFocus value={pass} onChange={event => setPass(event.target.value)}/><button className="primary" disabled={busy || !pass}>Show</button></form>
        : <button type="button" className="ghost small" onClick={() => setAsking(true)}>Show</button>}</Setting></div>
    : <>
      <h3 className="sub first">Shared</h3>
      <div className="card settings">
        {door('aiostreams', 'AIOStreams', doors.aiostreams, 'Finds the streams for everyone: sources, filters, sorting and the stream label.')}
        {door('aiometadata', 'AIOMetadata', doors.aiometadata, 'The hub’s own setup: the Home everyone starts from, and its posters.')}
      </div>
      {/* What a group's or a person's setup is, said once above them rather than on every line. */}
      {!!groupsOwn.length && <><h3 className="sub">Groups</h3><p className="muted small door-about">Made on AIOMetadata while a group’s Home or looks differ from the hub’s, and removed once they don’t.</p><div className="card settings">
        {groupsOwn.map(found => door(`g:${found.name}`, found.name, found as Door, ''))}</div></>}
      {!!peopleOwn.length && <><h3 className="sub">People</h3><p className="muted small door-about">{peopleOwn.every(found => found.player) ? 'Each person’s own setup on AIOMetadata: their Home, looks, accounts and what they’ve watched. Their apps reach it through the hub.' : 'Made on AIOMetadata while someone’s Home or looks differ from their group’s, and removed once they don’t.'}{peopleOwn.every(found => found.player) ? ' Each holds that person’s own Trakt and MDBList: you can see them because the hub keeps them working. Each person sees their own.' : ''}</p><div className="card settings">
        {peopleOwn.map(found => door(`p:${found.name}`, found.name, found as Door, ''))}</div></>}
      <div className="card settings door-note"><Setting column title="Managed by the hub" hint={`The hub rewrites the things it manages each time you change something here: debrid account, the sources it lists, quality and size, languages, the stream label, people, Home rows and collections. Anything else you add there is left alone. Each person’s Home lives on their own AIOMetadata setup, listed above.`}><button type="button" className="ghost small" onClick={() => setDoors(null)}>Hide</button></Setting></div>
    </>}
  </section>;
}
/* ---------- a backup (worker/backup.ts reads and writes it; src/backup.ts seals and opens it, here in the browser) ---------- */
// What each part of a backup is, as the page says how far it has got.
const BACKUP_PARTS: Record<string, string> = {groups: 'groups', people: 'people', 'people:own': 'people', secrets: 'keys', 'secrets:own': 'keys', plays: 'Activity', sittings: 'Activity', fetches: 'Activity',
  watchlist_taps: 'Activity', sent: 'what was synced', hearts: 'what was synced', drops: 'what was synced', shared_lists: 'shared lists', 'foryou:never': 'daily rows'};
const saveFile = (text: string, name: string) => {const url = URL.createObjectURL(new Blob([text], {type: 'application/octet-stream'})), link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 10_000);};
/* Hub, General: when the last one was made, and a way to make one. */
function BackupCard({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  const [making, setMaking] = useState(false), at = hub.jobs?.backupAt, days = at ? daysAgo(new Date(at * 1000), Date.now() / 1000) : null;
  return <section>
    <div className="section-head"><div><h2>Backup</h2><p className="muted">The whole hub in one file, locked with a passphrase only you know. A new copy of this site can start from it.</p></div></div>
    <div className="card settings"><Setting title="Download a backup" hint={days === null ? 'You haven’t downloaded one yet.' : `You last downloaded one ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}.`}><button type="button" className="ghost small" onClick={() => setMaking(true)}>Download</button></Setting></div>
    {making && <BackupSheet code={hub.code} live={live} toast={toast} onClose={() => setMaking(false)}/>}
  </section>;
}
/* Making one: the manager's password again (it holds the hub's keys and everyone's app passwords) and a passphrase the site never sees,
   eight words offered or one of their own; then every page is read and the file locked here, and saved. */
/* A passphrase field no password manager fills or saves: it looks like no login (its name, no autocomplete, each manager's own
   "leave this alone"), and the form it is in names the login beside it (a username out of sight), so the hub code and password go
   where they belong and never into it. */
const NOT_A_LOGIN = {name: 'backup-words', autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': 'true', 'data-form-type': 'other'} as const;
function BackupSheet({code, live, toast, onClose}: {code: string; live: Live; toast: Toast; onClose: () => void}) {
  const [pass, setPass] = useState(''), [phrase, setPhrase] = useState(offered), [busy, setBusy] = useState('');
  const make = async () => {
    const start = await live.call<Omit<Backup, 'tables' | 'counts'> & {stamp: string; tables: string[]}>('POST', '/api/backup', {password: pass}), {stamp, tables: names, ...head} = start;
    const tables: Backup['tables'] = {}, counts: Backup['counts'] = {};
    for (const table of names) {
      setBusy(`Reading ${BACKUP_PARTS[table] ?? table}…`);
      for (let after = 0; ;) {
        const got = await live.call<{rows?: Record<string, unknown>[]; locked?: string; count: number; next: number | null}>('GET', `/api/backup/${encodeURIComponent(table)}?after=${after}&stamp=${encodeURIComponent(stamp)}`), into = tables[table] ??= {};
        if (got.rows) (into.rows ??= []).push(...got.rows); if (got.locked) (into.locked ??= []).push(got.locked); counts[table] = (counts[table] ?? 0) + got.count;
        if (got.next === null) break; after = got.next;
      }
    }
    setBusy('Locking it…');
    saveFile(await sealBackup(phrase.trim(), {...head, tables, counts}), `aiohub-${head.hub.code}-${new Date().toISOString().slice(0, 10)}.aiohub`);
  };
  return <Sheet title="Download a backup" onClose={onClose}><form className="stack" onSubmit={event => {event.preventDefault(); if (busy) return; setBusy('Starting…'); void make().then(() => {toast('Backup downloaded'); onClose();}, (error: Error) => {toast(error.message, true); setBusy('');});}}>
    <p className="muted sheet-lead">People, groups, settings, the keys the hub holds, app passwords and Activity. What only a person may see is locked inside it with this site’s own key, and Trakt sign-ins are never in it.</p>
    <input className="out-of-sight" aria-hidden="true" name="username" value={code} readOnly tabIndex={-1} autoComplete="username"/>
    <label htmlFor="backup-pass">Your password</label><input id="backup-pass" name="password" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="current-password"/>
    {/* The words offered are a suggestion: any passphrase of their own of 12 characters or more will do. */}
    <label htmlFor="backup-phrase">Passphrase for the file</label>
    <div className="field-row phrase-row"><input id="backup-phrase" {...NOT_A_LOGIN} value={phrase} onChange={event => setPhrase(event.target.value)}/><button type="button" className="ghost small" disabled={!phrase} onClick={() => copyText(phrase, toast, 'Passphrase copied')}>Copy</button><button type="button" className="ghost small" onClick={() => setPhrase(offered())}>New words</button></div>
    <p className={`small ${phrase && !strong(phrase) ? 'warn' : 'muted'}`}>{phrase && !strong(phrase) ? 'Use at least 12 characters. ' : ''}Keep it with the file, somewhere safe: without it the file can’t be opened, and nobody can get it back for you.</p>
    <p className="muted small">To use the file: on a new copy of this site with no hub yet, choose Start from a backup on its first page and give this passphrase.</p>
    <button className="primary" disabled={!!busy || !pass || !strong(phrase)}>{busy || 'Download'}</button>
  </form></Sheet>;
}
/* Starting this copy from one (first-time setup): the file opened here with its passphrase, what is in it and what does not come said, then
   put back page by page under a new password; the hub keeps its code. Only while the site has no hub (worker/api.ts, restore). */
function RestoreForm({live, toast, needCode, linkCode, onBack}: {live: Live; toast: Toast; needCode?: boolean; linkCode?: string; onBack: () => void}) {
  const [file, setFile] = useState(''), [phrase, setPhrase] = useState(''), [backup, setBackup] = useState<Backup | null>(null), [pass, setPass] = useState(''), [typed, setTyped] = useState(''), [busy, setBusy] = useState(''), code = linkCode || typed;
  const restore = async (from: Backup) => {
    const hub = {id: from.hub.id, code: from.hub.code}, {stamp} = await live.call<{stamp: string}>('POST', '/api/restore', {code, version: from.version, hub});
    let skipped = false;
    for (const [table, part] of Object.entries(from.tables)) {
      setBusy(`Putting back ${BACKUP_PARTS[table] ?? table}…`);
      for (let at = 0; at < (part.rows?.length ?? 0); at += 500) await live.call('POST', `/api/restore/${encodeURIComponent(table)}`, {stamp, hub, rows: part.rows!.slice(at, at + 500)});
      for (const locked of part.locked ?? []) skipped = !!(await live.call<{skipped?: boolean}>('POST', `/api/restore/${encodeURIComponent(table)}`, {stamp, hub, locked})).skipped || skipped;
    }
    setBusy('Finishing…'); await live.call('POST', '/api/restore/done', {stamp, hub: from.hub, password: pass}); hubCode.set(from.hub.code);
    toast(skipped ? 'Restored. What only each person may see was locked with another site’s key and is left out: those people join again with a new link.' : 'Restored');
  };
  const counted = (name: string) => backup?.counts[name] ?? 0, made = backup ? new Date(backup.made * 1000) : null;
  return <form className="stack" onSubmit={event => {event.preventDefault(); if (busy) return;
    if (!backup) {setBusy('Opening…'); void openBackup(phrase, file).then(setBackup, (error: Error) => toast(error.message, true)).finally(() => setBusy('')); return;}
    setBusy('Starting…'); void restore(backup).then(() => live.reload(), (error: Error) => {toast(error.message, true); setBusy('');});}}>
    <h1>Start from a backup</h1>
    {!backup ? <><p className="muted">A backup downloaded from a hub, and the passphrase it was made with. Everything is opened here, in this browser.</p>
      <label htmlFor="restore-file">Backup file</label><input id="restore-file" type="file" accept=".aiohub,application/octet-stream" onChange={event => {const chosen = event.target.files?.[0]; if (chosen) void chosen.text().then(setFile);}}/>
      <label htmlFor="restore-phrase">Passphrase for the file</label><input id="restore-phrase" {...NOT_A_LOGIN} value={phrase} onChange={event => setPhrase(event.target.value)}/>
      <button className="primary big" disabled={!!busy || !file || !phrase.trim()}>{busy || 'Open it'}</button></>
    : <><div className="card restore-what"><p><strong>{backup.hub.name || 'AIOHub'}</strong>, made {made!.toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'})} on {hostOf(backup.from) || 'another site'}.</p>
        <p className="muted small">{counted('people')} {counted('people') === 1 ? 'person' : 'people'}, {counted('groups')} {counted('groups') === 1 ? 'group' : 'groups'}, {counted('plays')} {counted('plays') === 1 ? 'title' : 'titles'} in Activity. The hub code stays <strong>{backup.hub.code}</strong>.</p></div>
      <p className="muted small">What doesn’t come: {backup.without.join('; ')}. What only a person may see opens only on a site with the same key as the one it came from; elsewhere it’s left out, and those people join again with a new link.</p>
      {/* Saved by a password manager as the login it is: the hub code it keeps, with this new password. */}
      <input className="out-of-sight" aria-hidden="true" name="username" value={backup.hub.code} readOnly tabIndex={-1} autoComplete="username"/>
      <label htmlFor="restore-pass">Your new password</label><input id="restore-pass" name="password" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="new-password"/>
      {needCode && !linkCode && <><label htmlFor="restore-code">Setup code</label><input id="restore-code" value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off"/></>}
      <p className="muted small">Use at least 8 characters for the password. You sign in with it and the hub code.</p>
      <button className="primary big" disabled={!!busy || pass.length < 8 || (needCode && !code.trim())}>{busy || 'Restore'}</button></>}
    <button type="button" className="link center-text" disabled={!!busy} onClick={onBack}>Back</button>
  </form>;
}
/* What the hub does on its own. On top, one line with how it stands: all its jobs on time, or how many need a look (learned:D-ST-1),
   with Show jobs; the rest shows by itself while any does. Then a bar for each person whose history is being brought in
   (worker/level.ts). Then the jobs in three groups (the apps; Trakt and MDBList; the rows), each with one line for how the group
   stands and a compact row for every job: when it last ran and when it runs next. How often each runs is behind one button.
   Every cron job has a row here (worker/index.ts). Each runs for everyone in the hub, one person at a time; a play, a change or a
   press runs it for one person. Times are the viewer's own. The manager gets counts and states only, never what anyone watched. */
const DAY_MS = 86_400_000;
/* How the background work kept up, for the whole copy (worker/index.ts; owner, 25 Dec: learned:D-ST-3). Each run is taken by one step,
   or by none when nothing had work. A time-sensitive step's work (worker/steps.ts, `late`) is something someone waits on: a sync, their
   picks, their rows, a Home change. A filler's is not (the kept copies, history, ratings, the weekly looks): fillers soak up the runs
   nothing else needs, which is their job, so how many runs they take says nothing of keeping up. What counts is how long work someone
   waits on waited for a run: for each such step, the longest that day (`waited`) against how long it may (`late`). Yesterday's is said
   from the step whose work waited longest for what it may (`line`): up to ROOM of that, kept up with room to spare; up to all of it,
   only just; past it, fell behind, with whose work it was and how long it waited. On hover (`count`), how the runs went. A warning once
   such work waited too long on each of the last BUSY_DAYS days, with what helps (`warn`, and `job` and `waited` for it):
   - 'minute': running every five minutes (`minutely` off), so running every minute is what helps (RUN_EVERY_MINUTE, worker/util.ts).
   - 'copy': still too long on days that ran every minute (more than FIVE_RUNS runs). More people than one copy keeps up with: each run
     does one person's step, whatever the plan, so a second copy is what adds runs.
   Turned on lately, days that ran every five minutes say nothing until three have run every minute. A day from before runs were counted
   by step (25 Dec 2026) says nothing either. `steps`: yesterday's runs by job, for Show jobs: the work someone waited on (`waited`),
   the work with time to spare (`spare`, a time-sensitive step's own spare work too), and the runs with nothing to do (`idle`). */
type Took = NonNullable<NonNullable<Hub['jobs']>['took']>[number];
const ROOM = 0.5, BUSY_DAYS = 3, FIVE_RUNS = 288;
export function runsOf(used: NonNullable<Hub['jobs']>['used'], took: NonNullable<Hub['jobs']>['took'], now: number, minutely = false) {
  const day = (back: number) => new Date(now - back * DAY_MS).toISOString().slice(0, 10), of = (back: number) => used?.find(row => row.day === day(back));
  const steps = (back: number) => (took ?? []).filter(row => row.day === day(back)), share = (row: Took) => row.late ? row.waited / row.late : 0;
  // (The step whose work waited longest for what it may, and whether that day's runs were counted by step: any taken, or none had work.)
  const worst = (back: number) => steps(back).filter(row => row.late).reduce<Took | null>((most, row) => !most || share(row) > share(most) ? row : most, null);
  const known = (back: number) => {const runs = of(back); return !!runs?.runs && (steps(back).length > 0 || runs.used === 0);};
  const late = (back: number) => {const row = worst(back); return known(back) && !!row && share(row) > 1;};
  const yesterday = of(1), top = worst(1), most = top ? share(top) : 0, job = top ? STEP_JOBS[top.step] ?? top.step : '', waited = top ? span(top.waited, 'h') : '';
  const days = [1, 2, 3].slice(0, BUSY_DAYS), over = days.every(late);
  // Yesterday's runs by job, the most first (steps of one job together), with how many of them didn't finish.
  const byJob = (rows: Took[]) => [...rows.reduce((all, row) => {const name = STEP_JOBS[row.step] ?? row.step, had = all.get(name) ?? {runs: 0, threw: 0}; return all.set(name, {runs: had.runs + row.runs, threw: had.threw + row.threw});}, new Map<string, {runs: number; threw: number}>())]
    .sort((a, b) => b[1].runs - a[1].runs).map(([name, count]) => ({name, ...count}));
  const waitedOn = byJob(steps(1).filter(row => row.late)), spare = byJob(steps(1).filter(row => !row.late)), sum = (rows: {runs: number}[]) => rows.reduce((all, row) => all + row.runs, 0);
  const idle = Math.max(0, (yesterday?.runs ?? 0) - (yesterday?.used ?? 0)), count = (n: number) => n.toLocaleString();
  return {line: !known(1) ? '' : most <= ROOM ? 'Background work kept up yesterday, with room to spare.' : most <= 1 ? `Background work only just kept up yesterday: ${job} waited up to ${waited} to run.` : `Background work fell behind yesterday: ${job} waited up to ${waited} to run.`,
    count: !known(1) ? '' : `Of its ${count(yesterday!.runs)} runs, ${count(sum(waitedOn))} did work someone was waiting on, ${count(sum(spare))} did work with time to spare, and ${count(idle)} had nothing to do.`,
    job, waited, steps: known(1) ? {waited: waitedOn, spare, idle} : null,
    warn: !over ? null : !minutely ? 'minute' as const : days.every(back => of(back)!.runs > FIVE_RUNS) ? 'copy' as const : null};
}
/* How often the background work runs, in words, from how many seconds apart (jobs.every). */
const paceOf = (every = 300) => every <= 60 ? 'every minute' : `every ${Math.round(every / 60)} minutes`;
/* What Trakt's waits cost today (worker/trakt.ts: the whole copy is held while Trakt asks it to wait), said from a minute in the
   site's one way of writing a length (activity.tsx, span: "45 min", "2 h"), and a warning past TRAKT_LONG. */
const TRAKT_LONG = 3 * 3600;
// Said only when it matters: an hour or more today.
export const waitedOf = (seconds = 0) => seconds < 3600 ? null : {line: `Trakt made the hub wait ${span(seconds, 'h')} today; plays reached Trakt late.`, warn: seconds > TRAKT_LONG};
/* For you: one person a background run from its hour (UTC), then the hub's apps are brought in step. Someone just added, or
   whose places, kinds of pick or limit changed, is picked for at any hour, and one row of someone who just finished something. */
// How far the picks are while several Homes are being done ("4 of 11 Homes").
const farOf = ({picked = 0, everyone = 0}: NonNullable<Hub['jobs']>) => everyone === 1 ? '1 Home' : `${Math.min(picked, everyone)} of ${everyone} Homes`;
function forYouJob(jobs: NonNullable<Hub['jobs']>, now: number, time: (ms: number) => string, day: (ms: number) => string, ran: (s: number | null) => string, waits: string) {
  const start = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T${String(jobs.forYouHour).padStart(2, '0')}:00:00Z`), picked = jobs.picked ?? 0, everyone = jobs.everyone ?? 0;
  // `picked`: the Homes with nothing left to pick (worker/foryou.ts, homesOf), so some may wait at any hour: someone's rows were changed.
  const done = picked >= everyone, waiting = !done;
  return {name: 'Daily rows', line: 'Picks your daily rows each day, after reading all you’ve watched, and keeps each day’s recommendations 60 days to tune them.', every: waits, last: `${ran(jobs.pickedAt ?? null)}${!everyone ? '' : waiting ? ` · ${farOf(jobs)}` : now >= start ? ` · ${everyone} of ${everyone} picked today` : ''}`,
    next: waiting ? 'under way' : jobs.syncing ? 'updating apps' : `next run ${day(done || now >= start ? start + DAY_MS : start)}`, busy: waiting};
}
/* Hub, Status (owner, 9 Dec: learned:D-ST-1): what needs a look first (people and servers, one card), then Today (what the hub used
   today, with the daily budget), the Servers lists, Background work, Notifications and the Refresh address (each an outside address the
   hub calls, saying whether its last call went through). Quiet when fine: Today, Background work, Notifications and the Refresh address
   each show one summary while all is well, the rest one tap away. When something isn't, Background work, Notifications and the Refresh
   address stay folded and show only what needs a look there, with its own actions (owner, 9 Dec); Today opens by itself near the
   budget. Nothing remembers it: each load starts from how things stand. */
function Status({hub, live, toast, update, props}: {hub: Hub; live: Live; toast: Toast; update?: PageProps['update']; props: EditorProps}) {
  const [now, setNow] = useState(Date.now()), seen = useSeen(live, hub.v);
  useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer);}, []);
  const leads = leadsOf(hub, seen), needs = [...needsOf(hub.people, seen?.left ?? [], seen ? seen.now * 1000 : now, hub.groups), ...lastNeeds(hub, leads)];
  return <>
    <NeedsLook needs={needs} hub={hub} servers={hub.failover?.needs} addons={hub.addonTrouble} live={live} toast={toast} update={update}/>
    <Today props={props} live={live} leads={leads}/>
    <Servers hub={hub} live={live} toast={toast}/>
    <Background hub={hub} live={live}/>
    <Notifications hub={hub} live={live} toast={toast} now={now}/>
    <RefreshAddress hub={hub} live={live} toast={toast}/>
  </>;
}
/* A job's row: its name, one plain line of what it does, how often (`every`, shown when asked), when it last ran and runs next, and
   `look` when it needs a look (a call that didn't go through, Trakt's waits today past three hours, a ready-made list gone). */
type JobRow = {name: string; line: string; every?: string; last: string; next?: string; look?: boolean; busy?: boolean};
/* The headline of how good Home is (learned:D-RC-2): of the new titles started over the last 7 days, the share from a Home row, against
   the share searched for (worker/credits.ts, start_days). Nothing before a day is counted. */
function weekOf(week: string | null | undefined) {
  let got: {starts?: number; home?: number; searched?: number} = {};
  try {got = JSON.parse(week ?? '{}') ?? {};} catch {got = {};}
  const starts = Number(got.starts) || 0, share = (n: number) => `${Math.round(100 * n / starts)}%`;
  return starts ? ` · last 7 days: ${share(Number(got.home) || 0)} of new titles started from Home, ${share(Number(got.searched) || 0)} searched for (${starts} in all)` : '';
}
function Background({hub, live}: {hub: Hub; live: Live}) {
  const jobs = hub.jobs, [now, setNow] = useState(Date.now()), [often, setOften] = useState(false);
  // Shown or folded by a tap; folded until one (owner, 9 Dec: learned:D-ST-1). Folded, what needs a look is shown all the same, below.
  const [open, setOpen] = useState(false);
  useCatchingUp(hub, live);
  useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer);}, []);
  if (!jobs) return null;
  const time = (ms: number) => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  const day = (ms: number) => {const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY_MS); return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});};
  const ran = (s: number | null) => s ? `Ran ${day(s * 1000)} at ${time(s * 1000)}` : 'Not run yet';
  const step = (jobs.every ?? 300) * 1000, next = Math.ceil((now + 1) / step) * step, from = (hour = 4) => Date.parse(`${new Date(now).toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00Z`), start = from(jobs.dailyHour), soon = `next run in ${span(Math.ceil((next - now) / 60_000) * 60)}`;
  const daily = jobs.checked === new Date(now).toISOString().slice(0, 10) ? start + DAY_MS : Math.max(start, next);
  const count = (n: number) => n.toLocaleString(), runs = runsOf(jobs.used, jobs.took, now, (jobs.every ?? 300) <= 60), waited = waitedOf(jobs.traktWaited);
  // What a node's row waits for, as the source graph declares it (src/graph.ts), its clock in the manager's own time.
  const hours = {...(jobs.forYouHour !== undefined ? {FORYOU_HOUR: String(jobs.forYouHour)} : {}), ...(jobs.recsHour !== undefined ? {RECS_HOUR: String(jobs.recsHour)} : {})}, waits = (id: NodeId) => waitsOf(id, hour => time(from(hour)), hours);
  // A Home change with no page left open to send it (worker/foryou.ts, resend): the hub's setups are saved again by the next
  // run or the one after, ahead of everything else here. While one waits, since when. After an update that changes what the
  // apps are sent, the hub sends it by itself the same way, once (catchUp, there): it counts as waiting until then.
  const apps: JobRow[] = [
    {name: 'Updating Home', line: 'When a Home changes, the apps show it within 10 minutes.', every: waits('setups'), last: jobs.syncing && jobs.syncingSince ? `Home changes waiting to reach the apps, since ${time(jobs.syncingSince * 1000)}${jobs.everyone && (jobs.picked ?? 0) < jobs.everyone ? ` · ${farOf(jobs)} picked so far` : ''}` : jobs.updating ? 'An update is waiting to reach the apps' : 'Nothing waiting',
      next: jobs.syncing || jobs.updating ? soon : 'when a Home changes'},
    // The address the manager set to be called when Home changes (worker/notice.ts): when the last call went out and how it went.
    // Called at once (the refresher makes one run a minute however many calls come: learned:L-RF-02); one marked while an app waited,
    // or a failed call's one more try (a minute on at least), is made by a run.
    // A person's copies of their Home are made again behind (worker/kept.ts) once what they watched, or a setup just saved, has settled.
    ...(jobs.keptDue === undefined ? [] : [{name: 'Homes ready to open', line: 'Makes a fresh copy of a Home after something on it changes, so it’s there when an app opens.', every: waits('kept'), last: ran(jobs.keptAt ?? null),
      next: jobs.keptDue ? `${jobs.keptDue} ${jobs.keptDue === 1 ? 'Home' : 'Homes'} to do · ${soon}` : 'when something changes'}]),
    (notice => {
      const turn = notice?.again ? Math.max(next, Math.ceil((notice.at + 60) * 1000 / step) * step) : next;
      return {name: 'Telling apps to refresh', line: 'Calls your refresh address after Home changes. Off unless you set one above.', every: waits('refresher'),
        last: lastCall(notice, now),
        next: !notice ? 'once an address is set' : notice.waiting ? `${notice.again ? 'one more try' : 'next one'} in ${span(Math.ceil((turn - now) / 60_000) * 60)}` : 'when a Home changes',
        // Its last call didn't go through, or the refresher said something needs a look (lastCall says which).
        look: !!notice?.at && !!notice.result && notice.result !== 'ok'};
    })(jobs.notice ?? null),
    // What Activity noted of anyone's watching (worker/forget.ts): for every hub at once.
    {name: 'Clearing old activity', line: 'Deletes what Activity noted of what was watched, downloaded or saved once it is half a year old, the log of each day’s recommendations after 60 days, the record of notifications sent and what was known of each stream offered after 30 days, each day’s request counts after a week, and TV sign-in codes once they end.', every: 'Once a day.', last: ran(jobs.forgotAt ?? null)},
    // The setups left on a server the hub moved away from (worker/native.ts, leaving): only once there were any.
    ...(jobs.leftDue === undefined ? [] : [{name: 'Leaving old servers', line: 'Removes the setups left on a server the hub moved away from.', every: 'Once a day for each, for up to 30 days. A person’s own waits until their history is on the new server, and their 30 days start then.', last: ran(jobs.leftAt ?? null),
      next: jobs.leftDue ? `${jobs.leftDue} to remove · ${soon}` : 'after a move'}]),
    // The hub's AIOStreams setup given to the other Streams servers listed (worker/native.ts, ready): only while some are listed.
    ...(!hub.streamsAlso?.length ? [] : [{name: 'Keeping streams ready', line: 'Keeps the stream setup on the backup the same as the one in use, so it can answer when that one fails.', every: waits('ready'), last: ran(jobs.streamsAt ?? null),
      next: jobs.streamsBehind ? `${jobs.streamsBehind} getting ready · ${soon}` : 'after a change'}]),
    // Each person's setup kept on the other Home servers listed (worker/native.ts, homesReady): only while some are listed.
    ...(!hub.homesAlso?.length ? [] : [{name: 'Keeping Homes ready', line: 'Keeps everyone’s Home setup on the backup the same as the one in use, so the hub can move everyone there at once.', every: waits('ready'), last: ran(jobs.homesAt ?? null),
      next: jobs.homesDue ? `${jobs.homesDue} ${jobs.homesDue === 1 ? 'person' : 'people'} getting ready · ${soon}` : 'after a change'}]),
    // The servers in use checked, Home moved by itself, Streams reported (worker/failover.ts): only while a list exists.
    ...(!hub.streamsAlso?.length && !hub.homesAlso?.length ? [] : [{name: 'Watching servers', line: 'Checks the servers in use, and every listed server once an hour. Moves Home to the backup when the one in use stops answering, and says when streams use another.', every: `${(jobs.every ?? 300) <= 60 ? 'Every minute' : `Every ${Math.round((jobs.every ?? 300) / 60)} minutes, and every minute while apps are failing`}. Each server on the lists once an hour.`, last: ran(jobs.last ?? null),
      next: soon}]),
    // Each stream source added by link checked (worker/addons.ts; learned:D-AD-2): only while the hub has one. What it finds is said on the
    // source's row and under Needs a look, never here: the job itself is on time whatever a source answers.
    ...(!hub.addons.some(addon => addon.custom && addon.url) ? [] : [{name: 'Checking stream sources', line: 'Asks each source you added by link for a well-known film, and tells you when one stops answering or stops finding streams.', every: 'Every 15 minutes for each source that’s on for someone. With many sources, a few each run.', last: ran(jobs.addonsAt ?? null), next: soon}]),
    // A new line under Needs a look told to the manager (worker/needs.ts): only while notifications are on, on a device or at an address.
    ...(!hub.failover?.notify && !hub.push ? [] : [{name: 'Telling you what needs a look', line: 'Sends you one notification when something new lands under Needs a look, naming the person.', every: 'Every 15 minutes at most, while notifications are on.', last: ran(jobs.needsAt ?? null), next: soon}]),
  ];
  const syncing: JobRow[] = [
    // As each person plays (worker/front.ts, through the outbox, which every run sends on), and once a day what never got there
    // (worker/sync.ts, match).
    // Needs a look only once Trakt's waits today come to more than TRAKT_LONG (warned above the jobs; a wait Trakt asks for counts in
    // full as it begins: worker/trakt.ts, hold). A short wait, which comes several times on a usual day, is said on the group's line
    // (until when) and leaves Background work folded (owner, 9 Dec: learned:D-ST-1).
    // (What waits for Trakt is said once, on the group's line, below.)
    {name: 'Trakt sync: apps to Trakt', line: 'Tells Trakt what you watch as you watch it, and once a day sends anything that didn’t get there.', every: `As each person plays, ${paceOf(jobs.every)}, and the daily send from ${time(start)}.`, last: ran(jobs.last), next: soon,
      look: !!waited?.warn},
    // Trakt sync (worker/sync.ts): in the same background run, one person each run, so each is looked at about every 20 minutes
    // while they use their apps (hourly otherwise), or longer once more than four people sync (the hub says how long; never how many).
    ...(hub.scrobble ? [{name: 'Trakt sync: Trakt to apps', line: `Every ${hub.syncEvery ?? 20} minutes while you’re using your apps, and hourly otherwise, brings in what you watched in other Trakt apps.`, every: 'One person at a time, so it takes longer once more than four people sync.', last: jobs.matching ? `${ran(jobs.matched ?? null)} · ${jobs.matching} ${jobs.matching === 1 ? 'person' : 'people'}` : 'Nobody has it on yet',
      next: jobs.matching ? soon : 'once someone turns it on'}] : []),
    {name: 'Keeping Trakt and MDBList matched', line: 'Once a day, copies between Trakt and MDBList what one has and the other is missing.', every: `Every day at ${time(start)}.`, last: ran(jobs.ran), next: jobs.checking ? 'under way' : `next run ${day(daily)}`},
    // What was watched here and a person's MDBList lacks (worker/sync.ts, leftovers): once a day each, for whoever has MDBList
    // sync on and played something since.
    {name: 'Filling gaps in MDBList', line: 'Once a day, sends MDBList anything you watched in your apps that it missed.', every: `Every day from ${time(start)}.`, last: jobs.listers ? ran(jobs.listed ?? null) : 'Nobody has MDBList sync on yet',
      next: jobs.listers ? `next run ${day(jobs.listed && new Date(jobs.listed * 1000).toISOString().slice(0, 10) === new Date(now).toISOString().slice(0, 10) ? start + DAY_MS : Math.max(start, next))}` : 'once someone does'},
    // Bringing a person's places level (worker/level.ts): once, when a sync is turned on or their setup moves to another server,
    // a little each run that nothing else needs, one person at a time.
    {name: 'Copying watch history', line: 'Once, when you turn a sync on, copies your whole history so every place starts the same.', every: 'Also after a move to another AIOMetadata server. One person at a time, a little each run.', last: `${ran(jobs.levelAt ?? null)}${jobs.levelling ? ` · ${jobs.levelling} ${jobs.levelling === 1 ? 'person' : 'people'} under way` : ''}`,
      next: jobs.levelling ? soon : 'when someone turns a sync on'},
    // A copy of each person's history on their own server (worker/history.ts), for everyone with a setup of their own: a first copy at once,
    // then half an hour after something of theirs changed and weekly regardless, a few people a run; used only when their setup has to be
    // made again. `historyToCopy`: people with no copy yet. After a move it also checks each person's history reached their new setup, and
    // sends it again until it has (worker/history.ts, verify): `historyMoving`, how many are still being brought over.
    {name: 'Keeping history safe', line: 'Keeps a locked copy of what each person watched, saved, dropped and rated on their server, so it comes back if their setup has to be made again or moves to another server. After a move, checks it reached each person’s new setup.', every: waits('history'),
      last: `${ran(jobs.historyAt ?? null)}${jobs.historyKept ? ` · ${jobs.historyKept} kept` : ''}${jobs.historyBig ? ` · ${jobs.historyBig} too big to keep now, ${jobs.historyBig === 1 ? 'its' : 'their'} last copy kept` : ''}`,
      next: jobs.historyMoving ? `${jobs.historyMoving} still being brought over · ${soon}` : jobs.historyToCopy ? `${jobs.historyToCopy} ${jobs.historyToCopy === 1 ? 'person' : 'people'} still to copy · ${soon}` : 'after someone watches or saves something'},
    // History brought from another app (worker/brought.ts): read back once each import is done, by the page that started it, or by a
    // run within minutes when that page was closed first. Shown once anyone here has brought some. Counts only, never whose.
    ...(jobs.broughtAt || jobs.broughtDue ? [{name: 'History brought in', line: 'When someone brings their history from another app, reads it once so suggestions leave out what they’ve seen.', every: 'Within minutes of each one, if its page was closed before it finished.',
      last: ran(jobs.broughtAt ?? null), next: jobs.broughtDue ? `${jobs.broughtDue} to read back · ${soon}` : 'when someone brings their history'}] : []),
    // "Sync my watchlist too" (worker/hearts.ts): in the same background run, one person each run, for whoever has
    // it on: a few titles saved or un-saved on their server to match their Trakt watchlist, and now and then their saves counted.
    ...(hub.scrobble ? [{name: 'Syncing watchlists', line: 'Keeps your apps in line with your Trakt watchlist.', every: 'One person at a time, each every 20 minutes while they’re using their apps and hourly otherwise.', last: jobs.hearting ? `${ran(jobs.hearted || null)} · ${jobs.hearting} ${jobs.hearting === 1 ? 'person' : 'people'}` : 'Nobody has it on yet',
      next: jobs.hearting ? soon : 'once someone turns it on'}] : []),
  ];
  const picks = jobs.forYouHour !== undefined ? forYouJob(jobs, now, time, day, ran, waits('picks')) : null;
  const rows: JobRow[] = [
    ...(picks ? [picks] : []),
    // Each row of someone's own lists on Trakt or MDBList (the ones they made, the ones they liked): its lists and pictures looked at again a day after the last time (shelf.ts), one person a run, and
    // sooner when someone asks or their lists changed. One due now (asked for, at 0) is under way, not due in 1970.
    {name: 'My lists rows', line: 'Updates your lists rows once a day, or when your lists change.', every: waits('shelf'), last: `${ran(jobs.shelved ?? null)}${jobs.shelves ? ` · ${jobs.shelves} ${jobs.shelves === 1 ? 'person' : 'people'}` : ''}`,
      next: typeof jobs.shelfDue === 'number' ? (jobs.shelfDue + 86_400) * 1000 > now ? `next run ${day((jobs.shelfDue + 86_400) * 1000)}` : 'under way' : 'once someone adds one'},
    // Recommended Movies and Shows where Trakt does not fill them, or under a content limit (worker/recs.ts): worked out from what
    // each person watched, one person a run and once a day each, in a run with nothing else to do. It asks TMDB with the hub's key.
    {name: 'Recommended rows', line: 'Works out your Recommended rows once a day.', every: waits('recs'), last: `${ran(jobs.recsAt ?? null)}${jobs.recs ? ` · ${jobs.recs} ${jobs.recs === 1 ? 'person' : 'people'}` : ''}`,
      next: !hub.tmdb ? 'once the hub has a TMDB key' : typeof jobs.recsDue === 'number' ? (jobs.recsDue + 86_400) * 1000 > now ? `next run ${day((jobs.recsDue + 86_400) * 1000)}` : 'under way' : hub.people.length ? soon : 'once someone is added'},
    // Once a day, the day before (worker/credits.ts): which row led to each new title someone started, the last 7 days' share from
    // Home (learned:D-RC-2), and where each person watches, worked out again (worker/where.ts).
    {name: 'Measuring what Homes show', line: 'Works out how each new title someone started was found: a row on their Home, a search, Continue Watching, and whether someone else here started it first. Also notes where each person watches, for the Trending rows.', every: 'Once a day, just after midnight UTC, for the day before.',
      last: `${ran(jobs.creditsAt ?? null)}${typeof jobs.creditsStarts === 'number' ? ` · ${jobs.creditsStarts} new ${jobs.creditsStarts === 1 ? 'title' : 'titles'} started: ${jobs.creditsOwed ?? 0} from a row, ${jobs.creditsSearched ?? 0} searched for, ${jobs.creditsContinued ?? 0} carried on, ${jobs.creditsSpread ?? 0} after someone else here` : ''}${weekOf(jobs.creditsWeek)}${jobs.creditsMoved ? ` · ${jobs.creditsMoved} ${jobs.creditsMoved === 1 ? 'person’s country' : 'people’s countries'} changed` : ''}`},
    // Up Next and New for you as far as the hub works them out (worker/ahead.ts): which episodes and watchlist films have come
    // out, looked up one person a run and once a day each, in a run with nothing else to do, and again after they finish
    // something. It asks TMDB with the hub's key. For people without Trakt it is all of both rows; for people with Trakt, only
    // what their MDBList or their watching here adds to Trakt's own, and nothing for someone with neither.
    {name: 'Up Next and New for you', line: 'Finds new episodes and films for these rows once a day.', every: waits('ahead'), last: `${ran(jobs.aheadAt ?? null)}${jobs.aheads ? ` · ${jobs.aheads} ${jobs.aheads === 1 ? 'person' : 'people'}` : ''}`,
      next: !hub.tmdb ? 'once the hub has a TMDB key' : typeof jobs.aheadDue === 'number' ? (jobs.aheadDue + 86_400) * 1000 > now ? `next run ${day((jobs.aheadDue + 86_400) * 1000)}` : 'under way' : 'once someone turns one on'},
    // The ratings a content limit goes by, for the rows the hub makes itself (worker/limit.ts: their country's, the US's, the
    // title's own country's): a row read under Kids or Teens notes the titles it has no ratings for, and a run with nothing else
    // to do looks a few of them up on TMDB with the hub's key, one person a run. Until then such a title is left out of their rows.
    {name: 'Ratings for content limits', line: 'Looks up ratings so Kids and Teens rows can show new titles.', every: waits('ratings'), last: ran(jobs.ratedAt ?? null),
      next: !hub.tmdb ? 'once the hub has a TMDB key' : jobs.rating ? `${jobs.rating} ${jobs.rating === 1 ? 'title' : 'titles'} to look up · ${soon}` : 'when a new title turns up'},
    // Once a week, which titles the ready-made worlds and studios rows hold (worker/suggest.ts), for "Because you watched" in Add row.
    // Once a day, what is going on in film (worker/moments.ts), for everyone's Right now row: TMDB with the hub's key, Wikidata and
    // Wikipedia's page counts with none. Nothing anyone watches is read or sent.
    {name: 'What’s going on in film', line: 'Looks up big releases and who is being remembered, for the daily rows.', every: waits('moments'), last: `${ran(jobs.momentsAt ?? null)}${picks?.busy && jobs.momentsAt ? ` · on ${farOf(jobs)}` : ''}`, next: !hub.tmdb ? 'once the hub has a TMDB key' : picks?.busy && jobs.momentsAt ? 'being picked for' : undefined},
    // Once a day, what each service's and each genre's folder lists (worker/services.ts), from TMDB with the hub's key (a genre's once a
    // week) and public charts and lists: a few folders a run, only those some Home shows.
    // With the folders the last day's round made without every source answering (worker/services.ts, `missed`).
    {name: 'Services and Genres', line: 'Works out what’s on top on each streaming service, and what each genre folder starts with, for the Services and Genres rows.', every: waits('services'), last: `${ran(jobs.servicesAt ?? null)}${jobs.servicesOf ? ` · ${jobs.servicesOf - Math.min(jobs.servicesOf, jobs.servicesLeft ?? 0)} of ${jobs.servicesOf} done` : ''}${jobs.servicesMissed?.length ? ` · not every source answered for ${said(jobs.servicesMissed)}` : ''}`,
      next: !hub.tmdb ? 'once the hub has a TMDB key' : jobs.servicesOf === 0 ? 'once one of those rows is on for someone without a content limit' : jobs.servicesLeft ? 'under way' : undefined},
    {name: 'Ready-made rows', line: 'Learns which titles each ready-made row holds, so Add a row can say “Because you watched or saved …”.', every: waits('titles'), last: ran(jobs.titlesAt ?? null)},
    // Each person's year in review (worker/year.ts, yearStep; learned:D-YR-1): from 19 Dec to 31 Jan, one person a run, once a day each, reading
    // their Trakt history for the year a few pages at a time; and the one notification about it on 26 Dec (yearTold).
    {name: 'Year in review', line: 'Works out each person’s year from their Trakt history and what they watched in their apps. It shows on their Activity from 26 Dec, and its ten titles take their first daily row until 10 Jan.', every: 'From 19 Dec to 31 Jan, one person at a time, once a day each. After the year ends, once more, then it’s kept as it was.',
      last: `${ran(jobs.yearAt ?? null)}${jobs.yearMade ? ` · ${jobs.yearMade} ${jobs.yearMade === 1 ? 'person' : 'people'}` : ''}`},
    {name: 'Telling people their year is ready', line: 'Sends each person with a real year to show one notification, if they turned notifications on.', every: 'Once, on 26 Dec from 7 PM in the hub’s time: your browser’s time zone.',
      last: jobs.yearTold ? `${ran(jobs.yearToldAt ?? null)} · ${jobs.yearTold} ${jobs.yearTold === 1 ? 'person' : 'people'}` : 'Not sent yet'},
    // "<title> Is Now Available" (worker/available.ts; learned:D-NT-3): one person a run, once a day each, for whoever has notifications on.
    {name: 'Telling people a saved film is out', line: 'Sends one notification when a film on someone’s watchlist that wasn’t out yet can be played, if they turned notifications on.', every: 'One person at a time, once a day each.',
      last: `${ran(jobs.availableAt ?? null)}${jobs.availableTold ? ` · ${jobs.availableTold} ${jobs.availableTold === 1 ? 'film' : 'films'} told so far` : ''}`},
    // Whether the lists under the ready-made folders and rows are still there and hold something (worker/listcheck.ts): those that aren't, named.
    {name: 'Ready-made lists', line: 'Checks that the lists behind the ready-made folders and rows are still there and not nearly empty.', every: waits('lists'),
      last: `${ran(jobs.listsAt ?? null)}${!jobs.listsChecked ? '' : `${jobs.listsBad?.length ? ` · ${jobs.listsBad.length} gone or nearly empty: ${jobs.listsBad.join(', ')}` : ''}${jobs.listsUnknown ? ` · ${jobs.listsUnknown} didn’t answer` : ''}${!jobs.listsBad?.length && !jobs.listsUnknown ? ' · all there' : ''}`}`, next: !hub.mdblist ? 'once the hub has an MDBList key' : jobs.listsLeft ? 'under way' : undefined, look: !!jobs.listsChecked && !!jobs.listsBad?.length},
  ];
  const levels = hub.people.filter(person => person.level && !person.left), away = hub.people.filter(person => person.left);
  // What waits for Trakt, said here and nowhere else on Status: it goes by itself, so it is never a Needs a look line (src/data.ts,
  // needsOf; owner, 11 Dec: learned:D-ST-2). The changes waiting to reach it (the outbox, every person's), or, with none, anyone whose
  // look at Trakt it did not answer (their sync failing for that alone: not refused, not signed out, not MDBList). Before history being
  // brought in, which has its own card with each person's bar under the line.
  const changes = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'change' : 'changes'}`;
  const unanswered = hub.people.some(person => !person.left && !person.history?.again && !!person.matching?.on && !!person.matching.failing && (person.matching.why ?? '').startsWith('Trakt') && !refusedOf(person.matching.why));
  const groups = [
    {name: 'Apps', state: jobs.syncing || jobs.updating ? 'Changes are on their way to the apps.' : 'The apps are up to date.', rows: apps},
    // Trakt asked the hub to wait (worker/trakt.ts, traktPause): nothing goes to Trakt for anyone until then, so it is said first.
    {name: 'Trakt and MDBList', state: (jobs.traktUntil ?? 0) * 1000 > now ? `Trakt asked us to wait until ${time(jobs.traktUntil! * 1000)}. ${jobs.waiting ? `${changes(jobs.waiting)} go to Trakt by themselves then.` : 'Nothing goes to Trakt before then.'}`
      : jobs.waiting ? `${changes(jobs.waiting)} waiting for Trakt. They go by themselves.`
      : unanswered ? 'Trakt isn’t answering just now. The hub tries again by itself.'
      : levels.length ? `Copying watch history for ${levels.length} ${levels.length === 1 ? 'person' : 'people'}.`
      : jobs.matching || jobs.listers ? 'Everything is up to date.' : 'Nobody has a sync on yet.', rows: syncing,
      // Someone's history copy stopped for now, or not yet back in their apps: they put themselves right, so they are said here, a line
      // each, and never under Needs a look (src/data.ts, backgroundNotes; owner, 11 Dec: learned:D-ST-2).
      notes: backgroundNotes(hub.people, now)},
    {name: 'Rows', state: picks?.busy ? `Daily rows: ${farOf(jobs)}.` : 'Everyone’s rows are up to date.', rows},
  ];
  // The summary, always shown: how many jobs need a look (a row flagged `look`, marked with a dot below), else falling behind (the
  // warning above the jobs), else all on time; and when the last run was. Folded, the jobs that need a look and the two warnings are
  // shown under it as they are in the whole list, the rest behind Show jobs; it never opens by itself.
  const all = groups.flatMap(group => group.rows), looks = all.filter(row => row.look), last = jobs.last ? ` · last ran at ${time(jobs.last * 1000)}` : '';
  const top = !jobs.last ? `The hub hasn’t run yet. It runs ${paceOf(jobs.every)} once it’s live.` : looks.length ? `${looks.length} ${looks.length === 1 ? 'job needs' : 'jobs need'} a look${last}` : runs.warn ? `Falling behind${last}` : `All ${all.length} jobs on time${last}`;
  const jobRow = (row: JobRow) => <li key={row.name} className={row.look ? 'look' : undefined}><div className="job">
    <div><h3>{row.look && <span className="dot warn" aria-hidden="true"/>}{row.name}</h3></div>
    <p>{row.line}</p>
    {often && row.every && <p className="small">{row.every}</p>}
    <div className="muted small"><span>{row.last}</span><span>{row.next}</span></div>
  </div></li>;
  const behind = runs.warn && <p className="notice background-runs" role="status"><span>The background work is falling behind: on each of the last {BUSY_DAYS} days, work someone was waiting for waited too long to run (yesterday {runs.job}, up to {runs.waited}){runs.warn === 'minute' ? '. Running it every minute (RUN_EVERY_MINUTE) lets it keep up.' : ', even running every minute. Moving some people to a hub on a second copy of the site lets it keep up.'}</span></p>;
  // Yesterday's runs by job (worker/index.ts, util.ts TOOK): the work someone was waiting on, then the work with time to spare, so the
  // fillers read as fillers, and the runs with nothing to do.
  const jobsSaid = (rows: {name: string; runs: number; threw: number}[]) => rows.map(row => `${row.name} ${count(row.runs)}${row.threw ? ` (${count(row.threw)} didn’t finish)` : ''}`).join(' · ');
  const tookLines = runs.steps && <div className="muted small background-took">
    {runs.steps.waited.length > 0 && <p>Yesterday’s runs, for work someone was waiting on: {jobsSaid(runs.steps.waited)}.</p>}
    {runs.steps.spare.length > 0 && <p>{runs.steps.waited.length > 0 ? 'For' : 'Yesterday’s runs, for'} work with time to spare: {jobsSaid(runs.steps.spare)}.</p>}
    {runs.steps.idle > 0 && <p>{runs.steps.waited.length || runs.steps.spare.length ? 'With' : 'Yesterday’s runs, with'} nothing to do: {count(runs.steps.idle)}.</p>}
  </div>;
  const traktLine = waited && <p className={waited.warn ? 'notice background-trakt' : 'muted small background-trakt'} role="status">{waited.warn ? <span>{waited.line} That is more than usual: until each wait ends nothing goes to Trakt.</span> : waited.line}</p>;
  return <section className="background">
    <div className="section-head"><div><h2>Background work</h2><p className="muted">The hub does these by itself for everyone, one person at a time. Buttons on a person’s own page act for that person only, right away.</p></div></div>
    <div className="background-summary"><p className="background-state" role="status">{top}</p>
      <button type="button" className="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide jobs' : 'Show jobs'}</button></div>
    {!open && <>
      {behind}
      {waited?.warn && traktLine}
      {looks.length > 0 && <ul className="accounts jobs background-looks">{looks.map(jobRow)}</ul>}
    </>}
    {open && <>
      {/* Anyone who left the hub (worker/api.ts, leave): every job passes them by until they are brought back, and nothing of theirs counts below. */}
      {away.length > 0 && <p className="muted small background-away">{said(away.map(person => person.name))} left the hub: nothing is made or synced for them until they are brought back.</p>}
      {/* How much of its runs the background work needed: yesterday's in a line, the count on hover; a warning instead once it is falling behind. */}
      {!runs.warn && runs.line && <p className="muted small background-day" title={runs.count}>{runs.line}</p>}
      {behind}
      {tookLines}
      {traktLine}
      {levels.length > 0 && <div className="card levels"><h3>Copying watch history</h3>
        <ul>{levels.map(person => {const level = person.level!, share = level.total ? Math.min(100, Math.round(level.done / level.total * 100)) : 0;
          return <li key={person.id}><div className="level-head"><span>{person.name}</span><span className="muted small">{level.total ? `${count(level.done)} of ${count(level.total)}` : 'Getting started'}</span></div>
            <span className="bar" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={`${person.name}: ${share}% done`}><i style={{width: `${share}%`}}/></span></li>;})}</ul></div>}
      {groups.map(group => <div key={group.name} className="job-group">
        <div className="group-head"><h3>{group.name}</h3><p className="muted small">{group.state}</p>{'notes' in group && group.notes?.map(note => <p key={note} className="muted small group-note">{note}</p>)}</div>
        <ul className="accounts jobs">{group.rows.map(jobRow)}</ul>
      </div>)}
      <button type="button" className="link small" aria-expanded={often} onClick={() => setOften(!often)}>{often ? 'Hide how often each runs' : 'How often each runs'}</button>
    </>}
  </section>;
}
/* Today, on Status (the manager's only; owner, 9 Dec: learned:D-ST-1): what the hub used today and the most it may use, in one section.
   On top, this hub's requests so far today (worker/requests.ts, todayOf), against the daily budget when there is one, with its bar and
   when it starts again. Then by person, each against their own daily limit, then by app, each with its part of the whole as a bar and
   a percent. At the foot, the settings: the daily budget (budgetOf: the site's allowance (DAILY_REQUESTS), when it has one, is the budget
   unless a smaller number is set here; with neither, nothing is limited) and the daily limit each person starts with (DailyLimit).
   Quiet when fine: the whole, and only those near their limit (NEAR of it) or past it; the rest behind one button. Open by itself while
   the hub is near or past its budget, and then, under the hub's own count, Add 10% today for the hub (AddHubToday: the rule Needs a look
   offers it by, hubNear or reached), said in place once pressed and kept there until the page is left. The counts are every request, one
   by one, as written (worker/requests.ts: a running copy writes its own within seconds of a quiet spell, or every 20; learned:D-CO-9), so
   each is said as it is. */
const APP_NAMES: Record<string, string> = {site: 'This site', other: 'Other'}, NEAR = 0.8;
function Today({props, live, leads}: {props: EditorProps; live: Live; leads: Map<string, Lead>}) {
  const {hub, update, toast} = props, {apps, people} = hub.today ?? {apps: [], people: []}, total = apps.reduce((sum, app) => sum + app.count, 0), budget = budgetOf(hub);
  const extra = hub.today?.extra ?? 0, whole = budget + extra, site = hub.allowance ?? 0, names = new Map(hub.people.map(person => [person.id, person.name]));
  // Shown or folded by a tap; until one, it follows how things stand: open while the hub is near its budget or past it.
  const [asked, setAsked] = useState<boolean | null>(null), open = asked ?? (budget > 0 && (!!hub.reached || total >= whole * NEAR));
  const [hubSaid, setHubSaid] = useState(''), hubMore = budget > 0 && (!!hub.reached || hubNear(total, whole) || !!hubSaid);
  // Each person's own daily limit (their share, as it comes down from the hub and their group, of the budget): their line is
  // measured against it. With none, how many they made and no bar.
  const limitFor = (id: string) => {const person = hub.people.find(item => item.id === id); return person ? shareLimit(resolve(hub, hub.groups.find(group => group.id === person.groupId), person).values.dailyShare ?? 0, budget) : 0;};
  const line = (key: string, name: ReactNode, label: string, count: number, all: number, hint?: string) => {const share = all ? Math.round(count / all * 100) : 0;
    return <li key={key}><div className="level-head"><span>{name}</span><span className="muted small">{count.toLocaleString()} · {share}%</span></div>
      <span className="bar" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={`${label}: ${share}%`}><i style={{width: `${share}%`}}/></span>{hint && <p className="muted small">{hint}</p>}</li>;};
  // (Someone whose lead runs out their limit is shown with Today folded too, as someone near it is: leadsOf.)
  const counted = people.map(person => {const own = limitFor(person.id); return {...person, cap: own + (own ? person.extra ?? 0 : 0)};}), shown = open ? counted : counted.filter(person => person.cap && (person.count >= person.cap * NEAR || !!leads.get(person.id)?.out));
  // Those whose apps have asked nothing today.
  const uncounted = hub.people.length > people.length, share = budget ? Math.min(100, Math.round(total / whole * 100)) : 0;
  // Today's pace (worker/requests.ts, paceOf; learned:D-CO-4): a faint stretch of the bar to where the day ends if the rest of it goes as
  // this hub's days usually do, once enough of the day is done to say; and a line of its own only when that is past the budget.
  const pace = budget > 0 ? hub.today?.pace : null, ends = pace ? Math.min(100, Math.round(pace.end / whole * 100)) : 0, out = pace?.out && !hub.reached ? pace.out : 0;
  return <section className="today-section">
    <div className="section-head"><div><h2>Today</h2><p className="muted">What the hub has used today, and the most it may use.</p></div></div>
    <div className="card today">
      <h3>{total ? `${total.toLocaleString()}${budget ? ` of ${whole.toLocaleString()}` : ''} used today` : 'Nothing counted yet today'}</h3>
      {budget > 0 && total > 0 && <span className="bar" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={`${share}% of today’s budget used${ends > share ? `, about ${ends}% by the end of the day at today’s pace` : ''}`}>{ends > share && <b className="pace" style={{width: `${ends}%`}}/>}<i style={{width: `${share}%`}}/></span>}
      {out > 0 && <p className="today-pace">{paceSaid(out, Date.now() / 1000)}</p>}
      {hubMore && <div className="today-more">{hubSaid && <span className="small added-today" role="status">{hubSaid}</span>}<AddHubToday live={live} toast={toast} again={!!hubSaid} onAdded={setHubSaid}/></div>}
      <p className="muted small">{budget && extra ? `${extra.toLocaleString()} added today. ` : ''}Starts again {resetIn()}.</p>
      {hub.reads && (open || hub.reads.past) && <p className="muted small">{readsToday(hub.reads)}</p>}
      {shown.length > 0 && <><h4>By person</h4><ul>{shown.map(person => {
        // (Someone counted today and removed since: never their id in place of a name, learned:D-PE-14.)
        const name = names.get(person.id), link = name ? <a className="link" href={`#/person/${person.id}`}>{name}</a> : 'Someone removed', {cap} = person;
        if (!cap) return <li key={person.id}><div className="level-head"><span>{link}</span><span className="muted small">{person.count.toLocaleString()} · no limit</span></div></li>;
        // Near their limit (NEAR of it) or past it, the manager can give them a tenth more for today (AddToday).
        // Their lead (leadsOf; learned:D-CO-7): a faint stretch to where it ends, and, when that runs out their limit, one line; Add 10% today
        // beside it only for a play (Fable, 30 Dec: for an app left or busy, more for today feeds it), else past NEAR as ever.
        const used = Math.min(100, Math.round(person.count / cap * 100)), who = hub.people.find(item => item.id === person.id), lead = leads.get(person.id), ends = lead ? Math.min(100, Math.round(lead.end / cap * 100)) : 0;
        const more = who && (person.count >= cap * NEAR || (lead?.kind === 'playing' && !!lead.out));
        return <li key={person.id}><div className="level-head"><span>{link}</span><span className="muted small">{person.count.toLocaleString()} of {cap.toLocaleString()}{person.extra ? `, ${person.extra.toLocaleString()} added today` : ''}</span></div>
          <span className="bar" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} aria-label={`${name}: ${used}% of their daily limit used${lead && ends > used ? `, about ${ends}% ${leadTo(lead)}` : ''}`}>{lead && ends > used && <b className="pace" style={{width: `${ends}%`}}/>}<i style={{width: `${used}%`}}/></span>
          {lead?.out ? <p className="today-pace lead-line">{leadSaid(lead, Date.now() / 1000, 'their')}</p> : null}
          {more && <div className="today-more"><AddToday person={who} live={live} toast={toast}/></div>}</li>;})}{open && uncounted && <li className="muted small">Everyone else: nothing yet today</li>}</ul></>}
      {open && apps.length > 0 && <><h4>By app</h4><ul>{apps.map(app => {const name = APP_NAMES[app.app] ?? app.app; return line(app.app, name, name, app.count, total, app.app === 'other' ? 'Posters and the like, asked for by apps that don’t say which they are.' : undefined);})}</ul></>}
      <button type="button" className="link small today-toggle" aria-expanded={open} onClick={() => setAsked(!open)}>{open ? 'Show less' : 'Show everyone, apps and the budget'}</button>
    </div>
    {open && <>
      <p className="muted small today-about">The most this hub uses in a day. Once it’s reached, nothing new plays until the day starts again, {resetIn()}; browsing still works. A daily limit is a person’s share of it.</p>
      <div className="card settings">
        {/* Changed once it differs from what a new hub starts with (STARTING_BUDGET); none, the field cleared, is a choice too. */}
        <Setting title="Daily budget" hint={`${site ? `This site allows ${site.toLocaleString()} a day. A smaller number here counts instead.` : 'Empty for no budget.'} ${budget ? `Now ${budget.toLocaleString()} requests a day.` : 'With no budget, nothing is limited.'}`}
          scope={{level: 'hub', names: {hub: '', group: ''}}} changed={(hub.budget ?? 0) !== STARTING_BUDGET} onReset={() => {update(next => {next.budget = STARTING_BUDGET;}); toast('Back to the default');}}>
          <NumberField value={hub.budget ?? 0} label="Daily budget in requests" empty={site ? site.toLocaleString() : 'No budget'} onSave={value => {update(next => {next.budget = value;}); toast(value ? 'Daily budget saved' : 'No daily budget');}}/></Setting>
        <DailyLimit {...props}/>
      </div>
    </>}
  </section>;
}
/* "Use the sleeve’s…" (worker/sleeveback.ts; learned:D-TV-8): on a person's own page, while the hub's sleeve sets app settings
   (`name`, the sleeve's). The row says what happens today: the sleeve starts their apps with a few settings, and theirs win. Pressing
   it reads their apps' settings once, then and only then, and lists each of theirs that differs from the sleeve's. Apply clears
   those, so their apps follow the sleeve there; each app takes it up as it next starts. Nothing to undo: any of them can be chosen
   again in the app. */
function SleeveBack({name, live, toast, me}: {name: string; live: Live; toast: Toast; me: string}) {
  const [open, setOpen] = useState(false);
  return <>
    <Setting title={`${name}’s settings`} hint={`${name} starts your apps with a few settings of its own. Where you’ve chosen your own, yours is used.`}>
      <button type="button" className="ghost small" onClick={() => setOpen(true)}>Use the sleeve’s…</button></Setting>
    {open && <SleevePreview name={name} live={live} toast={toast} me={me} onClose={() => setOpen(false)}/>}
  </>;
}
/* `differ`: each of theirs that differs, in the app's own words (`label` where it is, `yours` and `sleeves` the values), `was` as the app
   keeps it; `devices`: the sleeve's settings kept on each device, by where they are. */
interface SleeveSeen {name: string; differ: {key: string; label: string; yours: string; sleeves: string; was: string}[]; devices: string[]}
function SleevePreview({name, live, toast, me, onClose}: {name: string; live: Live; toast: Toast; me: string; onClose: () => void}) {
  const [seen, setSeen] = useState<SleeveSeen | null>(null), [busy, setBusy] = useState(false), at = `/api/people/${encodeURIComponent(me)}/sleeve`;
  useEffect(() => {void live.call<SleeveSeen>('GET', at).then(setSeen, error => {fail(toast)(error); onClose();});}, []);
  const sleeve = seen?.name ?? name;
  const apply = () => {
    if (!seen || busy) return; setBusy(true);
    void live.call<{cleared: number}>('POST', at, {shown: Object.fromEntries(seen.differ.map(one => [one.key, one.was]))}).then(({cleared}) => {
      toast(cleared ? `${cleared} ${cleared === 1 ? 'setting now follows' : 'settings now follow'} ${sleeve}. Each app takes ${cleared === 1 ? 'it' : 'them'} up the next time it starts.` : `Nothing changed: you’ve chosen these again in an app since.`);
      onClose();
    }, error => {fail(toast)(error); setBusy(false);});
  };
  const many = (seen?.devices.length ?? 0) > 1, device = seen?.devices.length ? <p className="muted small">{seen.devices.join(', ')} {many ? 'are' : 'is'} kept on each device, so {many ? 'they stay' : 'it stays'} as each device has {many ? 'them' : 'it'}.</p> : null;
  return <Sheet title={`${sleeve}’s settings`} onClose={onClose}>
    {!seen ? <p className="muted sheet-lead" role="status">Reading your apps’ settings…</p>
      : !seen.differ.length ? <div className="stack sleeve-back">
        <p className="sheet-lead">Your apps already use {sleeve}’s settings.</p>{device}
        <div className="split"><button type="button" className="primary" onClick={onClose}>Close</button></div>
      </div>
      : <div className="stack sleeve-back">
        <p className="muted sheet-lead">Where yours differ from {sleeve}’s. Apply, and your apps use {sleeve}’s for these.</p>
        <ul className="sleeve-diff">{seen.differ.map(one => <li key={one.key}><strong>{one.label}</strong>: yours {one.yours} → {sleeve}’s {one.sleeves}</li>)}</ul>
        {device}
        <div className="split"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={apply}>{busy ? 'Applying…' : 'Apply'}</button></div>
      </div>}
  </Sheet>;
}
/* A member's own bar under You, Daily limit (worker/api.ts, state, ownToday; owner, 30 Dec: learned:D-CO-7): how much of their limit today
   has used, with their lead's faint stretch and, when it runs out their limit, its line in their words (src/data.ts, leadSaid). Shares of
   their own limit alone: never a count, never the hub's budget (learned:D-UI-1). Drawn again every 30 seconds, so "in about 5 hours"
   counts down. */
function OwnToday({hub}: {hub: Hub}) {
  const [now, setNow] = useState(Date.now()); useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer);}, []);
  const own = hub.ownToday;
  if (!own) return null;
  const {used, lead} = own, ends = lead && lead.ends > used ? lead.ends : 0, whole = lead ? {...lead, end: 0} : null;
  return <div className="own-today"><span className="bar" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} aria-label={`Today: ${used}% of your daily limit used${whole && ends ? `, about ${ends}% ${leadTo(whole)}` : ''}`}>{ends > 0 && <b className="pace" style={{width: `${ends}%`}}/>}<i style={{width: `${used}%`}}/></span>
    {whole?.out ? <p className="lead-line">{leadSaid(whole, now / 1000, 'your')}</p> : null}</div>;
}
/* The accents' names, as the swatches are read out (Account, Appearance). */
const ACCENT_NAMES: Record<string, string> = {violet: 'Violet', amber: 'Amber', sky: 'Sky', teal: 'Teal', rose: 'Rose'};
/* The accent's swatches: one radio group, so Tab stops at the chosen one and the arrow keys move between them, as radios do; the
   chosen one's name is shown, as its colour alone would not tell everyone. */
function Accents({value, onChange}: {value: Accent; onChange: (accent: Accent) => void}) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key];
    if (!step) return;
    event.preventDefault(); const to = (ACCENTS.indexOf(value) + step + ACCENTS.length) % ACCENTS.length;
    onChange(ACCENTS[to]); (event.currentTarget.children[to] as HTMLElement).focus();
  };
  return <div className="accents"><div className="swatches" role="radiogroup" aria-label="Accent" onKeyDown={move}>{ACCENTS.map(accent => <button key={accent} type="button" role="radio" aria-checked={value === accent} tabIndex={value === accent ? 0 : -1} aria-label={ACCENT_NAMES[accent]} title={ACCENT_NAMES[accent]} className={`swatch swatch-${accent}`} onClick={() => onChange(accent)}/>)}</div>
    <small aria-hidden="true">{ACCENT_NAMES[value]}</small></div>;
}
/* How the site looks, for whoever is signed in: the manager's under Account, a person's own under You. */
function Appearance({hub, update}: {hub: Hub; update: PageProps['update']}) {
  return <>
    <h3 className="sub">Appearance</h3>
    <div className="card settings"><Setting title="Theme"><Segments label="Theme" value={hub.me.theme} onChange={value => update(next => {next.me.theme = value;})} options={[{value: 'dark', label: 'Dark'}, {value: 'light', label: 'Light'}, {value: 'auto', label: 'Match device'}]}/></Setting>
    <Setting title="Accent" hint="The colour of links, bars, buttons and switches. Only on your own screens."><Accents value={hub.me.accent ?? 'violet'} onChange={accent => update(next => {next.me.accent = accent;})}/></Setting></div>
  </>;
}
/* The name player apps and Trakt show for this hub. */
function ServerName({hub, update, toast}: {hub: Hub; update: PageProps['update']; toast: Toast}) {
  const shown = hub.serverName || 'AIOHub';
  return <section>
    <div className="section-head"><div><h2>Name</h2><p className="muted">What apps and Trakt call this hub. It’s the same for everyone, because apps read it before anyone signs in.</p></div></div>
    <div className="card settings">
      {/* Changed once it names the hub other than AIOHub; back to the default, it is stored empty, as a hub starts. */}
      <Setting title="Server name" hint="Leave it as AIOHub, or make it yours." scope={{level: 'hub', names: {hub: '', group: ''}}} changed={shown.trim() !== 'AIOHub'}
        onReset={() => {update(next => {next.serverName = '';}); toast('Back to the default. Apps show it the next time they connect.');}}>
        <NameField label="Server name" value={shown} maxLength={40} onSave={value => {update(next => {next.serverName = value;}); toast('Saved. Apps show it the next time they connect.');}}/>
      </Setting>
    </div>
  </section>;
}
/* Where the Picture sheet gets its avatars (learned:D-PX-2, D-PX-3): the hub's manifests, in order, a pack in two of them shown from the
   first. Each is named as the Picture sheet names it, by its manifest's own name, else its host, or the default gallery's own name
   (src/avatars.ts, sourceLabel). Read once on this page; the preview reads nothing on opening a page, so it shows the gallery's name. Reordered by the grip as every list on the site is (a pointer, a finger, or the keyboard), removed with Remove, and back to the
   default list with the reset beside the heading, shown only once it differs, as any hub setting's. Each change saves at once. An address
   is read before it is added (worker/api.ts, the avatars route), and what it holds is said. */
function AvatarPacks({hub, update, toast}: {hub: Hub; update: PageProps['update']; toast: Toast}) {
  const sources = hub.avatarSources ?? [AVATAR_GALLERY_URL], [draft, setDraft] = useState('');
  const [, setNamed] = useState(0);
  const usual = sources.length === 1 && sources[0] === AVATAR_GALLERY_URL, full = sources.length >= AVATAR_SOURCES_MAX;
  useEffect(() => {
    if (SAMPLE) return;
    let alive = true;
    void Promise.all(sources.filter(url => !sourceNames.has(url)).map(readSource)).then(read => {if (alive && read.length) setNamed(count => count + 1);});
    return () => {alive = false;};
  }, [sources.join(' ')]);
  const nameOf = (url: string) => sourceLabel(url, sourceNames.get(url));
  const save = (next: string[], note: string, undo = true) => {const was = sources; update(change => {change.avatarSources = next;}); toast(note, false, undo ? () => update(change => {change.avatarSources = was;}) : undefined);};
  // What went wrong is thrown, for the form to say (AddRow).
  const typed = draft.trim(), ready = isAvatarUrl(typed) && !full;
  const add = async () => {
    let address = typed; try {address = new URL(typed).href;} catch {/* isAvatarUrl read it */}
    if (sources.includes(address)) throw new Error('That source is already on the list.');
    let res: Response;
    try {res = await own(`${AVATAR_PACKS_URL}?url=${encodeURIComponent(address)}`, {signal: AbortSignal.timeout(15000)});} catch {throw new Error('Couldn’t read that address just now.');}
    if (!res.ok) {const got = await res.json().catch(() => null) as {message?: unknown} | null; throw new Error(typeof got?.message === 'string' ? got.message : 'Couldn’t read that address just now.');}
    const read = readManifest(await res.text().catch(() => ''), address);
    if (!read) throw new Error('No avatar packs were found there. A source is a packs.json list of packs, each with pictures.');
    sourceNames.set(address, read.name);
    const count = read.packs.length;
    save([...sources, address], `Added ${sourceLabel(address, read.name)}: ${count} ${count === 1 ? 'pack' : 'packs'}.`, false);
  };
  const reorder = sources.length > 1;
  return <section className="avatar-packs">
    <div className="section-head"><div><h2>Avatar packs<FromPill title="Avatar packs" scope={{level: 'hub', names: {hub: '', group: ''}}} changed={!usual} onReset={() => save([AVATAR_GALLERY_URL], 'Back to the default')}/></h2>
      <p className="muted">Where the Picture sheet gets its avatars, in this order.{reorder ? ' Drag to reorder.' : ''} A pack that is in two sources shows from the higher one. A new hub starts with <a className="link" href={AVATAR_GALLERY_PAGE} target="_blank" rel="noreferrer">the default gallery</a>.</p></div></div>
    {sources.length ? <DragDropProvider onDragEnd={event => {
      if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
      const from = sources.indexOf(String(event.operation.source.id)), to = event.operation.source.index;
      if (from >= 0 && from !== to) save(moved(sources, from, to), 'Order saved');
    }}><ul className="accounts avatar-sources" aria-label="Avatar sources, in order">{sources.map((url, index) => <SourceLine key={url} url={url} name={nameOf(url)} index={index} reorder={reorder}
      onRemove={() => save(sources.filter(one => one !== url), sources.length === 1 ? `${nameOf(url)} removed. The Picture sheet now offers a picture link only.` : `${nameOf(url)} removed.`)}/>)}</ul></DragDropProvider>
      : <ul className="accounts avatar-sources"><li><p>No avatar sources. The Picture sheet offers a picture link only.</p></li></ul>}
    {/* At the most a hub can have, the add gives way to the line that says so. */}
    {full ? <p className="muted small avatar-full">That’s the most a hub can have ({AVATAR_SOURCES_MAX}). Remove one to add another.</p>
      : <AddRow label="Add a pack source" hint={<>An https <code>packs.json</code> address. It’s read when you add it, to check what it holds.</>} submit="Add" busyLabel="Checking…" ready={ready} empty={!typed} onAdd={add} onClose={() => setDraft('')}>
        <input type="text" aria-label="Avatar source address" inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://example.com/packs.json" value={draft} onChange={event => setDraft(event.target.value)}/>
      </AddRow>}
  </section>;
}
/* The sleeve (learned:D-TV-3, D-TV-7; worker/api.ts, setSleeve): one switch, AIO Sleeve, on by default, at the version this hub was last
   updated with. Off, a sleeve of your own from its address (a sleeve.json's, or a stylesheet's), or with none the app's own look
   (stored as off). The switch saves as it is turned; an address saves once it has been read, which the hub does then and on Fetch
   again, never as apps ask. A saved one is a row of its own, named as an avatar source is: by what its file says, else by its host.
   A Fetch again that fails keeps the copy before it, and says so here. Leaving an address, by the switch or Remove, can be undone:
   it is fetched again. The reset beside the heading goes back to AIO Sleeve, as any hub setting's does. Nothing here says what a
   sleeve sets: its own page does (owner, 2 Jan 2027: "let the sleeve talk about itself"). */
const SLEEVE_PAGE = 'https://aio-sleeve.miraclx.workers.dev';
type SleeveChoice = 'aio-sleeve' | 'off' | 'url';
type SleeveShown = NonNullable<Hub['sleeve']>;
const sizeOf = (bytes = 0) => bytes < 1024 ? `${bytes} bytes` : `${Math.round(bytes / 1024)} KB`;
const fetchedAt = (seconds = 0) => new Date(seconds * 1000).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
// A saved sleeve's name: what its sleeve.json says, with its version, else its address's host.
const sleeveName = (kept: SleeveShown) => kept.own ? `${kept.own.name} ${kept.own.version}`.trim() : sleeveHost(kept.url ?? '');
const sleeveHost = (address: string) => {try {return new URL(address).hostname.replace(/^www\./, '');} catch {return address;}};
function Sleeve({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  const kept = hub.sleeve ?? {version: ''}, saved: SleeveChoice = kept.url ? 'url' : kept.off ? 'off' : 'aio-sleeve', aio = `AIO Sleeve${kept.version ? ` ${kept.version}` : ''}`;
  const [on, setOn] = useState(saved === 'aio-sleeve'), [draft, setDraft] = useState(kept.url ?? ''), [busy, setBusy] = useState(false);
  // (The field follows the saved address alone, so an address typed as the switch's own save comes back is kept.)
  useEffect(() => setOn(saved === 'aio-sleeve'), [saved]); useEffect(() => setDraft(kept.url ?? ''), [kept.url]);
  const send = (look: SleeveChoice, url?: string) => live.call<{sleeve: SleeveShown; left?: string[]}>('PUT', '/api/hub/sleeve', {look, ...(url ? {url} : {})});
  const soon = 'Apps show it within about five minutes.', own = 'Apps show their own look within about five minutes.';
  // Leaving an address can be undone: it is fetched again.
  const choose = (look: SleeveChoice, note: string) => {
    const was = kept.url; setBusy(true); setOn(look === 'aio-sleeve');
    void send(look).then(() => {toast(note, false, was ? () => void send('url', was).then(() => live.reload(), fail(toast)) : undefined); return live.reload();}, (error: Error) => {setOn(saved === 'aio-sleeve'); fail(toast)(error);}).finally(() => setBusy(false));
  };
  const fetchFrom = (address: string, again: boolean) => {
    setBusy(true);
    void send('url', address).then(got => {
      const now = got.sleeve, sets = now.settings ? `, ${now.settings} setting${now.settings === 1 ? '' : 's'}` : '';
      if (again && now.failed) toast(`Couldn’t fetch it: ${now.failed.message}`, true);
      else toast(`${again ? 'Fetched again' : 'Saved'}: ${sleeveName(now)}, ${sizeOf(now.size)}${sets}.${got.left?.length ? ` Left out: ${got.left.join(', ')}.` : ''}`);
      return live.reload();
    }, fail(toast)).finally(() => setBusy(false));
  };
  const typed = draft.trim(), changed = !!typed && typed !== (kept.url ?? '');
  return <section className="sleeve">
    <div className="section-head"><div><h2>Sleeve<FromPill title="Sleeve" scope={{level: 'hub', names: {hub: '', group: ''}}} changed={saved !== 'aio-sleeve'} onReset={() => choose('aio-sleeve', `Back to ${aio}, the default. ${soon}`)}/></h2>
      <p className="muted">How the AIOStreams apps signed in to this hub look. Each person can change theirs in the app.</p></div></div>
    <div className="card settings">
      <Setting title="AIO Sleeve" hint={<>{kept.version ? `${kept.version} · ` : ''}Tailored to your screen. <a className="link" href={SLEEVE_PAGE} target="_blank" rel="noreferrer" aria-label="See AIO Sleeve, on its own page">See it ↗</a></>}>
        <Switch checked={on} disabled={busy} label="AIO Sleeve" onChange={value => choose(value ? 'aio-sleeve' : 'off', value ? `${aio} is back on. ${soon}` : `The sleeve is off. ${own}`)}/>
      </Setting>
      {!on && <Setting column title="A sleeve of your own" hint={<>An https <a className="link" href={`${SLEEVE_PAGE}/#make-your-own`} target="_blank" rel="noreferrer"><code>sleeve.json</code></a> address, or a stylesheet’s. It’s read when you save it, to check what it holds.</>}>
        <form className="field-row" onSubmit={event => {event.preventDefault(); if (changed && !busy) fetchFrom(typed, false);}}>
          <input type="text" inputMode="url" aria-label="Sleeve address" placeholder="https://example.com/sleeve.json" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={draft} onChange={event => setDraft(event.target.value)}/>
          {changed && <button className="ghost small" disabled={busy}>{busy ? 'Reading…' : 'Save'}</button>}
        </form>
      </Setting>}
      {!on && kept.url && <Setting title={sleeveName(kept)} hint={<>Read {fetchedAt(kept.at)} · {sizeOf(kept.size)}{kept.failed && <span className="warn sleeve-failed"> The last try, {fetchedAt(kept.failed.at)}, didn’t work: {kept.failed.message} Apps keep the copy from {fetchedAt(kept.at)}.</span>}</>}>
        <div className="row-actions"><button type="button" className="ghost small" disabled={busy} onClick={() => fetchFrom(kept.url!, true)}>{busy ? 'Reading…' : 'Fetch again'}</button>
          <button type="button" className="ghost small" disabled={busy} onClick={() => choose('off', `The sleeve is removed. ${own}`)}>Remove</button></div>
      </Setting>}
    </div>
  </section>;
}
/* One avatar source in the hub's list, as a circle's member is (MemberLine): its grip while there is an order to change, its name and
   address, and Remove. */
function SourceLine({url, name, index, reorder, onRemove}: {url: string; name: string; index: number; reorder: boolean; onRemove: () => void}) {
  const sortable = useSortable({id: url, index, disabled: !reorder});
  return <li ref={sortable.ref} className={sortable.isDragging ? 'dragging' : ''}>
    {reorder && <Grip handleRef={sortable.handleRef} label={`Move ${name}`}/>}
    <div><h3>{name}</h3><p className="source-address">{url}</p></div>
    <button type="button" className="ghost small" aria-label={`Remove ${name}`} onClick={onRemove}>Remove</button>
  </li>;
}
/* What each of the two servers does, said the same on the Servers card and in first-time setup. */
const SERVER_DOES = {aiostreams: 'Finds the streams, and answers apps behind your hub’s address.', aiometadata: 'Builds the Home rows, collections and search.'};
/* An address as its host name, to name a server by ('' when it is not an address). */
const hostOf = (address: string | undefined) => {try {return new URL(address ?? '').hostname;} catch {return '';}};
/* After a move: how many people's history is on their new setup, and how many are still being brought over. */
const peopleOf = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
const historyMovedLine = (done: number, waiting: number, to: string) => !waiting ? `History brought over to ${to} for ${peopleOf(done)}.`
  : `History ${done ? `brought over to ${to} for ${peopleOf(done)}, and ` : ''}still being brought over for ${peopleOf(waiting)}. ${waiting === 1 ? 'Their old setup stays' : 'Their old setups stay'} until it’s there.`;
const dayOf = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
const listOf = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
const SERVER_NAMES = {aiostreams: 'AIOStreams', aiometadata: 'AIOMetadata'} as const;
/* A server's trouble as it stands: the span still going (until TROUBLE_QUIET after its last bad minute), else the last one that
   ended today on this device. */
function troubleOf(hub: Hub, server: keyof typeof SERVER_NAMES, now: number) {
  const last = (hub.trouble ?? []).filter(span => span.server === server).sort((a, b) => b.until - a.until)[0];
  if (!last) return null;
  if (now / 1000 < last.until + TROUBLE_QUIET) return {on: true, ...last};
  return daysAgo(new Date(last.until * 1000), now / 1000) === 0 ? {on: false, ...last} : null;
}
function serverState(hub: Hub, server: keyof typeof SERVER_NAMES, now: number): {dot: 'ok' | 'bad' | 'wait'; text: string} {
  const span = troubleOf(hub, server, now);
  if (!span) return {dot: 'ok', text: 'Working'};
  const from = clock(span.since * 1000), to = clock(span.until * 1000), half = /\s*[ap]m$/i, one = Math.round(span.total / Math.max(1, span.failed));
  // What stood in meanwhile (kept copies, worker/kept.ts): Homes, and titles people opened lately.
  const kept = span.stood && span.opened ? 'Homes and titles opened lately show' : span.stood ? 'Homes show' : span.opened ? 'Titles opened lately show' : '';
  if (span.on) return {dot: 'bad', text: `Having trouble since ${from}: ${one > 1 ? `1 in ${one} app calls` : 'nearly every app call'} failing${kept ? `. ${kept} their last good copy` : ''}`};
  // Both in the same half of the day: it is said once.
  return {dot: 'wait', text: `Had trouble ${half.exec(from)?.[0] === half.exec(to)?.[0] ? from.replace(half, '') : from}–${to}`};
}
/* The refresh address's last call (worker/notice.ts), as Background work and the Servers card say it; the notifications address's last
   line (worker/failover.ts) the same. */
function lastCall(notice: {at: number; result: string | null} | null | undefined, now: number) {
  if (!notice) return 'Not set';
  if (!notice.result || !notice.at) return 'Nothing sent yet';
  const at = new Date(notice.at * 1000), days = daysAgo(at, now / 1000), when = days === 0 ? clock(+at) : `${days === 1 ? 'yesterday' : at.toLocaleDateString(undefined, {day: 'numeric', month: 'short'})} at ${clock(+at)}`;
  return notice.result === 'ok' ? `Sent ${when}` : notice.result === 'trouble' ? `Sent ${when} · the refresher says something needs a look` : notice.result === 'none' ? `No answer · ${when}` : `Refused (${notice.result}) · ${when}`;
}
/* The Servers block (manager only; docs/dev/failover.md, What the manager sees). The hub stands on two outside services, Home (AIOMetadata) and
   Streams (AIOStreams), each a list in order: the first in use, the rest standing by with everyone's setup kept ready there (worker/native.ts,
   homesReady and ready). A row says its host, then a status line: a quiet "In use" on the first with how it is doing (from the app calls
   through the hub: worker/servers.ts), how ready each other one is, and its uptime over 30 days when the tracker knows it (worker/uptime.ts).
   The site's usual server, while the hub names none, is the first row. Like Home's rows (home.tsx, RowCard): the grip is the one way to
   reorder (dragged by a pointer or a finger, or picked up from the keyboard, as the shared Grip and @dnd-kit give it), and tapping a row
   opens it (ServerSheet: its address, uptime, readiness, what the hub's own checks found, Remove at the foot). The place is the meaning:
   the top is the one in use. A new top is, for Home, the switch (Use this one now: worker/api.ts, setHost), asked first, and called off
   it goes back; for Streams only the order each title's versions are asked in (setHost too: nothing moves), done at once and said. The
   rest's order is the list's (setHomes, setStreams), saved at once. Added from
   the tracker's public servers for that side, or by address, checked first, at the end. Under each list, what the hub did by itself and what
   follows from it. No Check now: the hub checks its servers by itself (worker/failover.ts), and what those checks found is on each row
   (`failover.failing`): the one in use not answering the hub's own check, a listed one failing its hourly check. Then Notifications, and
   the refresh address, each a card. */
type Side = 'home' | 'streams';
const SIDES = {
  home: {title: 'Home server', server: 'aiometadata', name: 'AIOMetadata', at: '/api/host/homes', order: 'Drag to reorder. The top one is in use.', added: 'Added to the end of the list.', made: 'Picking one checks it first, then adds it to the end of the list.', gone: 'Everyone’s setups there are removed, and it stops standing by.'},
  streams: {title: 'Stream server', server: 'aiostreams', name: 'AIOStreams', at: '/api/host/streams', order: 'Drag to reorder. The top one is in use.', added: 'Added to the end of the list.', made: 'Picking one checks it first, then adds it to the end of the list.', gone: 'The hub’s setup there is removed, and it stops standing by.'},
} as const;
/* Public servers' uptime (worker/uptime.ts), asked once when the card opens; null until it answers. (The preview answers with made-up servers
   and figures, src/sample/uptime.json, and says so where a hub credits the tracker: PublicServers.) A server is named as the manager named
   it (the hub's `hostNames`, by host: worker/api.ts, setHostName), else as the tracker names it, else by its host (nameOf). */
type Uptime = {host: string; name: string; d30: number; players?: false};
type Uptimes = {servers: Uptime[]; streams?: Uptime[]; from?: {name: string; url: string}};
const hostIn = (address: string) => {try {return new URL(address.trim()).host.toLowerCase();} catch {return '';}};
function useUptimes(live: Live) {
  const [got, setGot] = useState<Uptimes | null>(null);
  useEffect(() => {let on = true; void live.call<Uptimes>('GET', '/api/uptime').then(found => {if (on) setGot(found);}, () => {}); return () => {on = false;};}, []);
  return got;
}
const uptimesOf = (got: Uptimes | null | undefined, side: Side) => (side === 'home' ? got?.servers : got?.streams) ?? [];
const trackerName = (got: Uptimes | null | undefined, side: Side, url: string) => uptimesOf(got, side).find(one => one.host === hostIn(url))?.name ?? '';
const nameOf = (hub: Hub, got: Uptimes | null | undefined, side: Side, url: string) => hub.hostNames?.[hostIn(url)]?.trim() || trackerName(got, side, url) || hostOf(url);
const percent = (d30: number) => `${d30.toLocaleString(undefined, {maximumFractionDigits: 2})}%`;
function Servers({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  const [now, setNow] = useState(Date.now()), uptimes = useUptimes(live);
  useEffect(() => {const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer);}, []);
  const list = (side: Side) => <ServerList side={side} hub={hub} live={live} toast={toast} now={now} uptimes={uptimes}/>;
  return <section className="servers" id="servers">
    <div className="section-head"><div><h2>Servers</h2><p className="muted">Your hub stands on two outside services, each with a list. The top one is in use. The first working one below it is the backup, kept ready: if the top one fails, the hub moves everyone there by itself and tells you.</p></div></div>
    {list('home')}
    {list('streams')}
    <p className="muted small keys-line">{keysLine(hub, uptimes, now)}</p>
  </section>;
}
/* Where everyone's keys are, as the setups the hub holds put them (each setup carries them): the live server and the next in line on each
   list; a server that stopped being the next in line, until its week is up (`until`: worker/api.ts, keptUntil); and a server with old
   setups still to be removed (worker/native.ts, leftShown), until they are. Each server named once, where its keys stay longest. */
function keysLine(hub: Hub, uptimes: Uptimes | null, now: number) {
  const said = new Set<string>(), named = (side: Side, url: string) => {const name = nameOf(hub, uptimes, side, url); if (said.has(name)) return ''; said.add(name); return name;};
  const sides = (['home', 'streams'] as const).map(side => ({side, top: (side === 'home' ? hub.metaUrl : hub.hostUrl) || hub.usual?.[SIDES[side].server] || '', rest: ((side === 'home' ? hub.homesAlso : hub.streamsAlso) ?? []) as Listed[]}));
  const live = sides.flatMap(({side, top, rest}) => [top ? named(side, top) : '', ...rest.filter(one => one.role === 'next').map(one => named(side, one.url))]).filter(Boolean);
  const until = new Map<string, string[]>();
  for (const {side, rest} of sides) for (const one of rest) if (one.role !== 'next' && one.until && one.until * 1000 > now) {const name = named(side, one.url); if (name) until.set(dayOf(one.until), [...until.get(dayOf(one.until)) ?? [], name]);}
  const left = (hub.leaving ?? []).filter(one => one.count || one.gaveUp).map(one => named(one.side, `https://${one.host}`)).filter(Boolean);
  const parts = [live.length ? `Your keys are kept on ${listOf(live)}` : 'Your keys are kept on the servers your hub uses', ...[...until].map(([day, names]) => `on ${listOf(names)} until ${day}`),
    ...(left.length ? [`on ${listOf(left)} until the old setups there are removed`] : [])];
  return `${parts.length > 2 ? `${parts.slice(0, -1).join('; ')}; and ${parts[parts.length - 1]}` : parts.join(', and ')}.`;
}
/* One server on a list, as its row says it (worker/tiers.ts: the place is the role). The top: live, how it is doing (the apps' calls, then
   the hub's own check failing: its last time), or for a day after the hub moved there by itself, why. The next in line: how ready it is.
   Further down: standing by. One the site's checks find failing: greyed wherever it sits, with since when and why. */
type Listed = NonNullable<Hub['homesAlso']>[number] & {missing?: string[]};
const DAY_S = 86_400;
function stateOf(hub: Hub, side: Side, url: string, one: Listed | null, now: number, named: (url: string) => string): {dot: string; text: string; off?: boolean} {
  if (one?.failing) return {dot: 'bad', off: true, text: `${one.failing.why === 'refused' ? 'Not working' : 'Not answering'} since ${clock(one.failing.since * 1000)}`};
  if (one) {
    // (Kept ready a week after it stopped being the next in line: worker/api.ts, keptUntil.)
    // Setups kept there for now: how many, and until when they are removed (owner, 9 Dec: "ready until" did not say they exist).
    if (one.role !== 'next') return {dot: 'off', text: one.until && one.until * 1000 > now ? `Standing by · still set up for ${one.people ? `${one.people} ${one.people === 1 ? 'person' : 'people'}` : 'the hub'} until ${dayOf(one.until)}, then cleared` : 'Standing by'};
    if (one.ready) return {dot: 'ok', text: `Backup · Ready${side === 'streams' ? offeredNote(hub, one.missing ?? []) : ''}`};
    if (one.refused) return {dot: 'bad', text: 'Backup · Didn’t accept the hub’s setup yet. The hub tries again every few minutes.'};
    return {dot: 'wait', text: side === 'streams' ? `Backup · Getting ready${offeredNote(hub, one.missing ?? [])}` : `Backup · Getting ready: ${one.done ?? 0} of ${one.of ?? 0}`};
  }
  const failing = hub.failover?.failing?.find(item => item.side === side && item.url === url), moved = hub.failover?.moved;
  if (failing) return {dot: 'bad', text: `In use · Didn’t answer the hub’s check at ${clock((failing.at ?? 0) * 1000)}`};
  if (side === 'home' && moved && !moved.of && now / 1000 - moved.at < DAY_S) return {dot: 'ok', text: `In use since ${clock(moved.at * 1000)}: ${moved.from} stopped answering`};
  const state = serverState(hub, SIDES[side].server, now);
  return {dot: state.dot, text: `In use · ${state.text}`};
}
/* The two weeks of what AIOStreams gave, said as it is: each count is a time someone's app asked for a title's versions, not a title (the
   same person's asks for the same title within 10 minutes once, by the best of them: worker/servers.ts, askOf). A title someone here has played that came
   back with none is AIOStreams failing; one nobody here has played may have none anywhere; one with only a stream source's own trouble
   message is that source's, counted on Sources, not here. */
function streamsLine({since, asked, failed, none}: NonNullable<Hub['streams']>): string {
  const day = new Date(`${since}T12:00:00Z`).toLocaleDateString(undefined, {day: 'numeric', month: 'short'}), times = (n: number) => n === 1 ? 'once' : `${n} times`;
  return [`Since ${day}, apps asked for streams ${times(asked)}.`,
    failed ? `AIOStreams gave none ${times(failed)} for titles someone here has played before.` : 'AIOStreams never failed to answer.',
    none ? `${times(none)[0].toUpperCase()}${times(none).slice(1)} it had none for a title nobody here has played, which may have none anywhere.` : ''].filter(Boolean).join(' ');
}
/* One side's list. Each change is saved at once; making another the top first asks before it does; removing one asks too. */
function ServerList({side, hub, live, toast, now, uptimes}: {side: Side; hub: Hub; live: Live; toast: Toast; now: number; uptimes: Uptimes | null}) {
  const what = SIDES[side], inUse = (side === 'home' ? hub.metaUrl : hub.hostUrl) || hub.usual?.[what.server] || '';
  const others: Listed[] = (side === 'home' ? hub.homesAlso : hub.streamsAlso) ?? [], urls = inUse ? [inUse, ...others.map(one => one.url)] : [];
  const [busy, setBusy] = useState(false), [draft, setDraft] = useState(''), [draftName, setDraftName] = useState(''), [first, setFirst] = useState<{url: string; rest: string[]} | null>(null);
  const named = (url: string) => nameOf(hub, uptimes, side, url);
  // A drag moves the rows on the page as it goes: the list is drawn afresh whenever its order changes, or a move is called off.
  const [round, setRound] = useState(0), unasked = () => {setFirst(null); setRound(round + 1);};
  // The row opened (ServerSheet), by its address; the one asked about before it is removed.
  const [opened, setOpened] = useState(''), [removing, setRemoving] = useState('');
  const saveRest = (rest: string[], said: string) => {setBusy(true); return live.call<{warning?: string}>('PUT', what.at, {list: rest}).then(answer => {toast(answer.warning ?? said); void live.reload(); return true;}, (error: Error) => {toast(error.message, true); return false;}).finally(() => setBusy(false));};
  // The top changed: Home is switched (everyone moved there, their history following), Streams only asked in that order. The one it was on
  // goes to the top of the rest (setHost); a different order dragged for the rest is saved after.
  const makeFirst = ({url, rest}: {url: string; rest: string[]}) => {
    setFirst(null); setBusy(true);
    void live.call('PUT', '/api/host', {aiostreams: side === 'streams' ? url : hub.hostUrl, aiometadata: side === 'home' ? url : hub.metaUrl ?? ''}).then(async () => {
      toast(`${named(url)} is in use now`); live.apps();
      if (rest.join(' ') !== urls.filter(one => one !== url).join(' ')) await live.call('PUT', what.at, {list: rest}).catch((error: Error) => toast(error.message, true));
      return live.reload();
    }, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));
  };
  const arrange = (next: string[]) => {if (next[0] !== urls[0]) {if (side === 'home') setFirst({url: next[0], rest: next.slice(1)}); else makeFirst({url: next[0], rest: next.slice(1)});} else if (next.join(' ') !== urls.join(' ')) void saveRest(next.slice(1), 'Order saved');};
  // Added at the end, checked by the hub first: what it refused is thrown, for the form to say (AddRow). With a name typed, named once it is
  // on the list (worker/api.ts, setHostName).
  const add = (url: string) => {setBusy(true); const name = draftName.trim();
    return live.call<{warning?: string}>('PUT', what.at, {list: [...urls.slice(1), url]}).then(async answer => {if (name) await live.call('PUT', '/api/host/name', {url, name}).catch((error: Error) => toast(error.message, true)); toast(answer.warning ?? what.added); void live.reload();}).finally(() => setBusy(false));};
  // A server's own name, from its sheet: empty goes back to the tracker's name, else the address.
  const rename = (url: string, name: string) => {setBusy(true); void live.call('PUT', '/api/host/name', {url, name}).then(() => {toast(name ? 'Renamed' : trackerName(uptimes, side, url) ? 'Back to the tracker’s name' : 'Back to the address'); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  const picked = first && others.find(one => one.url === first.url);
  // Moving everyone (owner-approved copy): how many are ready there, and who stays live where until theirs is.
  const of = picked?.role === 'next' && picked.of !== undefined ? picked.of : hub.people.length, ready = picked ? Math.min(of, picked.role === 'next' ? picked.done ?? 0 : 0) : 0, live_ = named(urls[0] ?? '');
  const moveBody = picked && side === 'home' && ready < of ? `Ready for ${ready} of ${peopleCount(of)}. ${live_} stays live for the other ${of - ready} until theirs is ready, a few minutes. History follows within minutes, and ${live_} stands by next.`
    : `Ready for everyone. History follows within minutes, and ${live_} stands by next.`;
  // Taken off a list while its setups there go (worker/api.ts, failoverShown): greyed at the bottom until they are gone.
  const leaving = (hub.failover?.leaving ?? []).filter(one => one.side === side && !urls.includes(one.url));
  // Old setups still on a server (worker/native.ts, leaving), by its name, under the list: on a row they read as that server's trouble (the
  // live one's, as often as not: the setups it held before a move away and back). Not one leaving its list: its greyed row says it.
  const hostName = (host: string) => named(`https://${host}`), left = leavingLine((hub.leaving ?? []).filter(one => one.side === side && !leaving.some(item => hostIn(item.url) === one.host)), hostName);
  const under = side === 'home' ? [actedLine(hub, 'aiometadata', named),
    // After a move, each person's history on their new setup (worker/history.ts, verify): counts only, for a day after the last arrived.
    hub.jobs?.historyMoving || hub.jobs?.historyMoved ? historyMovedLine(hub.jobs.historyMoved ?? 0, hub.jobs.historyMoving ?? 0, named(urls[0] ?? '')) : '', left]
    : [actedLine(hub, 'aiostreams', named), left,
      // What AIOStreams gave when titles were asked to play (worker/servers.ts, countStreams): its trouble never shows as app calls.
      hub.streams ? streamsLine(hub.streams) : ''];
  return <div className={`card server-list ${side}`}>
    <header><h3>{what.title} <small>{what.name}</small></h3>{urls.length > 1 && <span className="muted small">{what.order}</span>}</header>
    {!urls.length ? <p className="muted small">This site has no {what.name} server set up.</p>
      : <DragDropProvider key={`${round} ${urls.join(' ')}`} onDragEnd={event => {
        if (event.canceled || busy || !isSortableOperation(event.operation) || !event.operation.source) return;
        const from = urls.indexOf(String(event.operation.source.id)), to = event.operation.source.index;
        if (from >= 0 && from !== to) arrange(moved(urls, from, to));
      }}><ol className="server-order" aria-label={`${what.title}s, in order`}>{urls.map((url, at) => {
        const one = at ? others[at - 1] : null, state = stateOf(hub, side, url, one, now, named), up = uptimesOf(uptimes, side).find(item => item.host === hostIn(url));
        return <ServerLine key={url} url={url} name={named(url)} where={hostOf(url)} index={at} disabled={busy || urls.length < 2} off={!!state.off} onOpen={() => setOpened(url)}
          status={<><span className={`dot ${state.dot}`} aria-hidden="true"/><span>{addressBefore(named(url), hostOf(url))}{state.text}{up ? ` · ${percent(up.d30)} up over 30 days` : ''}</span></>}/>;
      })}
        {leaving.map(one => <li key={one.url} className="off leaving"><div className="server-text"><strong>{named(one.url)}</strong><span className="status-line small"><span className="dot off" aria-hidden="true"/><span>{addressBefore(named(one.url), hostOf(one.url))}{one.held ? 'Leaving · saving history first' : `Leaving · removing setups, ${Math.max(0, one.of - one.left)} of ${one.of} done`}</span></span></div></li>)}
      </ol></DragDropProvider>}
    {under.filter(Boolean).map(line => <p key={line} className="muted small server-also">{line}</p>)}
    {/* None in use: the site's own setup gives the first (a backup needs one to stand behind), so there is nothing to add to. */}
    {!!urls.length && <AddRow label="Add a server" hint={what.made} submit="Check and add" busyLabel="Checking…" ready={!!draft.trim()} empty={!draft.trim() && !draftName.trim()} onAdd={() => add(draft.trim())} onClose={() => {setDraft(''); setDraftName('');}}>{run => <>
      <PublicServers live={live} got={uptimes} side={side} taken={urls} onPick={url => run(() => add(url))}/>
      <input type="text" aria-label={`Address of a ${side === 'home' ? 'Home' : 'Stream'} server to add`} placeholder="Or paste another address" value={draft} onChange={event => setDraft(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"/>
      {/* Its own name, if the manager likes ("Harbor"): shown above its address. A public one picked takes it too. */}
      <input type="text" aria-label="Name for this server" placeholder="Name it, if you like" maxLength={40} value={draftName} onChange={event => setDraftName(event.target.value)} autoComplete="off"/>
    </>}</AddRow>}
    {opened && urls.includes(opened) && (at => <ServerSheet side={side} hub={hub} url={opened} name={named(opened)} own={hub.hostNames?.[hostIn(opened)] ?? ''} tracker={trackerName(uptimes, side, opened)} onRename={name => rename(opened, name)} at={at} state={stateOf(hub, side, opened, at ? others[at - 1] : null, now, named)} up={uptimesOf(uptimes, side).find(item => item.host === hostIn(opened))}
      left={(hub.leaving ?? []).find(item => item.host === hostIn(opened) && item.side === side)} onClose={() => setOpened('')}
      onRemove={() => {setOpened(''); setRemoving(opened);}}/>)(urls.indexOf(opened))}
    {removing && <Confirm title={`Remove ${named(removing)}?`} body={what.gone} action="Remove" onClose={() => setRemoving('')}
      onYes={() => {const url = removing; setRemoving(''); void saveRest(urls.slice(1).filter(other => other !== url), `${named(url)} is leaving the list`);}}/>}
    {first && <Confirm plain title={`Move everyone to ${named(first.url)} now?`} action="Move everyone now" onClose={unasked} onYes={() => makeFirst(first)} body={moveBody}/>}
  </div>;
}
/* One row, as a Home row is (home.tsx, RowCard): its grip, its name and status, and a ›: anywhere on it opens it. A failing one is greyed
   (`off`). Nothing else on the row. A named one (its own name, or the tracker's) says its address first on the second line, so a name
   never stands alone (owner, 29 Dec): "Lighthouse" over "aiometadata.lighthouse.example.net · In use · Working". With no name, the
   address is the title, said once. */
const addressBefore = (name: string, where: string) => where && name !== where ? <span className="server-host">{where} · </span> : null;
function ServerLine({url, name, where, index, disabled, off, status, onOpen}: {url: string; name: string; where: string; index: number; disabled: boolean; off: boolean; status: ReactNode; onOpen: () => void}) {
  const sortable = useSortable({id: url, index, disabled});
  return <li ref={sortable.ref} className={`${index === 0 ? 'first' : ''}${off ? ' off' : ''}${sortable.isDragging ? ' dragging' : ''}`}>
    <Grip handleRef={sortable.handleRef} label={`Move ${name}`}/>
    <button type="button" className="row-open" aria-label={`About ${name}`} onClick={onOpen}/>
    <div className="server-text"><strong>{name}</strong><span className="status-line small">{status}</span></div>
    <span className="row-more" aria-hidden="true">›</span>
  </li>;
}
/* A server opened: its own name (`own`, saved as the field is left, as a circle's is; empty goes back to the tracker's name, else the
   address), its address, its place and how it stands, its uptime over 30 days, old setups still on it, and Remove at the foot (asked
   first); the live one can't be removed until another is moved to the top. */
function ServerSheet({side, hub, url, name, own, tracker, onRename, at, state, up, left, onRemove, onClose}: {side: Side; hub: Hub; url: string; name: string; own: string; tracker: string; onRename: (name: string) => void; at: number; state: {text: string}; up?: Uptime; left?: {side: Side; host: string; count: number; gaveUp: number; late?: number}; onRemove: () => void; onClose: () => void}) {
  const one = at ? ((side === 'home' ? hub.homesAlso : hub.streamsAlso) ?? [])[at - 1] as Listed | undefined : undefined;
  return <Sheet title={name} onClose={onClose}>
    <dl className="server-facts">
      <dt>Address</dt><dd>{url}</dd>
      {/* One line, as its row says it ("In use · Working", "Backup · Ready"), under Status: never its place said twice (owner, 11 Dec). */}
      <dt>Status</dt><dd>{state.text}</dd>
      {side === 'home' && one?.role === 'next' && <><dt>People ready there</dt><dd>{(one.of ?? 0) ? `${Math.min(one.done ?? 0, one.of ?? 0)} of ${peopleCount(one.of ?? 0)}` : 'Nobody has a Home yet'}</dd></>}
      {side === 'streams' && <><dt>Sources</dt><dd>{sourcesLine(hub, at ? one?.missing ?? [] : hub.missing ?? [])}</dd></>}
      {/* With the hub's SubSource key: whether this server has SubSource (worker/api.ts, subsourceKey). */}
      {side === 'streams' && hub.subsource && <><dt>Subtitles</dt><dd>{(at ? one?.missing ?? [] : hub.missing ?? []).includes('subsource') ? 'OpenSubtitles only. This server doesn’t offer SubSource.' : 'OpenSubtitles and SubSource'}</dd></>}
      <dt>Uptime</dt><dd>{up ? `${percent(up.d30)} over the last 30 days` : 'The uptime tracker doesn’t list it'}</dd>
      {left && <><dt>Old setups</dt><dd>{leavingLine([left], () => name)}</dd></>}
    </dl>
    {/* Its own name, as a circle's is named (saved as the field is left). */}
    <div className="card settings gap server-name-card">
      <Setting title="Name" hint={tracker ? `Leave empty to use the tracker’s name, ${tracker}.` : 'Leave empty to show the address.'}><NameField label="Name of this server" value={own} maxLength={40} optional placeholder={tracker || hostOf(url)} onSave={onRename}/></Setting>
    </div>
    {at === 0 ? <p className="muted small">This one is in use, so it can’t be removed. Move another to the top first.</p>
      : <div className="split"><button type="button" className="ghost" onClick={onRemove}>Remove</button></div>}
  </Sheet>;
}
/* Setups left on servers the hub moved away from (worker/native.ts, leaving): what is still to be removed there, and what stays. */
/* Over 30 days there (`late`): still tried, weekly (worker/native.ts, leaving: never given up on since 8 Dec), said as Needs a look says it. */
const setups = (n: number) => `${n} old ${n === 1 ? 'setup' : 'setups'}`;
const leavingLine = (all: {host: string; count: number; gaveUp: number; late?: number}[], name: (host: string) => string) => all.map(one => [one.count > (one.late ?? 0) ? `${setups(one.count - (one.late ?? 0))} on ${name(one.host)} still to be removed.` : '',
  one.late ? `${setups(one.late)} on ${name(one.host)} couldn’t be removed yet. The hub keeps trying weekly; your keys may still be there.` : '', one.gaveUp ? `${one.gaveUp} old ${one.gaveUp === 1 ? 'setup' : 'setups'} on ${name(one.host)} could not be removed and ${one.gaveUp === 1 ? 'stays' : 'stay'} there.` : ''].filter(Boolean).join(' ')).join(' ');
/* Public servers to pick from, for one side, each with how often it was up over the last 30 days (worker/uptime.ts: the tracker's figures,
   kept a day), the best first, the tracker named with a link. Every row the same two lines: its name, then its address, uptime and whether it
   is on your list. One already listed (`taken`) is greyed and can't be picked; one that can't be used with the hub at all (its AIOMetadata
   says player apps are off there: `players: false`) is behind one line, opened on a press. The one `current` names is marked. Nothing from
   the tracker (switched off, or not answering): nothing shown. Given its figures (`got`, the Servers card's), it asks for none itself.
   `credit`: the tracker's credit under it (the setup shows two lists, and credits it once, under the second). */
function PublicServers({live, got: given, side = 'home', current = '', taken = [], credit = true, onPick}: {live: Live; got?: Uptimes | null; side?: Side; current?: string; taken?: string[]; credit?: boolean; onPick: (address: string) => void}) {
  const [asked, setAsked] = useState<Uptimes | null>(null), [more, setMore] = useState(false);
  useEffect(() => {let on = true; if (given === undefined) void live.call<Uptimes>('GET', '/api/uptime').then(found => {if (on) setAsked(found);}, () => {}); return () => {on = false;};}, []);
  const got = given === undefined ? asked : given, listed = new Set(taken.map(hostIn)), mine = hostIn(current);
  const all = [...uptimesOf(got, side)].sort((a, b) => Number(listed.has(a.host)) - Number(listed.has(b.host)) || b.d30 - a.d30 || a.host.localeCompare(b.host));
  const usable = all.filter(one => one.players !== false), unusable = all.filter(one => one.players === false);
  if (!all.length) return null;
  const line = (one: Uptime) => {const off = one.players === false || listed.has(one.host);
    return <li key={one.host} className={off ? 'unusable' : undefined}>{off ? <span className="server-name small">{one.name || one.host}</span> : <button type="button" className="link small server-name" onClick={() => onPick(`https://${one.host}`)}>{one.name || one.host}</button>}
      <span className="muted small server-where">{one.host} · {percent(one.d30)} up{listed.has(one.host) ? ' · On your list' : ''}{one.host === mine ? ' · This one' : ''}</span></li>;};
  return <div className="public-servers">
    <p className="small">Public {SIDES[side].name} servers, and how much of the last 30 days each was up:</p>
    <ul>{usable.map(line)}{more && unusable.map(line)}</ul>
    {!!unusable.length && <button type="button" className="link small" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Hide the ones that can’t be used' : `${unusable.length} more can’t be used with your hub`}</button>}
    {credit && (SAMPLE ? <p className="muted small">These servers and their uptime are made up for the preview.</p>
      : got?.from && <p className="muted small">Uptime from the <a className="link" href={got.from.url} target="_blank" rel="noreferrer">{got.from.name}</a>.</p>)}
  </div>;
}
/* What Pick for me chose for one side, at setup (SetupPage; worker/api.ts, pickServers): the one in use, then its backup when one passed. */
type PickedServer = {url: string; name: string; d30: number};
const pickedLine = (title: string, list: PickedServer[]) => {const [first, second] = list.map(one => one.name || hostOf(one.url));
  return second ? `${title}: ${first}, with ${second} as the backup.` : `${title}: ${first}. No second server passed a check, so there’s no backup yet.`;};
/* What the hub did by itself (worker/failover.ts, its servers named there already), said under its list: while Home moves everyone to the server it is on, how many so far
   (once done, the top row says why it moved, for a day); streams coming from another listed server while the first fails. '' for none. */
function actedLine(hub: Hub, id: keyof typeof SERVER_NAMES, named: (url: string) => string) {
  const moved = hub.failover?.moved, streams = hub.failover?.streams;
  if (id === 'aiometadata' && moved?.of) return `Moving everyone to ${moved.to}: ${moved.done ?? 0} of ${peopleCount(moved.of)} so far.`;
  return id === 'aiostreams' && streams ? `Streams have used ${streams.from} since ${clock(streams.since * 1000)}: ${streams.was} stopped answering.` : '';
}
/* How many of the hub's sources a listed Streams server does not offer (worker/api.ts, setStreams). */
const notOffered = (hub: Hub, missing: string[]) => missing.filter(id => id === 'library' || hub.defaults.sources.includes(id)).length;
const offeredNote = (hub: Hub, missing: string[]) => {const n = notOffered(hub, missing); return n ? ` (${n} ${n === 1 ? 'source' : 'sources'} not offered there)` : '';};
const peopleCount = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
/* What a Streams server offers of the sources the hub uses (its detail): all of them, or how many, naming those it doesn't. */
function sourcesLine(hub: Hub, missing: string[]) {
  const used = hub.defaults.sources, gone = used.filter(id => missing.includes(id)), name = (id: string) => hub.addons.find(addon => addon.id === id)?.name ?? defaultAddons().find(addon => addon.id === id)?.name ?? id;
  if (!gone.length) return `Offers ${used.length === 1 ? 'the one source' : `all ${used.length} sources`} your hub uses`;
  const names = gone.map(name), listed = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${used.length - gone.length} of ${used.length} sources (${listed} ${gone.length === 1 ? 'isn’t' : 'aren’t'} offered)`;
}

/* Where the hub's notifications go (worker/failover.ts; worker/needs.ts): one address, proved before it is kept. Set up with ntfy, step by
   step: install it, subscribe to a topic the page makes (long and random, so nobody can guess it; kept in this tab until it is used, so a
   reload while installing keeps it), then Send me a code (worker/api.ts, notifyCode) sends a six-digit code there, and typing it back turns
   notifications on (setNotify). Any other address (Discord, Slack, anything that takes a line of text) the same way: paste, Send a code,
   type it back. Nothing is kept, and nothing but the code is sent, until then. An address kept before codes were asked for stays as it is.
   On top, this device's own notifications (Web Push, src/push.tsx); the address is an extra place the same lines go too, folded away.
   Quiet when fine (learned:D-ST-1): folded only once this device has them on (or this browser can't show them at all, with them on at
   another device or the address), and then one line while nothing is failing ("On · this device, 1 other device and ntfy.sh · Sent 8 Dec at 12:04") with
   Change, which opens it as before. A device or the address whose last one didn't go through: still folded, it shows only that (the
   device's line; the address's line with Send a test) and Change (owner, 9 Dec). This device not on yet: the card as a whole, this
   device's Turn on (or how to on an iPhone) first, then the address's line, so the way to turn them on here is never behind Change (owner,
   11 Dec). An address with nothing sent yet is not failing: nothing went wrong. */
const NTFY = 'ntfy.sh';
function topicFor(code: string) {
  const key = `aiohub-topic-${code}`;
  let topic = ''; try {topic = sessionStorage.getItem(key) ?? '';} catch {/* none kept */}
  if (!/^aiohub-[0-9a-f]{24}$/.test(topic)) {topic = `aiohub-${[...crypto.getRandomValues(new Uint8Array(12))].map(byte => byte.toString(16).padStart(2, '0')).join('')}`; try {sessionStorage.setItem(key, topic);} catch {/* not kept */}}
  return topic;
}
const pushFailing = (n: number) => <p className="warn small push-failing">The last notification didn’t reach {n === 1 ? 'one of your devices' : `${n} of your devices`}. On {n === 1 ? 'that device' : 'each'}, open the hub and turn notifications off and on again.</p>;
function Notifications({hub, live, toast, now}: {hub: Hub; live: Live; toast: Toast; now: number}) {
  const notify = hub.failover?.notify ?? null, [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [topic] = useState(() => topicFor(hub.code));
  const [other, setOther] = useState(''), [sent, setSent] = useState<{address: string; proof: string} | null>(null), [code, setCode] = useState(''), [removing, setRemoving] = useState(false);
  useEffect(() => {setOpen(false); setSent(null);}, [!!notify]);
  // Quiet when fine (learned:D-ST-1): folded once this device has them on, or, where this browser can't show them at all, once they are on
  // at another device or the address. Then one line while nothing is failing, with Change, which opens the card as it is otherwise.
  // (An address that has sent nothing yet is not failing.)
  const ntfy = `https://${NTFY}/${topic}`, [shown, setShown] = useState(false), devices = hub.push?.devices ?? 0;
  const unsent = !!notify?.result && notify.result !== 'ok', failing = !!hub.push?.failing || unsent;
  const folded = !shown && !open && (!!hub.push?.here || (pushSupport() === 'no' && (devices > 0 || !!notify))), quiet = folded && !failing;
  const last = Math.max(hub.push?.last ?? 0, notify?.result === 'ok' ? notify.at : 0), here = !!hub.push?.here, others = Math.max(0, devices - (here ? 1 : 0));
  // This device first, when it has them on ("this device, 1 other device and ntfy.sh"), so the line says so here.
  const where = said([here ? 'this device' : '', others ? `${others} ${here ? 'other ' : ''}${others === 1 ? 'device' : 'devices'}` : '', notify?.host ?? ''].filter(Boolean));
  const sendCode = (address: string) => {setBusy(true); void live.call<{proof: string}>('POST', '/api/host/notify/code', {address}).then(got => {setSent({address, proof: got.proof}); setCode(''); toast(`A code went to ${hostIn(address)}. Type it here.`);}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  const turnOn = () => {if (!sent) return; setBusy(true); void live.call('PUT', '/api/host/notify', {address: sent.address, code, proof: sent.proof}).then(() => {toast(`Notifications go to ${hostIn(sent.address)} too`); try {sessionStorage.removeItem(`aiohub-topic-${hub.code}`);} catch {/* none */} return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  const test = () => {setBusy(true); void live.call<{result: string}>('POST', '/api/host/notify/test', {}).then(got => {toast(got.result === 'ok' ? 'Sent. It should be there now.' : got.result === 'none' ? 'Nothing answered at that address.' : `That address refused it (${got.result}).`, got.result !== 'ok'); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  const typing = sent && <form className="field-row code-row" onSubmit={event => {event.preventDefault(); if (!busy && /^\d{6}$/.test(code.trim())) turnOn();}}>
    <input type="text" aria-label="Code" placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/>
    <button className="primary" disabled={busy || code.length !== 6}>Turn on</button></form>;
  return <section className="notifications">
    <div className="section-head"><div><h2>Notifications</h2><p className="muted">One line when the hub moves to another server by itself, and when something new lands under Needs a look. It names servers and people, never what anyone watches.</p></div></div>
    {/* (Once anything in it is pressed, it stays open until the page is loaded again: it never folds away under a hand.) */}
    <div className="card notify-card" onClickCapture={() => setShown(true)}>
      {quiet && <div className="notify-on notify-quiet">
        <p className="status-line small"><span className="dot ok" aria-hidden="true"/><span>On · {where} · {last ? lastCall({at: last, result: 'ok'}, now) : 'Nothing sent yet'}</span></p>
        <div className="row-actions"><button type="button" className="ghost small" aria-expanded={false} onClick={() => setShown(true)}>Change</button></div>
      </div>}
      {folded && !quiet && <div className="notify-on notify-trouble">
        {!!hub.push?.failing && pushFailing(hub.push.failing)}
        {unsent && <p className="status-line small"><span className="dot bad" aria-hidden="true"/><span>Also sent to {notify.host} · {lastCall(notify, now)}</span></p>}
        <div className="row-actions">{unsent && <button type="button" className="ghost small" disabled={busy} onClick={test}>{busy ? 'Sending…' : 'Send a test'}</button>}
          <button type="button" className="ghost small" aria-expanded={false} onClick={() => setShown(true)}>Change</button></div>
      </div>}
      {!folded && <>
      {/* Web Push on this device (src/push.tsx): the way in for everyone. The address below is an extra place they go too. */}
      <ThisDevice hub={hub} live={live} toast={toast}/>
      {!!hub.push?.failing && pushFailing(hub.push.failing)}
      {!notify && <button type="button" className="link small also-send" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Not now' : 'Also send them to ntfy, Discord, Slack or another address'}</button>}
      {notify && <div className="notify-on">
        <p className="status-line small"><span className={`dot ${notify.result === 'ok' || !notify.result ? 'ok' : 'bad'}`} aria-hidden="true"/><span>Also sent to {notify.host} · {lastCall(notify, now)}</span></p>
        <div className="row-actions"><button type="button" className="ghost small" disabled={busy} onClick={test}>{busy ? 'Sending…' : 'Send a test'}</button>
          <button type="button" className="ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Keep this one' : 'Change'}</button>
          <button type="button" className="ghost small" onClick={() => setRemoving(true)}>Turn off</button></div>
      </div>}
      {open && <div className="notify-setup">
        <ol className="guide">
          <li><strong>Install ntfy</strong> on your phone. It’s free and needs no account: <a className="link" href={`https://${NTFY}/`} target="_blank" rel="noreferrer">{NTFY}</a>.</li>
          <li><strong>Subscribe to your hub’s topic.</strong> Open <a className="link" href={ntfy} target="_blank" rel="noreferrer">{`${NTFY}/${topic}`}</a> on your phone, or <a className="link" href={`ntfy://${NTFY}/${topic}`}>open it in the app</a>. The hub made this topic for you: long and random, so nobody can guess it.</li>
          <li><strong>Once subscribed,</strong> <button type="button" className="ghost small" disabled={busy} onClick={() => sendCode(ntfy)}>Send me a code</button> and type the 6-digit code it gets.
            {sent?.address === ntfy && typing}</li>
        </ol>
        <details className="other-address"><summary>Use Discord, Slack or another address instead</summary>
          <p className="muted small">Paste its address. The hub sends a code there the same way, and turns on once you type it back.</p>
          <form className="field-row" onSubmit={event => {event.preventDefault(); if (!busy && other.trim()) sendCode(other.trim());}}>
            <input type="text" inputMode="url" aria-label="Address for notifications" placeholder="https://" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={other} onChange={event => setOther(event.target.value)}/>
            <button className="ghost small" disabled={busy || !other.trim()}>Send a code</button></form>
          {sent && sent.address !== ntfy && typing}
        </details>
        <p className="muted small">Nothing is kept, and nothing but the code is sent, until you type it back.</p>
      </div>}
      </>}
    </div>
    {/* What the hub sent its manager (RecentNotes): the hub's own lines, never a member's. */}
    <RecentNotes live={live} toast={toast} last={Math.max(hub.push?.last ?? 0, notify?.at ?? 0)} manager/>
    {removing && notify && <Confirm title={`Stop sending them to ${notify.host}?`} body="The hub stops sending notifications there. Devices with notifications on still get them. You can set it up again any time." action="Turn off" onClose={() => setRemoving(false)} onYes={() => {setRemoving(false); void live.call('DELETE', '/api/host/notify').then(() => {toast(`No longer sent to ${notify.host}`); return live.reload();}, (error: Error) => toast(error.message, true));}}/>}
  </section>;
}
/* The address the hub calls after a Home change has reached the apps (worker/notice.ts), a card in the Notifications card's pattern: what it
   is in one line, how the last call went and when, the page people can open under it, and Call it now (worker/api.ts, callNotice),
   Change (the address and the page, in place) and Turn off (asked first). Each result its own line (learned:L-RF-01): through ("On ·
   host · Last called 6:06 PM"), taken by a refresher with trouble of its own (amber), not its ping address (404: Change is then the one
   action), or not through. Call it now always calls (the refresher makes one run a minute however many calls come: learned:L-RF-02),
   and says how it went; it is only held while its own call is on its way. Quiet when fine (learned:D-ST-1): on, and its last call went
   through, it is the one line with Change, which opens it as before; a call that didn't, or none made yet, adds Call it now beside
   Change, and the rest (Turn off, the page people can open) is behind Change (owner, 9 Dec). */
const REFRESH_LINES = {
  trouble: (at: string) => `Called at ${at}. The refresher says something needs a look on its own page.`,
  notPing: 'The refresher didn’t recognise this address. Use its ping address (it ends in /ping/…).',
  failed: (at: string) => `Tried at ${at} and it didn’t go through.`,
};
function RefreshAddress({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  const notice = hub.jobs?.notice ?? null, [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [removing, setRemoving] = useState(false);
  const result = notice?.at ? notice.result : null, notPing = result === '404', at = notice?.at ? clock(notice.at * 1000) : '';
  const status = !notice ? 'Off' : !result ? `On · ${notice.host}` : result === 'ok' ? `On · ${notice.host} · Last called ${at}` : result === 'trouble' ? REFRESH_LINES.trouble(at) : notPing ? REFRESH_LINES.notPing : REFRESH_LINES.failed(at);
  const dot = !notice ? 'off' : !result || result === 'ok' ? 'ok' : result === 'trouble' ? 'warn' : 'bad', quiet = result === 'ok' && !open;
  const callNow = () => {setBusy(true); void live.call<{result: string}>('POST', '/api/notice/call', {}).then(got => {
    toast(got.result === 'ok' ? 'Called. The refresher will reload apps within a minute.' : got.result === 'trouble' ? 'Called. The refresher says something needs a look on its own page.' : got.result === '404' ? REFRESH_LINES.notPing : 'Tried, and it didn’t go through.', got.result !== 'ok' && got.result !== 'trouble');
    return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  return <section className="refresh">
    <div className="section-head"><div><h2>Refresh address</h2><p className="muted">Tells a refresher tool to reload people’s apps when Home changes.</p></div></div>
    <div className="card notify-card refresh-card">
      <p className="status-line small"><span className={`dot ${dot}`} aria-hidden="true"/><span>{status}</span></p>
      <div className="row-actions">
        {notice && !notPing && !quiet && <button type="button" className="ghost small" disabled={busy} onClick={callNow}>{busy ? 'Calling…' : 'Call it now'}</button>}
        <button type="button" className="ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Done' : notice ? 'Change' : 'Set up'}</button>
        {notice && !notPing && open && <button type="button" className="ghost small" onClick={() => setRemoving(true)}>Turn off</button>}
      </div>
      {open && <Notice hub={hub} live={live} toast={toast}/>}
    </div>
    {removing && <Confirm title="Turn the refresh address off?" body="The hub stops calling it when Home changes." action="Turn off" onClose={() => setRemoving(false)} onYes={() => {setRemoving(false); void live.call('DELETE', '/api/notice').then(() => {toast('Refresh address is off'); return live.reload();}, (error: Error) => toast(error.message, true));}}/>}
  </section>;
}

/* An address the hub calls after a Home change has reached the apps (worker/notice.ts): optional, the manager's to set. Only
   the manager is sent it, and it sits in a plain field, changed in place the way a name is: Save appears once the text differs
   from what is kept. Emptied and saved, it is removed, after asking. Under it, a page about it for the hub's people. */
function Notice({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  // Always one under the other: beside a button the words have no room on a phone.
  return <>
    <div className="server-field"><h3>Call this address when Home changes</h3><p>After a Home change has reached the apps, the hub sends an empty request here. Leave empty for nothing.</p>
      <AddressField kept={hub.jobs?.notice?.address ?? ''} label="Address to call when Home changes" at="/api/notice" said={['Address saved', 'Address replaced', 'Address removed']} ask={['Remove the address?', 'The hub stops calling it when Home changes.']} live={live} toast={toast}/></div>
    <div className="server-field"><h3>A page people can open to set this up</h3><p>If the address above belongs to something people sign up to themselves, put its page here. It is offered to people whose apps need it.</p>
      <AddressField kept={hub.setupPage ?? ''} label="Page people can open to set this up" at="/api/notice/page" said={['Page saved', 'Page replaced', 'Page removed']} ask={['Remove the page?', 'People are no longer offered it.']} live={live} toast={toast}/></div>
  </>;
}
/* One of the two: the kept address in a plain field. Save shows while the text differs from what is kept; saved empty, it is
   removed, after asking. A long address scrolls inside the field. */
function AddressField({kept, label, at, said, ask, live, toast}: {kept: string; label: string; at: string; said: [string, string, string]; ask: [string, string]; live: Live; toast: Toast}) {
  const [draft, setDraft] = useState(kept), [busy, setBusy] = useState(false), [asking, setAsking] = useState(false);
  useEffect(() => setDraft(kept), [kept]);
  const save = () => {if (!draft.trim()) return setAsking(true); setBusy(true); void live.call('PUT', at, {address: draft}).then(() => {toast(kept ? said[1] : said[0]); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  return <>
    {asking && <Confirm title={ask[0]} body={ask[1]} action="Remove" onClose={() => setAsking(false)} onYes={() => {setAsking(false); void live.call('DELETE', at).then(() => {toast(said[2]); return live.reload();}, (error: Error) => toast(error.message, true));}}/>}
    <form className="field-row" onSubmit={event => {event.preventDefault(); if (draft.trim() !== kept) save();}}><input type="text" inputMode="url" aria-label={label} placeholder="https://" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={draft} onChange={event => setDraft(event.target.value)}/>{draft.trim() !== kept && <button className="ghost small" disabled={busy}>Save</button>}</form>
  </>;
}

/* ---------- the manager's own account ---------- */
export function AccountPage({hub, update, toast, go, live}: PageProps) {
  const [codes, setCodes] = useState<string[] | null>(null), [changing, setChanging] = useState(false), [ending, setEnding] = useState(false), [pass, setPass] = useState(''), [busy, setBusy] = useState(false);
  // How many recovery codes are left (GET /api/account/recovery): said beside them, and New codes asks first while any are.
  const [left, setLeft] = useState<number | null>(null), [renewing, setRenewing] = useState(false);
  useEffect(() => {let on = true; void live.call<{left: number}>('GET', '/api/account/recovery').then(got => {if (on) setLeft(got.left);}, () => {}); return () => {on = false;};}, [live]);
  const makeCodes = () => void live.call<{codes: string[]}>('POST', '/api/account/recovery', {}).then(made => {setCodes(made.codes); setLeft(made.codes.length);}, fail(toast));
  // What stays on a server that did not confirm removing its setups, as the hub said it (removeHub): then the button deletes anyway.
  const [stays, setStays] = useState('');
  const [backing, setBacking] = useState(false);
  return <>
    <div className="person-head"><Avatar name={hub.me.name} size={64}/><div><h1>Your account</h1><p className="muted">You run this hub. <Doc href="https://aiohub.pages.dev/go/docs">Help</Doc></p></div></div>
    <h3 className="sub first">Sign-in</h3>
    <div className="card settings">
      <Setting title="Hub code" hint="You sign in with this code and your password."><span className="secret"><code>{hub.code}</code><button type="button" className="ghost small" onClick={() => copyText(hub.code, toast)}>Copy</button></span></Setting>
      <Setting title="Password" hint="Works on any device and in a password manager."><button type="button" className="ghost small" onClick={() => setChanging(true)}>Change</button></Setting>
      <Setting title="Recovery codes" hint={<>Ten spare keys for the day you lose your password. Any one gets you back in, once, with a new password; your passkeys are removed then, and every other sign-in ends. They are shown only when made; making new ones retires the old.{left !== null && <> <strong>{left ? `${left} of 10 left.` : 'None made yet.'}</strong></>}</>}><button type="button" className="ghost small" onClick={() => left ? setRenewing(true) : makeCodes()}>New codes</button></Setting>
    </div>
    <Passkeys page={{hub, update, toast, go, live}}/>
    <SignedInOn live={live} toast={toast} at="/api/account/signins" notifications/>
    <Appearance hub={hub} update={update}/>
    <button type="button" className="ghost signout" onClick={() => void live.call('POST', '/api/signout', {}).then(() => {leaveAs(); go('/'); return live.reload();}, fail(toast))}>Sign out</button>
    {renewing && <Confirm title="Make new recovery codes?" body={`Your ${left === 1 ? 'last code stops' : `${left} codes stop`} working. The ten new ones are shown once: save them then.`} action="Make new codes" onClose={() => setRenewing(false)} onYes={() => {setRenewing(false); makeCodes();}}/>}
    {codes && <Sheet title="Recovery codes" onClose={() => setCodes(null)}><p className="muted sheet-lead">Any one of these, with your hub code, gets you back in. Each works once. Save them now: they are not shown again.</p><ul className="codes">{codes.map(code => <li key={code}><code>{code}</code></li>)}</ul></Sheet>}
    {changing && <PasswordSheet toast={toast} onClose={() => setChanging(false)} onSave={(old, password) => live.call('POST', '/api/account/password', {old, password})}/>}
    <h3 className="sub">Danger</h3><div className="card settings"><Setting title="Delete this hub" hint="Removes the hub, everyone in it and its setups on its servers. There is no undo."><button type="button" className="ghost small risky" onClick={() => {setEnding(true); setPass('');}}>Delete</button></Setting></div>
    {backing && <BackupSheet code={hub.code} live={live} toast={toast} onClose={() => setBacking(false)}/>}
    {ending && <Sheet title="Delete this hub?" onClose={() => {setEnding(false); setStays('');}}><form className="stack" onSubmit={event => {event.preventDefault(); setBusy(true);
      // A server that did not confirm removing its setups is said once (409), and Delete anyway then leaves them there (worker/api.ts, removeHub).
      void live.call('POST', '/api/hub/delete', {password: pass, ...(stays ? {anyway: true} : {})}).then(() => {hubCode.forget(); go('/'); return live.reload();}, (error: Error & {status?: number}) => {if (error.status === 409) setStays(error.message); else fail(toast)(error); setBusy(false);});}}>
      <p className="muted sheet-lead">Everyone is signed out of their apps and their sign-ins stop working. Type your password to confirm.</p>
      {/* Delete removes everyone's setups on both servers, so a backup made before it is the only way back. Never required. */}
      <p className="small">This also removes everyone’s setups on the servers, with what they watched there. A backup made now is the only way to start this hub again. <button type="button" className="link small" onClick={() => {setEnding(false); setBacking(true);}}>Download a backup first</button></p>
      <label htmlFor="end-pass">Password</label><input id="end-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="current-password" autoFocus/>
      {stays && <div className="notice" role="status"><span>{stays}</span></div>}
      <button className="primary danger-fill" disabled={busy || !pass}>{busy ? 'Deleting…' : stays ? 'Delete anyway' : 'Delete everything'}</button>
    </form></Sheet>}
  </>;
}

/* ---------- first-time setup ---------- */
export function SetupPage({hub, go, update, toast, live, signedIn, needCode, linkCode, offer}: PageProps & {signedIn?: boolean; needCode?: boolean; linkCode?: string; offer?: {hub: string; proof: string}}) {
  // A code in the link always wins, even if the page was already open without one.
  // Issued by the site before the hub exists, so it is on screen next to the password and a password manager saves the two together.
  const [mine] = useState(offer?.hub ?? ''), [proof] = useState(offer?.proof ?? '');
  const [tmdb, setTmdb] = useState(''), [lists, setLists] = useState('');
  const [typed, setCode] = useState(''), code = linkCode || typed, [busy, setBusy] = useState(false);
  const [step, setStep] = useState(signedIn ? 1 : 0), [pass, setPass] = useState(''), [service, setService] = useState(hub.services[0] ?? 'TorBox'), [key, setKey] = useState(''), [quality, setQuality] = useState<Settings['quality']>('balanced'), [first, setFirst] = useState(''), [groupName, setGroupName] = useState('Family');
  const back = <button type="button" className="ghost" onClick={() => setStep(step - 1)}>Back</button>;
  const work = (job: Promise<unknown>, then: () => void) => {setBusy(true); void job.then(then, fail(toast)).finally(() => setBusy(false));};
  // The two servers (learned:D-FO-3): no site names one of its own unless whoever runs it set one (AIOSTREAMS_ORIGIN, AIOMETADATA_ORIGIN:
  // `usual`, known once the hub exists). Each field starts as the hub's own choice, else that one; left as it, nothing is kept for the hub,
  // so it follows the site's choice. Anything else is checked as it is under Hub, Status (PUT /api/host) before going on. Both are needed.
  // Picked from the public lists (PublicServers, each side's), typed, or Pick for me (worker/api.ts, pickServers): two healthy servers a
  // side at random, saved at once, the first in use and the second its backup; the fields then show the ones in use. Nothing has made a
  // setup on any server yet: that starts with the first person.
  const [upTyped, setUpTyped] = useState<string | null>(null), [metaTyped, setMetaTyped] = useState<string | null>(null);
  const usual = hub.usual ?? {aiostreams: '', aiometadata: ''}, up = upTyped ?? (hub.hostUrl || usual.aiostreams), meta = metaTyped ?? (hub.metaUrl || usual.aiometadata);
  const own = (typed: string, usually: string) => {const clean = typed.trim().replace(/\/+$/, ''); return usually && clean === usually.replace(/\/+$/, '') ? '' : clean;};
  const ownUp = own(up, usual.aiostreams), ownMeta = own(meta, usual.aiometadata), unchanged = ownUp === hub.hostUrl && ownMeta === (hub.metaUrl ?? '');
  const [uptimes, setUptimes] = useState<Uptimes | null>(null), [picked, setPicked] = useState<{home: PickedServer[]; streams: PickedServer[]} | null>(null), [pickSaid, setPickSaid] = useState(''), [picking, setPicking] = useState(false);
  const pick = () => {setPickSaid(''); setPicking(true); void live.call<{home: PickedServer[]; streams: PickedServer[]}>('POST', '/api/host/pick', {}).then(async found => {await live.reload(); setUpTyped(null); setMetaTyped(null); setPicked(found);},
    (error: Error) => {setPicked(null); setPickSaid(error.message);}).finally(() => setPicking(false));};
  // The keys get a step each: what plays the streams, then what fills Home.
  const names = ['You', 'Servers', 'Streams', 'Home', 'Quality', 'First person'], at = names[step];
  // The public lists, asked once the hub exists, when the Servers step opens (asked before, they are refused: nobody is signed in yet).
  useEffect(() => {let on = true; if (at === 'Servers' && !uptimes) void live.call<Uptimes>('GET', '/api/uptime').then(found => {if (on) setUptimes(found);}, () => {}); return () => {on = false;};}, [at]);
  // Or the hub from a backup, while this copy of the site has none (offered with the first step).
  const [restoring, setRestoring] = useState(false), [ending, setEnding] = useState(false);
  if (restoring) return <div className="setup"><RestoreForm live={live} toast={toast} needCode={needCode} linkCode={linkCode} onBack={() => setRestoring(false)}/></div>;
  return <div className="setup">
    {ending && <EndUnfinished live={live} toast={toast} onClose={() => setEnding(false)} onGone={() => {hubCode.forget(); go(linkCode ? `/setup/${linkCode}` : '/setup'); return live.reload();}}/>}
    <ol className="steps" aria-label="Progress">{names.map((label, index) => <li key={label} className={index === step ? 'on' : index < step ? 'done' : ''}>{label}</li>)}</ol>
    {at === 'You' && <form className="stack" onSubmit={event => {event.preventDefault(); work(live.call('POST', '/api/signup', {password: pass, code, hub: mine, proof}).then(() => {hubCode.set(mine); return live.reload();}), () => setStep(1));}}>
      <h1>Create your hub</h1><p className="muted">Choose a password. You sign in with it and the hub code below, which is made for you. Save both.</p>
      {/* Shown as a fact, not a field: nobody chooses or edits it. The out-of-sight input is only there so a password manager saves it with the password. */}
      <span className="label">Your hub code</span><div className="code-show"><code>{mine}</code><button type="button" className="ghost small" onClick={() => copyText(mine, toast)}>Copy</button></div>
        <input className="out-of-sight" aria-label="Hub code" name="username" value={mine} readOnly tabIndex={-1} autoComplete="username"/>
      <label htmlFor="setup-pass">Password</label><input id="setup-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="off"/>
      {needCode && !linkCode && <><label htmlFor="setup-code">Setup code</label><input id="setup-code" value={typed} onChange={event => setCode(event.target.value)} autoComplete="off"/><p className="muted small">The code that was chosen when this site was installed. If that wasn’t you, ask whoever did it.</p></>}
      <p className="muted small">Use at least 8 characters for the password.</p>
      <button className="primary big" disabled={busy || pass.length < 8 || (needCode && !code.trim())}>Continue</button>
      <a className="link center-text" href="#/">I already have an account</a>
      <button type="button" className="link center-text" onClick={() => setRestoring(true)}>Start from a backup</button>
    </form>}
    {at === 'Servers' && <form className="stack" onSubmit={event => {
      event.preventDefault();
      if (unchanged) return setStep(step + 1);
      work(live.call('PUT', '/api/host', {aiostreams: ownUp, aiometadata: ownMeta}).then(() => live.reload()), () => {setUpTyped(null); setMetaTyped(null); setStep(step + 1);});
    }}>
      <div className="notice"><span>Your hub code is <strong>{hub.code}</strong>. You need it with your password to sign in, so save it now. It’s also on your account page.</span></div>
      <h1>Choose your servers</h1><p className="muted">Your hub needs two servers: a Home server and a Stream server. Choose a public one of each below, type your own server’s address, or let the hub choose. You can change them, and add backups, later under Hub, Status, Servers.</p>
      <button type="button" className="ghost big" disabled={busy || picking} onClick={pick}>{picking ? 'Checking servers…' : 'Pick for me'}</button>
      <p className="muted small">Picks two servers of each kind that are up right now, at random: one to use and one as a backup. Picking at random spreads new hubs across the volunteers who run these servers.</p>
      {picked && <div className="notice picked" role="status"><span>{pickedLine(SIDES.home.title, picked.home)} {pickedLine(SIDES.streams.title, picked.streams)}</span></div>}
      {pickSaid && <div className="notice" role="status"><span>{pickSaid}</span></div>}
      {uptimes && !uptimesOf(uptimes, 'home').length && !uptimesOf(uptimes, 'streams').length && <div className="notice" role="status"><span>The list of public servers can’t be shown right now. You can still type a server’s address.</span></div>}
      <label htmlFor="setup-aiometadata">{SIDES.home.title}{usual.aiometadata && meta.trim() && !ownMeta ? <span className="muted"> (this site’s choice)</span> : null}</label><input id="setup-aiometadata" value={meta} onChange={event => {setMetaTyped(event.target.value); setPicked(null);}} placeholder="https://" autoComplete="off" inputMode="url"/>
      <p className="muted small">An AIOMetadata server. {SERVER_DOES.aiometadata}</p>
      <PublicServers live={live} got={uptimes} side="home" credit={false} current={meta} onPick={address => {setMetaTyped(address); setPicked(null);}}/>
      <label htmlFor="setup-aiostreams">{SIDES.streams.title}{usual.aiostreams && up.trim() && !ownUp ? <span className="muted"> (this site’s choice)</span> : null}</label><input id="setup-aiostreams" value={up} onChange={event => {setUpTyped(event.target.value); setPicked(null);}} placeholder="https://" autoComplete="off" inputMode="url"/>
      <p className="muted small">An AIOStreams server. {SERVER_DOES.aiostreams}</p>
      <PublicServers live={live} got={uptimes} side="streams" current={up} onPick={address => {setUpTyped(address); setPicked(null);}}/>
      <p className="muted small">Public servers are run by volunteers. <a className="link" href="https://aiostreams.org/getting-started/public-instances" target="_blank" rel="noreferrer">More public AIOStreams servers</a> · <a className="link" href="https://uptime.ibbylabs.dev" target="_blank" rel="noreferrer">Are they up?</a></p>
      <div className="split"><button className="primary big" disabled={busy || picking || !up.trim() || !meta.trim()}>{busy ? 'Checking…' : unchanged ? 'Use these' : 'Check and continue'}</button></div>
    </form>}
    {/* A debrid account first, or Skip for now (owner, 31 Dec: "why not make it a 'skip debrid' for now type situation?"; learned:D-AD-6).
        Skipped, the hub is made all the same, and Needs a look says nothing can play yet until an account is connected or a source is
        added by its link under Hub, Sources, where sources by link are added. */}
    {at === 'Streams' && <form className="stack" onSubmit={event => {event.preventDefault(); if (key.trim()) setStep(step + 1);}}>
      <h1>Which account do your streams come from?</h1><p className="muted">One debrid account plays for everyone. People you add never see its key.</p>
      <div className="choices">{allServices.map(item => <button key={item} type="button" aria-pressed={service === item} className={service === item ? 'on' : ''} onClick={() => setService(item)}>{item}</button>)}</div>
      <p className="muted small">Stored encrypted and passed only to your hub’s own setup on AIOStreams.</p>
      <label htmlFor="setup-key">{service} API key</label><input id="setup-key" type="password" value={key} onChange={event => setKey(event.target.value)} autoComplete="off" placeholder="Paste it here"/>
      <p className="muted small">No {service} account yet? <a className="link" href={signUp[service]} target="_blank" rel="noreferrer">Get one here</a>{service === 'TorBox' || service === 'Real-Debrid' ? ' (a referral link: it supports whoever runs this site).' : '.'}</p>
      <div className="split">{back}<button className="primary big" disabled={busy || !key.trim()}>Continue</button></div>
      <button type="button" className="link center-text" onClick={() => {setKey(''); setStep(step + 1);}}>Skip for now</button>
    </form>}
    {at === 'Home' && <form className="stack" onSubmit={event => {event.preventDefault(); work(live.call('PUT', '/api/keys/tmdb', {key: tmdb}).then(() => lists.trim() ? live.call('PUT', '/api/keys/mdblist', {key: lists}) : undefined), () => setStep(step + 1));}}>
      <h1>What fills Home?</h1><p className="muted">The rows people see when they open their apps are built from two free catalogs. Both keys stay with your hub.</p>
      <label htmlFor="setup-tmdb">TMDB API key</label><input id="setup-tmdb" type="password" value={tmdb} onChange={event => setTmdb(event.target.value)} autoComplete="off" placeholder="Paste it here" autoFocus/>
      <p className="muted small">Trending, top rated and popular rows, and search. <a className="link" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">Get a key</a>, and copy the one labelled “API Key”.</p>
      <label htmlFor="setup-mdblist">MDBList API key <span className="muted">(optional)</span></label><input id="setup-mdblist" type="password" value={lists} onChange={event => setLists(event.target.value)} autoComplete="off" placeholder="Paste it here"/>
      <p className="muted small">The collection rows: movies and shows by service and by genre. <a className="link" href="https://mdblist.com/preferences/" target="_blank" rel="noreferrer">Get a key</a>. It can be added later under Hub, Home.</p>
      <div className="split">{back}<button className="primary big" disabled={busy || !tmdb.trim()}>Continue</button></div>
    </form>}
    {at === 'Quality' && <form className="stack" onSubmit={event => {event.preventDefault(); setStep(step + 1);}}>
      <h1>How should it pick streams?</h1><p className="muted">A starting point for everyone. Anyone can be adjusted later.</p>
      <div className="choices tall">{([['saver', 'Data saver', 'Smaller files. Best for phones and slow connections.'], ['balanced', 'Balanced', 'Good picture without huge files. Recommended.'], ['best', 'Best', 'Highest quality available, largest files.']] as const).map(([value, label, detail]) => <button key={value} type="button" aria-pressed={quality === value} className={quality === value ? 'on' : ''} onClick={() => setQuality(value)}><strong>{label}</strong><small>{detail}</small></button>)}</div>
      <div className="split">{back}<button className="primary big">Continue</button></div>
    </form>}
    {at === 'First person' && <form className="stack" onSubmit={event => {
      event.preventDefault(); const text = first.trim(); if (!text) return;
      const group: Group = {id: newGroupId(hub), name: groupName.trim() || 'Family', rows: null, settings: {}};
      const person = newPerson({...hub, people: []}, text, group.id);
      const finish = () => {
        update(next => {
          next.defaults = {...defaultSettings(), quality, debrid: service}; next.rows = defaultRows(); next.home = []; next.groups = [group]; next.people = [person];
        });
        toast('You’re set up'); go(`/person/${person.id}/settings`);
      };
      // The key is stored first, on its own, so it never rides along with an ordinary save. Skipped, there is none.
      work(key.trim() ? live.call('PUT', `/api/services/${encodeURIComponent(service)}`, {key}).then(() => live.reload()) : Promise.resolve(), finish);
    }}>
      <h1>Who’s first?</h1><p className="muted">Add yourself or someone you’re sharing with. People sit in groups that share a Home and playback; more of both can come later.</p>
      <label htmlFor="setup-group">Group</label><input id="setup-group" value={groupName} onChange={event => setGroupName(event.target.value)} autoComplete="off"/>
      <label htmlFor="setup-first">Name</label><input id="setup-first" value={first} onChange={event => setFirst(event.target.value)} autoComplete="off" autoFocus placeholder="e.g. Sam"/>
      <div className="split">{back}<button className="primary big" disabled={busy || !first.trim()}>Finish</button></div>
    </form>}
    {/* Once the first step has made the hub, a way out of the rest: sign out (signing in again comes back here), or delete what was
        started, for someone who began by mistake or meant to start from a backup, which is offered only while the site has no hub. */}
    {hub.code && <p className="muted small center-text setup-out"><button type="button" className="link" onClick={() => void live.call('POST', '/api/signout', {}).then(() => {leaveAs(); go('/'); return live.reload();}, fail(toast))}>Sign out</button> · <button type="button" className="link" onClick={() => setEnding(true)}>Delete this hub</button></p>}
  </div>;
}
/* Deleting a hub whose setup never finished (SetupPage): the hub's own delete (worker/api.ts, removeHub), behind the password, as on the
   account page. Setups on the servers are made only once the first person is added, so there is normally nothing there; the delete
   still asks each server, and says so as the account page does if one did not confirm. Afterwards the site is empty again, back at
   its first page, where Start from a backup is offered. */
function EndUnfinished({live, toast, onClose, onGone}: {live: Live; toast: Toast; onClose: () => void; onGone: () => Promise<unknown>}) {
  const [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [stays, setStays] = useState('');
  return <Sheet title="Delete this hub?" onClose={onClose}><form className="stack" onSubmit={event => {event.preventDefault(); setBusy(true);
    void live.call('POST', '/api/hub/delete', {password: pass, ...(stays ? {anyway: true} : {})}).then(() => {toast('Hub deleted'); return onGone();}, (error: Error & {status?: number}) => {if (error.status === 409) setStays(error.message); else fail(toast)(error); setBusy(false);});}}>
    <p className="muted sheet-lead">The hub you started is deleted, with its code and any keys you gave it. Nobody has been added yet, so nothing else goes. You can then create a hub again, or start from a backup. Type your password to confirm.</p>
    <label htmlFor="unfinished-pass">Password</label><input id="unfinished-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="current-password" autoFocus/>
    {stays && <div className="notice" role="status"><span>{stays}</span></div>}
    <button className="primary danger-fill" disabled={busy || !pass}>{busy ? 'Deleting…' : stays ? 'Delete anyway' : 'Delete'}</button>
  </form></Sheet>;
}

/* ---------- what an invited person sees ---------- */
export function JoinPage(page: PageProps & {id: string; tab: string; base?: string}) {
  const {hub, update, toast, id, tab: asked, live, go} = page, tab = asked === 'devices' ? 'connect' : asked, base = page.base ?? `/join/${id}`;
  const [changing, setChanging] = useState(false), [leaving, setLeaving] = useState(false);
  const person = hub.people.find(item => item.id === id);
  if (!person) return <p className="empty">This link is no longer valid.</p>;
  const signOut = () => void live.call('POST', '/api/signout', {}).then(() => {leaveAs(); go('/'); return live.reload();}, fail(toast));
  // They left the hub (worker/api.ts, leave): their page says only that, and how they come back. Nothing else is given (leftState).
  if (person.left) return <>
    <div className="person-head"><Avatar name={person.name} avatar={person.avatar} size={64}/><div><h1>{person.name}</h1></div></div>
    <div className="notice left-notice" role="status"><span>{LEFT_SAID}</span></div>
    <button type="button" className="ghost signout" onClick={signOut}>Sign out</button>
  </>;
  const edit = (change: (person: Person) => void, note: string) => {update(next => change(next.people.find(item => item.id === id)!)); toast(note);};
  const tabs: [string, string][] = [['home', 'Home'], ...(person.can.playback ? [['playback', 'Playback'] as [string, string]] : []), ['connect', 'Connect'], ['accounts', 'Accounts'], ['activity', 'Activity'], ['you', 'You']];
  return <>
    {/* Watching together (src/together.tsx): while they are in one, and each invite they haven't answered, on every page of theirs. */}
    <TogetherBar hub={hub} live={live} toast={toast} me={id}/>
    <div className="person-head"><Avatar name={person.alias || person.name} avatar={person.avatar} size={64}/><div><h1>{personName(person, true)}</h1></div></div>
    <OwnNeeds page={page} person={person}/>
    <PasskeyOffer page={page} person={id}/>
    <PushOffer hub={hub} live={live} toast={toast} who={id}/>
    {!!hub.circleInvites?.length && <CircleInviteBar page={page} invites={hub.circleInvites}/>}
    {(person.paused || hub.groups.find(item => item.id === person.groupId)?.paused) && <div className="notice"><span>Nothing’s playing right now. Try again later.</span></div>}
    <Tabs base={base} tab={tab} tabs={tabs}/>
    {tab === 'home' && !person.devices.length && <div className="todo">
      <a href={`#${base}/connect`}><span className="check" aria-hidden="true">→</span><span><strong>Watch on a device</strong><small>Phone, TV or laptop. Takes a minute.</small></span></a>
    </div>}
    {/* Their first days: what they watched elsewhere, until they've brought some or said Not now (src/bring.tsx). */}
    {tab === 'home' && <BringStep page={page} person={person} base={base}/>}
    <PersonSections page={page} person={person} tab={tab === 'playback' && !person.can.playback ? 'home' : tab} mine base={base}/>
    {tab === 'you' && <section className="you-page">
      <div className="card settings you-profile">
        <div className="you-id"><ProfilePicture page={page} person={person}/><ProfileName page={page} person={person}/></div>
      </div>
      <h3 className="sub">Watching</h3>
      <FindMe hub={hub} live={live} toast={toast} me={id}/>
      <TogetherCard hub={hub} live={live} toast={toast} me={id}/>
      <div className="card settings"><WhereYouWatch hub={hub} person={person} live={live} toast={toast} mine/><DailyLimit {...editor(page, hub.groups.find(item => item.id === person.groupId), person, true)}/><OwnToday hub={hub}/>
        {/* Their apps’ settings against the sleeve’s: theirs alone, never on a page their manager opens (SleeveBack). */}
        {hub.sleeveName && <SleeveBack name={hub.sleeveName} live={live} toast={toast} me={id}/>}</div>
      <h3 className="sub">Signing in</h3>
      <div className="card settings">
        <Setting title="Password" hint="For this page. Your apps use their own password, under Connect."><button type="button" className="ghost small" onClick={() => setChanging(true)}>Change</button></Setting>
      </div>
      {/* Passkeys and site sign-ins belong with the password: all the ways in to this page. */}
      <Passkeys page={page} person={id}/>
      <SignedInOn live={live} toast={toast} at={`/api/people/${encodeURIComponent(id)}/signins`} notifications={MEMBER_KINDS.length > 0}/>
      {/* Notifications on this device, with a switch for each kind of theirs (MEMBER_KINDS, src/data.ts: the one gate). */}
      {/* Below them, what the hub sent them (RecentNotes): theirs alone, never their manager's to read. */}
      {MEMBER_KINDS.length > 0 && <><h3 className="sub">Notifications</h3><div className="card notify-card"><ThisDevice hub={hub} live={live} toast={toast} who={id}/></div><RecentNotes live={live} toast={toast} last={hub.push?.last}/></>}
      <Appearance hub={hub} update={update}/>
      <Guides/>
      {/* Leaving is theirs alone (worker/api.ts, leave): not on a page their manager holds beside their own. */}
      {!hub.manager && <button type="button" className="danger" onClick={() => setLeaving(true)}>Leave this hub</button>}
      <button type="button" className="ghost signout" onClick={signOut}>Sign out</button>
    </section>}
    {leaving && <Confirm title="Leave this hub?" body="Your apps are signed out and nothing plays. Nothing of yours is deleted yet: the manager can bring you back or remove you." action="Leave" onClose={() => setLeaving(false)}
      onYes={() => {setLeaving(false); void live.call('POST', `/api/people/${id}/leave`, {}).then(() => live.reload(), fail(toast));}}/>}
    {changing && <PasswordSheet toast={toast} onClose={() => setChanging(false)} onSave={(old, password) => live.call('POST', `/api/people/${id}/password`, {old, password}).then(() => live.reload())}/>}
  </>;
}

/* ---------- the real hub: opening an invite link, and signing in ---------- */
interface Asked {name: string; username: string; owner: string; joined: boolean}
/* An invite link. It asks for that page's password or passkey, whoever is signed in in this browser, the hub's manager too,
   unless that person's was given here already (worker/api.ts, join; learned:D-PE-3): a tab or the browser signed in as them opens
   their page at once, and so does a new tab in a browser holding their sign-in beside the manager's (`as`: this tab becomes theirs,
   beAs). The manager's sign-in alone never opens it. On a link nobody has used yet, whoever opens it chooses the password. `beside`:
   the hub's manager is signed in here and stays so: this tab becomes the person's (beAs), other tabs stay the manager's. `manager`
   without it: another hub's manager is signed in here, and this sign-in takes that one's place. (The preview takes any password, an
   empty one too: SAMPLE.) */
export function JoinGate({token, live, toast, manager, signedAs, onIn}: {token: string; live: Live; toast: Toast; manager: boolean; signedAs?: string; onIn: () => void}) {
  const [info, setInfo] = useState<Asked | 'gone' | null>(null), [beside, setBeside] = useState(false), [pass, setPass] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {void live.call<{gone?: boolean; ok?: boolean; as?: string; ask?: Asked; beside?: boolean}>('POST', '/api/join', {token}).then(found => {
    if (found.ok) {if (found.as) beAs(found.as); return onIn();}
    setBeside(!!found.beside); setInfo(found.ask ?? 'gone');
  }, fail(toast));}, [token]);
  const least = SAMPLE ? 0 : info && info !== 'gone' && info.joined ? 1 : 8;
  if (!info) return <p className="empty">Opening…</p>;
  if (info === 'gone') return <p className="empty">This link is no longer valid. Ask for a new one.</p>;
  // What is true of whoever is signed in here already: the hub's manager stays signed in; anyone else is replaced.
  const here = beside ? `You stay signed in as the manager in your other tabs. This tab opens ${info.name}’s page.` : manager ? `Another hub is signed in on this browser. Continuing signs ${info.name} in instead.` : signedAs ? `${signedAs} is signed in on this browser. Continuing signs ${info.name} in instead.` : '';
  return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); setBusy(true); void live.call<{as?: string; who?: string}>('POST', '/api/join', {token, password: pass}).then(found => {if (found.as) beAs(found.as); passkeyOffer.signed('password', found.who); onIn();}, fail(toast)).finally(() => setBusy(false));}}>
    <div className="stack center"><Avatar name={info.name} size={84}/><h1>Hi {info.name}</h1><p className="muted">{info.joined ? canPasskey() ? 'Type your password to open your page, or use a passkey.' : 'Type your password to open your page.' : beside ? `Nobody has used this link yet. Choose a password for ${info.name}’s page. It is asked for on any other browser, and after signing out.` : 'You’ve been invited. Choose a password for your page here. Only you know it.'}</p>{here && <p className="muted small">{here}</p>}</div>
    {/* Their name is their username. It only matters on the Connect tab, so it is not mentioned here; the hidden field lets a password manager file the password under it. */}
    <input type="text" value={info.username} readOnly autoComplete="username" hidden/>
    <label htmlFor="join-pass">Password</label><input id="join-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete={info.joined ? 'current-password' : 'new-password'} autoFocus placeholder={info.joined || SAMPLE ? '' : 'At least 8 characters'}/>
    {!info.joined && !SAMPLE && !!pass && pass.length < 8 && <p className="warn small">At least 8 characters: {8 - pass.length} more to go.</p>}
    {SAMPLE && <p className="muted small">Preview: any password works. You can leave it empty.</p>}
    <button className="primary big" disabled={busy || pass.length < least}>Continue</button>
    {/* Only once they have joined: a passkey is added from their own page, after a password. Only their own opens this link. */}
    {info.joined && canPasskey() && <button type="button" className="ghost big" disabled={busy} onClick={() => {setBusy(true); void usePasskey(token).then(who => {passkeyOffer.signed('passkey', who); onIn();}, (error: Error) => toast(error.name === 'NotAllowedError' ? 'No passkey was used' : error.message, true)).finally(() => setBusy(false));}}>Use a passkey</button>}
    <p className="muted small center-text">{info.joined ? 'Forgot it? Whoever invited you can send you a new link to choose a new one.' : 'Your apps get their own password, which you’ll find inside.'}</p>
    {/* The hub's manager is signed in on this browser: back to their own view, as from any person's page. */}
    {beside && <a className="link center-text" href="#/">Back to People</a>}
  </form>;
}
/* ---------- a TV's Quick Connect link ---------- */
/* A player app's Quick Connect link: front.ts sends /h/<code>/web here, keeping the TV's code after the #. Nothing is approved
   without a tap, and the TV always becomes someone in the hub, named on the Approve button: the manager picks who (never
   themselves); a person approves it as themselves, or as someone else with that person's password for this site; with nobody
   signed in, a person gives their name and password, or the manager signs in first. `tv`: the hub the TV asked. */
export function TvGate({live, toast, hub, person, tv, given}: {live: Live; toast: Toast; hub: Hub | null; person?: Person; tv: string; given: string}) {
  const [code, setCode] = useState(/^\d{6}$/.test(given) ? given : ''), [typed, setTyped] = useState(''), [pick, setPick] = useState(''), [other, setOther] = useState(false), [circle, setCircle] = useState('');
  const [name, setName] = useState(''), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(''), [error, setError] = useState(''), [signing, setSigning] = useState(false);
  const here = !!hub && (!tv || hub.code === tv), chosen = hub?.people.find(item => item.id === pick);
  const targetId = person ? person.id : pick, circleChoices = hub && targetId ? (hub.circles ?? []).filter(item => item.members.some(member => member.id === targetId)) : [];
  useEffect(() => {setCircle('');}, [pick, other]);
  // The hub's own answer is said in place: an expired or unknown code, a wrong password, a missing profile PIN.
  const approve = (work: Promise<string>) => {setBusy(true); setError(''); void work.then(setDone, (failure: Error) => setError(failure.message)).finally(() => setBusy(false));};
  const lead = <p className="muted">A device is asking to sign in with the code {code.slice(0, 3)} {code.slice(3)}.</p>, said = error && <p className="warn">{error}</p>;
  const circlePick = (whoName: string) => !!circleChoices.length && <>
    <fieldset className="tv-circles"><legend>Start in a circle</legend>
      <div className="tv-people" role="radiogroup" aria-label="Circle for the device">
        <label><input type="radio" name="tv-circle" checked={!circle} onChange={() => setCircle('')}/><span>Just {whoName}</span></label>
        {circleChoices.map(item => <label key={item.id}><input type="radio" name="tv-circle" checked={circle === item.id} onChange={() => setCircle(item.id)}/><span>{item.name}</span></label>)}
      </div>
    </fieldset>
    {!!circle && <p className="muted small">The device signs in as {whoName} through {circleChoices.find(item => item.id === circle)?.name}. They can switch to other people in it inside the app, with their PINs.</p>}
  </>;
  if (done) return <div className="setup stack gate center"><h1>Device approved</h1><p className="muted">It signs in as {done} in a few seconds.</p><a className="link" href={SAMPLE ? `${location.pathname}${location.search.includes('sample') ? '?sample' : ''}#/` : '/'}>Go to the hub</a></div>;
  if (!code) return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); setCode(typed);}}>
    <h1>Sign in a device</h1><p className="muted">Choose Quick Connect in the app, then type the code it shows.</p>
    <label htmlFor="tv-code">Code from the device</label><input id="tv-code" inputMode="numeric" maxLength={6} placeholder="6-digit code" autoFocus value={typed} onChange={event => setTyped(event.target.value.replace(/\D/g, ''))}/>
    <button className="primary big" disabled={typed.length !== 6}>Continue</button>
  </form>;
  if (signing && !hub) return <><SignInPage live={live} toast={toast} canCreate={false}/><button type="button" className="link center-text tv-back" onClick={() => setSigning(false)}>Back to the device</button></>;
  if (here && !person && !other) return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); if (chosen) approve(live.call('POST', `/api/people/${chosen.id}/quick`, {code, circle}).then(() => chosen.name));}}>
    <h1>Sign this device in as…</h1>{lead}
    {hub!.people.length ? <div className="tv-people" role="radiogroup" aria-label="Who the device is for">{inGroups(hub!.groups, hub!.people, item => <label key={item.id}><input type="radio" name="tv-person" checked={pick === item.id} onChange={() => setPick(item.id)}/><Avatar name={item.name} avatar={item.avatar} size={32}/><span>{item.name}</span></label>,
      (group, people) => <Fragment key={group.id}><h3 className="tv-group">{group.name}</h3>{people}</Fragment>)}</div>
      : <p className="muted">Nobody is in this hub yet. Add someone under People first.</p>}
    {chosen && circlePick(chosen.name)}
    {said}
    <button className="primary big" disabled={busy || !chosen}>{chosen ? `Approve as ${chosen.name}` : 'Approve'}</button>
    <p className="muted small center-text">The device gets their Home and plays as them. It never signs in as you.</p>
  </form>;
  if (here && person && !other) return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); approve(live.call('POST', `/api/people/${person.id}/quick`, {code, circle}).then(() => person.name));}}>
    <div className="stack center"><Avatar name={person.name} avatar={person.avatar} size={84}/><h1>Sign this device in as {person.name}?</h1>{lead}</div>
    {circlePick(person.name)}
    {said}
    {/* Ready for the one tap that approves it (never approved by itself). */}
    <button className="primary big" disabled={busy} autoFocus>Approve as {person.name}</button>
    <button type="button" className="ghost big" onClick={() => {setOther(true); setError('');}}>Someone else</button>
  </form>;
  // Someone else, or nobody signed in here: whoever it is for, by their name and password for this site.
  const who = name.trim();
  return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); approve(live.call<{name: string}>('POST', '/api/quick', {hub: tv || hub?.code, code, name: who, password: pass}).then(found => found.name));}}>
    <h1>Sign this device in</h1>{lead}<p className="muted">Type the name of whoever it’s for, and their password for the hub.</p>
    {hub && !here && <p className="muted small">This browser is signed in to another hub.</p>}
    <label htmlFor="tv-name">Name</label><input id="tv-name" value={name} onChange={event => setName(event.target.value)} autoComplete="username" autoCapitalize="words" autoFocus/>
    <label htmlFor="tv-pass">Their password</label><input id="tv-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete="current-password"/>
    {said}
    <button className="primary big" disabled={busy || !who || !pass}>{who ? `Approve as ${who}` : 'Approve'}</button>
    {other ? <button type="button" className="link center-text" onClick={() => {setOther(false); setError('');}}>Back</button>
      : !hub && <button type="button" className="link center-text" onClick={() => setSigning(true)}>Run this hub? Sign in</button>}
  </form>;
}
/* How to run a copy of your own, for a site that is not taking new hubs (the sign-in page). */
const SETUP_GUIDE = 'https://aiohub.pages.dev/go/setup';
export function SignInPage({live, toast, canCreate}: {live: Live; toast: Toast; canCreate: boolean}) {
  // This browser remembers the last hub code used on it, so signing out never loses it.
  const [user, setUser] = useState(() => hubCode.get()), [pass, setPass] = useState(''), [code, setCode] = useState(''), [lost, setLost] = useState(false), [busy, setBusy] = useState(false);
  return <form className="setup stack gate" onSubmit={event => {event.preventDefault(); setBusy(true); void live.call('POST', '/api/signin', lost ? {username: user, recovery: code, password: pass} : {username: user, password: pass}).then(() => {passkeyOffer.signed('password', ''); hubCode.set(user.trim().toLowerCase()); return live.reload();}, fail(toast)).finally(() => setBusy(false));}}>
    <h1>{lost ? 'Use a recovery code' : 'Sign in'}</h1><p className="muted">{lost ? 'A recovery code works once. Choose a new password with it. Your passkeys are removed, and every other sign-in ends.' : canPasskey() ? 'For the person who runs the hub. Invited? Open the link you were sent, or use your passkey below.' : 'For the person who runs the hub. Invited? Open the link you were sent.'}</p>
    <label htmlFor="in-user">Hub code</label><input id="in-user" value={user} onChange={event => setUser(event.target.value)} autoComplete="username" autoCapitalize="none" autoFocus/>
    <p className="muted small">The short code you got when you created the hub.</p>
    {lost && <><label htmlFor="in-code">Recovery code</label><input id="in-code" value={code} onChange={event => setCode(event.target.value)} autoComplete="off"/></>}
    <label htmlFor="in-pass">{lost ? 'New password' : 'Password'}</label><input id="in-pass" type="password" value={pass} onChange={event => setPass(event.target.value)} autoComplete={lost ? 'new-password' : 'current-password'} placeholder={lost ? 'At least 8 characters' : ''}/>
    <button className="primary big" disabled={busy || !user.trim() || !pass || (lost && (!code.trim() || pass.length < 8))}>{lost ? 'Set password and sign in' : 'Sign in'}</button>
    {!lost && canPasskey() && <button type="button" className="ghost big" disabled={busy} onClick={() => {setBusy(true); void usePasskey().then(who => {passkeyOffer.signed('passkey', who); return live.reload();}, (error: Error) => toast(error.name === 'NotAllowedError' ? 'No passkey was used' : error.message, true)).finally(() => setBusy(false));}}>Use a passkey</button>}
    <button type="button" className="link center-text" onClick={() => setLost(!lost)}>{lost ? 'Back to sign in' : 'Forgot your password?'}</button>
    {canCreate ? <a className="link center-text" href="#/setup">Create a hub</a> : <p className="muted small center-text closed">This site isn’t taking new hubs. <a className="link" href="/?sample">Try the preview</a>, or <a className="link" href={SETUP_GUIDE} target="_blank" rel="noreferrer">run your own</a>.</p>}
  </form>;
}
