/* "Here": what a person's own server (their AIOMetadata setup, as a Jellyfin server) holds of their watching. The hub reads it and,
   when the person asks, writes to it, signed in as them the way an app would, straight to AIOMetadata (never through the hub's own
   address, which would pass a tick on to Trakt).
   AIOMetadata 4.1.0 names a title by a packed id that can be worked out from its IMDb or TMDB id (lib/jellyfin/idsCodec.ts): 16 bytes,
   0xA1, kind<<4 | id type, media type, the id (6 bytes), season and episode (2 bytes each, 0xFFFF for none), version 1, two zeros.
   An episode is packed under its show's id. A tick is taken with the date it happened (PlayedItems?DatePlayed=), and always answered
   as taken, so each one is read back before it counts. */
export interface Via {user: string; pass: string; base: string}
export interface Item {Id: string; Type?: string; Name?: string; SeriesId?: string; SeasonId?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; ProviderIds?: Record<string, string>; UserData?: {Played?: boolean; PlayedPercentage?: number; LastPlayedDate?: string; PlaybackPositionTicks?: number; IsFavorite?: boolean}}
export interface Ids {tmdb?: number; imdb?: string}

const KIND = {movie: 1, series: 2, episode: 4} as const;
/* The id AIOMetadata gives a film, a show or an episode (of the show with these ids), as the hub's own address shows them. */
export function packed(kind: keyof typeof KIND, ids: Ids, season?: number, episode?: number): string | null {
  const imdb = /^tt(\d{1,14})$/.exec(ids.imdb ?? ''), numeric = imdb ? Number(imdb[1]) : Number(ids.tmdb);
  if (!(numeric > 0) || numeric > 2 ** 48 - 1 || (kind === 'episode' && !(Number.isInteger(season) && Number.isInteger(episode) && season! >= 0 && episode! >= 0 && season! < 0xffff && episode! < 0xffff))) return null;
  const bytes = new Uint8Array(16);
  bytes[0] = 0xa1; bytes[1] = (KIND[kind] << 4) | (imdb ? 1 : 2); bytes[2] = kind === 'movie' ? 1 : 2;
  for (let at = 8, rest = numeric; at >= 3; at--, rest = Math.floor(rest / 256)) bytes[at] = rest % 256;
  const s = kind === 'episode' ? season! : 0xffff, e = kind === 'episode' ? episode! : 0xffff;
  bytes[9] = s >> 8; bytes[10] = s & 255; bytes[11] = e >> 8; bytes[12] = e & 255; bytes[13] = 1;
  const hex = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/* The other way: the film or show an id on their own server stands for (an episode, its show), as a row lists it. null for any other id. */
export function unpacked(id: string): {id: string; type: 'movie' | 'series'} | null {
  // With dashes or without: Strand sends ids without them.
  // (Read straight from the text, with no list made on the way: seen.ts reads thousands at a time.)
  if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(id)) return null;
  const hex = id.length === 32 ? id : id.replace(/-/g, ''), byte = (at: number) => parseInt(hex.slice(at * 2, at * 2 + 2), 16), kind = byte(1) >> 4, from = byte(1) & 15;
  if (byte(0) !== 0xa1 || (kind !== 1 && kind !== 2 && kind !== 4) || (from !== 1 && from !== 2)) return null;
  const numeric = parseInt(hex.slice(6, 18), 16);
  if (!(numeric > 0)) return null;
  return {id: from === 1 ? `tt${String(numeric).padStart(7, '0')}` : `tmdb:${numeric}`, type: kind === 1 ? 'movie' : 'series'};
}

/* A title's id in its one form, in SQL, for a column of ids, as versions.ts's canonical makes it in code (learned:L-AM-07): lower case,
   dashed, version byte 01, for an AIOMetadata packed id; any other id as it is. `flat`: the form without dashes, as fetches keep it. */
export function canonicalSql(column: string, flat = false): string {
  const hex = `lower(replace(${column}, '-', ''))`;
  const made = flat ? `substr(${hex}, 1, 26) || '010000'` : `substr(${hex}, 1, 8) || '-' || substr(${hex}, 9, 4) || '-' || substr(${hex}, 13, 4) || '-' || substr(${hex}, 17, 4) || '-' || substr(${hex}, 21, 6) || '010000'`;
  return `(CASE WHEN length(${hex}) = 32 AND substr(${hex}, 1, 2) = 'a1' AND substr(${hex}, 27, 6) IN ('000000', '010000') AND ${hex} NOT GLOB '*[^0-9a-f]*' THEN ${made} ELSE ${column} END)`;
}

const head = (token = '') => ({accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'AIOHub/1.0', authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="aiohub-carry", Version="1"${token ? `, Token="${token}"` : ''}`});
/* The person's own server, signed in to the way an app would, for as long as the work takes. `calls` counts what was asked of it. */
export async function server(via: Via) {
  const signed = await fetch(`${via.base}/Users/AuthenticateByName`, {method: 'POST', headers: head(), body: JSON.stringify({Username: via.user, Pw: via.pass})})
    .then(answer => answer.ok ? answer.json() : null).catch(() => null) as {AccessToken?: string; User?: {Id?: string}} | null;
  if (!signed?.AccessToken || !signed.User?.Id) return null;
  const token = signed.AccessToken, user = signed.User.Id, counter = {calls: 1};
  const ask = async <T>(path: string, init: RequestInit = {}): Promise<T | null> => {counter.calls++; return fetch(`${via.base}${path}`, {...init, headers: head(token)}).then(answer => answer.ok ? answer.json().catch(() => ({})) : null).catch(() => null) as Promise<T | null>;};
  const ticked = async (id: string, at: string): Promise<'done' | 'no' | 'down'> => {
    counter.calls++;
    const answer = await fetch(`${via.base}/Users/${user}/PlayedItems/${encodeURIComponent(id)}?DatePlayed=${encodeURIComponent(at)}`, {method: 'POST', headers: head(token)}).catch(() => null);
    await answer?.body?.cancel().catch(() => null);
    if (!answer || answer.status >= 500) return 'down';
    if (!answer.ok) return 'no';
    const held = await ask<Item['UserData']>(`/Users/${user}/Items/${encodeURIComponent(id)}/UserData`);
    return !held ? 'down' : held.Played ? 'done' : 'no';
  };
  return {
    counter,
    /* Titles by id, a hundred at a time. Throws when the server does not answer, so nothing is taken as missing by mistake. */
    items: async (ids: string[]) => {
      const out: Item[] = [];
      for (let at = 0; at < ids.length; at += 100) {
        const page = await ask<{Items?: Item[]}>(`/Users/${user}/Items?Ids=${ids.slice(at, at + 100).map(encodeURIComponent).join(',')}&Fields=ProviderIds`);
        if (!page) throw new Error('server');
        out.push(...(page.Items ?? []));
      }
      return out;
    },
    /* A show's episodes as this server numbers them: "season:episode" -> id. null when it did not answer. */
    episodes: async (series: string) => {
      const got = await ask<{Items?: Item[]}>(`/Shows/${encodeURIComponent(series)}/Episodes?UserId=${user}`);
      return got ? new Map((got.Items ?? []).filter(item => item.ParentIndexNumber != null && item.IndexNumber != null).map(item => [`${item.ParentIndexNumber}:${item.IndexNumber}`, item.Id])) : null;
    },
    /* A show's episodes as this server lists them for this person, with whether each is watched and the season it is under
       (SeasonId); only one season's with `season` (its id). null when it did not answer. */
    listing: async (series: string, season?: string) => (await ask<{Items?: Item[]}>(`/Shows/${encodeURIComponent(series)}/Episodes?UserId=${user}&Fields=ProviderIds${season ? `&SeasonId=${encodeURIComponent(season)}` : ''}`))?.Items ?? null,
    /* A tick alone, not read back (the caller reads back what it ticked, a season's episodes at once): on a season's id it ticks
       every episode of that season, all with this date (probed on AIOMetadata, 29 Nov). */
    tick: async (id: string, at: string) => !!await ask(`/Users/${user}/PlayedItems/${encodeURIComponent(id)}?DatePlayed=${encodeURIComponent(at)}`, {method: 'POST'}),
    /* Ticks a title as watched at that moment, then reads it back: true only when the server says it now holds it. */
    mark: async (id: string, at: string) => await ticked(id, at) === 'done',
    /* The same, telling a server that refused it, or does not hold it after all ('no'), from one that did not answer ('down'). */
    ticked,
    /* Keeps the spot in a title watched partway (ticks of 100 ns), in place of any it held, then reads it back: it counts only
       when the server now holds this spot (within a minute), since one it held before would read back as well. `at`: when it
       was left there, sent as the date last played (the server would say now), so Continue Watching, newest first, puts it
       where it belongs. Only the spot and that date change: watched and the play count stay as they were. */
    position: async (id: string, ticks: number, at?: string) => {
      if (!await ask(`/Users/${user}/Items/${encodeURIComponent(id)}/UserData`, {method: 'POST', body: JSON.stringify({PlaybackPositionTicks: Math.round(ticks), ...(Date.parse(at ?? '') ? {LastPlayedDate: new Date(at!).toISOString()} : {})})})) return false;
      return Math.abs(Number((await ask<Item['UserData']>(`/Users/${user}/Items/${encodeURIComponent(id)}/UserData`))?.PlaybackPositionTicks) - ticks) < 60e7;
    },
    /* Hearts a title (a favourite) or takes the heart away, then reads it back. 'done' only when the server now says so; 'no'
       when it refused or does not hold it after all (it does not have the title); 'down' when it did not answer, so nothing is
       concluded. Asked of the server itself, never through the hub's own address (front.ts), which would pass it on to Trakt. */
    // A show dropped, as an app drops one (Likes=false on its rating): their server keeps it, and with MDBList sync on passes it on.
    drop: async (id: string): Promise<'done' | 'no' | 'down'> => {
      counter.calls++;
      const answer = await fetch(`${via.base}/Users/${user}/Items/${encodeURIComponent(id)}/Rating?Likes=false`, {method: 'POST', headers: head(token)}).catch(() => null);
      await answer?.body?.cancel().catch(() => null);
      return !answer || answer.status >= 500 ? 'down' : answer.ok ? 'done' : 'no';
    },
    heart: async (id: string, on: boolean): Promise<'done' | 'no' | 'down'> => {
      counter.calls++;
      const answer = await fetch(`${via.base}/Users/${user}/FavoriteItems/${encodeURIComponent(id)}`, {method: on ? 'POST' : 'DELETE', headers: head(token)}).catch(() => null);
      await answer?.body?.cancel().catch(() => null);
      if (!answer || answer.status >= 500) return 'down';
      if (!answer.ok) return 'no';
      const held = await ask<{Items?: Item[]}>(`/Users/${user}/Items?Ids=${encodeURIComponent(id)}`);
      return !held ? 'down' : held.Items?.length && !!held.Items[0].UserData?.IsFavorite === on ? 'done' : 'no';
    },
    /* The films and shows they have hearted, the first `most` as the server lists them, with their ids. null when it did not
       answer. Asked for the way an app asks for its Favorites screen (both spellings of the filter); a title that does not say
       it is hearted is the caller's to leave out, so a server that ignored the filter adds nothing. */
    favourites: async (most: number) => (await ask<{Items?: Item[]}>(`/Users/${user}/Items?Recursive=true&Filters=IsFavorite&IsFavorite=true&IncludeItemTypes=Movie,Series&Fields=ProviderIds&Limit=${most}`))?.Items ?? null,
    done: () => fetch(`${via.base}/Sessions/Logout`, {method: 'POST', headers: head(token)}).catch(() => null),
  };
}
export type Server = NonNullable<Awaited<ReturnType<typeof server>>>;
