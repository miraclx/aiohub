/* Films akin to a show: what Recommended Movies asks TMDB for when someone's films alone don't fill its first page (recs.ts;
   learned:D-PK-16). TMDB recommends only shows for a show, so someone who watches only shows had no film suggestions at all.
   - One ask a show: TMDB's film search (discover/movie) for films from the show's country (its first origin country) in its
     language (original_language), in every one of its genres that films have too (KIN_GENRES), the most voted first, voted on
     KIN_VOTES times or more. A show with no language, or none of its genres a film genre, asks nothing.
   - Every genre at once (TMDB's comma), never any one of them (its pipe): measured on the live hub's shows, 25 Dec 2026, any one
     of a children's cartoon's genres (Family, Animation, Comedy) brought Deadpool and Pulp Fiction to its first page; all of them,
     Toy Story and Shrek. TMDB takes one or the other in an ask, never both (a mixed "28|12,18" answers as "28,18"), so a show
     genre that is two film genres counts as the first it names (Action & Adventure: Action).
   - The ask is the same for everyone who watches the show, so its answer is kept per hub (foryou.ts, the `kin` shape).
   No module is imported here, so the tests read these as they are. */

/* TMDB's show genres as film genres. The same id where both have it (Animation, Comedy, Crime, Documentary, Drama, Family, Mystery,
   Western); one of two words, the first it names (Action & Adventure: Action, Sci-Fi & Fantasy: Science Fiction, War & Politics:
   War); Kids: Family. News, Reality, Soap and Talk: no film genre. */
export const KIN_GENRES: Record<number, number> = {
  16: 16, 35: 35, 80: 80, 99: 99, 18: 18, 10751: 10751, 9648: 9648, 37: 37,
  10759: 28, 10765: 878, 10768: 10752, 10762: 10751,
};
// The votes a film needs at least: TMDB's own count. Measured on the live hub's shows, 25 Dec 2026: under it a show's first page
// filled with films few had heard of (a cartoon's with ones of 103 and 131 votes); at it, a Korean action drama's page is still
// full.
export const KIN_VOTES = 200;
/* The search for films akin to a show (`g`: its genres, `o`: where it is from, `l`: its language; foryou.ts, Show), as TMDB's path;
   '' when it asks nothing. Its film genres each once, in order of their ids, so two shows of the same genres ask once. */
export function kinPath(show: {g?: number[]; o?: string[]; l?: string}): string {
  const genres = [...new Set((show.g ?? []).map(genre => KIN_GENRES[genre]).filter(Boolean))].sort((a, b) => a - b), language = /^[a-z]{2}$/.test(show.l ?? '') ? show.l! : '', country = (show.o ?? []).find(cc => /^[A-Z]{2}$/.test(cc));
  if (!language || !genres.length) return '';
  return `discover/movie?${new URLSearchParams({...(country ? {with_origin_country: country} : {}), with_original_language: language, with_genres: genres.join(','), sort_by: 'vote_count.desc', 'vote_count.gte': String(KIN_VOTES)}).toString()}`;
}
