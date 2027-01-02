import {useEffect, useMemo, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {DragDropProvider} from '@dnd-kit/react';
import {isSortableOperation, useSortable} from '@dnd-kit/react/sortable';
import type {Live} from './live';
import {own, resetIn} from './live';
import {COUNTRIES, countryName, resolve, FOR_YOU_KINDS, YEAR_BACK, yearOf, LABEL_EXAMPLES, keyedFor, playingOf, startsOn, LANGUAGES, MARKS, allServices, budgetOf, defaultAddons, defaultSettings, arrange, labelKind, labelText, offOf, orderOf, placedAfter, said, scoreOf, shareLimit, signUp, storedWatched, subtitleLanguage, watchedTitles, REVIEW_KIND, addonTroubleSaid, addonWhen, failedSaid, foundWhen, playsBar, sourceSaid, shippedNote, subtitlesFailedSaid} from './data';
import type {Addon, AudioMode, ForYouDetail, Hub, Label, Person, Reach, Resolved, Settings, Shown, SourcesFound, SubtitleMode, Watched} from './data';
import {AddRow, Chips, Confirm, FromPill, Segments, Setting, Switch, hash, useInPlace} from './ui';
import type {Scope, Toast} from './ui';
import {Grip, atOf, moved} from './home';

export interface EditorProps {
  hub: Hub; resolved: Resolved; scope: Scope; mine?: boolean;
  set: <K extends keyof Settings>(key: K, value: Settings[K], note?: string) => void;
  reset: (key: keyof Settings) => void;
  /* One kind of pick switched at this level (true or false), or back to the level above's (null): data.ts, switchesOf. `placeKinds`: this
     level's places in the order of kinds, as they now are (Settings, forYouPlaces); `resetKind`, a kind's switch and place both back to
     the level above's, with this level's places as they are then. */
  switchKind: (id: string, on: boolean | null, note: string) => void;
  placeKinds: (places: {id: string; after: string | null}[], note: string) => void;
  resetKind: (id: string, places: {id: string; after: string | null}[], note: string) => void;
  update: (change: (hub: Hub) => void) => void; toast: Toast;
  live: Live;
  /* On a person's own page: whether their MDBList sync is on, which Watched titles' "Left out everywhere" goes by beyond the rows
     that suggest; `reach`, how far it goes for them (data.ts, watchedReach), where the page says (else from `kept` alone). */
  kept?: boolean; reach?: Reach;
  /* On a person's own page: the content limit is set for them, so it is shown but not changed here. */
  limitSet?: boolean;
}
// Names AIOStreams knows. (Yoruba is not one of them, so it cannot be offered for audio.)
const languages = LANGUAGES.map(language => language.name);

/* At the hub level, whether a value differs from the one this copy of the site ships with (defaultSettings), so it can be
   reset to it as a group's or person's can be to the level above. The debrid account is the hub's own pick, with no default. */
const fromDefault = (values: Settings, key: keyof Settings, scope: Scope) => scope.level === 'hub' && key !== 'debrid' && JSON.stringify(values[key] ?? null) !== JSON.stringify(defaultSettings()[key] ?? null);
/* Watched titles (data.ts, watchedTitles): what each choice does, and the rows that never leave anything out, as docs/dev/rows.md has them by
   what each row is for. "Left out everywhere" leaves it out of the rest where AIOMetadata fills them, by what MDBList has as watched;
   on someone's own page it says how far that reaches for them (data.ts, watchedReach), rather than do half of it quietly. */
const STAY = 'the Watchlist, Up Next, New for you, Recently Watched, Pick back up, a film series to finish, and daily rows about what’s going on in film other than New to stream';
function watchedHint(value: Watched, scope: Scope, mine?: boolean, reach?: Reach) {
  const what = `what ${scope.level !== 'own' ? 'each person has' : mine ? 'you’ve' : 'they’ve'} watched`, you = mine ? 'you' : 'they', your = mine ? 'your' : 'their';
  if (value === 'shown') return `No row leaves out ${what}. Rows that suggest something new list it after what’s new, and are still picked for what’s new.`;
  if (value === 'suggestions') return `Rows that suggest something new (daily rows such as Because you watched or New to stream, and Recommended) leave out ${what}. Every other row shows everything.`;
  const own = scope.level !== 'own' ? '' : reach === 'none' ? ` Without MDBList sync, only the rows that suggest something new leave it out for ${mine ? 'you: turn it on under Accounts' : 'them'}.`
    : reach === 'mdblist' ? ` For ${mine ? 'you' : 'them'} that goes by ${your} MDBList: something ${you} watched that only Trakt has stays in the other rows.` : '';
  return `Every row leaves out ${what}, but ${STAY}. Beyond the rows that suggest something new, that goes by what MDBList has as watched, so it needs MDBList sync.${own}`;
}
export function PlaybackEditor({hub, resolved: {values, from}, scope, set, reset, mine, kept, reach = kept ? 'whole' : 'none', limitSet}: EditorProps) {
  const line = (key: keyof Settings) => ({from: from[key], scope, onReset: () => reset(key), changed: fromDefault(values, key, scope)});
  const who = scope.level === 'hub' ? 'Everyone starts with these.' : scope.level === 'group' ? `Everyone in ${scope.names.group} starts with these.` : mine ? 'Yours. Anything you have not changed follows the group.' : 'Anything not changed here follows the group.';
  return <section>
    <div className="section-head"><div><h2>Playback</h2><p className="muted">{who}</p></div></div>
    <h3 className="sub first">Picking a stream</h3>
    <div className="card settings">
      <Setting title="Quality" hint={values.quality === 'saver' ? 'Small, efficient files, whatever the resolution: a 4K movie that fits wins. Up to about 3 GB a movie. Starts fastest and suits slower connections.' : values.quality === 'best' ? 'Highest quality available.' : 'Good picture without huge files: 1080p first, then 4K that fits. Up to about 15 GB a movie.'} {...line('quality')}>
        <Segments label="Quality" value={values.quality} onChange={value => set('quality', value)} options={[{value: 'saver', label: 'Data saver'}, {value: 'balanced', label: 'Balanced'}, {value: 'best', label: 'Best'}]}/></Setting>
      <Setting title="Largest file" hint={values.maxSizeGb >= 100 ? 'No limit.' : `Skip anything bigger than ${values.maxSizeGb} GB.`} {...line('maxSizeGb')}>
        <input type="range" min={1} max={100} step={1} value={values.maxSizeGb} aria-label="Largest file in gigabytes" onChange={event => set('maxSizeGb', Number(event.target.value), 'Size limit saved')}/></Setting>
      <Setting column title="Audio languages" hint="Streams in these come first." {...line('languages')}><Chips all={languages} value={values.languages} onChange={value => set('languages', value)}/></Setting>
      <Setting title="Instant streams first" hint={`${mine ? 'Instant streams' : 'Streams the debrid account already has'} play at once. The rest have to download first, which can take minutes.`} {...line('cachedFirst')}><Switch label="Instant streams first" checked={values.cachedFirst} onChange={value => set('cachedFirst', value)}/></Setting>
      <Setting title="How long to look" hint={values.search === 'fast' ? 'Starts quickest: stops once a few instant streams turn up, within 8 seconds.' : values.search === 'thorough' ? 'Waits for every source: the most choice, the slowest to start.' : 'Stops once there are enough good instant streams, within 10 seconds.'} {...line('search')}>
        <Segments label="How long to look" value={values.search} onChange={value => set('search', value)} options={[{value: 'fast', label: 'Fast'}, {value: 'balanced', label: 'Balanced'}, {value: 'thorough', label: 'Thorough'}]}/></Setting>
    </div>
    <h3 className="sub">In the player</h3>
    <div className="card settings">
      <AudioMode values={values} scope={scope} mine={mine} line={line('audioMode')} set={set}/>
      <SubtitleMode values={values} scope={scope} mine={mine} line={line('subtitleMode')} set={set}/>
      <Setting column title="Subtitle languages" hint={`Found on ${hub.subsource && !hub.missing?.includes('subsource') ? 'OpenSubtitles and SubSource (five at most)' : 'OpenSubtitles'} in these languages and offered in the player. Tracks inside the file are always offered too.`} {...line('subtitles')}><Chips all={languages} value={values.subtitles} onChange={value => set('subtitles', value)}/></Setting>
      {/* AIOStreams holds this once for the whole setup, so it is a Defaults-only switch. */}
      {scope.level === 'hub' && <Setting title="Skip buttons" hint="Skip intro, recap and credits, where the title has them marked." {...line('skip')}><Switch label="Skip buttons" checked={values.skip} onChange={value => set('skip', value)}/></Setting>}
    </div>
    <h3 className="sub">What shows up</h3>
    <div className="card settings">
      {limitSet ? <Setting title="Content limit" hint="Set for you by the manager."><span className="muted">{values.limit === 'kids' ? 'Kids' : values.limit === 'teen' ? 'Teens' : 'Everything'}</span></Setting> : <Setting title="Content limit" hint={values.limit === 'kids' ? 'Only titles rated PG or lower, in rows and in search. Anything without a rating is left out as well, so some rows come up shorter.' : values.limit === 'teen' ? 'Nothing rated above PG-13, in rows or in search.' : 'No limit on ratings.'} {...line('limit')}>
        <Segments label="Content limit" value={values.limit} onChange={value => set('limit', value)} options={[{value: 'kids', label: 'Kids'}, {value: 'teen', label: 'Teens'}, {value: 'all', label: 'Everything'}]}/></Setting>}
      {/* "Left out everywhere": AIOMetadata leaves it out, from their MDBList (native.ts, hideWatchedMdblist), of every catalog but those
          whose id says watchlist, up next or history (its catalogFilters.ts, 4.2.3) and those that say not to (native.ts, EVERYTHING).
          The rows that suggest something new leave out what they have seen by the hub's own rule (seen.ts), unless Shown everywhere. */}
      <Setting column title="Watched titles" hint={watchedHint(watchedTitles(values), scope, mine, reach)} {...line('hideWatched')}>
        <Segments label="Watched titles" value={watchedTitles(values)} onChange={value => set('hideWatched', storedWatched(value))} options={[{value: 'suggestions', label: 'Left out of suggestions'}, {value: 'everywhere', label: 'Left out everywhere'}, {value: 'shown', label: 'Shown everywhere'}]}/></Setting>
      <Setting title="Hide episode spoilers" hint="Blurs the pictures of episodes not watched yet." {...line('spoilers')}><Switch label="Hide episode spoilers" checked={values.spoilers} onChange={value => set('spoilers', value)}/></Setting>
      <Setting title="Hide unreleased titles" hint="Nothing that cannot be watched yet." {...line('unreleased')}><Switch label="Hide unreleased titles" checked={values.unreleased} onChange={value => set('unreleased', value)}/></Setting>
      {<Setting title="Posters" hint={values.posters === 'better' ? 'Better Posters: clean art with the rating on it.' : 'Standard art, nothing added.'} {...line('posters')}>
        <Segments label="Posters" value={values.posters} onChange={value => set('posters', value)} options={[{value: 'better', label: 'Better Posters'}, {value: 'plain', label: 'Plain'}]}/></Setting>}
      {values.posters === 'better' && <Setting title="Age rating on posters" hint="Adds the age rating, such as PG-13 or TV-MA, to a corner of each poster." {...line('ageBadge')}><Switch label="Age rating on posters" checked={!!values.ageBadge} onChange={value => set('ageBadge', value)}/></Setting>}
    </div>
  </section>;
}

/* Subtitles (worker/front.ts, subtitled): when the apps turn subtitles on, inherited like the rest (person, group, hub). The hub says it in
   the user the apps read (SubtitleMode, and SubtitleLanguagePreference from the first subtitle language, else the first audio one): an app
   that follows the server's setting goes by it, one with its own setting may not (docs/dev/players.md, learned:L-PL-02). The language named
   is the one that decides; at the hub and a group, each person's own. */
const SUBTITLE_MODES: {value: SubtitleMode; label: string}[] = [{value: 'smart', label: 'When the audio isn’t in your language'}, {value: 'always', label: 'Always'}, {value: 'forced', label: 'Only forced lines'}, {value: 'never', label: 'Never'}, {value: 'file', label: 'As the file says'}];
function SubtitleMode({values, scope, mine, line, set}: Pick<EditorProps, 'scope' | 'mine' | 'set'> & {values: Settings; line: Omit<Parameters<typeof Setting>[0], 'title' | 'hint' | 'children'>}) {
  const mode = values.subtitleMode ?? 'smart', named = scope.level === 'own' ? subtitleLanguage(values) : '', your = mine ? 'your' : scope.level === 'own' ? 'their' : 'each person’s';
  const shown = named || `${your} first subtitle language`;
  const hint = mode === 'smart' ? `Subtitles in ${shown} come on when the audio is in another language.` : mode === 'always' ? `Subtitles in ${shown} come on whenever there are some.`
    : mode === 'forced' ? 'Only the lines meant to be read anyway, such as signs or a few words in another language.' : mode === 'never' ? 'Off until turned on in the player.' : 'Whatever the file marks to show.';
  return <Setting title="Subtitles" hint={`${hint} Some apps keep a choice of their own instead.`} {...line}>
    <select aria-label="Subtitles" value={mode} onChange={event => set('subtitleMode', event.target.value as SubtitleMode, 'Subtitles saved')}>{SUBTITLE_MODES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Setting>;
}
/* Audio (worker/front.ts, startingAudio): the track each version starts with, inherited like the rest (person, group, hub); missing
   everywhere, the original language (the owner, 9 Dec 2026). Subtitles then go by that track. On someone's own page their first audio
   language is named. */
const AUDIO_MODES: {value: AudioMode; label: string}[] = [{value: 'original', label: 'Original language'}, {value: 'mine', label: 'My language when there is one'}, {value: 'file', label: 'The file’s default'}];
function AudioMode({values, scope, mine, line, set}: Pick<EditorProps, 'scope' | 'mine' | 'set'> & {values: Settings; line: Omit<Parameters<typeof Setting>[0], 'title' | 'hint' | 'children'>}) {
  const mode = values.audioMode ?? 'original', named = scope.level === 'own' ? values.languages?.[0] ?? '' : '', your = mine ? 'your' : scope.level === 'own' ? 'their' : 'each person’s';
  const hint = mode === 'original' ? 'The language the title was made in, such as Japanese for most anime, when the file has it. Otherwise the file’s default.'
    : mode === 'mine' ? `${named || `${your[0].toUpperCase()}${your.slice(1)} first audio language`} when the file has it, then ${mine ? 'your' : 'their'} other audio languages. Otherwise the language the title was made in.`
    : 'Whatever the file plays first.';
  return <Setting title="Audio" hint={`${hint} Subtitles then go by that audio. Some apps keep a choice of their own instead.`} {...line}>
    <select aria-label="Audio" value={mode} onChange={event => set('audioMode', event.target.value as AudioMode, 'Audio saved')}>{AUDIO_MODES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Setting>;
}
/* Where you watch (owner, 30 Dec: learned:D-RC-3): the country someone's Trending rows, daily Top 10 and New to stream rows and the age
   ratings of a content limit go by (worker/limit.ts, countryOf). Automatic, the country worked out from where they play (worker/where.ts),
   until a country is picked; picking Automatic goes back to it. On their own page under You, and on their manager's view of them under
   Settings. Theirs to change, and the manager's for anyone; while a content limit applies to them, the manager's alone, shown to them
   with why (worker/api.ts, setCountry, refuses it too). Under a limit their Trending rows are TMDB's rated search, the same everywhere,
   so the hint leaves them out. */
export function WhereYouWatch({hub, person, live, toast, mine}: {hub: Hub; person: Person; live: Live; toast: Toast; mine?: boolean}) {
  const [busy, setBusy] = useState(false), group = hub.groups.find(item => item.id === person.groupId);
  const limited = resolve(hub, group, person).values.limit !== 'all', you = mine ? 'you' : 'they', your = mine ? 'your' : 'their', Your = mine ? 'Your' : 'Their';
  const found = person.countryFound ? countryName(person.countryFound) : '', chosen = person.country ? countryName(person.country) : '', now = chosen || found;
  const auto = found ? `${found}, from where ${you} watch` : '';
  const follows = limited ? `${Your} daily Top 10 and New to stream rows, and the age ratings of ${your} content limit, go by it.` : `${Your} Trending rows and ${your} daily Top 10 and New to stream rows follow it.`;
  // (A country the streaming charts don't cover: their Trending rows are the world's, as their apps name them.)
  const world = !limited && now && person.where === 'the world' ? ` There are no streaming Top 10s for ${now}, so Trending shows the world’s most watched.` : '';
  const title = mine ? 'Where you watch' : 'Where they watch';
  if (mine && limited) return <Setting title={title} hint="Set by the manager while you have a content limit: its age ratings go by where you watch, as do your daily Top 10 and New to stream rows.">
    <span className="setting-value where-value">{chosen || auto || 'Not known yet'}</span></Setting>;
  const hint = chosen ? `${follows}${world} Automatic is ${auto || `worked out from where ${you} watch, once ${you}’ve played something`}.`
    : found ? `${auto}. ${follows}${world} Pick a country to go by instead, such as home while ${you}’re away.`
    : `Worked out from where ${you} watch, once ${you}’ve played something.${limited ? '' : ` Until then ${your} Trending rows show the world’s most watched.`} Or pick one now.`;
  const only = !mine && limited ? ` Only you can change it while ${person.name} has a content limit.` : '';
  const pick = (code: string) => {
    if (code === (person.country ?? '')) return;
    setBusy(true);
    void live.call('PUT', `/api/people/${encodeURIComponent(person.id)}/country`, {country: code || null})
      .then(() => {toast(`Where ${mine ? 'you watch' : `${person.name} watches`}: ${code ? countryName(code) : `automatic${found ? `, ${found}` : ''}`}`); live.apps(); return live.reload();}, (error: Error) => toast(error.message, true))
      .finally(() => setBusy(false));
  };
  return <Setting title={title} hint={`${hint}${only}`}>
    <select aria-label={title} value={person.country ?? ''} disabled={busy} onChange={event => pick(event.target.value)}>
      <option value="">{found ? `Automatic: ${found}` : 'Automatic'}</option>
      {COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
    </select></Setting>;
}
/* The daily limit (worker/requests.ts): a share of the hub's daily budget, in steps of 5%; set on a group or the hub, each person
   in it gets that share, measured against their own count. With Pause playing in a person's and a group's Settings, under the
   daily budget for the hub, and on a person's own page under You. The manager sets it at any level, with a slider whose far left is no
   limit; a person sees the one that applies to them, if any, as hours of watching a day (never as a share of the budget), and never
   changes it. With no budget (none set under General and no
   allowance for the site) the slider is shown but cannot be moved, and nothing is limited. The hint says what the share buys in
   hours of watching, as the slider moves; then how long until the count starts again (00:00 UTC). */
export function DailyLimit({hub, resolved: {values, from: levels}, scope, set, reset, mine}: EditorProps) {
  const from = levels.dailyShare, line = {from, scope, onReset: () => reset('dailyShare'), changed: fromDefault(values, 'dailyShare', scope)}, perHour = hub.perHour, budget = budgetOf(hub), onSave = (value: number) => set('dailyShare', value, value ? 'Daily limit saved' : 'No daily limit');
  const saved = values.dailyShare ?? 0, [share, setShare] = useState(saved);
  useEffect(() => setShare(saved), [saved]);
  const after = `Past it, nothing new plays until the day starts again, ${resetIn()}; browsing still works.`, buys = `${share}% · ${watchingFor(shareLimit(share, budget), perHour)}.`;
  // A member sees only their own limit, as hours of watching (at the hub's own rate, as the gate counts it): never the hub's budget, which
  // is the manager's alone.
  if (mine) return saved && budget ? <Setting title="Daily limit" hint={`Set by the manager. ${after}`}><span className="muted">{(said => `${said[0].toUpperCase()}${said.slice(1)}`)(watchingFor(shareLimit(saved, budget), perHour).replace(' of watching a day', ' a day'))}</span></Setting> : null;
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

/* The stream label: three ready-made ones, each with six streams as an app lists them (fixed text: src/data.ts, LABEL_EXAMPLES),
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
  // `edited`: the boxes differ from what they started with (the custom label saved, or the label in use to start from). Discard puts that
  // back and is there for nothing else: with no Cancel (learned:D-UI-6), the way back from writing one is the label in use, pressed again,
  // which saves nothing.
  const edited = draft.name !== text.name || draft.description !== text.description, dirty = edited || kind !== 'custom';
  const open = canWrite && (writing || kind === 'custom'), inUse = LABEL_CHOICES.find(choice => choice.id === kind)?.title;
  return <div className="labels" role="radiogroup" aria-label="Stream label">
    <div className="label-choices">
      {LABEL_CHOICES.map(choice => <button type="button" key={choice.id} role="radio" aria-checked={kind === choice.id && !writing} className={`label-choice${kind === choice.id && !writing ? ' on' : ''}`} onClick={() => {setWriting(false); if (writing && choice.id === kind) setDraft(text); else onSave(choice.id);}}>
        <strong>{choice.title}</strong><span className="muted small">{choice.does}</span>
        <span className="label-examples">{LABEL_EXAMPLES.map(example => {const [first, ...rest] = example[choice.id].split('\n'); return <span className="label-example" key={example.what} aria-label={`${choice.title}: ${example.what.charAt(0).toLowerCase() + example.what.slice(1)}`}><b>{first}</b>{rest.map((line, at) => <span key={at}>{line}</span>)}</span>;})}</span>
      </button>)}
    </div>
    <p className="muted small">The examples are an episode, a 4K film, a stream that is not ready yet, one already in the library, a file that holds two episodes, and a film from a direct link. {MARKS.ready} plays at once. {MARKS.waiting} has to be fetched first, which can take minutes. {MARKS.library} is already in the debrid account’s library.</p>
    {canWrite ? <button type="button" role="radio" aria-checked={open} className={`label-choice wide${open ? ' on' : ''}`} onClick={() => setWriting(true)}><strong>Custom</strong><span className="muted small">A label in your own wording.</span></button>
      : kind === 'custom' && <p className="muted small">{mine ? 'A custom label is in use, set by the manager. Pick Standard, Full or Compact to use one of those.' : 'A custom label is in use. It is written under Hub or on the group. Pick Standard, Full or Compact to use one of those here.'}</p>}
    {open && <div className="stack label-edit">
      <p className="muted small">Written as an AIOStreams formatter template. {editor && <><a className="link" href={`${editor}/stremio/configure?menu=formatter`} target="_blank" rel="noreferrer">Build one in AIOStreams’ editor</a>, then paste its two parts here. </>}<a className="link" href="https://aiostreams.org/reference/custom-formatter/" target="_blank" rel="noreferrer">What can go in a template</a></p>
      <label htmlFor="label-first">First line</label><textarea id="label-first" rows={3} spellCheck={false} value={draft.name} onChange={event => setDraft({...draft, name: event.target.value})}/>
      <label htmlFor="label-rest">The rest</label><textarea id="label-rest" rows={6} spellCheck={false} value={draft.description} onChange={event => setDraft({...draft, description: event.target.value})}/>
      <div className="split"><button type="button" className="ghost" onClick={() => setDraft(text)} disabled={!edited}>Discard</button><button type="button" className="primary" disabled={!dirty || draft.name.length > 20_000 || draft.description.length > 20_000} onClick={() => onSave({name: draft.name, description: draft.description, custom: true})}>Save</button></div>
      {inUse && <p className="muted small">{inUse} stays in use until you save. Pick it above to leave this.</p>}
    </div>}
  </div>;
}

/* Names in a sentence: "Pithos", "Pithos and Nuvio", "a, b and c". */
const joined = (names: string[]) => names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
/* Who keeps a debrid account from being disconnected, said under its Disconnect: the hub's default (what every group that hasn't
   picked one uses), each group and each person that picked it for themselves. Empty when nothing does. The last account connected is
   held by nobody: with it gone, nothing plays through a debrid account anywhere, which its Disconnect says (learned:D-AD-6). */
const heldBy = (hub: Hub, debrid: string, item: string) => hub.services.length < 2 ? ''
  : joined([...(debrid === item ? ['the hub’s default'] : []), ...hub.groups.filter(group => group.settings.debrid === item).map(group => `the ${group.name} group`), ...hub.people.filter(person => person.settings.debrid === item).map(person => person.name)]);
/* A source added by its manifest link is named and described by the manifest, falling back to its host only when the manifest
   cannot be read. Its row shows the description: Remove already says it was added by link. `configurable`: the manifest says the
   addon has a page of its own to change its setup (behaviorHints.configurable), so its row offers Configure. The link goes in the
   request's body, never its address: an install link can hold the addon's setup and keys (worker/api.ts, addon-name). */
interface AddonMeta {name: string; description: string; configurable: boolean}
const addonMetas = new Map<string, AddonMeta>();
async function addonMeta(url: string, fallback: string): Promise<AddonMeta> {
  const known = addonMetas.get(url);
  if (known) return known;
  try {
    const response = await own('/api/addon-name', {method: 'POST', headers: {accept: 'application/json', 'content-type': 'application/json'}, body: JSON.stringify({url}), signal: AbortSignal.timeout(10000)});
    if (!response.ok) return {name: fallback, description: '', configurable: false};
    const got = await response.json() as {name?: unknown; description?: unknown; configurable?: unknown};
    const name = typeof got?.name === 'string' ? got.name.trim().slice(0, 80) : '', description = typeof got?.description === 'string' ? got.description.trim().slice(0, 240) : '';
    const found = {name: name || fallback, description, configurable: got?.configurable === true};
    if (name || description) addonMetas.set(url, found);
    return found;
  } catch {return {name: fallback, description: '', configurable: false};}
}
/* A link pasted for a source, as it is taken: a stremio:// one as its https address. Its host, said where the page names it. */
const addonLink = (text: string) => text.trim().replace(/^stremio:\/\//, 'https://'), ADDON_LINK = /^https:\/\/\S+\/manifest\.json(\?\S*)?$/;
const addonHost = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0];
/* Where a configurable addon changes its setup: its install link with /configure in place of /manifest.json (and what follows it). */
const configureOf = (url: string) => url.replace(/\/manifest\.json(\?.*)?$/, '/configure');
const OLD_ADDON_NOTE = /^Added by link\.(?: Remove it under Hub\.)?$/;
const addonNote = (description: string, level: Scope['level'], fallback: string) => description ? level === 'hub' ? description : `${description} Remove it under Hub.` : fallback;
/* A source from the link pasted for it, as Sources adds one: its id from the link, its name and description from its manifest
   (addonMeta). A link that is no manifest's is thrown, to be said in the form. */
async function sourceFromLink(link: string, level: Scope['level']): Promise<Addon> {
  const url = addonLink(link);
  if (!ADDON_LINK.test(url)) throw new Error('Paste the https address of the source’s manifest.json');
  const meta = await addonMeta(url, addonHost(url)), fallback = level === 'hub' ? 'Added by link.' : 'Added by link. Remove it under Hub.';
  return {id: `custom-${hash(url)}`, name: meta.name, note: addonNote(meta.description, level, fallback), custom: true, url};
}
/* The hub's plays by source, one bar over Search these (learned:D-AD-5, amended 28 Dec): each source's part as wide as its share, the
   most first, each in its own colour (data.ts, SOURCE_HUES), and under it a legend of each name and share that wraps on a phone. The
   bar says the same to a screen reader in one line; the legend is read as it is. */
function PlaysBar({parts}: {parts: ReturnType<typeof playsBar>}) {
  return <figure className="plays-bar">
    <figcaption className="muted small">Where the hub’s plays came from</figcaption>
    <div className="bar" role="img" aria-label={`Plays by source: ${parts.map(part => `${part.name} ${part.said}`).join(', ')}`}>
      {parts.map(part => <span key={part.id || 'other'} style={{flexGrow: part.share, background: part.hue}}/>)}</div>
    <ul className="legend">{parts.map(part => <li key={part.id || 'other'}><span className="hue" aria-hidden="true" style={{background: part.hue}}/>{part.name} <b>{part.said}</b></li>)}</ul>
  </figure>;
}
export function SourcesEditor({hub, resolved: {values, from}, scope, set, reset, update, toast, live, mine}: EditorProps) {
  const service_ = (method: string, name: string, body: unknown, note: string) => void live.call(method, `/api/services/${encodeURIComponent(name)}`, body).then(() => {toast(note); live.apps(); return live.reload();}, (error: Error) => toast(error.message, true));
  const line = (key: keyof Settings) => ({from: from[key], scope, onReset: () => reset(key), changed: fromDefault(values, key, scope)});
  const [service, setService] = useState(''), [key, setKey] = useState(''), [link, setLink] = useState(''), [adding, setAdding] = useState(false), [replacing, setReplacing] = useState(''), [fresh, setFresh] = useState('');
  const free = allServices.filter(item => !hub.services.includes(item)), shipped = defaultAddons(); // the wording of a built-in source's note is the site's, not what a hub happened to save
  const [ask, setAsk] = useState<{title: string; body: string; action: string; yes: () => void} | null>(null);
  // What each source did for the hub (worker/found.ts; learned:D-AD-4, D-AD-5): read once as the manager's Sources opens, for one bar of
  // the hub's plays by source over the list and a sentence on each source. Nothing shows until it comes, or if it doesn't.
  const [found, setFound] = useState<SourcesFound | null>(null);
  useEffect(() => {
    if (scope.level !== 'hub') return;
    let on = true;
    void live.call<SourcesFound>('GET', '/api/sources').then(got => {if (on) setFound(got);}, () => {});
    return () => {on = false;};
  }, [scope.level]);
  const isOn = (addon: Hub['addons'][number]) => !hub.missing?.includes(addon.id) && (!!addon.locked || values.sources.includes(addon.id));
  // The sources added by link that are on here, which count with no debrid account, and whether this page has one connected: the
  // built-ins play through it (learned:D-AD-6). Nothing is said of what a source added by link needs: the hub doesn't guess.
  const keyless = playingOf({...hub, services: []}, values).map(addon => addon.name), keyed = keyedFor(hub.services, values.debrid, hub.defaults.debrid);
  const through = hub.services.includes(values.debrid) ? values.debrid : hub.defaults.debrid, isAre = (names: string[]) => `${joined(names)} ${names.length === 1 ? 'is' : 'are'}`;
  // With the counts, the sources stand most plays first and those off last, in the order they had when the counts came: the ones that
  // carry the hub's watching are what the manager weighs first, in the bar's own order, and an off one has nothing new to show. The
  // order is when they were added nowhere: a source added later stands above an older one it outplays. A card switched on or off stays
  // under the finger, and one added since goes at the end.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => {
    if (!found || order) return;
    const plays = (addon: Hub['addons'][number]) => isOn(addon) ? found.counts[addon.id]?.found ?? 0 : -1;
    setOrder([...hub.addons].sort((a, b) => plays(b) - plays(a)).map(addon => addon.id));
  }, [found]);
  const weighed = !!found && scope.level === 'hub', bar = weighed && found.plays > 0 ? playsBar(found, hub.addons) : null, placed = (id: string) => {const at = order?.indexOf(id) ?? -1; return at < 0 ? Infinity : at;};
  const listed = weighed && order ? [...hub.addons].sort((a, b) => placed(a.id) - placed(b.id)) : hub.addons;
  // Custom sources saved before manifests described themselves still say "Added by link."; read their description once here.
  const [described, setDescribed] = useState<Record<string, string>>({});
  // Which custom sources' manifests say they can be configured, by link (read once each, for the manager, who can change them), and the
  // one whose Configure was opened, with the new link being pasted for it.
  const [configurable, setConfigurable] = useState<Record<string, boolean>>({}), [configuring, setConfiguring] = useState(''), [newLink, setNewLink] = useState('');
  useEffect(() => {
    let on = true;
    if (scope.level === 'hub') for (const addon of hub.addons) {
      const url = addon.url;
      if (!addon.custom || !url || Object.hasOwn(configurable, url)) continue;
      void addonMeta(url, addon.name).then(meta => {if (on) setConfigurable(was => Object.hasOwn(was, url) ? was : {...was, [url]: meta.configurable});});
    }
    return () => {on = false;};
  }, [hub.addons, configurable, scope.level]);
  // A debrid account's Replace key opens its field in place, and closes as Configure's does (below): Escape, or left empty.
  const replaceFrom = useRef<Record<string, HTMLButtonElement | null>>({}), replaced = useRef(''), keyForm = useInPlace(!!replacing, () => {setReplacing(''); setFresh('');}, {empty: !fresh.trim(), back: () => replaceFrom.current[replaced.current]});
  // Its field closes as a form in place does (learned:D-UI-6), with no Cancel: Escape, or a tap or Tab away while it is empty. Going to
  // the configure page it opened is not leaving it, so the field is there on the way back. Closed, focus goes back to its Configure.
  const configuredFrom = useRef<HTMLElement | null>(null), linkForm = useInPlace(!!configuring, () => {setConfiguring(''); setNewLink('');}, {empty: !newLink.trim(), busy: adding, back: () => configuredFrom.current});
  // The new link its configure page gave, in place of the old one: checked as an added one is (an https manifest.json, its manifest read
  // for its name and description), the source keeping its place and who has it on.
  const replace = (addon: Hub['addons'][number]) => {
    const url = addonLink(newLink); if (!url || adding) return;
    if (!ADDON_LINK.test(url)) return toast('Paste the https address of the source’s manifest.json');
    if (url === addon.url) {setConfiguring(''); setNewLink(''); return toast(`${addon.name} already has that link`);}
    setAdding(true);
    void addonMeta(url, addonHost(url)).then(meta => {
      const fallback = 'Added by link.';
      update(next => {const one = next.addons.find(item => item.id === addon.id); if (one) Object.assign(one, {name: meta.name, note: addonNote(meta.description, scope.level, fallback), url});});
      setConfigurable(was => ({...was, [url]: meta.configurable})); setConfiguring(''); setNewLink(''); toast(`${meta.name} link replaced`);
    }).finally(() => setAdding(false));
  };
  useEffect(() => {
    let on = true;
    for (const addon of hub.addons) {
      if (!addon.custom || !addon.url || !OLD_ADDON_NOTE.test(addon.note ?? '') || Object.hasOwn(described, addon.id)) continue;
      void addonMeta(addon.url, addon.name).then(meta => {if (on) setDescribed(was => Object.hasOwn(was, addon.id) ? was : {...was, [addon.id]: meta.description});});
    }
    return () => {on = false;};
  }, [hub.addons, described]);
  return <section>
    {ask && <Confirm title={ask.title} body={ask.body} action={ask.action} onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
    <div className="section-head"><div><h2>Sources</h2><p className="muted">Where streams come from and how they are listed.</p></div></div>
    {scope.level === 'hub' && <><h3 className="sub first">Debrid accounts</h3>
      <ul className="accounts">{hub.services.map(item => {const users = heldBy(hub, values.debrid, item); return <li key={item} className="debrid"><div><h3>{item}</h3><p>{(names => names ? `Used by ${names}.` : 'No group uses it.')(hub.groups.filter(group => (group.settings.debrid ?? hub.defaults.debrid) === item).map(group => group.name).join(', '))}</p>
        {/* Why Disconnect is greyed, said where it can be read, not only in a tooltip. */}
        {users && <p className="muted small">To disconnect it, pick another account for {users} first.</p>}
        {/* Real-Debrid lets an account stream to one IP at a time; the hub leaves AIOStreams' proxy setting alone, so one set there stays. */}
        {item === 'Real-Debrid' && <p className="muted small">Real-Debrid allows one IP at a time, so people watching from different places can trip it. A proxy set in AIOStreams avoids that; its login is under <a className="link" href="#/hub/general">General, Advanced</a>.</p>}</div>
        {replacing === item
          ? <form {...keyForm.props} className="field-row narrow" onSubmit={event => {event.preventDefault(); service_('PUT', item, {key: fresh}, `${item} key replaced`); setReplacing(''); setFresh('');}}><input type="password" aria-label={`New ${item} key`} placeholder="New API key" autoComplete="off" autoFocus value={fresh} onChange={event => setFresh(event.target.value)}/><button className="ghost small" disabled={!fresh.trim()}>Save</button></form>
          : <button ref={node => {replaceFrom.current[item] = node;}} type="button" className="ghost small" onClick={() => {replaced.current = item; setReplacing(item); setFresh('');}}>Replace key</button>}
        {/* The last one says what goes with it: Your library and the torrent sources, and what stays on (learned:D-AD-6). */}
        <button type="button" className="ghost small" disabled={!!users} onClick={() => setAsk({title: `Disconnect ${item}?`, body: hub.services.length > 1 ? `Its key leaves the hub, and nothing plays from ${item} until it is connected again.`
          : `Its key leaves the hub. Your library and the torrent sources stop until a debrid account is connected again. ${keyless.length ? `${isAre(keyless)} still on.` : 'Nothing else is on, so nothing can play until one is connected or a source is added by its link.'}`,
          action: 'Disconnect', yes: () => service_('DELETE', item, undefined, `${item} disconnected`)})}>Disconnect</button></li>;})}
        {/* None: the first-time setup can be skipped, and the last account can be disconnected. The sources added by link that are on are
            named, or nothing can play yet is said. In the list, with the add closed under it as on every list (learned:D-UI-6). */}
        {!hub.services.length && <li><p>{keyless.length ? `No debrid account is connected. ${isAre(keyless)} on. Connect one below for Your library and the torrent sources too.`
          : 'No debrid account is connected, so nothing can play yet. Connect one below, or add a source by its link under Stream sources.'}</p></li>}
      </ul>
      {/* The shared add, in a sheet as a form with choices is (learned:D-UI-6): the services not connected yet, the key, and where to
          get an account. With every one connected there is nothing to add, so no button. A refusal is said in the form. */}
      {!!free.length && (picked => <AddRow sheet label="Connect a debrid account" hint="Pick the service and paste the API key from your account there." submit="Connect" busyLabel="Connecting…" ready={!!key.trim()}
        onClose={() => {setKey(''); setService('');}} onAdd={() => live.call('PUT', `/api/services/${encodeURIComponent(picked)}`, {key: key.trim()}).then(() => {toast(`${picked} connected`); live.apps(); return live.reload();})}>
        <label htmlFor="debrid-service">Service</label><select id="debrid-service" value={picked} onChange={event => setService(event.target.value)}>{free.map(item => <option key={item}>{item}</option>)}</select>
        <label htmlFor="debrid-key">API key</label><input id="debrid-key" type="password" placeholder="API key" autoComplete="off" value={key} onChange={event => setKey(event.target.value)}/>
        <p className="muted small">No {picked} account yet? <a className="link" href={signUp[picked]} target="_blank" rel="noreferrer">Get one here</a>{picked === 'TorBox' || picked === 'Real-Debrid' ? ' (a referral link: it supports whoever runs this site).' : '.'}</p>
      </AddRow>)(free.includes(service) ? service : free[0])}</>}
    {/* Which account plays here, once there is one to pick (with none, the list above says so). */}
    {!!hub.services.length && <div className={`card settings${scope.level === 'hub' ? ' gap' : ''}`}>
      <Setting title="Debrid account" hint={scope.level === 'hub' ? 'The one new groups use.' : 'Which connected account plays the streams.'} {...line('debrid')}>
        {hub.services.length > 1 ? <Segments label="Debrid account" value={values.debrid} onChange={value => set('debrid', value)} options={hub.services.map(item => ({value: item, label: item}))}/> : <span className="pill">{through}</span>}</Setting>
    </div>}
    {scope.level === 'hub' && <SubSourceKey hub={hub} live={live} toast={toast} failed={found?.subtitlesFailed ?? 0}/>}
    <h3 className="sub">Stream sources</h3>
    <div className="card settings">
      <Setting column title="Search these" hint="Results from all of them are combined, then sorted by the playback settings." {...line('sources')}>
        {bar && <PlaysBar parts={bar}/>}
        <ul className="addons">{listed.map(addon => {
          const absent = !!hub.missing?.includes(addon.id), on = isOn(addon);
          const note = absent ? 'Not offered by your AIOStreams server.' : !addon.custom && shipped.some(item => item.id === addon.id) ? shippedNote(addon.id, through, keyed) : addon.custom && described[addon.id] ? addonNote(described[addon.id], scope.level, addon.note ?? '') : addon.note;
          // What it did for the hub, in one sentence (sourceSaid: played, never played, no streams, or off), and what failed, if anything,
          // while it was on; its colour in the bar beside its name, when it has a part there. Nothing for one the server doesn't offer.
          const count = weighed && !absent ? found.counts[addon.id] ?? {found: 0, only: 0, asked: 0, had: 0, failed: 0, late: 0, retried: 0, switched: 0, early: 0} : null;
          const sentence = count ? sourceSaid(count, found!.plays, on) : '', failed = count && on ? failedSaid(count) : '', hue = bar?.find(part => part.id === addon.id)?.hue;
          // Configure (a manifest that says it can be): its own page in a new tab, and here a field for the new link it gives.
          const configure = addon.custom && scope.level === 'hub' && !!addon.url && configurable[addon.url];
          // Having trouble (worker/addons.ts; learned:D-AD-2): one line under its name, since when and in its own words. Only the manager's
          // page is sent it, so nobody else sees it; nothing while it is working.
          const trouble = hub.addonTrouble?.find(one => one.id === addon.id);
          return <li key={addon.id}><div><strong>{hue && <span className="hue" aria-hidden="true" style={{background: hue}}/>}{addon.name}</strong>{trouble && <small className="addon-trouble" role="status"><span className="dot" aria-hidden="true"/><span>{addonTroubleSaid(trouble, addonWhen(trouble.since * 1000))}</span></small>}<small>{note}{configure && <> <a className="link" href={configureOf(addon.url!)} target="_blank" rel="noreferrer" onClick={event => {configuredFrom.current = event.currentTarget; setConfiguring(addon.id); setNewLink('');}}>Configure</a></>}{addon.custom && scope.level === 'hub' && <>{configure ? ' · ' : ' '}<button type="button" className="link" onClick={() => {update(next => {next.addons = next.addons.filter(item => item.id !== addon.id); const drop = (target: {sources?: string[]}) => {if (target.sources) target.sources = target.sources.filter(item => item !== addon.id);}; drop(next.defaults); next.groups.forEach(group => drop(group.settings)); next.people.forEach(person => drop(person.settings));}); toast(`${addon.name} removed`);}}>Remove</button></>}</small>
            {sentence && <span className="found">{sentence}</span>}
            {failed && <small className="found-failed" role="status">{failed}</small>}
            {configure && configuring === addon.id && <><small className="muted">Change its setup on the page that opened, then paste the new link it gives you here.</small>
              <form {...linkForm.props} className="field-row" onSubmit={event => {event.preventDefault(); replace(addon);}}><input aria-label={`New link for ${addon.name}`} placeholder={`New link from ${addonHost(addon.url!)}`} value={newLink} onChange={event => setNewLink(event.target.value)} autoComplete="off" autoFocus/>
                <button className="ghost small" disabled={adding || !newLink.trim()}>Save</button></form></>}</div>
          <Switch label={addon.name} checked={on} disabled={addon.locked || absent} onChange={value => set('sources', value ? [...values.sources, addon.id] : values.sources.filter(item => item !== addon.id))}/></li>;
        })}</ul>
        {weighed && <p className="muted small found-how">{foundWhen(found)}</p>}
        {/* Its name and description are read from its manifest (addonMeta); a link that isn't one is said in the form (AddRow). */}
        <AddRow label="Add a source by link" hint="The https link to its manifest.json. Its name and description are read from it." submit="Add" busyLabel="Checking…" ready={!!link.trim()} onClose={() => setLink('')} onAdd={async () => {
          const added = await sourceFromLink(link, scope.level), id = added.id;
          if (!hub.addons.some(addon => addon.id === id)) update(next => {next.addons.push(added);});
          set('sources', [...values.sources.filter(item => item !== id), id], `Added ${added.name}`);
        }}><input aria-label="Addon link" placeholder="https://…/manifest.json" value={link} onChange={event => setLink(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"/></AddRow>
      </Setting>
    </div>
    <h3 className="sub">How a stream is listed</h3>
    <div className="card settings">
      <Setting column title="Stream label" hint="How each stream is named in the list an app shows." {...line('formatter')}><StreamLabel value={values.formatter} canWrite={scope.level !== 'own'} mine={mine} editor={(hub.hostUrl || hub.usual?.aiostreams || '').replace(/\/+$/, '')} onSave={value => set('formatter', value, 'Label saved')}/></Setting>
    </div>
  </section>;
}

/* SubSource (worker/native.ts, SUBSOURCE; learned:D-SS-1): the hub's key, under Sources beside the debrid accounts and laid out as they are.
   Off until a key is given; kept in the vault, never sent back; replaced or removed here. What it costs in privacy and in lookups is
   said beside it, and where to get one. A server in use without SubSource's preset is said here too (and on the Servers card). */
const SUBSOURCE_KEY = 'https://subsource.net/dashboard/profile';
// The add-on's own page, where it asks for support (in the note the hub takes out of its files: worker/cue.ts).
const SUBSOURCE_ADDON = 'https://subsource.strem.top/configure';
function SubSourceKey({hub, live, toast, failed: refused}: {hub: Hub; live: Live; toast: Toast; failed: number}) {
  const [value, setValue] = useState(''), [replacing, setReplacing] = useState(false), [ask, setAsk] = useState(false);
  const done = (note: string) => {toast(note); live.apps(); return live.reload();}, failed = (error: Error) => toast(error.message, true);
  // Replace key opens its field in place, closed as a form in place is (learned:D-UI-6): Escape, or left empty. (With no key yet the field
  // is always there: nothing to close.)
  const replaceButton = useRef<HTMLButtonElement>(null), inPlace = useInPlace(replacing, () => {setReplacing(false); setValue('');}, {empty: !value.trim(), back: () => replaceButton.current});
  const save = () => void live.call<{warning?: string}>('PUT', '/api/keys/subsource', {key: value}).then(got => {setValue(''); setReplacing(false); return done(got?.warning ?? `SubSource key ${hub.subsource ? 'replaced' : 'saved'}`);}, failed);
  const field = (label: string) => <form {...(replacing ? inPlace.props : {})} className="field-row narrow" onSubmit={event => {event.preventDefault(); save();}}><input type="password" aria-label="SubSource API key" placeholder={hub.subsource ? 'New API key' : 'API key'} autoComplete="off" autoFocus={hub.subsource} value={value} onChange={event => setValue(event.target.value)}/><button className="ghost small" disabled={!value.trim()}>{label}</button></form>;
  const absent = !!hub.subsource && !!hub.missing?.includes('subsource');
  const does = 'Subtitles from SubSource beside OpenSubtitles, in each person’s languages.';
  return <>
    {ask && <Confirm title="Remove the hub’s SubSource key?" body="SubSource’s subtitles leave everyone’s setup, and the key leaves AIOStreams with them. OpenSubtitles stays as it is." action="Remove" onYes={() => {setAsk(false); void live.call('DELETE', '/api/keys/subsource').then(() => done('SubSource key removed'), failed);}} onClose={() => setAsk(false)}/>}
    <h3 className="sub">Subtitles</h3>
    {/* Subtitles OpenSubtitles couldn't give that someone picked, the last 7 days (worker/found.ts; learned:D-SS-2): one line when any. */}
    {!!refused && <p className="subtitles-failed" role="status">{subtitlesFailedSaid(refused)}</p>}
    <ul className="accounts"><li className={!hub.subsource || replacing ? 'stacked' : ''}><div><h3>SubSource</h3>
      <p>{!hub.subsource ? `Optional. ${does}` : absent ? 'Your AIOStreams server doesn’t offer SubSource, so it’s left out. OpenSubtitles goes on.' : does}</p>
      {/* Before a key: what it costs (who sees what), and where to get one. With one: the credit (the add-on's own note is taken out
          of its files: worker/cue.ts). How many lookups a free key allows is in PRIVACY.md: no household comes near it. */}
      {!hub.subsource ? <>
        <p className="muted small">Its add-on sees the key and which titles are looked up.</p>
        <p className="muted small"><a className="link" href={SUBSOURCE_KEY} target="_blank" rel="noreferrer">Get a key</a> on subsource.net, in your account’s API tab.</p></>
        : <p className="muted small"><a className="link" href={SUBSOURCE_ADDON} target="_blank" rel="noreferrer">Support the add-on</a></p>}</div>
      {!hub.subsource ? field('Connect') : replacing ? field('Save') : <button ref={replaceButton} type="button" className="ghost small" onClick={() => {setReplacing(true); setValue('');}}>Replace key</button>}
      {hub.subsource && !replacing && <button type="button" className="ghost small" onClick={() => setAsk(true)}>Remove</button>}</li></ul>
  </>;
}

/* The hub's two catalog keys, on Hub, Home above the rows they build: laid out like the debrid accounts under Sources (what it
   does, then Replace key once it is connected). */
export function Catalogs({hub, live, toast}: {hub: Hub; live: Live; toast: Toast}) {
  const [tmdb, setTmdb] = useState(''), [lists, setLists] = useState(''), [replacing, setReplacing] = useState('');
  const [ask, setAsk] = useState(false);
  const done = (note: string) => {toast(note); live.apps(); return live.reload();}, failed = (error: Error) => toast(error.message, true);
  // Replace key opens its field in place, closed as a form in place is (learned:D-UI-6): Escape, or left empty. (With no key yet the field
  // is always there: nothing to close.)
  const replaceFrom = useRef<Record<string, HTMLButtonElement | null>>({}), replaced = useRef(''), inPlace = useInPlace(!!replacing, () => {(replacing === 'tmdb' ? setTmdb : setLists)(''); setReplacing('');}, {empty: !(replacing === 'tmdb' ? tmdb : lists).trim(), back: () => replaceFrom.current[replaced.current]});
  return <section>
    {ask && <Confirm title="Remove the hub’s MDBList key?" body="The collections and lists that read MDBList leave everyone’s Home, except for people who connected their own MDBList." action="Remove" onYes={() => {setAsk(false); void live.call('DELETE', '/api/keys/mdblist').then(() => done('MDBList key removed'), failed);}} onClose={() => setAsk(false)}/>}
    <div className="section-head"><div><h2>Catalogs</h2><p className="muted">Where the Home rows come from. Both keys are free.</p></div></div>
    <ul className="accounts catalogs">{([
      {id: 'tmdb', name: 'TMDB', on: hub.tmdb, does: 'Builds the Home rows.', missing: 'Missing. Home rows are built from TMDB; the key is free.', get: 'https://www.themoviedb.org/settings/api', value: tmdb, setValue: setTmdb},
      {id: 'mdblist', name: 'MDBList', on: hub.mdblist, does: 'Builds the collection rows (Services, Genres) from MDBList lists.', missing: 'Optional. Without it the collection rows (Services, Genres) stay off people’s Homes. The key is free.', get: 'https://mdblist.com/preferences/', value: lists, setValue: setLists},
    ] as const).map(item => {
      const save = () => void live.call('PUT', `/api/keys/${item.id}`, {key: item.value}).then(() => {item.setValue(''); setReplacing(''); return done(`${item.name} key ${item.on ? 'replaced' : 'saved'}`);}, failed);
      const field = (label: string) => <form {...(replacing === item.id ? inPlace.props : {})} className="field-row" onSubmit={event => {event.preventDefault(); save();}}><input type="password" aria-label={`${item.name} API key`} placeholder={item.on ? 'New API key' : 'API key'} autoComplete="off" autoFocus={item.on} value={item.value} onChange={event => item.setValue(event.target.value)}/><button className="ghost small" disabled={!item.value.trim()}>{label}</button></form>;
      return <li key={item.id} className={!item.on || replacing === item.id ? 'stacked' : ''}><div><h3>{item.name}</h3><p>{item.on ? item.does : item.missing}</p>{item.on && item.id === 'mdblist' && typeof hub.mdblistAccount === 'string' && <p className="who">{hub.mdblistAccount ? <>Account: <strong>{hub.mdblistAccount}</strong></> : 'MDBList didn’t say whose key this is.'}</p>}{!item.on && <a className="link small" href={item.get} target="_blank" rel="noreferrer">Get a key</a>}</div>
        {!item.on ? field('Connect') : replacing === item.id ? field('Save') : <button ref={node => {replaceFrom.current[item.id] = node;}} type="button" className="ghost small" onClick={() => {replaced.current = item.id; setReplacing(item.id); item.setValue('');}}>Replace key</button>}
        {item.on && item.id === 'mdblist' && replacing !== item.id && <button type="button" className="ghost small" onClick={() => setAsk(true)}>Remove</button>}</li>;
    })}</ul>
  </section>;
}

/* What each kind picks, in a line, for whoever is looking (foryou.ts, candidates, is what this says). */
type Words = {you: string; your: string; youve: string; them: string; watched: string};
const ABOUT: Record<string, (w: Words) => string> = {
  series: w => `The other films of a series ${w.youve} started, from ${w.your} four latest films watched or downloaded.`,
  pickup: w => `Shows ${w.you} left partway, last watched between three weeks and a year ago.`,
  because: w => `Titles like one ${w.you} watched or downloaded: ${w.your} four latest and two older ones, a different two each day. With little to go on, titles like one on ${w.your} watchlist.`,
  crew: w => `Films by the directors of ${w.your} two latest films watched or downloaded.`,
  actor: w => `Films with an actor among the first four names in two or more of ${w.your} latest films and shows, less what ${w.youve} seen.`,
  genres: w => `Top-rated films in the genre that comes up most in what ${w.you} watched or downloaded lately.`,
  seasonal: () => 'Christmas or Halloween films, only in season.',
  year: w => `From 15 December to the year’s last day, the films and shows that came out that year rated best on TMDB, weighing how many people rated each, out to watch now, less what ${w.youve} seen. It counts for more nearer the 31st, and when much of it is in the genres ${w.you} watch most.`,
  top10: w => `What’s most watched on a streaming service where ${w.you} last played or downloaded something, or worldwide. A different service leads each day. Not from ${w.your} own watching.`,
  new: w => `Films out to stream or buy in the last month, where ${w.you} last played or downloaded something.`,
  ahead: w => `The earlier films of a series with a new one out in the next two weeks or the last three, by its day in ${w.your} country. It ranks higher when the new one is on ${w.your} watchlist or ${w.youve} seen the series.`,
  remember: () => 'Films with an actor who died in the last week among their first four names, best first.',
  talked: () => 'The newest and best films of an actor many more people than usual are reading about, with a film out lately or soon. It can be good or bad news.',
  different: w => `Well-rated films in a genre ${w.you} haven’t been watching, a different one each day.`,
};
/* What a kind gives today, in a line after its name: the title, person or genre it came from ("Nocturne" after "Because you watched",
   "Thriller" after "Your genres"), a series or a release by its name ("Dune" after "More from a movie series"), else
   its name after its kind's, whole when it does not start so ("More from Dune"), or what it came from when the name is the kind's
   alone (New to stream: the country). */
const after = (name: string, title: string) => name.startsWith(title) ? name.slice(title.length).replace(/^[\s:]+/, '').replace(/^./, letter => letter.toUpperCase()) : name;
const giveOf = (pick: Shown & {each?: true}, title: string, words: Words) => pick.each ? 'Where each person watches' : (pick.kind === 'actor' || pick.kind === 'crew') && pick.why?.who ? pick.why.who
  : pick.kind === 'series' || pick.kind === 'ahead' ? pick.name.replace(/^(More from|Before) /, '')
  : pick.kind === 'year' && /^Best (films|shows) of /.test(pick.name) ? pick.name.replace(/^Best (films|shows) of .*$/, (_, what: string) => what.charAt(0).toUpperCase() + what.slice(1)) : ['because', 'genres', 'different', 'remember', 'talked'].includes(pick.kind) && pick.why?.title ? pick.why.title : after(pick.name, title) || pick.why?.title || pick.name;
/* One kind on its side's list: dragged into place, switched on or off, with what it gives today and the rows it is on; what it is,
   on a tap. Dim when it has nothing today, or no row (`wait`: why), or is off. */
interface Line {id: string; title: string; about: string; on: boolean; give?: string; none?: string; wait?: string; rows: {row: string; give: string}[]}
function KindLine({line, index, onSwitch, from, locked}: {line: Line; index: number; onSwitch: (on: boolean) => void; from: ReactNode; locked?: boolean}) {
  const sortable = useSortable({id: line.id, index, disabled: locked}), [open, setOpen] = useState(false), what = `about-${line.id}`;
  // A kind in two rows or more names each row's pick beside its number, one a line, rather than its best alone after its name.
  const each = line.rows.length > 1;
  return <li ref={sortable.ref} className={`${sortable.isDragging ? 'dragging' : ''}${!line.on || line.none || line.wait ? ' dim' : ''}${locked ? ' locked' : ''}`}>
    {!locked && <Grip handleRef={sortable.handleRef} label={`Move ${line.title}`}/>}
    <div><button type="button" className="kind-open" aria-expanded={open} aria-controls={what} onClick={() => setOpen(!open)}>
      <span><strong>{line.title}</strong>{line.on && line.give && !line.none && !each && <span className="give"> · {line.give}</span>}</span>
      {!line.on ? <small>Off</small> : line.none ? <small>{line.none}</small> : line.wait ? <small>{line.wait}</small> : null}</button>
      {!!line.rows.length && line.on && <span className={`marks${each ? ' each' : ''}`}>{line.rows.map(({row, give}) => <span key={row} className="placed"><em className="mark">{row}</em>{each && <span className="give">{give}</span>}</span>)}</span>}
      {from}
      {open && <p id={what} className="about">{line.about}</p>}</div>
    {!locked && <Switch label={line.title} checked={line.on} onChange={onSwitch}/>}
  </li>;
}
const Up = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/* Under Home's rows: what else shapes Home is on the same page's Playback tab (left out where they cannot see it). */
export const HomeHint = ({playback}: {playback: string}) => <p className="muted small home-hint">Hiding watched titles, spoilers and posters: under <a className="link" href={playback}>Playback</a>.</p>;
/* Why a kind has nothing today (foryou.ts, candidates): too little watched, switched off then, or nothing left. */
function noneOf(kind: string, code: string, words: Words) {
  if (code === 'watching') return `Not enough ${words.watched} yet`;
  // Off at the day's pick and switched on since.
  if (code === 'off') return 'From the next pick';
  // The year's best, out of its weeks (on the hub's or a group's page, by today's date).
  if (code === 'later' || (kind === 'year' && !yearOf(new Date().toISOString().slice(0, 10)))) return YEAR_BACK;
  return {because: `Nothing new from ${words.your} latest watching`, series: 'No movie series with more to watch', pickup: 'Nothing left partway in the last year', crew: 'No director with enough left to watch',
    actor: `No actor in two of ${words.your} latest films or shows with enough left to watch`,
    genres: 'No genre stands out yet', different: 'Nothing left to suggest today', seasonal: 'No season right now', top10: 'No Top 10 to show today', new: 'Too little new out to stream',
    year: `Too little of the year’s best left that ${words.you} haven’t seen`, ahead: 'No big release this week', remember: 'Nobody to remember this week', talked: 'Nobody in the news'}[kind] ?? 'Nothing today';
}
/* The kinds of pick, on the Home tab under the rows, in one list whose order is the order the daily rows go in (learned:D-PK-10): each
   day every kind offers its ideas, and the daily rows go down the list, each kind with something good enough (a reason of its own:
   data.ts, clears) taking the next, three of a kind at most (data.ts, arrange: the picker's own rule). Each line says what it gives now and which rows it is on, or why it has none, worked out here as the order or a switch changes, from what the hub already has (nothing is
   asked of it): on a person's page their day's picks and options (foryou.ts), each with how it scored; on the hub's or a group's, what is
   going on there (`going`, foryou.ts goingHere), and the kinds from what someone watches say they are each person's. Set for the hub or a
   group, or changed for one person, each kind on its own, as a Home's rows are (learned:D-HM-1): its switch (forYouKinds, data.ts
   switchesOf) and its place (forYouPlaces: dragging one kind places that kind alone, right after the one now before it). Each line's
   pill says where the kind follows, or "Changed · reset" where its switch or its place was changed at this level, and reset puts both
   back, so someone who changes one kind follows the level above for the rest. On a person's page also the titles they left out for good, each of which can be allowed again.
   The kinds shape Home, so on a member's own page they go with Arrange their Home (learned:D-PE-5): without it (`locked`) the list is
   shown as it is, with no drag, switch or reset, and a line saying so, as Home's rows are.
   The day itself is said here, kind by kind, never a second time in another order (a list of every candidate, D-PK-9, is retired).
   (Where Because you watched looked, forYouBecause, is retired: a value saved before is kept and changes nothing.) */
export function ForYouEditor({resolved: {values, kinds, places: placesHere, placedAt}, scope, switchKind, placeKinds, resetKind, mine, never = [], onForget, detail, going, goingOff = [], places = [], locked = false, pickedAt}: EditorProps & {never?: {seed: string; title: string}[]; onForget?: (item: {seed: string; title: string}) => void; detail?: ForYouDetail; going?: (Shown & {each?: true})[]; goingOff?: string[]; places?: string[]; locked?: boolean; pickedAt?: number}) {
  const order = orderOf(values.forYouOrder), off = offOf(values);
  const kind = (id: string) => FOR_YOU_KINDS.find(item => item.id === id)!, person = scope.level === 'own';
  const words: Words = mine ? {you: 'you', your: 'your', youve: 'you’ve', them: 'you', watched: 'watched or downloaded'} : person ? {you: 'they', your: 'their', youve: 'they’ve', them: 'them', watched: 'watched or downloaded'} : {you: 'they', your: 'their', youve: 'they’ve', them: 'them', watched: 'watched'};
  // What each row would hold, scored by the order as it is now: a person's picks and options, else what is going on here; kept rows stay.
  // A place their year in review holds (26 Dec to 10 Jan: worker/foryou.ts, stayOf) is held as a kept one: it counts for the rest, and is
  // never scored against them.
  const kept = (place: string) => {const pick = detail?.places[place]; return pick && (pick.kind === REVIEW_KIND || pick.keep && !off.includes(pick.kind)) ? pick : undefined;};
  const found = (detail ? [...places.filter(place => !kept(place)).flatMap(place => detail.places[place] ? [detail.places[place]] : []), ...detail.options] : going ?? []).filter(pick => pick.kind !== 'popular' && !off.includes(pick.kind)).map(pick => scoreOf(pick, order));
  const held = Object.fromEntries(places.flatMap(place => kept(place) ? [[place, kept(place)!]] : [])), day = arrange(found, places, held), filled = day.picks;
  const holds = (place: string) => kept(place) ?? filled[place];
  const number = (place: string) => `Row ${places.indexOf(place) + 1}`;
  const lineOf = (id: string): Line => {
    const placed = places.filter(place => holds(place)?.kind === id), theirs = found.filter(pick => pick.kind === id);
    const best = placed.length ? holds(placed[0]) : [...Object.values(held), ...theirs].find(pick => pick.kind === id), mineOnly = !kind(id).now && !detail, code = detail?.none[id];
    // On the hub's or a group's page a kind from what someone watches is each person's; one from what is going on switched on since
    // that was looked at is not said to have nothing.
    const none = mineOnly || best || (going && goingOff.includes(id)) ? undefined : detail || going ? noneOf(id, code ?? 'none', words) : undefined;
    // Something today and no row: why, by the picker's own rules (arrange, passed): under the bar, one like it on a row already, or
    // every row taken by the kinds above it.
    const why = theirs.map(pick => day.passed[pick.key]?.why), wait = placed.length || !theirs.length || mineOnly ? undefined
      : why.some(one => !one) ? 'No row left today' : why.every(one => one === 'bar') ? 'Not strong enough today'
      : why.every(one => one === 'bar' || one === 'release') ? `One at a time when none is about ${words.them}` : 'Like a row above';
    return {id, title: kind(id).title, about: ABOUT[id](words), on: !off.includes(id), give: mineOnly ? 'Each person’s own' : best && giveOf(best, kind(id).title, words),
      none, wait, rows: placed.map(place => ({row: `${number(place)}${kept(place) && kept(place)!.kind !== REVIEW_KIND ? ' · kept' : ''}`, give: giveOf(holds(place)!, kind(id).title, words)}))};
  };
  // A place their year in review holds (it is no kind of the list's), said above it.
  const review = places.find(place => kept(place)?.kind === REVIEW_KIND);
  const toggle = (id: string, on: boolean) => switchKind(id, on, on ? `${kind(id).title} can be picked` : `${kind(id).title} won’t be picked`);
  // Where a kind is from, its switch or its place: at the hub, changed from how it starts; below it, the hub's or the group's, or changed
  // here. Its reset puts both back; any kind placed right after it here goes after the one before it.
  const kindFrom = (id: string) => {
    const at = order.indexOf(id), before = at > 0 ? order[at - 1] : null, back = placesHere.filter(place => place.id !== id).map(place => place.after === id ? {...place, after: before} : place);
    return <FromPill title={kind(id).title} from={kinds[id]} scope={scope} changed={!off.includes(id) !== startsOn(id) || placedAt[id] === 'hub'}
      onReset={() => resetKind(id, back, scope.level === 'hub' ? `${kind(id).title} is as it starts again` : `${kind(id).title} follows ${scope.level === 'own' ? scope.names.group : scope.names.hub} again`)}/>;
  };
  // Daily rows with nothing good enough today, on a person's page.
  const empty = detail && places.filter(place => !holds(place)).map(number);
  return <div className="for-you-set">
    <div className="kinds-head"><h3 className="sub">Kinds of pick</h3>{person && pickedAt ? <small className="muted">Picked {atOf(pickedAt * 1000)}</small> : null}</div>
    <div className="card kinds-card">
      <p className="muted lead">{`${person ? Up(words.your) : 'Each person’s'} daily rows go down this list: each kind with something good enough today takes the next row, three at most. A big release that isn’t about ${words.them} comes after the first row that is. Drag to change the order.`}</p>
      {review && <p className="small kinds-review">{`${number(review)} holds ${mine ? 'your' : 'their'} year in review until 10 January.`}</p>}
      {locked && <p className="muted small kinds-hint">Changing Home is turned off for you. Your manager can turn it on.</p>}
      <DragDropProvider onDragEnd={event => {
        if (event.canceled || locked || !isSortableOperation(event.operation) || !event.operation.source) return;
        // Only the kind dragged is placed here, right after the one now before it.
        const was = order.indexOf(String(event.operation.source.id)), to = event.operation.source.index;
        if (was >= 0 && was !== to) {const next = moved(order, was, to); placeKinds(placedAfter(placesHere, order[was], to ? next[to - 1] : null, was ? order[was - 1] : null), 'Order saved');}
      }}><ol className="kinds" aria-label="Kinds of pick, in order">{order.map((id, index) => <KindLine key={id} line={lineOf(id)} index={index} onSwitch={on => toggle(id, on)} from={locked ? null : kindFrom(id)} locked={locked}/>)}</ol></DragDropProvider>
      <p className="muted small foot">{`${empty?.length ? `${said(empty)} ${empty.length === 1 ? 'has' : 'have'} nothing good enough today, so ${empty.length === 1 ? 'it’s' : 'they’re'} off Home. ` : ''}Downloads shape ${words.your} daily rows, but are never marked watched or sent to Trakt or MDBList.`}</p>
    </div>
    {person && !!never.length && <div className="card settings"><Setting column title={`Left out of ${words.your} daily rows`} hint={mine ? 'Titles and people you removed from a daily row. Nothing comes from them until you allow them again.' : 'Titles and people they removed from a daily row. Nothing comes from them until they’re allowed again.'}>
      <ul className="never">{never.map(item => <li key={item.seed}><span>{item.title}</span>{onForget && <button type="button" className="ghost small" onClick={() => onForget(item)}>Allow again</button>}</li>)}</ul>
    </Setting></div>}
  </div>;
}
