/* The right file first. A player app offered several versions of a film or an episode starts the first one by itself, so the hub
   moves any version that is probably not the title asked for below every other version, in the lists it passes on (front.ts).
   Nothing is removed and the order within each group stays as AIOStreams sorted it. Files already in the debrid library are
   judged like any other: AIOStreams sorts them first and matches them by name and episode number only, which is how a same-name
   show's file or another numbering's file used to be offered first (the 2026-11-29 study of recorded lists: Dark Matter 2024 and
   2015, Phineas and Ferb, One Piece, Shōgun, Frieren, The Diplomat).
   A version is suspect when any of these holds:
   - length: its measured length is more than 15% and more than 6 minutes off the title's running time. "Measured": its length
     is not the title's own (a version the server could not measure is given the title's). Not judged on this: a film whose
     name says it is another cut (extended, director's cut, uncut, unrated, special or ultimate edition, theatrical, IMAX, final
     cut, redux, roadshow, remastered, recut, assembly, DC...), an episode named extended or uncut, a measured length under a
     minute on a file over 100 MB (a length the server misread), and an episode none of whose measured versions fits the stated
     time while two or more under the show's own name agree with each other (the stated time is wrong: Columbo, Fauda, Star
     Trek), unless TMDB has another work of the same name.
   - year: a year in its file or folder name (the title's own name taken out first) lies more than a year outside the years the
     show aired, or more than a year from the film's.
   - title: its name carries the title of another episode of the same season, and not this episode's. Not when this episode's own
     number follows it straight away: that is the show's or the season's name, as anime releases name a season before the
     number ("Hajime no Ippo New Challenger - 15", where New Challenger is also the title of the season's last episode).
   - episodes: its file name holds two to four episodes in one (S01E07-08, S01E01E02, S01E01-E02, E01 + E02).
   - sample: its file name, or a folder in its link, has "sample" as a word of its own (.sample.mkv, -sample, Sample/), whatever
     its length (most samples state none).
   - kin: its file name carries a longer name that holds the title's own, of another work TMDB finds under the title's name (3
     votes or more), then perhaps a year or a country, then a season or episode tag ("Home Before Dark S01E04" for Dark), and
     not this episode's own title.
   - group: an episode's versions AIOStreams read the same name from, a name that is not the show's (nor its original name on
     TMDB, so only when TMDB answered) and does not hold it, all go down together when every measured one of them is too long or
     too short (as above): the other show's whole lot.
   - shorter: a film's version AIOStreams read another film's whole name from, a name held in the film's own and not its own (its
     series' first film in a later film's longer name), of a work TMDB lists with 3 votes or more (its search, or the film's
     series: kinOf), when its file name does not carry the film's whole name and one more thing says so: its measured length is
     more than 5% and more than 6 minutes off (and its name says no other cut), or a year it carries (file, folder or label) is
     that work's or more than a year from the film's.
   - not out: a film not yet out at home (TMDB lists no digital, disc or TV release on or before today, in any country) whose
     file, folder or label says it was made from one (BluRay, BD, BDRip, BRRip, Remux, WEB, WEB-DL, WEBRip, DLRip, HDRip, DVD,
     DVDRip), and not that it was filmed in a cinema or is a screener (CAM, HDCAM, TS, HDTS, telesync, TC, telecine, SCR,
     screener): a fake. Only when TMDB answered for the film's release dates (kinOf asks for a film out in the last half year).
   A version that is only suspect for a length not judged (above) is not suspect at all. When every version is suspect, none moves.
   Kin, group and the length exceptions are the 4 Dec 2026 study's (recorded lists of 114 titles, then 65 fresh ones chosen in
   advance: no right file moved down that was not before, and none of the fresh titles newly opened on a wrong one), ported
   as its code ran, but for TMDB's first page alone (one call; the second page found one more wrong file, Home Before Dark).
   Shorter and not out are of 17 Dec 2026 (a film in cinemas opened on its series' first film, offered as a BluRay): on those
   recorded lists they move nothing, and nothing more even were TMDB to list every name a parser cut from a film's own
   (learned:L-VR-01).
   Everything here is worked out from what the person's own server says (the title's running time, years and episode titles,
   one look-up kept per title), what TMDB says of the title kept by hub and title (front.ts, kinOf: one search of its own name;
   for a film out in the last half year, its release dates and its series too), and what each version already carries (its
   link's file name, its measured length, and the name AIOStreams read from it, in its label).
   The first version is also one the person can follow (languageFirst, below), and for one whose Audio is the original language, one
   that has it (originalFirst, below). */

/* What is known of the title asked for. `runtime` in minutes (0: not known); `years` the first and last year it aired (a film: its
   year twice); `name` the show's or film's name, `own` this episode's title, `others` its season's other episode titles, all plain.
   `number` this episode's number in its season, `episode` its title in words (brackets kept), `title` the name as it came.
   `original`: the title's original language as their server names it (AIOMetadata's OriginalLanguage, from TMDB), for the audio a version
   starts with (front.ts, startingAudio); '' when it says none. */
export interface Facts {runtime: number; years: [number, number] | null; name: string; own: string; others: string[]; film?: boolean; number?: number; episode?: string; title?: string; original?: string}
/* What TMDB has under the title's own name (front.ts, kinOf): `title` the show's or film's own name on the person's server (its
   item, not an episode's SeriesName, which can carry a year or a country), `names` its own names on TMDB (name and original),
   `others` the other works its first page lists with 3 votes or more (null: TMDB did not answer). `language`: its original language on
   TMDB (two letters), where their server's item said none (front.ts, originalFor). Asked only for a film out in the last half year
   (front.ts, RECENT): `parts` the other films of its series on TMDB (its collection), `home` the first day TMDB lists it out at home
   (a digital, disc or TV release, in any country), '' when it lists none yet; neither when not asked or TMDB did not answer. A
   work's `year`: the year it came out, when TMDB said. */
export interface Work {name: string; original?: string; votes: number; year?: number}
export interface Kin {title: string; names: string[]; others: Work[] | null; language?: string; parts?: Work[]; home?: string}
export interface Source {Id?: string; Name?: string; Path?: string; RunTimeTicks?: number; [field: string]: unknown}
export interface Listed {Id?: string; Type?: string; Name?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; PremiereDate?: string; ProductionYear?: number; OriginalLanguage?: string | null}

/* Words only: no accents, no punctuation, lower case, one space between words and one at each end, so a whole word or phrase is
   found with includes(' word '). "It's" and "It_s" both read "its". */
export const plain = (text: string) => ` ${text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/_s\b/g, 's').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const titled = (name = '') => plain(name.replace(/\(.*?\)/g, ' '));
const minutes = (ticks: unknown) => Number(ticks) > 0 ? Number(ticks) / 6e8 : 0;
const yearOf = (item: Listed) => Number(item.PremiereDate?.slice(0, 4)) || Number(item.ProductionYear) || 0;
// A title's original language as their server names it (AIOMetadata 4.2.3: items.ts, originalLanguage), '' for none.
const originalOf = (item: Listed) => typeof item.OriginalLanguage === 'string' ? item.OriginalLanguage.trim().slice(0, 20) : '';
/* One form per title (learned:L-AM-07): apps send the same title's id with dashes and version byte 01 (as AIOMetadata writes it) or
   without dashes and with 00, and AIOMetadata reads both as one (it never looks at that byte). What the hub keeps of a title (plays,
   sittings, fetches and what else goes by the title's id) is under the form AIOMetadata writes: lower
   case, dashed, version 01. Only an AIOMetadata packed id (0xA1 first, the version byte 00 or 01, the two zeros after it) is changed;
   any other id is left as it came. (Here, as this file imports nothing: the tests load it as it is.) */
export function canonical(id: string): string {
  const hex = id.replace(/-/g, '').toLowerCase();
  if (!/^a1[0-9a-f]{24}0[01]0000$/.test(hex)) return id;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 26)}010000`;
}
/* The title a play report or a mark names: `ItemId`, as Jellyfin's apps send it, or `itemId`, which AIOMetadata takes too (a report
   with only that reached the person's server while the hub, reading ItemId alone, noted nothing: learned:L-RP-05). '' for none. */
export const reportedId = (report: unknown): string => {const raw = report && typeof report === 'object' ? (report as {ItemId?: unknown; itemId?: unknown}).ItemId ?? (report as {itemId?: unknown}).itemId : undefined; return typeof raw === 'string' ? raw : '';};
// Ids are compared without case or dashes, and a title's in its one form (canonical): some apps send them without dashes, and with
// another version byte (learned:L-AM-07).
export const sameId = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && !!a && canonical(a).toLowerCase().replace(/-/g, '') === canonical(b).toLowerCase().replace(/-/g, '');

/* The first and last year the episodes of seasons 1 and up in a list aired; null when none says. */
export function airedYears(items: Listed[]): [number, number] | null {
  const aired = items.filter(episode => (episode.ParentIndexNumber ?? 0) >= 1).map(yearOf).filter(year => year > 1900);
  return aired.length ? [Math.min(...aired), Math.max(...aired)] : null;
}
/* An episode's facts from an episode list as the server numbers it (GET /Shows/{show}/Episodes, its season's or the whole show's):
   this episode's running time and title, the other titles in the list, and the years seasons 1 and up aired (`years`, when they
   come from elsewhere: the show's own, front.ts, factsFor). null when the episode is not in the list. */
export function episodeFacts(items: Listed[], item: string, show = '', years = airedYears(items)): Facts | null {
  const own = items.find(episode => sameId(episode.Id, item));
  if (!own) return null;
  const mine = titled(own.Name), name = plain(own.SeriesName || show);
  // Titles of six letters or more, none that is part of the show's own name, and none the same as this one.
  const others = [...new Set(items.filter(episode => episode !== own).map(episode => titled(episode.Name)))].filter(other => other.trim().length >= 6 && other !== mine && !name.includes(other));
  return {runtime: minutes(own.RunTimeTicks), years, name, own: mine, others, number: Number(own.IndexNumber) || 0, episode: plain(own.Name ?? ''), title: own.SeriesName || show, original: originalOf(own)};
}
/* A title's facts from its own details: a film's running time, year and name. An episode seen alone has no show years or other
   titles here (they need its show's list), so only its length and title are judged. */
export function itemFacts(item: Listed): Facts | null {
  if (item.Type === 'Movie') {const year = yearOf(item); return {runtime: minutes(item.RunTimeTicks), years: year > 1900 ? [year, year] : null, name: plain(item.Name ?? ''), own: '', others: [], film: true, title: item.Name ?? '', original: originalOf(item)};}
  if (item.Type === 'Episode') return {runtime: minutes(item.RunTimeTicks), years: null, name: plain(item.SeriesName ?? ''), own: titled(item.Name), others: [], number: Number(item.IndexNumber) || 0, episode: plain(item.Name ?? ''), title: item.SeriesName ?? '', original: originalOf(item)};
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
    // Another title straight before this episode's own number names the show or its season (see above), not an episode. (Words
    // only, so nothing in them needs escaping.)
    const named = (other: string) => facts.number ? text.replace(new RegExp(`${other}0*${facts.number} `, 'g'), ' ') : text;
    if ((!facts.own.trim() || !text.includes(facts.own)) && facts.others.some(other => named(other).includes(other))) return 'title';
  }
  if (file && episodesIn(file) > 1) return 'episodes';
  return '';
}

/* A name compared whole, as the study compared them: letters and digits of any script run together, lower case, a few spellings
   made one (ae, oe, ue, aa; ß, ø, ł...): "Doctor Who" and "doctor-who" are one name. */
const SPELLED: Record<string, string> = {ß: 'ss', ı: 'i', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', æ: 'ae', Æ: 'AE', œ: 'oe'};
export const oneName = (text = '') => [['ae', 'a'], ['oe', 'o'], ['ue', 'u'], ['aa', 'a']].reduce((name, [from, to]) => name.split(from).join(to),
  text.replace(/[ßıøØłŁđæÆœ]/g, letter => SPELLED[letter]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}+]/gu, '').toLowerCase());
// A label's 🎬 line up to its first part: the name AIOStreams read, and its year in brackets.
const nameLine = (label: unknown) => (/🎬 *([^\n]*)/u.exec(typeof label === 'string' ? label : '')?.[1] ?? '').split('🍂')[0].split(' · ')[0].trim();
/* The name AIOStreams read from a version's file, as its label shows it: the 🎬 line of the Standard and Full labels, without its
   year or episode. '' when the label shows none (Compact, most made-up labels): then the parts that need it (an episode's stated
   time found wrong, group) judge nothing. */
export function readName(label: unknown): string {
  const name = nameLine(label);
  return /^S\d|^E\d|^Season/.test(name) ? '' : name.replace(/\((\d{4}(?:-\d{4})?)\)$/, '').trim();
}
// The year AIOStreams read from a version's file, as its label shows it after the name ("🎬 The Film (2012)"); 0 for none.
const readYear = (label: unknown) => Number(/\(((?:19|20)\d\d)(?:-\d{4})?\)$/.exec(nameLine(label))?.[1]) || 0;
/* What a version's file, folder or label says it was made from (in words, see plain): a release to watch at home (HOME), or a
   copy filmed in a cinema or a screener sent out before one (CINEMA). The label without its 🎬 line (the name read), the file
   without its ending (.ts is a video file's). */
const HOME = / (blu ?ray|bd|bd ?rip|br ?rip|bd ?remux|remux|web|web ?dl|web ?rip|dl ?rip|webdlrip|hd ?rip|dvd|dvd ?rip) /;
const CINEMA = / (cam|cam ?rip|hd ?cam|hq ?cam|ts|hd ?ts|telesync|tele ?sync|tc|hd ?tc|telecine|pdvd|pre ?dvd|scr|screener|dvd ?scr|web ?scr|bd ?scr|hd ?scr) /;
// A film's other cuts besides CUTS (in words, see plain), and an episode's.
const MORE = / (final cut|redux|roadshow|montaje|version ext|extendida|remastered|recut|assembly|directors|dc) /, LONGER = / (extended|uncut|extended cut) /;
// An episode title that names nothing (Episode 3, Pilot, Part 2...), in words.
const GENERIC = /^ (episode|chapter|part|capitulo|episodio|folge|pilot|tba|finale|series \d+ episode) ?\d* ?$/;
export type Reason = ReturnType<typeof suspect> | 'kin' | 'group' | 'shorter' | 'unreleased';
/* Why each version is probably not the title asked for (see the top of this file), '' for none. `kin`: TMDB's answer. Without one
   (TMDB not asked, failed, or late) it is the rules of before with the length exceptions alone: no kin, no group (group needs
   the title's original name to tell its own versions), no shorter and no not out, and the stated time found wrong as if TMDB knew
   of no same-name work. Not out also needs TMDB's release dates (`home`), and shorter finds a film's series in `parts`. */
export function reasons(sources: Source[], facts: Facts, kin?: Kin | null): Reason[] {
  const runtime = facts.runtime, title = kin?.title || facts.title || '';
  const read = sources.map(source => {const {file, folder} = namesOf(source.Path); return {why: suspect(source, facts), file, folder, text: plain(file || folder), length: minutes(source.RunTimeTicks), size: Number(source.Size) || 0, name: readName(source.Name), label: typeof source.Name === 'string' ? source.Name : ''};});
  type Read = typeof read[number];
  const measured = (version: Read) => version.length > 0 && version.length !== runtime, off = (version: Read) => measured(version) && !!runtime && Math.abs(version.length - runtime) > Math.max(6, runtime * 0.15);
  // The title's own names: in words, as it is and without a year in brackets ("Doctor Who (2005)"), and whole (oneName).
  const own = [...new Set([plain(title), plain(title.replace(/\s*\((?:19|20)\d\d\)/g, ''))])].filter(words => words.trim()), whole = new Set([...(kin?.names ?? []), title, title.replace(/\s*\((?:19|20)\d\d\)/g, '')].map(oneName));
  const others = (kin?.others ?? []).filter(work => work.votes >= 3), twin = others.some(work => own.includes(plain(work.name)) || own.includes(plain(work.original ?? '')));
  // An episode's stated time is wrong when no measured version fits it and two or more under the show's own name agree.
  const wrongTime = (() => {
    if (facts.film || !runtime || read.some(version => measured(version) && !off(version))) return false;
    const times = read.filter(version => measured(version) && version.length >= 3 && whole.has(oneName(version.name))).map(version => version.length).sort((a, b) => a - b);
    if (times.length < 2) return false;
    const middle = times[Math.floor(times.length / 2)];
    return times.every(time => Math.abs(time - middle) <= Math.max(3, middle * 0.1));
  })();
  const otherCut = (version: Read) => (facts.film ? MORE : LONGER).test(version.text) || (version.length < 1 && version.size > 1e8);
  // The length exceptions (twin: TMDB has a same-name work, so agreeing versions may be that one's). Group judges a length the
  // way the study's code did, without the same-name check (the two never differed on its lists).
  const excused = (version: Read) => version.why === 'length' && ((wrongTime && !twin) || otherCut(version)), tooLong = (version: Read) => version.why === 'length' && !wrongTime && !otherCut(version);
  const why: Reason[] = read.map(version => excused(version) ? '' : version.why);
  // Kin: longer names that hold the title's own, followed by a season or episode tag.
  const longer = [...new Set(others.flatMap(work => [plain(work.name), plain(work.original ?? '')]).filter(words => own.some(name => words.includes(name) && words !== name)))].map(words => new RegExp(`${words}((?:19|20)\\d\\d )?((us|uk|au) )?(s\\d|season|\\d+x\\d|e\\d)`));
  const episode = facts.episode ?? '', mine = episode.trim().length >= 6 && !GENERIC.test(episode);
  read.forEach((version, at) => {if (!why[at] && !(mine && version.text.includes(episode)) && longer.some(name => name.test(version.text))) why[at] = 'kin';});
  // Group: an episode's versions by the name read from them, in the order they came.
  if (!facts.film && kin?.others) {
    const groups = new Map<string, number[]>();
    read.forEach((version, at) => {const key = oneName(version.name); groups.set(key, [...(groups.get(key) ?? []), at]);});
    for (const [key, at] of groups) {
      if (!key || whole.has(key) || own.some(name => plain(read[at[0]].name).includes(name))) continue;
      const sized = at.filter(n => measured(read[n]));
      if (sized.length && sized.every(n => tooLong(read[n]))) for (const n of at) if (!why[n]) why[n] = 'group';
    }
  }
  if (!facts.film || !kin) return why;
  // Shorter: another work's whole name, held in the film's own (as words), read from a version whose file name does not carry the
  // film's whole name, and one more sign: far off in length (beyond a PAL speed-up, 4%), or a year that is not the film's.
  const year = facts.years?.[0] ?? 0, works = [...(kin.others ?? []), ...(kin.parts ?? [])].filter(work => work.votes >= 3);
  const held = (text: string) => !!text && own.some(words => words !== plain(text) && words.includes(plain(text)));
  read.forEach((version, at) => {
    const name = oneName(version.name);
    if (why[at] || !name || whole.has(name) || own.some(words => plain(version.file).includes(words))) return;
    const work = works.find(work => [work.name, work.original ?? ''].some(text => oneName(text) === name && held(text)));
    if (!work) return;
    const far = measured(version) && !!runtime && Math.abs(version.length - runtime) > Math.max(6, runtime * 0.05) && !CUTS.test(`${plain(version.file)}${plain(version.folder)}`) && !MORE.test(version.text);
    const carried = yearIn(plain(version.file), facts) || yearIn(plain(version.folder), facts) || readYear(version.label);
    if (far || (carried && (carried === work.year || (year && Math.abs(carried - year) > 1)))) why[at] = 'shorter';
  });
  // Not out: a film TMDB lists out in cinemas alone (or not yet anywhere), offered as a release to watch at home. (Today is read here,
  // in a request: a Worker's clock stands at 1970 outside one.)
  if (typeof kin.home === 'string' && !(kin.home && kin.home <= new Date().toISOString().slice(0, 10))) read.forEach((version, at) => {
    if (why[at]) return;
    let said = `${plain(version.file.replace(VIDEO, ''))}${plain(version.folder)}${plain(version.label.replace(/🎬[^\n]*/u, ' '))}`;
    if (facts.name.trim()) said = said.split(facts.name).join(' ');
    if (HOME.test(said) && !CINEMA.test(said)) why[at] = 'unreleased';
  });
  return why;
}

/* Who a list is arranged for: their audio languages and subtitle languages, as the codes a track names its language by (src/data.ts,
   LANGUAGES), and the marks a label's first line starts with for ready to play, to be fetched and in the library (MARKS). `waiting`:
   the mark of one to be fetched. `original`: the codes of the title's original language, when their Audio is Original language and
   that language is not one of theirs (front.ts, rightFirst); else none. */
export interface Reader {audio: string[]; subtitles: string[]; marks: string[]; waiting?: string; original?: string[]}
type Track = {Type?: unknown; Language?: unknown; IsExternal?: unknown; IsForced?: unknown; Title?: unknown; DisplayTitle?: unknown};
const tracksOf = (source: Source, type: string) => (Array.isArray(source.MediaStreams) ? source.MediaStreams as Track[] : []).filter(track => track?.Type === type);
const codeOf = (track: Track) => String(track.Language ?? '').toLowerCase().split(/[-_]/)[0];
/* The audio languages a version names (none: not known), and whether the person can follow it: audio in one of their languages,
   or a subtitle in one of theirs (the file's own, not one only for foreign lines, or one from a subtitle source that did not fail). */
const heardIn = (source: Source) => tracksOf(source, 'Audio').map(codeOf).filter(code => code && code !== 'und');
const followed = (source: Source, reader: Reader) => heardIn(source).some(code => reader.audio.includes(code))
  || tracksOf(source, 'Subtitle').some(track => reader.subtitles.includes(codeOf(track)) && (track.IsExternal === true ? !`${track.Language ?? ''} ${track.Title ?? ''} ${track.DisplayTitle ?? ''}`.includes('❌') : track.IsForced !== true));
const markOf = (source: Source, reader: Reader) => {const line = String(source.Name ?? '').split('\n')[0]; return reader.marks.find(mark => line.includes(mark)) ?? '';};
/* The first version is one the person can follow. When it names its audio and none of it is theirs, and it has no subtitle of
   theirs, the first version after it with the same mark (ready to play stays ready to play: one to be fetched takes minutes) that
   is not suspect and has their audio or a subtitle of theirs goes first in its place. A version that names no audio is never
   moved. Cached first stays (AIOStreams, Comet and Umbrella default to it). From the 4 Dec 2026 study of 54 titles' first
   versions: it moves 2 (Babylon Berlin and 100 Days of Deception opened on a Russian dub with no English subtitles). */
function languageFirst(order: Source[], why: Map<Source, Reason>, reader: Reader): Source[] {
  const first = order[0];
  if (!first || !heardIn(first).length || followed(first, reader)) return order;
  const mark = markOf(first, reader), better = order.find(source => source !== first && !why.get(source) && markOf(source, reader) === mark && followed(source, reader));
  return better ? [better, ...order.filter(source => source !== better)] : order;
}

/* The first version has the title's original language, for a person whose Audio is Original language (the default) and who does not
   speak it (`original`, above): the hub starts each version on the original's track (front.ts, startingAudio), but a version without
   one plays what it has. AIOStreams ranks by the languages a file's name says, and an English dub says "English" where a Japanese
   release says nothing, so a one-track dub came first on anime (29 Dec: Attack on Titan, the owner's "the auto picked stream would be
   english only.. no japanese"). When the first version names its audio and none of it is the original's, the first version after it
   that has a track in the original language, is not suspect, can be followed (languageFirst) and is no less sharp than 720p where
   the first is (an SD file is a worse evening than a dub) goes first in its place. Its mark may differ from the first's only between
   ready to play and in the library, both of which play at once; never one to be fetched ahead of one that plays now. A version that
   names no audio is never moved, nor ahead of. (Mine, 29 Dec: learned:D-AU-3.) */
const sharpness = (source: Source) => {const video = (Array.isArray(source.MediaStreams) ? source.MediaStreams as {Type?: unknown; Width?: unknown; Height?: unknown}[] : []).find(track => track?.Type === 'Video'); return Math.max(Number(video?.Height) || 0, (Number(video?.Width) || 0) * 9 / 16);};
function originalFirst(order: Source[], why: Map<Source, Reason>, reader: Reader): Source[] {
  const codes = reader.original ?? [], first = order[0], has = (source: Source) => heardIn(source).some(code => codes.includes(code));
  if (!codes.length || !first || !heardIn(first).length || has(first)) return order;
  const mark = markOf(first, reader), now = (one: string) => !!one && one !== reader.waiting, sharp = sharpness(first);
  const better = order.find(source => source !== first && !why.get(source) && has(source) && followed(source, reader)
    && (markOf(source, reader) === mark || (now(mark) && now(markOf(source, reader))))
    && !(sharp >= 700 && sharpness(source) > 0 && sharpness(source) < 700));
  return better ? [better, ...order.filter(source => source !== better)] : order;
}

/* Two Ids exchanged in what apps see: `held` is the server's id of the version that carries the title's own id, `other` the
   server's id of the version moved first in its place. The same exchange turns an app's id back into the server's. */
export interface Pair {held: string; other: string}
export const exchanged = (pair: Pair | null, id: string) => !pair ? id : sameId(id, pair.held) ? pair.other : id === pair.other ? pair.held : id;
/* The versions with the suspect ones moved below the rest, each group in the order it came, then one the person can follow first
   (languageFirst), then one in the title's original language first (originalFirst). Some apps play the version whose Id is the title's own (jellyfin-web), and the server gives that Id to the
   version it lists first: when another version now comes first, the two exchange Ids, so those apps play the one now first.
   `pair` says which two, null when none did; `moved` how many went down; `language` whether one came first for its language. */
export function arranged(sources: Source[], facts: Facts, item: string, kin?: Kin | null, reader?: Reader, exchange = true): {sources: Source[]; pair: Pair | null; moved: number; language: boolean} {
  const why = reasons(sources, facts, kin), marked = why.filter(Boolean).length, moved = marked === sources.length ? 0 : marked;
  const down = moved ? [...sources.filter((_, at) => !why[at]), ...sources.filter((_, at) => why[at])] : sources;
  const doubted = new Map(sources.map((source, at) => [source, moved ? why[at] : ''] as [Source, Reason]));
  const order = reader ? originalFirst(languageFirst(down, doubted, reader), doubted, reader) : down, language = order[0] !== down[0];
  if (!moved && !language) return {sources, pair: null, moved: 0, language};
  if (!exchange) return {sources: order, pair: null, moved, language};
  const holder = sources.find(source => sameId(source.Id, item));
  if (!holder || holder === order[0] || typeof order[0].Id !== 'string') return {sources: order, pair: null, moved, language};
  const pair = {held: holder.Id as string, other: order[0].Id};
  return {sources: order.map(source => source === holder ? {...source, Id: pair.other} : source === order[0] ? {...source, Id: pair.held} : source), pair, moved, language};
}
