/* The right file first. A player app offered several versions of a film or an episode starts the first one by itself, so the hub
   moves any version that is probably not the title asked for below every other version, in the lists it passes on (front.ts).
   Nothing is removed and the order within each group stays as AIOStreams sorted it. Files already in the debrid library are
   judged like any other: AIOStreams sorts them first and matches them by name and episode number only, which is how a same-name
   show's file or another numbering's file used to be offered first (the 2026-11-29 study of recorded lists: Dark Matter 2024 and
   2015, Phineas and Ferb, One Piece, Shōgun, Frieren, The Diplomat).
   A version is suspect when any of these holds:
   - length: its measured length is more than 15% and more than 6 minutes off the title's running time. A version with no
     measured length is not judged on this, nor a film whose name says it is another cut (extended, director's cut, uncut,
     unrated, special or ultimate edition, theatrical, IMAX), which runs longer or shorter by design.
   - year: a year in its file or folder name (the title's own name taken out first) lies more than a year outside the years the
     show aired, or more than a year from the film's.
   - title: its name carries the title of another episode of the same show, and not this episode's.
   - episodes: its file name holds two to four episodes in one (S01E07-08, S01E01E02, S01E01-E02, E01 + E02).
   - sample: its file name, or a folder in its link, has "sample" as a word of its own (.sample.mkv, -sample, Sample/), whatever
     its length (most samples state none).
   Everything here is worked out from what the person's own server says (the title's running time, years and episode titles,
   one look-up kept per title) and what each version already carries (its link's file name and its measured length). */

/* What is known of the title asked for. `runtime` in minutes (0: not known); `years` the first and last year it aired (a film: its
   year twice); `name` the show's or film's name, `own` this episode's title, `others` the show's other episode titles, all plain. */
export interface Facts {runtime: number; years: [number, number] | null; name: string; own: string; others: string[]; film?: boolean}
export interface Source {Id?: string; Name?: string; Path?: string; RunTimeTicks?: number; [field: string]: unknown}
export interface Listed {Id?: string; Type?: string; Name?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; PremiereDate?: string; ProductionYear?: number}

/* Words only: no accents, no punctuation, lower case, one space between words and one at each end, so a whole word or phrase is
   found with includes(' word '). "It's" and "It_s" both read "its". */
export const plain = (text: string) => ` ${text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/_s\b/g, 's').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const titled = (name = '') => plain(name.replace(/\(.*?\)/g, ' '));
const minutes = (ticks: unknown) => Number(ticks) > 0 ? Number(ticks) / 6e8 : 0;
const yearOf = (item: Listed) => Number(item.PremiereDate?.slice(0, 4)) || Number(item.ProductionYear) || 0;
// Ids are compared without case or dashes: some apps send them without dashes.
export const sameId = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && !!a && a.toLowerCase().replace(/-/g, '') === b.toLowerCase().replace(/-/g, '');

/* An episode's facts from its show's episode list as the server numbers it (GET /Shows/{show}/Episodes): this episode's running
   time and title, the other titles, and the years seasons 1 and up aired. null when the episode is not in the list. */
export function episodeFacts(items: Listed[], item: string, show = ''): Facts | null {
  const own = items.find(episode => sameId(episode.Id, item));
  if (!own) return null;
  const aired = items.filter(episode => (episode.ParentIndexNumber ?? 0) >= 1).map(yearOf).filter(year => year > 1900);
  const mine = titled(own.Name), name = plain(own.SeriesName || show);
  // Titles of six letters or more, none that is part of the show's own name, and none the same as this one.
  const others = [...new Set(items.filter(episode => episode !== own).map(episode => titled(episode.Name)))].filter(other => other.trim().length >= 6 && other !== mine && !name.includes(other));
  return {runtime: minutes(own.RunTimeTicks), years: aired.length ? [Math.min(...aired), Math.max(...aired)] : null, name, own: mine, others};
}
/* A title's facts from its own details: a film's running time, year and name. An episode seen alone has no show years or other
   titles here (they need its show's list), so only its length and title are judged. */
export function itemFacts(item: Listed): Facts | null {
  if (item.Type === 'Movie') {const year = yearOf(item); return {runtime: minutes(item.RunTimeTicks), years: year > 1900 ? [year, year] : null, name: plain(item.Name ?? ''), own: '', others: [], film: true};}
  if (item.Type === 'Episode') return {runtime: minutes(item.RunTimeTicks), years: null, name: plain(item.SeriesName ?? ''), own: titled(item.Name), others: []};
  return null;
}

/* The names a version's link carries: the file (the one that ends like a video file) and anything else (a folder or a torrent's
   name). Read from the link's last part and its name, filename, file and torrent_name values. Never kept or logged. */
const VIDEO = /\.(mkv|mp4|avi|m4v|ts|webm|mov|wmv|mpg|mpeg|m2ts|flv)$/i;
export function namesOf(path: unknown): {file: string; folder: string; route: string} {
  if (typeof path !== 'string' || !path) return {file: '', folder: '', route: ''};
  let found: string[] = [], route = '';
  try {
    const at = new URL(path), parts = at.pathname.split('/').map(part => {try {return decodeURIComponent(part);} catch {return part;}}), last = parts.pop() ?? '';
    found = [last, ...[...at.searchParams].filter(([key]) => /^(name|filename|file|torrent_?name)$/i.test(key)).map(([, value]) => value)].filter(Boolean);
    route = parts.join('/');
  } catch {return {file: '', folder: '', route: ''};}
  const file = found.find(name => VIDEO.test(name)) ?? '';
  return {file, folder: found.filter(name => name !== file && !/^[\w-]{0,8}$/.test(name)).join(' '), route};
}

/* How many episodes a file name holds, when it names a few in one: S01E07-08, S01E01E02, S01E01-E02, S01E01 + E02, E01 + E02.
   Not a quality (S01E07-1080p), and not a range so wide it is a season's worth. 1 otherwise. */
const RANGE = /(?:^|[^a-z0-9])s\d{1,3}[ ._-]?e(\d{1,4})((?:[ ._]?[-+&][ ._]?e?\d{1,4}(?![\dpi])|[ ._-]?e\d{1,4}(?![\dpi]))+)/i, PLUS = /(?:^|[^a-z0-9])e(\d{1,4})[ ._]*\+[ ._]*e(\d{1,4})(?![\dpi])/i;
export function episodesIn(file: string): number {
  const range = RANGE.exec(file), plus = range ? null : PLUS.exec(file);
  const numbers = range ? [range[1], ...(range[2].match(/\d{1,4}/g) ?? [])].map(Number) : plus ? [plus[1], plus[2]].map(Number) : [];
  if (numbers.length < 2 || numbers.some((n, at) => at > 0 && n <= numbers[at - 1])) return 1;
  const span = numbers.at(-1)! - numbers[0];
  return span >= 1 && span <= 3 ? span + 1 : 1;
}

/* The first year a name carries, as a word of its own (so 1920x1080 and 2160p are not years), with the title's name and this
   episode's taken out first (a film called 1917, an episode called 2012). 0 for none. */
function yearIn(text: string, facts: Facts) {
  // (The year is read here, in a request: a Worker's clock stands at 1970 outside one.)
  let rest = text; const latest = new Date().getUTCFullYear() + 1;
  for (const part of [facts.name, facts.own]) if (part.trim()) rest = rest.replace(part, ' ');
  for (const found of rest.matchAll(/ ((?:19|20)\d\d)(?= )/g)) {const year = Number(found[1]); if (year >= 1900 && year <= latest) return year;}
  return 0;
}
// A film's other cuts, as their names say (in words only, see plain).
const CUTS = / (extended|directors cut|director cut|uncut|unrated|special edition|ultimate edition|theatrical|imax) /;
/* Why a version is probably not the title asked for, or '' when nothing says so. */
export function suspect(source: Source, facts: Facts): '' | 'length' | 'year' | 'title' | 'episodes' | 'sample' {
  const {file, folder, route} = namesOf(source.Path), inFile = plain(file), inFolder = plain(folder);
  if (`${inFile}${inFolder}${plain(route)}`.split(facts.name.trim() ? facts.name : '\u0000').join(' ').includes(' sample ')) return 'sample';
  const length = minutes(source.RunTimeTicks), runtime = facts.runtime, cut = facts.film && CUTS.test(`${inFile}${inFolder}`);
  if (length && runtime && !cut && Math.abs(length - runtime) > Math.max(6, runtime * 0.15)) return 'length';
  if (facts.years) {
    const year = yearIn(inFile, facts) || yearIn(inFolder, facts), [first, last] = facts.years;
    if (year && (year < first - 1 || year > last + 1)) return 'year';
  }
  if (facts.others.length) {
    let text = `${inFile}${inFolder}`;
    if (facts.name.trim()) text = text.split(facts.name).join(' ');
    if ((!facts.own.trim() || !text.includes(facts.own)) && facts.others.some(other => text.includes(other))) return 'title';
  }
  if (file && episodesIn(file) > 1) return 'episodes';
  return '';
}

/* Two Ids exchanged in what apps see: `held` is the server's id of the version that carries the title's own id, `other` the
   server's id of the version moved first in its place. The same exchange turns an app's id back into the server's. */
export interface Pair {held: string; other: string}
export const exchanged = (pair: Pair | null, id: string) => !pair ? id : sameId(id, pair.held) ? pair.other : id === pair.other ? pair.held : id;
/* The versions with the suspect ones moved below the rest, each group in the order it came. Some apps play the version whose Id
   is the title's own (jellyfin-web), and the server gives that Id to the version it lists first: when another version now comes
   first, the two exchange Ids, so those apps play the one now first. `pair` says which two, null when none did. */
export function arranged(sources: Source[], facts: Facts, item: string): {sources: Source[]; pair: Pair | null; moved: number} {
  const marks = sources.map(source => !!suspect(source, facts)), moved = marks.filter(Boolean).length;
  if (!moved || moved === sources.length) return {sources, pair: null, moved: 0};
  const order = [...sources.filter((_, at) => !marks[at]), ...sources.filter((_, at) => marks[at])];
  const holder = sources.find(source => sameId(source.Id, item));
  if (!holder || holder === order[0] || typeof order[0].Id !== 'string') return {sources: order, pair: null, moved};
  const pair = {held: holder.Id as string, other: order[0].Id};
  return {sources: order.map(source => source === holder ? {...source, Id: pair.other} : source === order[0] ? {...source, Id: pair.held} : source), pair, moved};
}
