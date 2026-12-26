/* Watching together, on a person's own page (worker/together.ts; learned:D-WT-1). Under You: their switch, "Let anyone in the hub find me"
   (FindMe: owner, 26 Dec, learned:D-PE-16, in place of "Let people invite me to watch together"), then the card: pick from those they can
   pick (their circles' people, and anyone who lets the whole hub find them), Start; then who is in it, and End (whoever started it) or
   Leave. A slim bar at the top of every page of theirs while they are in one, and each invite they have not answered, with Join and Not
   now. And each Watched with ask waiting on them (WithAsks, learned:D-WT-2), in their Needs a look, with Yes, I did and No, I didn't. */
import {useState} from 'react';
import {PeoplePick} from './activity';
import type {Hub} from './data';
import type {Live} from './live';
import {Setting, Switch} from './ui';
import {daysAgo} from './activity';
import type {Toast} from './ui';

type Together = NonNullable<Hub['together']>;
const listed = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
// A name as their page has it: those they can pick, and those in their session or who asked them (named there, found or not since).
const nameIn = (together: Together, id: string) => together.people.find(person => person.id === id)?.name ?? together.now?.people.find(person => person.id === id)?.name ?? together.invites.find(invite => invite.starter === id)?.name ?? 'Someone';
interface Props {hub: Hub; live: Live; toast: Toast; me: string}
/* Asks, then reloads the page's state; says what went wrong if it did. */
const act = (live: Live, toast: Toast, path: string, body: unknown, said?: string) => live.call('POST', path, body).then(() => {if (said) toast(said); return live.reload();}, (error: Error) => toast(error.message, true));

/* Who else is in it, in words: joined, then still asked. */
function company(together: Together, me: string) {
  const now = together.now!, joined = now.people.filter(person => person.joined && person.id !== me).map(person => nameIn(together, person.id)), waiting = now.people.filter(person => !person.joined && person.id !== me).map(person => nameIn(together, person.id));
  return {joined, waiting};
}
/* The bar at the top of every page: "Watching with Priya · Leave" (whoever started it: End), and each invite with Join and Not now. */
export function TogetherBar({hub, live, toast, me}: Props) {
  const together = hub.together, [busy, setBusy] = useState(false);
  if (!together || (!together.now && !together.invites.length)) return null;
  const run = (path: string, said?: string) => {setBusy(true); void act(live, toast, path, {}, said).finally(() => setBusy(false));};
  const now = together.now, mine = now?.starter === me, who = now ? company(together, me) : null;
  return <div className="together-bars">
    {now && who && <div className="together-bar" role="status">
      <span>{who.joined.length ? `Watching with ${listed(who.joined)}` : who.waiting.length ? `Waiting for ${listed(who.waiting)} to join` : 'Watching together'}</span>
      <button type="button" className="link" disabled={busy} onClick={() => run(`/api/together/${now.id}/${mine ? 'end' : 'leave'}`, mine ? 'Watch session ended' : 'You left the watch session')}>{mine ? 'End' : 'Leave'}</button>
    </div>}
    {together.invites.map(invite => {
      const name = nameIn(together, invite.starter), other = now ? (now.starter === me ? 'You’ll end yours.' : `You’ll leave ${nameIn(together, now.starter)}’s.`) : '';
      return <div key={invite.id} className="together-bar invite" role="status">
        <span>{now ? `Join ${name} instead? ${other}` : `${name} wants to watch together.`}</span>
        <span className="together-actions"><button type="button" className="primary small" disabled={busy} onClick={() => run(`/api/together/${invite.id}/join`, 'Joined')}>Join</button>
          <button type="button" className="ghost small" disabled={busy} onClick={() => run(`/api/together/${invite.id}/no`)}>Not now</button></span>
      </div>;
    })}
  </div>;
}
/* "Let anyone in the hub find me" (learned:D-PE-16): theirs alone, one switch for watching together and Watched with alike. Off, only the
   people in their circles can pick them; on, anyone here can. */
export function FindMe({hub, live, toast}: Props) {
  const together = hub.together, [busy, setBusy] = useState(false);
  if (!together) return null;
  const turn = (on: boolean) => {setBusy(true); void live.call('PUT', '/api/together/findable', {on}).then(() => {toast(on ? 'Anyone here can find you' : 'Only your circles can find you'); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  return <div className="card settings find-me"><Setting title="Let anyone in the hub find me" hint={together.findable ? 'Anyone here can pick you to watch together, or say you watched something with them. You say yes or no each time.' : 'Only people in your circles can pick you to watch together, or say you watched something with them. Others here don’t see your name.'}>
    <Switch label="Let anyone in the hub find me" checked={together.findable} disabled={busy} onChange={turn}/></Setting></div>;
}
/* The card at the top of You. */
export function TogetherCard({hub, live, toast, me}: Props) {
  const together = hub.together, [picked, setPicked] = useState<string[] | null>(null), [busy, setBusy] = useState(false);
  if (!together) return null;
  const now = together.now;
  if (now) {
    const who = company(together, me), mine = now.starter === me;
    return <div className="card together-card">
      <h3>Watching together</h3>
      <p className="muted">{who.joined.length ? `With ${listed(who.joined)}.` : 'Nobody has joined yet.'}{who.waiting.length ? ` Waiting for ${listed(who.waiting)}.` : ''} What plays is marked watched for everyone in it.</p>
      <button type="button" className="ghost small" disabled={busy} onClick={() => {setBusy(true); void act(live, toast, `/api/together/${now.id}/${mine ? 'end' : 'leave'}`, {}, mine ? 'Watch session ended' : 'You left the watch session').finally(() => setBusy(false));}}>{mine ? 'End' : 'Leave'}</button>
    </div>;
  }
  // Whom they asked last time, picked to start with (those they can still pick).
  const chosen = (picked ?? together.last).filter(id => together.people.some(person => person.id === id));
  return <div className="card together-card">
    <h3>Watch together</h3>
    {together.people.length ? <>
      <p className="muted">Pick who you’re watching with. Once they join, what you play is marked watched for them too.</p>
      <PeoplePick people={together.people} picked={chosen} onChange={setPicked} label="Watch with" none="Pick people" where/>
      <button type="button" className="primary together-start" disabled={busy || !chosen.length} onClick={() => {setBusy(true); void act(live, toast, '/api/together', {people: chosen}, 'Asked').finally(() => setBusy(false));}}>Start</button>
    </> : <p className="muted">Nobody to pick yet. People in your circles show here, and so does anyone who lets the whole hub find them.</p>}
  </div>;
}
/* When an entry was, as a day is said on the site (src/activity.tsx, dayOf), in this device's zone: "today", "yesterday", "on Monday"
   within the week, "on Mon, 23 Nov" before. */
export function daySaid(at: number, now = Date.now() / 1000) {
  const date = new Date(at * 1000), days = daysAgo(date, now);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `on ${date.toLocaleDateString(undefined, days > 6 ? {weekday: 'short', day: 'numeric', month: 'short'} : {weekday: 'long'})}`;
}
/* Each Watched with ask waiting on them (learned:D-WT-2), as its notification says it: "Ada says you watched Dune: Part Two with them
   yesterday.", with Yes, I did and No, I didn't. Lines of their Needs a look (src/pages.tsx, OwnNeeds). Yes puts it in their history;
   No is final for that entry. */
export function WithAsks({hub, live, toast}: Omit<Props, 'me'>) {
  const asks = hub.together?.asks ?? [], [busy, setBusy] = useState(false);
  const answer = (id: string, yes: boolean, title: string) => {setBusy(true); void act(live, toast, `/api/together/with/${encodeURIComponent(id)}/${yes ? 'yes' : 'no'}`, {}, yes ? `${title} is in your history` : undefined).finally(() => setBusy(false));};
  return <>{asks.map(ask => <li key={ask.id} className="with-action with-ask"><span role="status">{ask.name ?? 'Someone'} says you watched {ask.title} with them {daySaid(ask.at)}.</span>
    <span className="together-actions"><button type="button" className="primary small" disabled={busy} onClick={() => answer(ask.id, true, ask.title)}>Yes, I did</button>
      <button type="button" className="ghost small" disabled={busy} onClick={() => answer(ask.id, false, ask.title)}>No, I didn’t</button></span></li>)}</>;
}
