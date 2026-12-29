/* Bring your history (owner, 29 Dec: learned:D-HI-1; worker/brought.ts): what someone watched in another app comes into their own
   history here, so their apps carry on where they left off and suggestions leave out what they've seen.
   - Where: a card on their own Accounts tab, and a first-day step on Home. Their manager can do it with them only while they have
     not joined, on their Accounts tab, as with their accounts; after that the manager's page says only that they bring their own.
   - The flow: where from, then their history (a Stremio sign-in, or a file), then what will come over (nothing is written yet), then
     Bring it over, then done. One import into one person: each profile a file holds is theirs or left out.
   - Stremio is read by this page, from Stremio, with their email and password, as AIOMetadata's own page does (its stremioAccount.ts,
     4.3.2): the password goes only to Stremio, every Stremio session opened is signed out as soon as the library is read, and the hub
     gets the library alone, as a file. A file is read by nobody here: the hub sends it on to their setup as it came, and keeps none. */
import {useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import type {Person} from './data';
import type {PageProps} from './pages';
import {Refused, outside, upload} from './live';
import {Segments, Switch} from './ui';

type Source = 'stremio' | 'aiostreams' | 'aiometadata' | 'trakt' | 'letterboxd' | 'list';
interface Counts {titles: number; viewings: number; watchlist: number; ratings: number; dropped: number}
interface Last {from: Source; at: number; counts: Counts; stopped?: {done: number; total: number}}
interface Job {status: 'running' | 'done' | 'stopped'; from?: Source; done: number; total: number}
export interface Brought {can: boolean; last?: Last; job?: Job}
interface Option {tmdb: number; title: string; year: number | null; poster: string | null; overview: string}
interface Preview {counts: Counts; here: number; writes: number; profiles: {key: string; name: string; me: boolean}[]; unmatched: {name: string; why: string}[]; unmatchedCount: number; picks: {key: string; name: string; picked: number | null; options: Option[]}[]}
const NAMES: Record<Source, string> = {stremio: 'Stremio', aiostreams: 'AIOStreams', aiometadata: 'AIOMetadata', trakt: 'Trakt', letterboxd: 'Letterboxd', list: 'a list'};
const n = (count: number) => count.toLocaleString();
const dayOf = (ms: number) => new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
/* What came over, in a line: "1,017 films and episodes, 57 on your watchlist". */
const countsLine = (counts: Counts) => [counts.titles && `${n(counts.titles)} films and episodes`, counts.watchlist && `${n(counts.watchlist)} on your watchlist`,
  counts.ratings && `${n(counts.ratings)} ${counts.ratings === 1 ? 'rating' : 'ratings'}`, counts.dropped && `${n(counts.dropped)} ${counts.dropped === 1 ? 'show' : 'shows'} you stopped`].filter(Boolean).join(', ');
export const lastLine = (last: Last) => last.stopped ? `From ${NAMES[last.from]} on ${dayOf(last.at)}: stopped at ${n(last.stopped.done)} of ${n(last.stopped.total)}. Bring it again to finish.`
  : `From ${NAMES[last.from]} on ${dayOf(last.at)}: ${countsLine(last.counts) || 'nothing new'}.`;

/* Their import's state, as the hub has it (worker/brought.ts, broughtState): read once as the card or step shows, and every 3 seconds
   while one is under way and this page is open. */
export function useBrought(page: PageProps, person: Person, on = true): [Brought | null, () => void] {
  const [state, setState] = useState<Brought | null>(null), [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    page.live.call<Brought>('GET', `/api/people/${encodeURIComponent(person.id)}/import`).then(got => {if (!gone) setState(got);}, () => {if (!gone) setState({can: false});});
    return () => {gone = true;};
  }, [on, person.id, asked, page.live]);
  useEffect(() => {
    if (state?.job?.status !== 'running') return;
    const timer = window.setTimeout(() => setAsked(at => at + 1), 3000);
    return () => window.clearTimeout(timer);
  }, [state]);
  return [state, () => setAsked(at => at + 1)];
}
const flow = (base: string) => `#${base}/accounts?bring`;
export const bringing = () => /\?(.*&)?bring(&|$)/.test(location.hash);

/* The card on Accounts: what it brings, or what came over last and when. Their manager, once they have joined, sees only that they
   bring their own. */
export function BringCard({page, person, mine, base}: {page: PageProps; person: Person; mine: boolean; base: string}) {
  const theirs = !mine && person.joined, [state] = useBrought(page, person, !theirs);
  if (theirs) return <p className="muted small foot">{person.name} brings their own history from other apps, from their page.</p>;
  if (!state?.can) return null;
  const running = state.job?.status === 'running';
  return <ul className="accounts bring-card">
    <li className={state.last || running ? 'col' : ''}><div><h3>{mine ? 'Bring your history' : `Bring ${person.name}’s history`}</h3>
      {running ? <p className="status-line"><span className="dot wait" aria-hidden="true"/><span>Bringing it over from {NAMES[state.job!.from ?? 'list']}{state.job!.total ? ` · ${n(state.job!.done)} of ${n(state.job!.total)}` : ''}</span></p>
        : state.last ? <p className="status-line"><span className={`dot${state.last.stopped ? ' wait' : ''}`} aria-hidden="true"/><span>{lastLine(state.last)}</span></p>
        : <p>{mine ? 'Bring what you’ve watched in Stremio, Letterboxd and other apps, so your Home starts as yours.' : `Do it here with ${person.name}, from their own Stremio or a file. Once ${person.name} joins, only they can.`}</p>}</div>
      {!running && <a className="button ghost small" href={flow(base)}>{state.last ? 'Bring more' : 'Choose'}</a>}</li>
  </ul>;
}
/* The first-day step on their Home, under Watch on a device: until they've brought something, or said Not now (kept on this device). */
const stepKey = (hub: string, who: string) => `bring-step:${hub}:${who}`;
export function BringStep({page, person, base}: {page: PageProps; person: Person; base: string}) {
  const [gone, setGone] = useState(() => {try {return localStorage.getItem(stepKey(page.hub.code, person.id)) === 'done';} catch {return true;}});
  const [state] = useBrought(page, person, !gone);
  if (gone || !state?.can || state.last || state.job) return null;
  const done = () => {try {localStorage.setItem(stepKey(page.hub.code, person.id), 'done');} catch { /* shown again next time */ } setGone(true);};
  return <div className="todo bring-step">
    <a href={flow(base)}><span className="check" aria-hidden="true">→</span><span><strong>Bring what you’ve watched</strong><small>From Stremio, Letterboxd and more. Takes two minutes.</small></span></a>
    <button type="button" className="link small not-now" onClick={done}>Not now</button>
  </div>;
}

/* ---------- Stremio, from this page ---------- */
/* Stremio's account API, called from this browser (as AIOMetadata 4.3.2's own page does: stremioAccount.ts). Stremio answers errors with a
   200, 400 or 401 alike, so only the answer's body says whether a call worked. */
const STREMIO = 'https://api.strem.io/api/';
class StremioError extends Error {constructor(message: string, public code: number | null) {super(message);}}
async function stremio<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const answer = await outside(`${STREMIO}${method}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}).catch(() => null);
  const reply = await answer?.json().catch(() => null) as {error?: {code?: unknown; message?: unknown}; result?: unknown} | null;
  if (reply?.error) {const code = Number(reply.error.code); throw new StremioError(String(reply.error.message ?? ''), Number.isFinite(code) ? code : null);}
  if (!reply || !('result' in reply)) throw new StremioError('', null);
  return reply.result as T;
}
const keyOf = (result: unknown) => {const key = (result as {authKey?: unknown} | null)?.authKey; if (typeof key !== 'string' || !key) throw new StremioError('', null); return key;};
interface Profile {id: string; name: string; hasPin: boolean; main: boolean}
async function profilesOf(key: string): Promise<Profile[]> {
  const user = await stremio<{_id?: unknown; parent_id?: unknown; premiumPrefs?: {userProfiles?: Record<string, {name?: unknown; hasPin?: unknown}>}}>('getUser', {type: 'GetUser', authKey: key});
  const id = String(user?._id ?? ''), listed = user?.premiumPrefs?.userProfiles && typeof user.premiumPrefs.userProfiles === 'object' ? user.premiumPrefs.userProfiles : {};
  const nameOf = (profile: string) => (typeof listed[profile]?.name === 'string' && (listed[profile].name as string).trim()) || 'Stremio';
  if (user?.parent_id) return [{id, name: nameOf(id), hasPin: false, main: true}];
  const profiles = Object.keys(listed).map(profile => ({id: profile, name: nameOf(profile), hasPin: listed[profile]?.hasPin === true, main: profile === id}));
  if (!profiles.some(profile => profile.main)) profiles.push({id, name: 'Stremio', hasPin: false, main: true});
  return profiles.sort((a, b) => Number(b.main) - Number(a.main));
}
const libraryOf = async (key: string) => {const items = await stremio<unknown>('datastoreGet', {authKey: key, collection: 'libraryItem', ids: [], all: true}); return Array.isArray(items) ? items : [];};
const signOut = (key: string) => void stremio('logout', {type: 'Logout', authKey: key}).catch(() => undefined);
/* Stremio's refusals in the person's words. */
const stremioSaid = (error: unknown, signingIn = false) => error instanceof StremioError && error.code !== null
  ? error.code === 2 ? 'No Stremio account uses that email.' : error.code === 54 ? 'That PIN isn’t right.' : signingIn ? 'Stremio didn’t accept that email and password.' : 'Stremio signed this out. Sign in again.'
  : 'Stremio can’t be reached right now. Try again in a few minutes.';
/* The library as one file, each profile under its key (the main one's is ''), as AIOMetadata reads it (stremioLibrary.ts). */
const libraryFile = (profiles: {key: string; name: string; items: unknown[]}[]) => new File([JSON.stringify({format: 'stremio-library', version: 1, exportedAt: new Date().toISOString(), profiles: profiles.filter(one => one.items.length)})], 'stremio-library.json', {type: 'application/json'});
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* ---------- each file: how to get it ---------- */
const HOWTO: Record<Exclude<Source, 'stremio'>, {title: string; steps: ReactNode[]; made: number; zip?: boolean}> = {
  aiostreams: {title: 'Get your file from AIOStreams', made: 3, steps: [<>Open your AIOStreams page and sign in.</>, <>Open <strong>History</strong>.</>, <>Press <strong>Export</strong>.<span>Your browser saves a file ending in .json.</span></>, <>Choose it below.</>]},
  aiometadata: {title: 'Get your file from AIOMetadata', made: 3, steps: [<>Open your AIOMetadata page and sign in.</>, <>Open <strong>History</strong>.</>, <>Press <strong>Export history</strong>.<span>Your browser saves a file ending in .json.</span></>, <>Choose it below.</>]},
  trakt: {title: 'Get your file from Trakt', made: 2, zip: true, steps: [<>On trakt.tv, open <strong>Settings</strong>, then <strong>Data</strong>.</>, <>Press <strong>Export</strong>.<span>Trakt emails you a link when it’s ready.</span></>, <>Download the zip, and choose it below as it is.</>]},
  letterboxd: {title: 'Get your file from Letterboxd', made: 2, zip: true, steps: [<>On letterboxd.com, open <strong>Settings</strong>, then <strong>Data</strong>.</>, <>Press <strong>Export your data</strong>.<span>A zip downloads.</span></>, <>Choose the zip below as it is.</>]},
  list: {title: 'Bring a list', made: 1, steps: [<>Give it these columns, as many as you have:<code>type, title, year, imdb_id, tmdb_id, season, episode, watched_at, progress, rating, watchlisted_at</code><span>A title and year are enough. An id is better.</span></>, <>Choose it below.</>]},
};
const EXAMPLE = 'type,title,year,imdb_id,tmdb_id,season,episode,watched_at,progress,rating,watchlisted_at\nmovie,Paper Kites,2021,,,,,2025-03-14,,8,\nepisode,Harbor Lights,2019,,,2,4,2025-04-02,,,\nmovie,Quiet Harbour,2023,,,,,,40,,\nshow,Salt Roads,2022,,,,,,,,2025-05-01\n';
const CHOICES: [Source, string][] = [
  ['stremio', 'Sign in. Brings what you watched, where you stopped, and your library as your watchlist.'],
  ['aiostreams', 'A file from its History page. Brings what you watched, with dates, and where you stopped.'],
  ['aiometadata', 'A file from its own page. Brings everything: watched, where you stopped, ratings and your watchlist.'],
  ['trakt', 'A file from Trakt’s data export. Still using Trakt? Connect it instead, and it keeps up by itself.'],
  ['letterboxd', 'The zip from Letterboxd’s export. Brings your diary, ratings and watchlist.'],
  ['list', 'Any app’s history as a spreadsheet (CSV) or JSON, with a title and year, or an id.'],
];
const MARKS: Record<Source, string> = {stremio: 'S', aiostreams: 'A', aiometadata: 'M', trakt: 'T', letterboxd: 'L', list: '≡'};

/* ---------- the flow ---------- */
type Screen = 'choose' | 'signin' | 'profiles' | 'file' | 'reading' | 'preview' | 'picks' | 'unmatched' | 'bringing' | 'done' | 'stopped' | 'running' | 'unreachable' | 'nothing-new' | 'nothing-matched' | 'empty';
type Skip = 'watched' | 'watchlist' | 'ratings' | 'dropped';
const SKIPS: Record<Skip, string> = {watched: 'playstate,watches', watchlist: 'watchlist', ratings: 'ratings', dropped: 'dropped'};
function Steps({at}: {at: number}) {
  return <ol className="steps">{['Where from', 'Your history', 'Check', 'Bring'].map((step, i) => <li key={step} className={i < at ? 'done' : i === at ? 'on' : ''}>{step}</li>)}</ol>;
}
export function Bring({page, person, mine, base}: {page: PageProps; person: Person; mine: boolean; base: string}) {
  const {live} = page, at = `/api/people/${encodeURIComponent(person.id)}/import`, back = () => {location.hash = `#${base}/accounts`;};
  const [screen, setScreen] = useState<Screen>('choose'), [source, setSource] = useState<Source>('stremio'), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const file = useRef<File | null>(null), [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null), [me, setMe] = useState<string[] | null>(null), [skip, setSkip] = useState<Skip[]>([]), [picks, setPicks] = useState<Record<string, number>>({});
  const [matching, setMatching] = useState(''), [job, setJob] = useState<Job | null>(null), [brought, setBrought] = useState<Counts | null>(null);
  // Stremio: the sign-in, the account's profiles, which are theirs, and each one's PIN. Every session opened is kept here to be signed out.
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [profiles, setProfiles] = useState<Profile[]>([]), [on, setOn] = useState<Record<string, boolean>>({}), [pins, setPins] = useState<Record<string, string>>({}), [pinWrong, setPinWrong] = useState('');
  const sessions = useRef<string[]>([]), account = useRef('');
  const endSessions = () => {for (const key of sessions.current) signOut(key); sessions.current = []; account.current = '';};
  useEffect(() => () => endSessions(), []);
  const go = (next: Screen) => {setError(''); setScreen(next); window.scrollTo(0, 0);};

  /* The file through the hub to their setup: a preview (with `apply`, the job). Still matching: asked again in a few seconds. */
  const send = async (apply: boolean, choice = {me, skip, picks}): Promise<void> => {
    if (!file.current) return go('choose');
    const query = new URLSearchParams({from: source, name: file.current.name.slice(0, 200)});
    if (choice.me) query.set('me', JSON.stringify(choice.me));
    if (choice.skip.length) query.set('skip', choice.skip.map(kind => SKIPS[kind]).join(','));
    if (Object.keys(choice.picks).length) query.set('picks', JSON.stringify(choice.picks));
    if (apply) query.set('apply', '1');
    setBusy(true);
    try {
      for (let tries = 0; ; tries++) {
        const got = await upload<Partial<Preview> & {matching?: {done: number; total: number}; job?: Job}>(`${at}?${query}`, file.current);
        if (got.matching) {setMatching(got.matching.total ? `Matched ${n(got.matching.done)} of ${n(got.matching.total)} so far.` : ''); if (tries >= 1) setMatching(line => `${line} Still matching. Big files take a few minutes.`.trim()); await new Promise(done => setTimeout(done, 10_000)); continue;}
        if (apply) {setJob(got.job ?? {status: 'running', done: 0, total: got.writes ?? 0}); setBrought(got.counts ?? null); return go('bringing');}
        const shown = got as Preview;
        // The profiles that are theirs to start with: one with their name, else the file's main one. Asked again with them when the
        // first guess (their setup's own) differs.
        if (!choice.me) {
          const named = shown.profiles.filter(one => sameName(one.name, person.name)), first = (named.length ? named : shown.profiles.filter(one => one.key === '')).map(one => one.key);
          if (first.join('\u0000') !== shown.profiles.filter(one => one.me).map(one => one.key).join('\u0000')) {setMe(first); return await send(false, {...choice, me: first});}
          setMe(first);
        }
        setPreview(shown);
        const added = shown.counts.titles + shown.counts.viewings + shown.counts.watchlist + shown.counts.ratings + shown.counts.dropped;
        return go(added || (choice.me ?? []).length === 0 ? 'preview' : shown.here ? 'nothing-new' : shown.unmatchedCount ? 'nothing-matched' : 'empty');
      }
    } catch (failure) {
      const said = failure instanceof Refused ? failure.message : String(failure);
      if (failure instanceof Refused && (failure.status === 503 || failure.status === 0)) return go('unreachable');
      if (failure instanceof Refused && failure.status === 409 && /already bringing/.test(said)) return go('running');
      // A file that isn't one: said in place, under the file.
      setError(said.startsWith('This isn’t a file we can read') && source !== 'stremio' ? `${said} Check it’s the one from step ${HOWTO[source].made}.` : said);
      setScreen(source === 'stremio' ? 'profiles' : 'file');
    } finally {setBusy(false); setMatching('');}
  };
  const start = (picked: File) => {file.current = picked; setFileName(picked.name); setMe(null); setSkip([]); setPicks({}); setPreview(null); go('reading'); void send(false, {me: null, skip: [], picks: {}});};

  /* While it is being brought over: how far, every 3 seconds (worker/brought.ts, broughtState reads it back once done). */
  useEffect(() => {
    if (screen !== 'bringing' && screen !== 'running') return;
    const timer = window.setInterval(() => void live.call<Brought>('GET', at).then(got => {
      if (got.job) setJob(got.job);
      // (Over, and read back already, by this look or a run's: what came over is the card's latest.)
      const over = got.job ? got.job.status : got.last?.stopped ? 'stopped' : 'done';
      if (over === 'running') return;
      window.clearInterval(timer);
      if (screen === 'running') return go('choose');
      if (got.last) {setBrought(got.last.counts); if (got.last.stopped) setJob(was => ({status: 'stopped', from: was?.from, ...got.last!.stopped!}));}
      go(over === 'stopped' ? 'stopped' : 'done');
    }, () => undefined), 3000);
    return () => window.clearInterval(timer);
  }, [screen]);

  /* Stremio: signed in, then each profile chosen read with its own session, then every session signed out, and the library sent. */
  const signIn = async () => {
    setBusy(true); setError('');
    try {
      const key = keyOf(await stremio('login', {type: 'Login', email: email.trim(), password, facebook: false}));
      sessions.current.push(key); account.current = key; setPassword('');
      const listed = await profilesOf(key), named = listed.filter(one => sameName(one.name, person.name));
      setProfiles(listed); setOn(Object.fromEntries(listed.map(one => [one.id, named.length ? named.includes(one) : one.main])));
      if (listed.length === 1) return await readStremio(listed, {[listed[0].id]: true});
      go('profiles');
    } catch (failure) {setError(stremioSaid(failure, true));} finally {setBusy(false);}
  };
  const readStremio = async (listed = profiles, chosen = on) => {
    setBusy(true); setError(''); setPinWrong('');
    const parts: {key: string; name: string; items: unknown[]}[] = [];
    try {
      for (const profile of listed.filter(one => chosen[one.id])) {
        let key = account.current;
        if (!profile.main) {
          try {key = keyOf(await stremio('premiumPrefs/authenticateProfile', {type: 'AuthenticateProfile', authKey: account.current, profileId: profile.id, pin: profile.hasPin ? (pins[profile.id] ?? '').trim() : ''}));}
          catch (failure) {if (failure instanceof StremioError && failure.code === 54) {setPinWrong(profile.id); return;} throw failure;}
          sessions.current.push(key);
        }
        parts.push({key: profile.main ? '' : profile.id, name: profile.name, items: await libraryOf(key)});
      }
      endSessions();
      if (!parts.some(one => one.items.length)) return go('empty');
      file.current = libraryFile(parts); setFileName('');
      const keys = parts.filter(one => one.items.length).map(one => one.key);
      setMe(keys); setSkip([]); setPicks({}); go('reading'); await send(false, {me: keys, skip: [], picks: {}});
    } catch (failure) {setError(stremioSaid(failure));} finally {setBusy(false);}
  };

  const name = NAMES[source], chosen = preview ? preview.profiles.filter(one => (me ?? []).includes(one.key)) : [];
  const several = (count: number, both: string, more: string) => count === 2 ? both : count > 2 ? more : '';
  switch (screen) {
    case 'choose': return <section className="bring">
      <a className="back link" href={`#${base}/accounts`}>‹ Accounts</a><Steps at={0}/>
      <div className="page-head"><h1>Where are you coming from?</h1><p className="muted">Your hub brings what you watched there into your history here. It only adds, so nothing you’ve watched here changes.</p></div>
      <div className="choices tall">{CHOICES.map(([id, line]) => <button key={id} type="button" onClick={() => {setSource(id); file.current = null; go(id === 'stremio' ? 'signin' : 'file');}}>
        <span className="choice-name"><span className={`mark m-${id}`} aria-hidden="true">{MARKS[id]}</span>{id === 'list' ? 'A list' : NAMES[id]}</span><small>{line}</small></button>)}</div>
    </section>;
    case 'signin': return <section className="bring">
      <button type="button" className="back link" onClick={() => go('choose')}>‹ Where from</button><Steps at={1}/>
      <div className="page-head"><h1>Sign in to Stremio</h1><p className="muted">To read your library. Your password goes only to Stremio, from this browser. Your hub never sees it, and nothing is kept.</p></div>
      <form className="stack" onSubmit={event => {event.preventDefault(); void signIn();}}>
        <div><label htmlFor="bring-email">Email</label><input id="bring-email" type="email" value={email} autoComplete="off" onChange={event => setEmail(event.target.value)}/></div>
        <div><label htmlFor="bring-password">Password</label><input id="bring-password" type="password" value={password} autoComplete="off" className={error ? 'bad' : ''} onChange={event => setPassword(event.target.value)}/></div>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary big" disabled={busy || !email.trim() || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted small">Signed in to Stremio with Google, Apple or Facebook? Set a password on stremio.com first.</p>
      </form>
    </section>;
    case 'profiles': {
      const count = profiles.filter(one => on[one.id]).length;
      return <section className="bring">
        <button type="button" className="back link" onClick={() => {endSessions(); go('signin');}}>‹ Sign in</button><Steps at={1}/>
        <div className="page-head"><h1>Which profiles are you?</h1><p className="muted">This Stremio account has {profiles.length} profiles. Bring only the ones that are you.</p></div>
        <div className="card settings">{profiles.map(profile => <div key={profile.id} className="setting column"><div className="setting-line"><div><h3>{profile.name}</h3><p>{[profile.main && 'Main profile', profile.hasPin && 'Has a PIN'].filter(Boolean).join(' · ')}</p></div>
          <Switch checked={!!on[profile.id]} label={profile.name} onChange={value => setOn(was => ({...was, [profile.id]: value}))}/></div>
          {profile.hasPin && on[profile.id] && <div className="pin-field"><label htmlFor={`pin-${profile.id}`}>{profile.name}’s PIN</label><input id={`pin-${profile.id}`} inputMode="numeric" className={pinWrong === profile.id ? 'bad' : ''} value={pins[profile.id] ?? ''} onChange={event => setPins(was => ({...was, [profile.id]: event.target.value}))}/>
            {pinWrong === profile.id && <p className="error" role="alert">That PIN isn’t right.</p>}</div>}</div>)}</div>
        {count >= 2 && <div className="notice ask"><span>{several(count, 'Bring both into your history? Choose only profiles that are you.', 'Bring more than one into your history? Choose only the ones that are you.')}</span></div>}
        <p className="muted small under">Someone else’s? Leave it out. They can bring theirs from their own page.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="primary big wide-btn" disabled={busy || !count} onClick={() => void readStremio()}>{busy ? 'Reading your library…' : 'Continue'}</button>
      </section>;
    }
    case 'file': {
      const how = HOWTO[source as Exclude<Source, 'stremio'>];
      return <section className="bring">
        <button type="button" className="back link" onClick={() => go('choose')}>‹ Where from</button><Steps at={1}/>
        <div className="page-head"><h1>{how.title}</h1>{source === 'list' && <p className="muted">One row for each film or episode, as a spreadsheet saved as CSV, or as JSON.</p>}</div>
        {source === 'trakt' && <div className="notice offer"><span>Still using Trakt? Connecting it brings everything, and keeps up by itself.</span><a className="link" href={`#${base}/accounts`}>Connect instead</a></div>}
        <ol className="howto">{how.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {source === 'list' && <p className="under"><a className="link small" download="history-example.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(EXAMPLE)}`}>Download an example</a></p>}
        <FileDrop zip={!!how.zip} name={error ? fileName : ''} error={error} busy={busy} onFile={start}/>
        <p className="muted small under">The file goes into your history and isn’t kept.</p>
      </section>;
    }
    case 'reading': return <section className="bring"><Steps at={2}/>
      <div className="stack center waiting"><span className="spinner" aria-hidden="true"/>
        <h2>{source === 'letterboxd' ? 'Matching your films by name and year' : 'Matching your titles'}</h2>
        <p className="muted">{matching || `Reading ${source === 'stremio' ? 'your Stremio library' : `your ${name} file`}.`}</p>
        <p className="muted small">Big files take a few minutes. Keep this page open.</p></div>
    </section>;
    case 'preview': {
      const kinds: [Skip, string, string][] = ([
        ['watched', 'Watched, and where you stopped', `${n(preview!.counts.titles)} films and episodes${preview!.counts.viewings ? `, ${n(preview!.counts.viewings)} ${preview!.counts.viewings === 1 ? 'viewing' : 'viewings'} with their dates` : ''}`],
        ['watchlist', 'Your watchlist', `${n(preview!.counts.watchlist)} ${source === 'stremio' ? 'saved in your library' : preview!.counts.watchlist === 1 ? 'title' : 'titles'}`],
        ['ratings', 'Ratings', `${n(preview!.counts.ratings)} ${preview!.counts.ratings === 1 ? 'title' : 'titles'}`],
        ['dropped', 'Shows you stopped', `${n(preview!.counts.dropped)} ${preview!.counts.dropped === 1 ? 'show' : 'shows'}, left out of Up Next`],
      ] as [Skip, string, string][]).filter(([kind]) => kind === 'watched' ? preview!.counts.titles + preview!.counts.viewings > 0 : preview!.counts[kind] > 0);
      const lastOnly = preview!.unmatched.filter(one => one.why.startsWith('Only the last episode')).length, needPick = preview!.picks.filter(one => !(one.key in picks)).length;
      const meCount = (me ?? []).length, several_ = source !== 'stremio' && preview!.profiles.length > 1;
      const pick = (next: string[]) => {setMe(next); go('reading'); void send(false, {me: next, skip, picks});};
      return <section className="bring">
        <button type="button" className="back link" onClick={() => go(source === 'stremio' ? (profiles.length > 1 ? 'profiles' : 'signin') : 'file')}>‹ {source === 'stremio' ? (profiles.length > 1 ? 'Profiles' : 'Sign in') : 'Your file'}</button><Steps at={2}/>
        <div className="page-head"><h1>Here’s what will come over</h1><p className="muted">{several_ ? `Your ${name} file has ${preview!.profiles.length} people in it. Choose which are you.` : `From ${name}${source === 'stremio' && chosen.length ? `, ${chosen.length === 1 ? 'profile' : 'profiles'} ${chosen.map(one => one.name).join(' and ')}` : ''}. Nothing changes until you press Bring it over.`}</p></div>
        {several_ && <><h3 className="sub">Whose is each?</h3>
          <div className="card settings">{preview!.profiles.map(one => <div key={one.key} className="setting"><div><h3>{one.name || 'Main'}</h3></div>
            <Segments label={`Whose is ${one.name || 'Main'}?`} value={(me ?? []).includes(one.key) ? 'me' : 'out'} options={[{value: 'me', label: 'Me'}, {value: 'out', label: 'Leave out'}]}
              onChange={value => pick(value === 'me' ? [...(me ?? []), one.key] : (me ?? []).filter(key => key !== one.key))}/></div>)}</div>
          {meCount >= 2 && <div className="notice ask"><span>{several(meCount, 'Bring both into your history? Choose only the ones that are you.', 'Bring more than one into your history? Choose only the ones that are you.')}</span></div>}
          <p className="muted small under">Someone else’s? Leave it out. They can bring theirs from their own page.</p>
          {meCount > 0 && <h3 className="sub">From {chosen.map(one => one.name || 'Main').join(' and ')}</h3>}</>}
        {meCount > 0 && kinds.length > 0 && <div className="card settings">{kinds.map(([kind, title, line]) => <div key={kind} className="setting"><div><h3>{title}</h3><p>{line}</p></div>
          <Switch checked={!skip.includes(kind)} label={title} onChange={value => setSkip(was => value ? was.filter(one => one !== kind) : [...was, kind])}/></div>)}</div>}
        {meCount > 0 && kinds.length === 0 && <p className="muted under">Nothing new from {chosen.length === 1 ? 'this one' : 'these'}.</p>}
        {preview!.here > 0 && <p className="muted small under">Already here: {n(preview!.here)}, left as they are.</p>}
        {(preview!.picks.length > 0 || preview!.unmatchedCount > 0) && <ul className="accounts gap">
          {preview!.picks.length > 0 && <li><div><h3>{needPick ? `${n(needPick)} ${needPick === 1 ? 'needs' : 'need'} a pick` : 'Your picks'}</h3><p>{preview!.picks.length === 1 ? 'Its name and year fit more than one film.' : 'Their names and years fit more than one film.'}</p></div><button type="button" className="ghost small" onClick={() => go('picks')}>Choose</button></li>}
          {preview!.unmatchedCount > 0 && <li><div><h3>Couldn’t match {n(preview!.unmatchedCount)}</h3><p>They stay out. The rest comes over.</p></div><button type="button" className="ghost small" onClick={() => go('unmatched')}>See why</button></li>}
        </ul>}
        {lastOnly > 0 && <p className="muted small under">For {n(lastOnly)} {lastOnly === 1 ? 'show' : 'shows'}, Stremio kept only which episode you watched last, so only that one could be placed.</p>}
        <button type="button" className="primary big wide-btn" disabled={busy || !meCount || kinds.every(([kind]) => skip.includes(kind))} onClick={() => void send(true)}>{busy ? 'Starting…' : 'Bring it over'}</button>
        <p className="muted small under center-text">It only adds. For each title the newer of the two wins, so nothing you’ve watched here is lost. Nothing goes to Trakt or MDBList.</p>
      </section>;
    }
    case 'picks': return <section className="bring">
      <button type="button" className="back link" onClick={() => go('preview')}>‹ What will come over</button>
      <div className="page-head"><h1>Which one did you mean?</h1><p className="muted">These names and years fit more than one film. Pick the one you watched. Left unpicked, it stays out.</p></div>
      {preview!.picks.map(one => <div key={one.key} className="pick-group"><h3 className="sub">{one.name}</h3><div className="pick-list">
        {one.options.map(option => <button key={option.tmdb} type="button" className={`pick${picks[one.key] === option.tmdb ? ' on' : ''}`} aria-pressed={picks[one.key] === option.tmdb} onClick={() => setPicks(was => ({...was, [one.key]: option.tmdb}))}>
          {option.poster ? <img className="poster" src={option.poster} alt=""/> : <span className="poster" aria-hidden="true"/>}<span><strong>{option.title}</strong><small>{option.year ?? ''}</small>{option.overview && <small>{option.overview}</small>}</span></button>)}
        <button type="button" className={`pick neither${!(one.key in picks) ? ' on' : ''}`} onClick={() => setPicks(({[one.key]: _, ...rest}) => rest)}><span><strong>Neither</strong><small>Leave it out</small></span></button>
      </div></div>)}
      <button type="button" className="primary big wide-btn" disabled={busy} onClick={() => {go('reading'); void send(false);}}>Done</button>
    </section>;
    case 'unmatched': return <section className="bring">
      <button type="button" className="back link" onClick={() => go(preview && (me ?? []).length ? 'preview' : 'nothing-matched')}>‹ What will come over</button>
      <div className="page-head"><h1>What couldn’t be matched</h1><p className="muted">{n(preview!.unmatchedCount)} in all. These stay out, and everything else comes over.</p></div>
      <ul className="accounts reasons">{preview!.unmatched.map((one, i) => <li key={i}><div><h3>{one.name}</h3><p>{one.why}</p></div></li>)}</ul>
      {preview!.unmatchedCount > preview!.unmatched.length && <p className="muted small under">And {n(preview!.unmatchedCount - preview!.unmatched.length)} more like these.</p>}
      <button type="button" className="wide-btn ghost" onClick={() => go(preview && (me ?? []).length && preview.writes ? 'preview' : 'choose')}>Back</button>
    </section>;
    case 'bringing': case 'running': case 'stopped': {
      const share = job?.total ? Math.min(100, 100 * job.done / job.total) : 0, from = NAMES[job?.from ?? source];
      return <section className="bring"><Steps at={3}/>
        <div className="page-head"><h1>{screen === 'running' ? 'One’s already on its way' : screen === 'stopped' ? 'It stopped partway' : 'Bringing it over'}</h1>{screen === 'running' && <p className="muted">You’re already bringing history over. This waits until it’s done.</p>}</div>
        <div className="card pad"><div className="level-head"><strong>From {from}</strong>{!!job?.total && <span className="muted">{n(job.done)} of {n(job.total)}</span>}</div><span className={`bar${screen === 'stopped' ? ' warn' : ''}`}><i style={{width: `${share}%`}}/></span></div>
        {screen === 'stopped' ? <><p className="under">Bringing it over stopped at {n(job?.done ?? 0)} of {n(job?.total ?? 0)}. What came over stays, and carrying on won’t double anything.</p>
          <div className="stack actions">{file.current ? <button type="button" className="primary big" disabled={busy} onClick={() => void send(true)}>Carry on</button> : <a className="button primary big" href={flow(base)} onClick={() => go('choose')}>Choose the file again</a>}<button type="button" className="ghost" onClick={back}>Later</button></div></>
          : screen === 'running' ? <div className="stack actions"><button type="button" className="ghost" onClick={back}>Back to Accounts</button></div>
          : <p className="muted small under">You can close this page. It carries on, and your Accounts tab says when it’s done.</p>}
      </section>;
    }
    case 'done': {
      const counts = brought ?? {titles: 0, viewings: 0, watchlist: 0, ratings: 0, dropped: 0};
      const lines: [string, string][] = ([[counts.titles, `${n(counts.titles)} films and episodes`, 'Watched, or with where you stopped'], [counts.watchlist, `${n(counts.watchlist)} on your watchlist`, source === 'stremio' ? 'From your Stremio library' : 'Saved to watch'],
        [counts.ratings, `${n(counts.ratings)} ${counts.ratings === 1 ? 'rating' : 'ratings'}`, 'As you rated them'], [counts.dropped, `${n(counts.dropped)} ${counts.dropped === 1 ? 'show' : 'shows'} you stopped`, 'Left out of Up Next']] as [number, string, string][]).filter(([count]) => count > 0).map(([, title, line]) => [title, line]);
      return <section className="bring">
        <div className="stack center done-head"><span className="big-check" aria-hidden="true">✓</span><h1>{mine ? 'Your history is here' : `${person.name}’s history is here`}</h1><p className="muted">From {name}, just now.</p></div>
        {lines.length > 0 && <div className="card settings">{lines.map(([title, line]) => <div key={title} className="setting"><div><h3>{title}</h3><p>{line}</p></div></div>)}</div>}
        <h3 className="sub">Where to see it</h3>
        <ul className="accounts lines">{['Continue Watching and Up Next, in your apps now', 'Your Home on this page, within a few minutes', 'Suggestions leave these out from now on'].map(line => <li key={line}><p className="status-line"><span className="dot" aria-hidden="true"/><span>{line}</span></p></li>)}</ul>
        <p className="muted small under">Brought something by mistake? Mark it unwatched in any app.</p>
        <div className="stack actions"><a className="button primary big" href={`#${base}/home`}>Open your Home</a><button type="button" className="ghost" onClick={back}>Done</button></div>
      </section>;
    }
    case 'unreachable': return <Ended warn title="Not just now" line="Your hub can’t reach your history right now. Nothing was changed. Try again in a few minutes.">
      <button type="button" className="primary big" disabled={busy || !file.current} onClick={() => {go('reading'); void send(false);}}>Try again</button><button type="button" className="ghost" onClick={back}>Back to Accounts</button></Ended>;
    case 'nothing-new': return <Ended title="Nothing new to bring" line="All of this is already in your history." small={`Already here: ${n(preview?.here ?? 0)}`}><button type="button" className="primary big" onClick={back}>Done</button></Ended>;
    case 'nothing-matched': return <Ended warn title="Nothing could be matched" line="None of these titles could be matched, so nothing was brought.">
      <button type="button" className="primary big" onClick={() => go('unmatched')}>See why</button><button type="button" className="ghost" onClick={() => go('choose')}>Choose another</button></Ended>;
    case 'empty': return <Ended title="Nothing to bring" line={source === 'stremio' ? 'There’s nothing in this Stremio library to bring.' : 'There’s nothing in this file to bring.'}><button type="button" className="primary big" onClick={() => go(source === 'stremio' ? (profiles.length > 1 ? 'profiles' : 'signin') : 'file')}>Back</button></Ended>;
  }
  return null;
}
function Ended({title, line, small, warn, children}: {title: string; line: string; small?: string; warn?: boolean; children: ReactNode}) {
  return <section className="bring"><div className="stack center fail-head"><span className={`big-check${warn ? ' warn' : ''}`} aria-hidden="true">{warn ? '!' : '✓'}</span><h1>{title}</h1><p className="muted">{line}</p>{small && <p className="muted small">{small}</p>}</div>
    <div className="stack actions">{children}</div></section>;
}
/* Where a file is dropped or chosen. Read by nobody here: it goes as it is. */
function FileDrop({zip, name, error, busy, onFile}: {zip: boolean; name: string; error: string; busy: boolean; onFile: (file: File) => void}) {
  const input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  return <div className={`drop${error ? ' has-error' : ''}${over ? ' over' : ''}`} onDragOver={event => {event.preventDefault(); setOver(true);}} onDragLeave={() => setOver(false)}
    onDrop={event => {event.preventDefault(); setOver(false); const picked = event.dataTransfer.files[0]; if (picked) onFile(picked);}}>
    {name ? <p><strong>{name}</strong></p> : <p>{zip ? 'Drop the zip here' : 'Drop the file here'}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <input ref={input} type="file" hidden accept={zip ? '.zip,application/zip' : '.json,.csv,.zip,application/json,text/csv'} onChange={event => {const picked = event.target.files?.[0]; event.target.value = ''; if (picked) onFile(picked);}}/>
    <button type="button" className="ghost" disabled={busy} onClick={() => input.current?.click()}>{error ? 'Choose another' : 'Choose file'}</button>
  </div>;
}
