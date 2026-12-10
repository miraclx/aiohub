/* Watching together, on a person's own page (worker/together.ts; learned:D-WT-1). The card at the top of You: their switch, "Let people
   invite me to watch together" (off until they turn it on, owner 10 Dec); on, pick from those who turned it on too, Start; then who is in
   it, and End (whoever started it) or Leave. A slim bar at the top of every page of theirs while they are in one, and each invite they have
   not answered, with Join and Not now. */
import {useState} from 'react';
import {PeoplePick} from './activity';
import type {Hub} from './data';
import type {Live} from './live';
import {Setting, Switch} from './ui';
import type {Toast} from './ui';

type Together = NonNullable<Hub['together']>;
const listed = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
// A name as their page has it: those who turned it on, and those in their session or who asked them (named there, on or off since).
const nameIn = (together: Together, id: string) => together.people.find(person => person.id === id)?.name ?? together.now?.people.find(person => person.id === id)?.name ?? together.invites.find(invite => invite.starter === id)?.name ?? 'Someone';
interface Props {hub: Hub; live: Live; toast: Toast; me: string}
/* Asks, then reloads the page's state; says what went wrong if it did. */
const act = (live: Live, toast: Toast, path: string, body: unknown, said?: string) => live.call('POST', path, body).then(() => {if (said) toast(said); return live.reload();}, (error: Error) => toast(error.message, true));

/* Who else is in it, in words: joined, then still asked. */
function company(together: Together, me: string) {
  const now = together.now!, joined = now.people.filter(person => person.joined && person.id !== me).map(person => nameIn(together, person.id)), waiting = now.people.filter(person => !person.joined && person.id !== me).map(person => nameIn(together, person.id));
  return {joined, waiting};
}
/* The bar at the top of every page: "Watching with Eniola · Leave" (whoever started it: End), and each invite with Join and Not now. */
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
/* The card at the top of You. */
export function TogetherCard({hub, live, toast, me}: Props) {
  const together = hub.together, [picked, setPicked] = useState<string[] | null>(null), [busy, setBusy] = useState(false);
  if (!together) return null;
  const now = together.now;
  const turn = (on: boolean) => {setBusy(true); void live.call('PUT', '/api/together/open', {on}).then(() => {toast(on ? 'Watch together is on' : 'Watch together is off'); return live.reload();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  const open = <Setting title="Let people invite me to watch together" hint={together.open ? 'Others here see your name in their list and can invite you.' : 'Nobody can invite you, and others here don’t see your name.'}>
    <Switch label="Let people invite me to watch together" checked={together.open} disabled={busy} onChange={turn}/></Setting>;
  if (now) {
    const who = company(together, me), mine = now.starter === me;
    return <div className="card together-card">
      <h3>Watching together</h3>
      <p className="muted">{who.joined.length ? `With ${listed(who.joined)}.` : 'Nobody has joined yet.'}{who.waiting.length ? ` Waiting for ${listed(who.waiting)}.` : ''} What plays counts for everyone in it.</p>
      <button type="button" className="ghost small" disabled={busy} onClick={() => {setBusy(true); void act(live, toast, `/api/together/${now.id}/${mine ? 'end' : 'leave'}`, {}, mine ? 'Watch session ended' : 'You left the watch session').finally(() => setBusy(false));}}>{mine ? 'End' : 'Leave'}</button>
      {open}
    </div>;
  }
  // Whom they asked last time, picked to start with (those still on).
  const chosen = (picked ?? together.last).filter(id => together.people.some(person => person.id === id));
  return <div className="card together-card">
    <h3>Watch together</h3>
    {open}
    {together.open && (together.people.length ? <>
      <p className="muted">Pick who you’re watching with. Once they join, what you play counts for them too: their history, their apps and their Trakt.</p>
      <PeoplePick people={together.people} picked={chosen} onChange={setPicked} label="Watch with" none="Pick people"/>
      <button type="button" className="primary together-start" disabled={busy || !chosen.length} onClick={() => {setBusy(true); void act(live, toast, '/api/together', {people: chosen}, 'Asked').finally(() => setBusy(false));}}>Start</button>
    </> : <p className="muted">Nobody here has turned on watch together yet.</p>)}
  </div>;
}
