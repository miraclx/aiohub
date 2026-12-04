import {useEffect, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import {DragDropProvider} from '@dnd-kit/react';
import {isSortableOperation, useSortable} from '@dnd-kit/react/sortable';
import type {Live} from './live';
import {resetTime} from './live';
import {FOR_YOU_KINDS, LABEL_EXAMPLES, LANGUAGES, MARKS, allServices, budgetOf, defaultAddons, defaultSettings, fillOrder, labelKind, labelText, offOf, orderOf, shareLimit, signUp} from './data';
import type {ForYouDetail, Hub, Label, Level, Resolved, Settings, Shown} from './data';
import {Chips, Confirm, Segments, Setting, Switch, hash} from './ui';
import type {Scope} from './ui';
import {Grip, moved} from './home';

export interface EditorProps {
  hub: Hub; resolved: Resolved; scope: Scope; mine?: boolean;
  set: <K extends keyof Settings>(key: K, value: Settings[K], note?: string) => void;
  reset: (key: keyof Settings) => void;
  update: (change: (hub: Hub) => void) => void; toast: (text: string) => void;
  live: Live;
  /* On a person's own page: whether their MDBList sync is on, which hiding what's been watched needs. */
  kept?: boolean;
  /* On a person's own page: the content limit is set for them, so it is shown but not changed here. */
  limitSet?: boolean;
}
// Names AIOStreams knows. (Yoruba is not one of them, so it cannot be offered for audio.)
const languages = LANGUAGES.map(language => language.name);

/* At the hub level, whether a value differs from the one this copy of the site ships with (defaultSettings), so it can be
   reset to it as a group's or person's can be to the level above. The debrid account is the hub's own pick, with no default. */
const fromDefault = (values: Settings, key: keyof Settings, scope: Scope) => scope.level === 'hub' && key !== 'debrid' && JSON.stringify(values[key] ?? null) !== JSON.stringify(defaultSettings()[key] ?? null);
export function PlaybackEditor({resolved: {values, from}, scope, set, reset, mine, kept, limitSet}: EditorProps) {
  const unkept = scope.level === 'own' && !kept;
  const line = (key: keyof Settings) => ({from: from[key], scope, onReset: () => reset(key), changed: fromDefault(values, key, scope)});
  const who = scope.level === 'hub' ? 'Everyone starts with these.' : scope.level === 'group' ? `Everyone in ${scope.names.group} starts with these.` : mine ? 'Yours. Anything you have not changed follows the group.' : 'Anything not changed here follows the group.';
  return <section>
    <div className="section-head"><div><h2>Playback</h2><p className="muted">{who}</p></div></div>
    <h3 className="sub first">Picking a stream</h3>
    <div className="card settings">
      <Setting title="Quality" hint={values.quality === 'saver' ? 'Small, efficient files, whatever the resolution: a 4K movie that fits wins. Up to about 3 GB a movie. Starts fastest and suits slower connections.' : values.quality === 'best' ? 'Highest quality available.' : 'Good picture without huge files.'} {...line('quality')}>
        <Segments label="Quality" value={values.quality} onChange={value => set('quality', value)} options={[{value: 'saver', label: 'Data saver'}, {value: 'balanced', label: 'Balanced'}, {value: 'best', label: 'Best'}]}/></Setting>
      <Setting title="Largest file" hint={values.maxSizeGb >= 100 ? 'No limit.' : `Skip anything bigger than ${values.maxSizeGb} GB.`} {...line('maxSizeGb')}>
        <input type="range" min={1} max={100} step={1} value={values.maxSizeGb} aria-label="Largest file in gigabytes" onChange={event => set('maxSizeGb', Number(event.target.value), 'Size limit saved')}/></Setting>
      <Setting column title="Audio languages" hint="Streams in these come first." {...line('languages')}><Chips all={languages} value={values.languages} onChange={value => set('languages', value)}/></Setting>
      <Setting title="Instant streams first" hint="Streams the debrid account already has play at once. The rest make it fetch the file first, which can take minutes." {...line('cachedFirst')}><Switch label="Instant streams first" checked={values.cachedFirst} onChange={value => set('cachedFirst', value)}/></Setting>
      <Setting title="How long to look" hint={values.search === 'fast' ? 'Starts quickest: stops once a few instant streams turn up, within 8 seconds.' : values.search === 'thorough' ? 'Waits for every source: the most choice, the slowest to start.' : 'Stops once there are enough good instant streams, within 10 seconds.'} {...line('search')}>
        <Segments label="How long to look" value={values.search} onChange={value => set('search', value)} options={[{value: 'fast', label: 'Fast'}, {value: 'balanced', label: 'Balanced'}, {value: 'thorough', label: 'Thorough'}]}/></Setting>
    </div>
    <h3 className="sub">In the player</h3>
    <div className="card settings">
      <Setting column title="Subtitles" hint="Found on OpenSubtitles in these languages and offered in the player. Tracks inside the file are always offered too." {...line('subtitles')}><Chips all={languages} value={values.subtitles} onChange={value => set('subtitles', value)}/></Setting>
      {/* AIOStreams holds this once for the whole setup, so it is a Defaults-only switch. */}
      {scope.level === 'hub' && <Setting title="Skip buttons" hint="Skip intro, recap and credits, where the title has them marked." {...line('skip')}><Switch label="Skip buttons" checked={values.skip} onChange={value => set('skip', value)}/></Setting>}
    </div>
    <h3 className="sub">What shows up</h3>
    <div className="card settings">
      {limitSet ? <Setting title="Content limit" hint="Set for you by whoever runs the hub."><span className="muted">{values.limit === 'kids' ? 'Kids' : values.limit === 'teen' ? 'Teens' : 'Everything'}</span></Setting> : <Setting title="Content limit" hint={values.limit === 'kids' ? 'Only titles rated PG or lower, in rows and in search. Anything without a rating is left out as well, so some rows come up shorter.' : values.limit === 'teen' ? 'Nothing rated above PG-13, in rows or in search.' : 'No limit on ratings.'} {...line('limit')}>
        <Segments label="Content limit" value={values.limit} onChange={value => set('limit', value)} options={[{value: 'kids', label: 'Kids'}, {value: 'teen', label: 'Teens'}, {value: 'all', label: 'Everything'}]}/></Setting>}
 {/* AIOMetadata does this, from their MDBList, so only with MDBList sync on (native.ts, hideWatchedMdblist): in every catalog but
    those whose id says watchlist, up next or history (its catalogFilters.ts, 4.2.3) and those that say not to (native.ts,
    EVERYTHING). The rows that suggest something new leave out what they have seen either way (seen.ts). */}
 {<Setting title="Hide what’s been watched" hint={`Needs MDBList sync. Leaves what MDBList has as watched out of every row but the Watchlist, Up Next, New for you, Recently Watched, Right now, Pick back up, Seasonal and Top 10. ${scope.level !== 'own' ? 'Rows that suggest something new leave out what each person has seen either way.' : mine ? 'Rows that suggest something new leave out what you’ve seen either way.' : 'Rows that suggest something new leave out what they’ve seen either way.'}`} {...line('hideWatched')}><Switch label="Hide watched" checked={values.hideWatched && !unkept} disabled={unkept} onChange={value => set('hideWatched', value)}/></Setting>}
      <Setting title="Hide episode spoilers" hint="Blurs the pictures of episodes not watched yet." {...line('spoilers')}><Switch label="Hide episode spoilers" checked={values.spoilers} onChange={value => set('spoilers', value)}/></Setting>
      <Setting title="Hide unreleased titles" hint="Nothing that cannot be watched yet." {...line('unreleased')}><Switch label="Hide unreleased titles" checked={values.unreleased} onChange={value => set('unreleased', value)}/></Setting>
      {<Setting title="Posters" hint={values.posters === 'better' ? 'Better Posters: clean art with the rating on it.' : 'Standard art, nothing added.'} {...line('posters')}>
        <Segments label="Posters" value={values.posters} onChange={value => set('posters', value)} options={[{value: 'better', label: 'Better Posters'}, {value: 'plain', label: 'Plain'}]}/></Setting>}
      {values.posters === 'better' && <Setting title="Age rating on posters" hint="Adds the age rating, such as PG-13 or TV-MA, to a corner of each poster." {...line('ageBadge')}><Switch label="Age rating on posters" checked={!!values.ageBadge} onChange={value => set('ageBadge', value)}/></Setting>}
    </div>
  </section>;
}

/* The daily limit (worker/requests.ts): a share of the hub's daily budget, in steps of 5%; set on a group or the hub, each person
   in it gets that share, measured against their own count. With Pause playing in a person's and a group's Settings, under the
   daily budget for the hub, and on a person's own page under You. The manager sets it at any level, with a slider whose far left is no
   limit; a person sees the one that applies to them, if any, and never changes it. With no budget (none set under General and no
   allowance for the site) the slider is shown but cannot be moved, and nothing is limited. The hint says what the share buys in
   hours of watching, as the slider moves; the time is when the count starts again (00:00 UTC), in this device's own time. */
export function DailyLimit({hub, resolved: {values, from: levels}, scope, set, reset, mine}: EditorProps) {
  const from = levels.dailyShare, line = {from, scope, onReset: () => reset('dailyShare'), changed: fromDefault(values, 'dailyShare', scope)}, perHour = hub.perHour, budget = budgetOf(hub), onSave = (value: number) => set('dailyShare', value, value ? 'Daily limit saved' : 'No daily limit');
  const saved = values.dailyShare ?? 0, [share, setShare] = useState(saved);
  useEffect(() => setShare(saved), [saved]);
  const after = `Past it, nothing new plays until ${resetTime()}; browsing still works.`, buys = `${share}% · ${watchingFor(shareLimit(share, budget), perHour)}.`;
  if (mine) return saved && budget ? <Setting title="Daily limit" hint={`${buys} Set by whoever runs the hub. ${after}`}><span className="muted nowrap">{saved}% of the hub’s budget</span></Setting> : null;
  const at = share ? (share === saved ? from : scope.level) : scope.level;
  const who = at === 'own' ? 'this person' : at === 'group' ? `each person in ${scope.level === 'group' ? 'this group' : scope.names.group}` : `each person on ${scope.level === 'hub' ? 'this hub' : 'the hub'}`;
  const hint = !budget ? 'Set a daily budget for the hub first.' : share ? `${buys} A share of the hub’s daily budget for ${who}, counted on their own. ${after}` : `No limit for ${who}. Move the slider to give a share of the hub’s daily budget.`;
  const commit = (value: number) => {if (value !== saved) onSave(value);};
  return <Setting column title="Daily limit" hint={hint} {...line}>
    <div className="share-field">
      <input type="range" min={0} max={100} step={5} value={share} disabled={!budget} aria-label="Daily limit as a share of the hub’s budget" aria-valuetext={share ? `${share}%` : 'No limit'}
        onChange={event => setShare(Number(event.target.value))} onPointerUp={event => commit(Number(event.currentTarget.value))} onKeyUp={event => commit(Number(event.currentTarget.value))} onBlur={event => commit(Number(event.currentTarget.value))}/>
      <output className="muted small">{share ? `${share}%` : 'No limit'}</output>
    </div></Setting>;
}
/* What a number of requests buys, in hours of watching a day at the hub's own rate (requests per hour of watching,
   worker/requests.ts; 400 when the page has none), rounded the way people say it. */
function watchingFor(limit: number, perHour = 400) {
  const minutes = limit / Math.max(1, perHour) * 60;
  if (minutes < 20) return 'less than half an hour of watching a day';
  if (minutes < 45) return 'about half an hour of watching a day';
  if (minutes < 90) return 'about 1 hour of watching a day';
  const hours = Math.round(minutes / 60);
  return hours >= 24 ? 'enough to watch all day' : `about ${hours} hours of watching a day`;
}
/* A number of requests that saves when the box is left or Enter is pressed, never on each key (a budget of 5 on the way to 5000).
   Blank (or 0) is none. */
export function NumberField({value, label, empty, onSave}: {value: number; label: string; empty: string; onSave: (value: number) => void}) {
  const shown = value ? String(value) : '', [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const typed = text.replace(/[\s,.]/g, ''), next = typed === '' ? 0 : Number(typed);
    if (!Number.isInteger(next) || next < 0 || next > 100_000_000) return setText(shown);
    if (next !== value) onSave(next); else setText(shown);
  };
  return <input aria-label={label} inputMode="numeric" placeholder={empty} value={text} onChange={event => setText(event.target.value)} onBlur={commit} onKeyDown={event => {if (event.key === 'Enter') event.currentTarget.blur();}} autoComplete="off"/>;
}

/* The stream label: three ready-made ones, each with four streams as an app lists them (fixed text: src/data.ts, LABEL_EXAMPLES),
   and, for the manager on the hub or a group, a label of their own wording. A person picks a ready-made one; a custom label
   that reaches them is shown, not edited. */
const LABEL_CHOICES = [
  {id: 'standard', title: 'Standard', does: 'Four lines: the picture, the title, the size and length, the sound.'},
  {id: 'full', title: 'Full', does: 'Everything known about the stream, one kind of fact a line.'},
  {id: 'compact', title: 'Compact', does: 'Two lines, for small screens: the picture and the size, then the sound.'},
] as const;
function StreamLabel({value, canWrite, mine, editor, onSave}: {value: Label; canWrite: boolean; mine?: boolean; editor: string; onSave: (value: Label) => void}) {
  const kind = labelKind(value), text = labelText(value);
  const [draft, setDraft] = useState(text), [writing, setWriting] = useState(false);
  // (By what the label is, not the object it came in: a page that reads the hub again must not clear a box being typed in.)
  useEffect(() => {setDraft({name: text.name, description: text.description}); setWriting(false);}, [kind, text.name, text.description]);
  const open = canWrite && (writing || kind === 'custom'), dirty = draft.name !== text.name || draft.description !== text.description || kind !== 'custom';
  return <div className="labels" role="radiogroup" aria-label="Stream label">
    <div className="label-choices">
      {LABEL_CHOICES.map(choice => <button type="button" key={choice.id} role="radio" aria-checked={kind === choice.id && !writing} className={`label-choice${kind === choice.id && !writing ? ' on' : ''}`} onClick={() => {setWriting(false); onSave(choice.id);}}>
        <strong>{choice.title}</strong><span className="muted small">{choice.does}</span>
        <span className="label-examples">{LABEL_EXAMPLES.map(example => {const [first, ...rest] = example[choice.id].split('\n'); return <span className="label-example" key={example.what} aria-label={`${choice.title}: ${example.what.charAt(0).toLowerCase() + example.what.slice(1)}`}><b>{first}</b>{rest.map((line, at) => <span key={at}>{line}</span>)}</span>;})}</span>
      </button>)}
    </div>
    <p className="muted small">The examples are an episode, a 4K film, a stream that is not ready yet, one already in the library, and a file that holds two episodes. {MARKS.ready} plays at once. {MARKS.waiting} has to be fetched first, which can take minutes. {MARKS.library} is already in the debrid account’s library.</p>
    {canWrite ? <button type="button" role="radio" aria-checked={open} className={`label-choice wide${open ? ' on' : ''}`} onClick={() => setWriting(true)}><strong>Custom</strong><span className="muted small">A label in your own wording.</span></button>
      : kind === 'custom' && <p className="muted small">{mine ? 'A custom label is in use, set by whoever runs the hub. Pick Standard, Full or Compact to use one of those.' : 'A custom label is in use. It is written under Hub or on the group. Pick Standard, Full or Compact to use one of those here.'}</p>}
    {open && <div className="stack label-edit">
      <p className="muted small">Written as an AIOStreams formatter template. {editor && <><a className="link" href={`${editor}/stremio/configure?menu=formatter`} target="_blank" rel="noreferrer">Build one in AIOStreams’ editor</a>, then paste its two parts here. </>}<a className="link" href="https://aiostreams.org/reference/custom-formatter/" target="_blank" rel="noreferrer">What can go in a template</a></p>
      <label htmlFor="label-first">First line</label><textarea id="label-first" rows={3} spellCheck={false} value={draft.name} onChange={event => setDraft({...draft, name: event.target.value})}/>
      <label htmlFor="label-rest">The rest</label><textarea id="label-rest" rows={6} spellCheck={false} value={draft.description} onChange={event => setDraft({...draft, description: event.target.value})}/>
      <div className="split"><button type="button" className="ghost" onClick={() => {setDraft(text); setWriting(false);}} disabled={kind === 'custom' && !dirty}>{kind === 'custom' ? 'Discard' : 'Cancel'}</button><button type="button" className="primary" disabled={!dirty || draft.name.length > 20_000 || draft.description.length > 20_000} onClick={() => onSave({name: draft.name, description: draft.description, custom: true})}>Save</button></div>
    </div>}
  </div>;
}

export function SourcesEditor({hub, resolved: {values, from}, scope, set, reset, update, toast, live, mine}: EditorProps) {
  const service_ = (method: string, name: string, body: unknown, note: string) => void live.call(method, `/api/services/${encodeURIComponent(name)}`, body).then(() => {toast(note); live.apps(); return live.reload();}, (error: Error) => toast(error.message));
  const line = (key: keyof Settings) => ({from: from[key], scope, onReset: () => reset(key), changed: fromDefault(values, key, scope)});
  const [service, setService] = useState(''), [key, setKey] = useState(''), [link, setLink] = useState(''), [replacing, setReplacing] = useState(''), [fresh, setFresh] = useState('');
  const free = allServices.filter(item => !hub.services.includes(item)), shipped = defaultAddons(); // the wording of a built-in source's note is the site's, not what a hub happened to save
  const [ask, setAsk] = useState<{title: string; body: string; action: string; yes: () => void} | null>(null);
  return <section>
    {ask && <Confirm title={ask.title} body={ask.body} action={ask.action} onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
    <div className="section-head"><div><h2>Sources</h2><p className="muted">Where streams come from and how they are listed.</p></div></div>
    {scope.level === 'hub' && <><h3 className="sub first">Debrid accounts</h3>
      <ul className="accounts">{hub.services.map(item => <li key={item}><div><h3>{item}</h3><p>{(names => names ? `Used by ${names}.` : 'No group uses it.')(hub.groups.filter(group => (group.settings.debrid ?? hub.defaults.debrid) === item).map(group => group.name).join(', '))}</p>
        {/* Real-Debrid lets an account stream to one IP at a time; the hub leaves AIOStreams' proxy setting alone, so one set there stays. */}
        {item === 'Real-Debrid' && <p className="muted small">Real-Debrid allows one IP at a time, so people watching from different places can trip it. A proxy set in AIOStreams avoids that; its login is under <a className="link" href="#/hub/general">General, Advanced</a>.</p>}</div>
        {replacing === item
          ? <form className="field-row narrow" onSubmit={event => {event.preventDefault(); service_('PUT', item, {key: fresh}, `${item} key replaced`); setReplacing(''); setFresh('');}}><input type="password" aria-label={`New ${item} key`} placeholder="New API key" autoComplete="off" autoFocus value={fresh} onChange={event => setFresh(event.target.value)}/><button className="ghost small" disabled={!fresh.trim()}>Save</button></form>
          : <button type="button" className="ghost small" onClick={() => {setReplacing(item); setFresh('');}}>Replace key</button>}
        {hub.services.length > 1 && <button type="button" className="ghost small" disabled={values.debrid === item || hub.groups.some(group => group.settings.debrid === item) || hub.people.some(person => person.settings.debrid === item)} title="Move every group off this account first" onClick={() => setAsk({title: `Disconnect ${item}?`, body: `Its key leaves the hub, and nothing plays from ${item} until it is connected again.`, action: 'Disconnect', yes: () => service_('DELETE', item, undefined, `${item} disconnected`)})}>Disconnect</button>}</li>)}
        {!!free.length && <li><form className="connect" onSubmit={event => {event.preventDefault(); const name = service || free[0]; service_('PUT', name, {key}, `${name} connected`); setKey(''); setService('');}}>
          <select aria-label="Service" value={service || free[0]} onChange={event => setService(event.target.value)}>{free.map(item => <option key={item}>{item}</option>)}</select>
          <input type="password" aria-label="API key" placeholder="API key" autoComplete="off" value={key} onChange={event => setKey(event.target.value)}/>
          <button className="ghost small" disabled={!key.trim()}>Connect</button><a className="link small" href={signUp[service || free[0]]} target="_blank" rel="noreferrer">Get an account</a></form></li>}
      </ul></>}
    <div className={`card settings${scope.level === 'hub' ? ' gap' : ''}`}>
      <Setting title="Debrid account" hint={scope.level === 'hub' ? 'The one new groups use.' : 'Which connected account plays the streams.'} {...line('debrid')}>
        {hub.services.length > 1 ? <Segments label="Debrid account" value={values.debrid} onChange={value => set('debrid', value)} options={hub.services.map(item => ({value: item, label: item}))}/> : <span className="pill">{values.debrid}</span>}</Setting>
    </div>
    <h3 className="sub">Stream sources</h3>
    <div className="card settings">
      <Setting column title="Search these" hint="Results from all of them are combined, then sorted by the playback settings." {...line('sources')}>
        <ul className="addons">{hub.addons.map(addon => {const absent = !!hub.missing?.includes(addon.id), on = !absent && (addon.locked || values.sources.includes(addon.id)); return <li key={addon.id}><div><strong>{addon.name}</strong><small>{absent ? 'Not offered by your AIOStreams server.' : shipped.find(item => item.id === addon.id)?.note ?? addon.note}{addon.custom && scope.level === 'hub' && <> <button type="button" className="link" onClick={() => {update(next => {next.addons = next.addons.filter(item => item.id !== addon.id); const drop = (target: {sources?: string[]}) => {if (target.sources) target.sources = target.sources.filter(item => item !== addon.id);}; drop(next.defaults); next.groups.forEach(group => drop(group.settings)); next.people.forEach(person => drop(person.settings));}); toast(`${addon.name} removed`);}}>Remove</button></>}</small></div>
          <Switch label={addon.name} checked={on} disabled={addon.locked || absent} onChange={value => set('sources', value ? [...values.sources, addon.id] : values.sources.filter(item => item !== addon.id))}/></li>;})}</ul>
        <form className="field-row" onSubmit={event => {
          event.preventDefault(); const text = link.trim(); if (!text) return;
          const url = text.replace(/^stremio:\/\//, 'https://'), name = url.replace(/^https?:\/\//, '').split('/')[0], id = `custom-${hash(url)}`;
          if (!/^https:\/\/\S+\/manifest\.json(\?\S*)?$/.test(url)) return toast('Paste the https address of the source’s manifest.json');
          if (!hub.addons.some(addon => addon.id === id)) update(next => {next.addons.push({id, name, note: scope.level === 'hub' ? 'Added by link.' : 'Added by link. Remove it under Hub.', custom: true, url});});
          set('sources', [...values.sources.filter(item => item !== id), id], `Added ${name}`); setLink('');
        }}><input aria-label="Addon link" placeholder="Add another by its manifest link" value={link} onChange={event => setLink(event.target.value)} autoComplete="off"/><button className="ghost" disabled={!link.trim()}>Add</button></form>
      </Setting>
    </div>
    <h3 className="sub">How a stream is listed</h3>
    <div className="card settings">
      <Setting column title="Stream label" hint="How each stream is named in an app’s list of versions." {...line('formatter')}><StreamLabel value={values.formatter} canWrite={scope.level !== 'own'} mine={mine} editor={(hub.hostUrl || hub.usual?.aiostreams || '').replace(/\/+$/, '')} onSave={value => set('formatter', value, 'Label saved')}/></Setting>
    </div>
  </section>;
}

/* The hub's two catalog keys, on Hub, Home above the rows they build: laid out like the debrid accounts under Sources (what it
   does, then Replace key once it is connected). */
export function Catalogs({hub, live, toast}: {hub: Hub; live: Live; toast: (text: string) => void}) {
  const [tmdb, setTmdb] = useState(''), [lists, setLists] = useState(''), [replacing, setReplacing] = useState('');
  const [ask, setAsk] = useState(false);
  const done = (note: string) => {toast(note); live.apps(); return live.reload();}, failed = (error: Error) => toast(error.message);
  return <section>
    {ask && <Confirm title="Remove the hub’s MDBList key?" body="The collections and lists that read MDBList leave everyone’s Home, except for people who connected their own MDBList." action="Remove" onYes={() => {setAsk(false); void live.call('DELETE', '/api/keys/mdblist').then(() => done('MDBList key removed'), failed);}} onClose={() => setAsk(false)}/>}
    <div className="section-head"><div><h2>Catalogs</h2><p className="muted">Where the Home rows come from. Both keys are free.</p></div></div>
    <ul className="accounts catalogs">{([
      {id: 'tmdb', name: 'TMDB', on: hub.tmdb, does: 'Builds the Home rows.', missing: 'Missing. Home rows are built from TMDB; the key is free.', get: 'https://www.themoviedb.org/settings/api', value: tmdb, setValue: setTmdb},
      {id: 'mdblist', name: 'MDBList', on: hub.mdblist, does: 'Builds the collection rows (Services, Genres) from MDBList lists.', missing: 'Optional. Without it the collection rows (Services, Genres) stay out of the player apps. The key is free.', get: 'https://mdblist.com/preferences/', value: lists, setValue: setLists},
    ] as const).map(item => {
      const save = () => void live.call('PUT', `/api/keys/${item.id}`, {key: item.value}).then(() => {item.setValue(''); setReplacing(''); return done(`${item.name} key ${item.on ? 'replaced' : 'saved'}`);}, failed);
      const field = (label: string) => <form className="field-row" onSubmit={event => {event.preventDefault(); save();}}><input type="password" aria-label={`${item.name} API key`} placeholder={item.on ? 'New API key' : 'API key'} autoComplete="off" autoFocus={item.on} value={item.value} onChange={event => item.setValue(event.target.value)}/><button className="ghost small" disabled={!item.value.trim()}>{label}</button></form>;
      return <li key={item.id} className={!item.on || replacing === item.id ? 'stacked' : ''}><div><h3>{item.name}</h3><p>{item.on ? item.does : item.missing}</p>{!item.on && <a className="link small" href={item.get} target="_blank" rel="noreferrer">Get a key</a>}</div>
        {!item.on ? field('Connect') : replacing === item.id ? field('Save') : <button type="button" className="ghost small" onClick={() => {setReplacing(item.id); item.setValue('');}}>Replace key</button>}
        {item.on && item.id === 'mdblist' && replacing !== item.id && <button type="button" className="ghost small" onClick={() => setAsk(true)}>Remove</button>}</li>;
    })}</ul>
  </section>;
}

/* What each kind picks, in a line, for whoever is looking (foryou.ts, candidates, is what this says). */
type Words = {you: string; your: string; youve: string};
const ABOUT: Record<string, (w: Words) => string> = {
  series: w => `The other films of a series ${w.youve} started, from ${w.your} four latest films watched or downloaded.`,
  pickup: w => `Shows ${w.you} left partway, last watched between three weeks and a year ago.`,
  because: w => `Titles like one ${w.you} watched or downloaded: ${w.your} four latest and two older ones, a different two each day. With little to go on, titles like one on ${w.your} watchlist.`,
  crew: w => `Films by the directors of ${w.your} two latest films watched or downloaded.`,
  genres: w => `Top-rated films in the genre that comes up most in what ${w.you} watched or downloaded lately.`,
  seasonal: () => 'Christmas or Halloween films, only in season.',
  top10: w => `What’s most watched on a streaming service where ${w.you} last played or downloaded something, or worldwide. A different service leads each day. Not from ${w.your} own watching.`,
  new: w => `Films out to stream or buy in the last month, where ${w.you} last played or downloaded something.`,
  ahead: () => 'The earlier films of a series with a new one out in the next two weeks or the last three.',
  remember: () => 'Films with an actor who died in the last week among their first four names, best first.',
  talked: () => 'The newest and best films of an actor many more people than usual are reading about, with a film out lately or soon. It can be good or bad news.',
  different: w => `Well-rated films in a genre ${w.you} haven’t been watching, a different one each day.`,
};
/* One kind of pick in Kinds of pick: dragged into place, switched on or off, with what it picks. */
function KindLine({id, title, about, index, on, children, onSwitch}: {id: string; title: string; about: string; index: number; on: boolean; children?: ReactNode; onSwitch: (on: boolean) => void}) {
  const sortable = useSortable({id, index});
  return <li ref={sortable.ref} className={`${sortable.isDragging ? 'dragging' : ''}${!on ? ' dim' : ''}`}>
    <Grip handleRef={sortable.handleRef} label={`Move ${title}`}/>
    <div><strong>{title}</strong><small>{about}</small>{on && children}</div>
    <Switch label={title} checked={on} onChange={onSwitch}/>
  </li>;
}
/* What a person's For you rows would hold if picked now: today's picks and other options (kept by the daily pick, foryou.ts) laid
   out by this order and these switches, with the daily pick's own rule (fillOrder). Kept rows stay. A place with nothing left
   holds a popular stand-in (undefined). */
function previewOf(detail: ForYouDetail, places: string[], order: string[], off: string[]): {pick?: Shown; kept?: boolean}[] {
  const kept = (place: string) => {const pick = detail.places[place]; return pick?.keep && !off.includes(pick.kind) ? pick : undefined;};
  const today = places.filter(place => !kept(place)).flatMap(place => detail.places[place] ? [detail.places[place]] : []);
  const all = fillOrder([...today, ...detail.options].filter(pick => pick.kind !== 'popular' && !off.includes(pick.kind)), order.filter(kind => !off.includes(kind)), places.flatMap(place => kept(place) ? [kept(place)!] : []));
  let next = 0;
  return places.map(place => kept(place) ? {pick: kept(place), kept: true} : {pick: all[next++]});
}
/* A pick's name after its kind's: "Inception" after "Because you watched", whole when it does not start so ("Because you
   downloaded Inception"). */
const after = (name: string, title: string) => name.startsWith(title) ? name.slice(title.length).replace(/^[\s:]+/, '').replace(/^./, letter => letter.toUpperCase()) : name;
/* Under Home's rows: what else shapes Home is on the same page's Playback tab (left out where they cannot see it). */
export const HomeHint = ({playback}: {playback: string}) => <p className="muted small home-hint">Hiding watched titles, spoilers and posters: under <a className="link" href={playback}>Playback</a>.</p>;
/* What the daily For you rows can pick from, on the Home tab (where those rows are): only where For you places exist, each
   person's apps on their own AIOMetadata setup. Set for the hub or a group, or changed for one person, like any setting. The kinds
   come in order (dragged), and the rows fill from the top of it (fillOrder). Folded to a line until opened. On a person's page it
   shows what their rows would hold if picked now (`preview`), and the titles they left out for good, each of which can count again.
   (Where Because you watched looked, forYouBecause, is retired: a value saved before is kept and changes nothing.) A line says
   what a download is to For you. It sits under the rows. */
export function ForYouEditor({hub, resolved: {values, from}, scope, set, reset, mine, never = [], onForget, preview}: EditorProps & {never?: {seed: string; title: string}[]; onForget?: (item: {seed: string; title: string}) => void; preview?: {detail: ForYouDetail; places: string[]}}) {
  const [open, setOpen] = useState(false);
  const order = orderOf(values.forYouOrder), off = values.forYouOff ?? [], on = order.filter(id => !off.includes(id));
  // Two settings shown as one: it says the nearest level either was changed at, and Reset puts both back.
  const keys = ['forYouOrder', 'forYouOff', 'forYouOn'] as const, rank: Record<Level, number> = {hub: 0, group: 1, own: 2};
  const at = keys.map(key => from[key]).reduce((a, b) => rank[b ?? 'hub'] > rank[a ?? 'hub'] ? b : a, 'hub' as Level);
  const kind = (id: string) => FOR_YOU_KINDS.find(item => item.id === id)!;
  const words: Words = mine ? {you: 'you', your: 'your', youve: 'you’ve'} : {you: 'they', your: 'their', youve: 'they’ve'};
  const hint = `Rows fill from the top: the first For you row gets the best of the first kind with something today, the next row the next kind, then round again. Drag to change the order. Switched off, a kind isn’t picked.${values.limit !== 'all' ? ' Under a content limit every row shows only titles rated for it.' : ''}`;
  const shown = preview && previewOf(preview.detail, preview.places, order, off);
  return <div className="for-you-set">
    <h3 className="sub">For you</h3>
    <div className="card settings">
      <Setting column={open} title="Kinds of pick" hint={open ? hint : on.length ? `${kind(on[0]).title} first · ${on.length} of ${order.length} kinds on` : 'Every kind of pick is switched off'} from={at} scope={scope} onReset={() => keys.forEach(key => reset(key))}>
        {!open ? <button type="button" className="ghost small" aria-expanded={false} onClick={() => setOpen(true)}>Change</button> : <>
        <DragDropProvider onDragEnd={event => {
          if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
          const was = order.indexOf(String(event.operation.source.id)), to = event.operation.source.index;
          if (was >= 0 && was !== to) set('forYouOrder', moved(order, was, to), 'Order saved');
        }}><ol className="kinds">{order.map((id, index) => <KindLine key={id} id={id} title={kind(id).title} about={ABOUT[id](words)} index={index} on={!off.includes(id)}
          onSwitch={on => set('forYouOff', on ? off.filter(item => item !== id) : [...off, id], on ? `${kind(id).title} can be picked` : `${kind(id).title} won’t be picked`)}/>)}</ol></DragDropProvider>
        <h4 className="kinds-now">Right now</h4>
        <ul className="kinds now">{FOR_YOU_KINDS.filter(item => item.now).map(item => {const on = !offOf(values).includes(item.id);
          return <li key={item.id} className={on ? '' : 'dim'}><div><strong>{item.title}</strong><small>{ABOUT[item.id](words)}</small></div><Switch label={item.title} checked={on} onChange={next => {
            const note = next ? `${item.title} can be picked` : `${item.title} won’t be picked`;
            if (item.ask) set('forYouOn', next ? [...(values.forYouOn ?? []), item.id] : (values.forYouOn ?? []).filter(id => id !== item.id), note);
            else set('forYouOff', next ? off.filter(id => id !== item.id) : [...off, item.id], note);
          }}/></li>;})}</ul>
        {/* Worked out here as the order or a switch changes, from what the hub already has: nothing is asked of it. */}
        {shown && !!shown.length && <div className="if-now" aria-label="If picked now"><h4>If picked now</h4>
          <ol>{shown.map(({pick, kept}, n) => {const title = FOR_YOU_KINDS.find(item => item.id === pick?.kind)?.title ?? 'Popular';
            return <li key={n}><strong>{title}</strong><small>{pick ? after(pick.name, title) || pick.why?.title : 'Until there’s more to go on'}{kept ? ' · kept' : ''}</small></li>;})}</ol>
          <p className="muted small">From today’s options. The daily pick looks again at what {words.you} watched or downloaded.</p></div>}
        <button type="button" className="ghost small" aria-expanded onClick={() => setOpen(false)}>Done</button></>}
      </Setting>
      {scope.level === 'own' && !!never.length && <Setting column title="Not picked from" hint="Titles left out from a For you row. Nothing is picked from them until they count again.">
        <ul className="never">{never.map(item => <li key={item.seed}><span>{item.title}</span>{onForget && <button type="button" className="ghost small" onClick={() => onForget(item)}>Count again</button>}</li>)}</ul>
      </Setting>}
    </div>
    {open && <p className="muted small foot">Downloads count as interest, not as watched. Nothing {words.you} download is marked watched or sent to Trakt or MDBList.</p>}
  </div>;
}
