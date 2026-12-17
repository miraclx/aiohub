/* A year in review on a person's page (worker/year.ts; learned:D-YR-1): "Your 2026" on their own Activity, "Their 2026" on their manager's view
   of it, from 26 Dec to 31 Jan. Read when the tab opens (worker/api.ts, people/<id>/year): their own, or the manager's for anyone in the hub,
   never another member's. What it says is src/data.ts's (yearLines): plain lines, one fact each, and the ten titles that made the year. */
import {useEffect, useState} from 'react';
import {yearLines} from './data';
import type {YearFacts, YearTitle} from './data';
import type {Live} from './live';

interface Read {year: YearFacts | null; names: Record<string, string>; shown: boolean}
/* Why a title is among the ten, after how much of it there was. */
const whyOf = (title: YearTitle, mine: boolean) => [
  title.type === 'series' && title.n ? `${title.n} ${title.n === 1 ? 'episode' : 'episodes'}` : title.type === 'movie' && title.n > 1 ? `seen ${title.n} times` : '',
  title.why === 'binged' ? 'binged' : title.why === 'returned' ? `${mine ? 'you' : 'they'} kept coming back` : title.why === 'finished' ? 'seen to the end' : 'watched most',
].filter(Boolean).join(' · ');
export function YearCard({live, person, mine}: {live: Live; person: string; mine: boolean}) {
  const [got, setGot] = useState<{who: string; read: Read} | null>(null);
  useEffect(() => {
    let on = true;
    void live.call<Read>('GET', `/api/people/${encodeURIComponent(person)}/year`).then(read => {if (on) setGot({who: person, read});}, () => {});
    return () => {on = false;};
  }, [person]);
  const read = got?.who === person ? got.read : null;
  if (!read?.year || !read.shown) return null;
  const facts = read.year, {lead, lines} = yearLines(facts, mine, id => read.names[id]);
  return <section className="year">
    <div className="section-head"><div><h2>{mine ? 'Your' : 'Their'} {facts.year}</h2><p className="muted">{lead}</p></div></div>
    <div className="card year-card">
      {lines.length ? <ul className="year-lines">{lines.map(line => <li key={line}>{line}</li>)}</ul> : <p className="muted">Nothing watched to show yet.</p>}
      {facts.top.length > 0 && <>
        <h3 className="sub">The titles that made {mine ? 'your' : 'their'} year</h3>
        <ol className="year-top">{facts.top.map(title => <li key={title.id}><strong>{title.name}</strong><small>{whyOf(title, mine)}</small></li>)}</ol>
      </>}
    </div>
  </section>;
}
