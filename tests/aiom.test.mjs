// Runs against `wrangler dev` with a throwaway local database. No real accounts or upstream calls.
// Each person is served by their own AIOMetadata setup, which the hub makes, keeps in step and removes.
import assert from 'node:assert/strict';
import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {beforeEach, test} from 'node:test';
import labels from '../src/labels.json' with {type: 'json'};
import http from 'node:http';
import {PORT, STANDIN, UP, idle, query} from './local.mjs';
import {existsSync, readFileSync} from 'node:fs';
import {gunzipSync, gzipSync} from 'node:zlib';
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
// When a change to someone's accounts was last made: the hub saves the setups again by itself a few seconds after one, if no page
// has (worker/api.ts, pushed). A test begun meanwhile waits for that to be over first (below, beforeEach).
let pushedAt = 0;
const PUSHES = /^\/api\/people\/[^/]+\/(scrobble(\/link)?|mdblist(\/key)?|favorites)$/;
function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    if (method !== 'GET' && PUSHES.test(path)) pushedAt = Date.now();
    const answer = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
    const set = answer.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return {status: answer.status, body: await answer.json().catch(() => null)};
  };
}
// Stand-ins: AIOStreams (setups, its server id) and AIOMetadata (setups by uuid, each also a Jellyfin server once it has an app password).
// `slow`: how long AIOMetadata takes over reading or writing a setup; `most`: the most it was asked to at once; `catalogs`: rows asked for.
// `favs`: the titles hearted on each setup's server (favourites), by setup; `hearts`: every heart made or taken away there, in order.
// TMDB as For you reads it: recommendations, a film's series and director, a show's newest episode, and searches.
const films = (from, count, vote = 7.5) => Array.from({length: count}, (_, n) => ({id: from + n, title: `Title ${from + n}`, vote_average: vote, release_date: '2020-01-01'}));
const NOLAN = [{id: 27205, title: 'Inception', vote_average: 8.4}, {id: 155, title: 'The Dark Knight', vote_average: 8.5}, {id: 157336, title: 'Interstellar', vote_average: 8.4}, {id: 1124, title: 'The Prestige', vote_average: 8.2}, {id: 77, title: 'Memento', vote_average: 8.2}, {id: 49026, title: 'The Dark Knight Rises', vote_average: 7.8}];
const XMAS = films(8800, 12, 6.8);
const SITE_LISTS = {};
const inDays = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
// What Right now looks at (worker/moments.ts): a film from a series out in two weeks and one from none; popular people.
const COMING = () => [{id: 5001, title: 'Sand: Part Three', release_date: inDays(15)}, {id: 5002, title: 'On Its Own', release_date: inDays(5)}, {id: 5005, title: 'Small Series 9', release_date: inDays(6)}];
const person = (id, name, popularity, extra = {}) => ({id, name, popularity, known_for_department: 'Acting', ...extra});
// What TMDB says for the searches the search test makes (worker/search.ts): its vocabulary, titles named alike (one a month old), a
// keyword whose three films (of twelve) say it in name or overview, two or one ("heist": none), a director with eleven titles,
// three of 100 votes or more, and one with two of those. undefined: not one of these (the rest of the fake answers).
const MONTH_AGO = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10), THEMED = [{id: 9121, title: 'Big Picture', overview: 'Nothing to say.', vote_count: 900}, {id: 9122, title: 'Quiet Town', overview: 'A zombie outbreak.', vote_count: 500}, {id: 9123, title: 'Zombie Night', overview: '', vote_count: 100}];
const ROE = n => ({cast: [], crew: [300, 200, n === 3 ? 100 : 50, ...Array(8).fill(20)].map((votes, at) => ({id: at < 3 ? 9111 + at : 9140 + at, media_type: 'movie', title: `Roe ${at + 1}`, job: 'Director', department: 'Directing', vote_count: votes, release_date: '2005-01-01'}))});
const FOUND = (where, ask) => ({
  'genre/movie/list': {genres: [{id: 27, name: 'Horror'}]}, 'genre/tv/list': {genres: [{id: 10765, name: 'Sci-Fi & Fantasy'}]}, 'configuration/languages': [{iso_639_1: 'ko', english_name: 'Korean'}],
  'configuration/countries': [{iso_3166_1: 'KR', english_name: 'South Korea'}], 'watch/providers/movie': {results: [{provider_id: 8, provider_name: 'Netflix'}]},
  'search/movie?metro land': {results: [{id: 9101, title: 'Metro Land', vote_count: 500, release_date: '2001-05-01'}, {id: 9102, title: 'Metro Land 2', vote_count: 300, release_date: MONTH_AGO}]},
  'search/movie?metro land 2': {results: [{id: 9102, title: 'Metro Land 2', vote_count: 300, release_date: MONTH_AGO}, {id: 9101, title: 'Metro Land', vote_count: 500, release_date: '2001-05-01'}]},
  'search/tv?metro land': {results: [{id: 9103, name: 'Metro Land', vote_count: 50, first_air_date: '2010-01-01'}]}, 'search/movie?solo flight': {results: [{id: 9104, title: 'Solo Flight', vote_count: 40, release_date: '1999-01-01'}]},
  'search/keyword?zombie': {results: [{id: 12377, name: 'zombie'}]}, 'search/keyword?heist': {results: [{id: 10051, name: 'heist'}]},
  'discover/movie?12377': {total_results: 12, results: THEMED}, 'discover/movie?10051': {total_results: 12, results: THEMED}, 'discover/tv?12377': {total_results: 0, results: []}, 'discover/tv?10051': {total_results: 0, results: []},
  'search/person?jane roe': {results: [{id: 77, name: 'Jane Roe', popularity: 5, known_for_department: 'Directing'}]}, 'search/person?john roe': {results: [{id: 78, name: 'John Roe', popularity: 5, known_for_department: 'Directing'}]},
  'person/77/combined_credits': ROE(3), 'person/78/combined_credits': ROE(2),
  // (Found where their server's search would have had nothing.)
  'search/movie?dune': {results: [{id: 9131, title: 'Dune', vote_count: 900, release_date: '2021-09-15'}]}, 'search/movie?harbor lights': {results: [{id: 9132, title: 'Harbor Lights', vote_count: 400, release_date: '2001-01-01'}]},
})[where.startsWith('search/') ? `${where}?${ask.get('query')?.toLowerCase()}` : where.startsWith('discover/') ? `${where}?${ask.get('with_keywords')}` : where];
const TMDB = {
  'movie/5001': {belongs_to_collection: {id: 5100}}, 'movie/5002': {belongs_to_collection: null}, 'movie/5005': {belongs_to_collection: {id: 5200}}, 'collection/5200': {name: 'Small Series', parts: [{id: 5006, title: 'Small 7', release_date: '2020-01-01', vote_count: 90}, {id: 5007, title: 'Small 8', release_date: '2022-01-01', vote_count: 80}]},
  'collection/5100': {name: 'Sand Collection', parts: [{id: 5003, title: 'Sand', release_date: '2021-09-15', vote_average: 8, vote_count: 12000, poster_path: '/sand.jpg'}, {id: 5004, title: 'Sand: Part Two', release_date: '2024-02-27', vote_average: 8.2, vote_count: 9000, poster_path: '/sand2.jpg'}, {id: 5001, title: 'Sand: Part Three', release_date: '2099-12-18'}]},
  'person/11/movie_credits': {cast: [...films(61100, 12).map((item, n) => ({...item, vote_count: 900, vote_average: 5 + n / 10, order: n < 10 ? 1 : 9})), {id: 61190, title: 'As Themselves', release_date: '2020-01-01', vote_count: 5000, vote_average: 9, order: 0, character: 'Self'}, {id: 61191, title: 'Small Part', release_date: '2020-01-01', vote_count: 900, vote_average: 7, order: 3}]},
  get 'person/12/movie_credits'() {return {cast: [...films(61200, 9).map(item => ({...item, vote_count: 900, order: 0})), {id: 61290, title: 'Just Out', release_date: inDays(-20), vote_count: 12, vote_average: 7, order: 0}]};},
  'person/popular': {results: [person(11, 'Remembered Actor', 80), person(12, 'Talked Actor', 50), person(13, 'Steady Actor', 15), person(14, 'Nobody Reads', 90), person(15, 'A Director', 70, {known_for_department: 'Directing'}), person(16, 'Wrong Day', 60)]},
  'person/11': {get deathday() {return inDays(-2);}, external_ids: {wikidata_id: 'Q11'}}, 'person/12': {deathday: null, external_ids: {wikidata_id: 'Q12'}}, 'person/13': {deathday: null, external_ids: {wikidata_id: 'Q13'}}, 'person/14': {deathday: null, external_ids: {wikidata_id: 'Q14'}},
  'person/16': {get deathday() {return inDays(-3);}, external_ids: {wikidata_id: 'Q16'}},
  // What Christopher Nolan worked on, as TMDB credits it: directed, only produced, not out, and hardly voted on.
  'person/525/movie_credits': {cast: [], crew: [{id: 9992, title: 'Not Out', job: 'Director', release_date: '2099-01-01', vote_count: 900, popularity: 99}, {id: 9991, title: 'Produced Only', job: 'Producer', release_date: '2013-01-01', vote_count: 9000, popularity: 98}, {id: 9993, title: 'Hardly Voted', job: 'Director', release_date: '1997-01-01', vote_count: 9, popularity: 97},
    ...NOLAN.flatMap((item, n) => [{...item, job: 'Director', release_date: '2010-01-01', vote_count: 9000, popularity: 50 - n}, {...item, job: 'Writer', release_date: '2010-01-01', vote_count: 9000, popularity: 50 - n}])]},
  'movie/27205/recommendations': {results: [{id: 550, title: 'Fight Club', vote_average: 8.4}, ...NOLAN.slice(1), ...films(7000, 6)]},
  'movie/155/recommendations': {results: [{id: 272, title: 'Batman Begins', vote_average: 7.7}, {id: 27205, title: 'Inception', vote_average: 8.4}, ...films(7100, 8)]},
  'movie/550/recommendations': {results: films(7200, 10)},
  'tv/1396/recommendations': {results: films(7300, 10).map(({title, ...item}) => ({...item, name: title}))},
  // Older titles she watched months ago (the For you tests on older watching).
  'movie/680/recommendations': {results: films(7400, 10)}, 'movie/13/recommendations': {results: films(7500, 10)}, 'movie/949/recommendations': {results: films(7600, 10)},
  // A film's details, with its credits (asked for with them).
  'movie/27205': {belongs_to_collection: null, genres: [{id: 878}, {id: 28}], credits: {crew: [{id: 525, name: 'Christopher Nolan', job: 'Director'}, {id: 1, name: 'Someone', job: 'Writer'}]}},
  'movie/155': {belongs_to_collection: {id: 263, name: 'The Dark Knight Collection'}, genres: [{id: 28}, {id: 80}, {id: 18}], credits: {crew: [{id: 525, name: 'Christopher Nolan', job: 'Director'}]}},
  'movie/550': {belongs_to_collection: null, genres: [{id: 18}], credits: {crew: [{id: 7467, name: 'David Fincher', job: 'Director'}]}},
  'collection/263': {name: 'The Dark Knight Collection', parts: [{id: 49026, title: 'The Dark Knight Rises', release_date: '2012-07-16', vote_average: 7.8}, {id: 272, title: 'Batman Begins', release_date: '2005-06-10', vote_average: 7.7},
    {id: 155, title: 'The Dark Knight', release_date: '2008-07-14', vote_average: 8.5}, {id: 999001, title: 'Not Out Yet', release_date: '2099-01-01', vote_average: 0}]},
  // Shows she is caught up on (the Pick back up test): the last episode out is the one she played.
  'tv/7801': {name: 'Caught Up One', genres: [], last_episode_to_air: {season_number: 1, episode_number: 1}}, 'tv/7802': {name: 'Caught Up Two', genres: [], last_episode_to_air: {season_number: 1, episode_number: 1}}, 'tv/7803': {name: 'Caught Up Three', genres: [], last_episode_to_air: {season_number: 1, episode_number: 1}},
  'tv/60622': {name: 'Fargo', genres: [{id: 80}, {id: 18}], last_episode_to_air: {season_number: 5, episode_number: 10}},
  'tv/1396': {name: 'Breaking Bad', genres: [{id: 18}], last_episode_to_air: {season_number: 5, episode_number: 16}, backdrop_path: '/bb-backdrop.jpg'},
  // The Matrix, finished here late on (the For you test on a finished watch).
  'movie/603/recommendations': {results: [{id: 604, title: 'The Matrix Reloaded', vote_average: 8.9}, ...films(7900, 9, 8.9)]},
  'movie/603': {belongs_to_collection: {id: 2344, name: 'The Matrix Collection'}, genres: [{id: 878}, {id: 28}], credits: {crew: [{id: 9339, name: 'Lana Wachowski', job: 'Director'}]}},
  // US ratings, as the Recommended rows look them up under a content limit: by film (one for each release) and by show.
  'movie/550/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'R'}]}]}, 'movie/157336/release_dates': {results: [{iso_3166_1: 'GB', release_dates: [{certification: '12A'}]}, {iso_3166_1: 'US', release_dates: [{certification: ''}, {certification: 'PG-13'}]}]},
  'movie/7100/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'PG'}]}]}, 'movie/1124/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'G'}, {certification: 'PG'}]}]},
  'movie/7101/release_dates': {results: [{iso_3166_1: 'GB', release_dates: [{certification: 'U'}]}]}, 'movie/77/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'PG'}, {certification: 'R'}]}]},
  'tv/7300/content_ratings': {results: [{iso_3166_1: 'US', rating: 'TV-PG'}]}, 'tv/7301/content_ratings': {results: [{iso_3166_1: 'US', rating: 'TV-MA'}]}, 'tv/7302/content_ratings': {results: [{iso_3166_1: 'US', rating: 'TV-14'}]},
  'movie/9001/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'G'}]}]}, 'movie/9002/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'R'}]}]},
  // The UK's Top 10 kids films (the stand-in FlixPatrol, below): six rated for children, one not, three with no US rating.
  ...Object.fromEntries([7650, 7651, 7652, 7653, 7654, 7655].map(id => [`movie/${id}/release_dates`, {results: [{iso_3166_1: 'US', release_dates: [{certification: 'G'}]}]}])),
  'movie/7656/release_dates': {results: [{iso_3166_1: 'US', release_dates: [{certification: 'R'}]}]},
  'collection/2344': {name: 'The Matrix Collection', parts: [{id: 603, title: 'The Matrix', release_date: '1999-03-30', vote_average: 8.2}, {id: 604, title: 'The Matrix Reloaded', release_date: '2003-05-15', vote_average: 7.0}]},
};
const fake = {pages: [], searched: [], wikipedia: [], idsAsked: [], wiki: [], died: {}, talk: {}, refuseTicks: new Set(), downTicks: new Set(), favs: new Map(), hearts: [], favReads: 0, unfiltered: false, tmdb: [], searches: [], flix: [], configs: new Map(), homes: new Map(), made: 0, signIns: 0, watched: [], pauses: [], ticks: [], positions: [], unticks: [], seasonTicks: [], listings: [], slow: 0, busy: 0, most: 0, catalogs: [], dead: new Set(), asked: [], refuse: null};
const notice = {calls: [], status: 204};
const uuidOf = n => `${String(n).padStart(8, '0')}-0000-4000-8000-0000000000aa`, ITEM = 'a1110100-0000-eaf7-78ff-ffffff010000';
// What Ada's own server holds: a film she watched, an episode she is partway through, one MDBList already has, and their show.
const FILM = 'a1110100-0000-eaf7-78ff-ffffff050000', LEFT = 'a1110100-0000-eaf7-78ff-ffffff060000', EP3 = 'a1110100-0000-eaf7-78ff-ffffff070000';
const MATRIX = 'a1120100-0000-0002-5bff-ffffff010000', OTHER = 'a1110100-0000-eaf7-78ff-ffffff080000';
const GONE = 'a1110100-0000-eaf7-78ff-ffffff990000';
const VIEW = 'b220f707-f7e5-0b8e-9314-1314e52c6304', EP = 'a1110100-0000-eaf7-78ff-ffffff020000', EP_HELD = 'a1110100-0000-eaf7-78ff-ffffff030000', SHOW = 'a1210200-0000-eaf7-78ff-ffffff040000';
const HELD = {
  [ITEM]: {Id: ITEM, Type: 'Movie', Name: 'Meta Movie', ProviderIds: {Tmdb: '603', Imdb: 'tt0133093'}, UserData: {Played: true, LastPlayedDate: '2026-11-01T20:00:00.000Z'}},
  [EP]: {Id: EP, Type: 'Episode', Name: 'Two', SeriesId: SHOW, SeriesName: 'Meta Show', ParentIndexNumber: 1, IndexNumber: 2, ProviderIds: {}, UserData: {PlayedPercentage: 40}},
  [EP_HELD]: {Id: EP_HELD, Type: 'Episode', Name: 'One', SeriesId: SHOW, SeriesName: 'Meta Show', ParentIndexNumber: 1, IndexNumber: 1, ProviderIds: {}, UserData: {Played: true}},
  [SHOW]: {Id: SHOW, Type: 'Series', Name: 'Meta Show', ProviderIds: {Tmdb: '1399'}},
  // Played only once Trakt history is connected.
  [FILM]: {Id: FILM, Type: 'Movie', Name: 'Scrobbled Movie', ProviderIds: {Tmdb: '27205', Imdb: 'tt1375666'}},
  [LEFT]: {Id: LEFT, Type: 'Movie', Name: 'Left Running', ProviderIds: {Tmdb: '550', Imdb: 'tt0137523'}},
  [EP3]: {Id: EP3, Type: 'Episode', Name: 'Three', SeriesId: SHOW, SeriesName: 'Meta Show', ParentIndexNumber: 1, IndexNumber: 3, ProviderIds: {}},
  // A film whose id on her server says TMDB 603 (see unpacked in here.ts), and another she finishes after it.
  [MATRIX]: {Id: MATRIX, Type: 'Movie', Name: 'The Matrix', ProviderIds: {Tmdb: '603'}}, [OTHER]: {Id: OTHER, Type: 'Movie', Name: 'Another Film', ProviderIds: {}},
};
/* The right file first (worker/versions.ts, front.ts): stand-ins for the version lists recorded on 2026-11-29 through a test hub,
   as an app was offered them for an episode, with the file names, measured lengths and running times seen then. The ids, links
   and keys are made up. Each show's episodes are listed as her server lists them (GET /Shows/{show}/Episodes), with made-up air
   dates inside the years the show ran. Each version: its file, its measured length in minutes (0: none), whether it is the right
   file (true), the wrong one (false) or cannot be told (null), and `by` 'name' for a link that carries the file in its
   torrent_name value with the show's name in `name`, as many sources' links do. `first`: the version that should come first. */
const packedId = (kind, tmdb, season = 0xffff, episode = 0xffff, from = 2) => {
  const bytes = new Uint8Array(16); bytes[0] = 0xa1; bytes[1] = (kind << 4) | from; bytes[2] = kind === 1 ? 1 : 2;
  for (let at = 8, rest = tmdb; at >= 3; at--, rest = Math.floor(rest / 256)) bytes[at] = rest % 256;
  bytes[9] = season >> 8; bytes[10] = season & 255; bytes[11] = episode >> 8; bytes[12] = episode & 255; bytes[13] = 1;
  const hex = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
const SHOWS = {
  'Dark Matter (2024)': {tmdb: 990101, name: 'Dark Matter', runtime: 55, years: [2024, 2026], seasons: [['Are You Happy in Your Life?', 'Trip of a Lifetime', 'The Box', 'The Corridor', 'Worldless', 'Superposition', 'In the Fires of Dead Stars', 'Jupiter', 'Entanglement'], ['A Quiet Life', 'A Perfect World', 'Doors Left Open', 'The Other Road', 'Love and Be Loved']]},
  'Dark Matter (2015)': {tmdb: 990102, name: 'Dark Matter', runtime: 45, years: [2015, 2017], seasons: [['Episode One', 'Episode Two', 'Episode Three', 'Episode Four', 'Episode Five'], ['Welcome to Your New Home', 'Kill Them All']]},
  'Phineas and Ferb': {tmdb: 990103, name: 'Phineas and Ferb', runtime: 11, years: [2007, 2025], seasons: [['Rollercoaster', 'Lawn Gnome Beach Party of Terror!', 'Flop Starz', 'The Fast and the Phineas', 'Lights, Candace, Action!', 'Raging Bully', 'Candace Loses Her Head', 'I, Brobot', 'Run Away Runway', 'The Magnificent Few', "S'Winter", 'Jerk de Soleil', 'Are You My Mummy?', 'Ready for the Bettys', 'Toy to the World', 'Greece Lightning', 'Leave the Busting to Us!', 'Crack That Whip', 'The Best Lazy Day Ever', 'Got Game?', "It's About Time!"]]},
  'One Piece (1999)': {tmdb: 990104, name: 'One Piece', runtime: 25, years: [1999, 2026], seasons: [["I'm Luffy! The Man Who's Gonna Be King of the Pirates!", 'Enter the Great Swordsman! Pirate Hunter Roronoa Zoro!', "Morgan versus Luffy! Who's This Beautiful Young Girl?"]]},
  'Shōgun (2024)': {tmdb: 990106, name: 'Shōgun', runtime: 70, years: [2024, 2026], seasons: [['Anjin', 'Servants of Two Masters', 'Tomorrow Is Tomorrow']]},
  'Frieren': {tmdb: 990107, name: "Frieren: Beyond Journey's End", runtime: 24, years: [2023, 2026], seasons: [['The Journey’s End', 'It Didn’t Have to Be Magic...'], ['A Real Hero', 'The Second Test']]},
};
const VERSION_CASES = [
  {what: 'Dark Matter (2024) S2E5: the other show’s 43-minute library file was first', show: 'Dark Matter (2024)', season: 2, episode: 5, first: 2, versions: [
    ['Dark Matter S02E05 1080p WEBRip 10Bit DDP5 1 HEVC-d3g.mkv', 43, false], ['Dark.Matter.2015.S02E05.720p.HDTV.x264-KILLERS.mkv', 0, false],
    ['Dark.Matter.2024.S02E05.1080p.10bit.WEBRip.6CH.x265.HEVC-PSA.mkv', 55, true], ['Dark.Matter.S02E05.Love.and.Be.Loved.2160p.ATVP.WEB-DL.DDP5.1.mkv', 0, true], ['Dark.Matter.S02E05.1080p.WEB.h264-ETHEL.mkv', 54, true]]},
  {what: 'Dark Matter (2015) S1E2: the newer show’s library file was first', show: 'Dark Matter (2015)', season: 1, episode: 2, first: 1, versions: [
    ['Dark.Matter.S01E02.Trip.of.a.Lifetime.1080p.ATVP.WEB-DL.ITA.ENG.DDP5.1.Atmos.DV.HDR.H.265-G66.mkv', 54, false], ['Dark.Matter.S01E02.1080p.WEB-DL.DD5.1.mkv', 0, null, 'name'],
    ['Dark.Matter.2015.S01E02.720p.HDTV.x264.mkv', 44, true]]},
  // Not caught, and so left as it came: no year, a length inside the margin, and only the newer show's episode title in its name
  // (the other show's titles would be a second look-up).
  {what: 'Dark Matter (2015) S1E1: the newer show’s library file, with nothing in it that says so, stays first', show: 'Dark Matter (2015)', season: 1, episode: 1, first: 0, versions: [
    ['Dark.Matter.S01E01.Are.You.Happy.in.Your.Life.1080p.ATVP.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-G66.mkv', 46, false], ['Dark.Matter.2015.S01E01.Episode.One.1080p.WEB-DL.mkv', 44, true]]},
  {what: 'Phineas and Ferb S1E7: a two-story library file of other stories was first', show: 'Phineas and Ferb', season: 1, episode: 7, first: 1, versions: [
    ['Phineas and Ferb - S01E07-08 - Are You My Mummy + Flop Starz - [WEBRip-1080p x265] [AAC 2.0].mkv', 23, false], ['Phineas and Ferb (2007) S01E07 - Candace Loses Her Head.1080p.H265.AAC.2CH-MNKYDDL.mkv', 9, true],
    ['Phineas.and.Ferb.S01E07.Its.About.Time.WEB-DL.1080p.Ukr.Eng.mkv', 23, false, 'name'], ['Phineas.and.Ferb.S01E07.It_s.About.Time.720p.WEB-DL.RUS.ENG.mkv', 0, false, 'name'],
    ['Phineas.And.Ferb.S01E07E08.WEBRip.x264-ION10.mp4', 0, false], ['Phineas.and.Ferb.S01E07.Candace.Loses.Her.Head.480p.mkv', 11, true]]},
  {what: 'Phineas and Ferb S1E3: two stories in one file were first', show: 'Phineas and Ferb', season: 1, episode: 3, first: 1, versions: [
    ['Phineas and Ferb - S01E03-04 - The Fast and the Phineas + Lawn Gnome Beach Party of Terror - [WEBRip-1080p x265] [AAC 2.0].mkv', 23, false], ['Phineas and Ferb (2007) S01E03 - Flop Starz.1080p.H265.AAC.2CH-MNKYDDL.mkv', 11, true]]},
  {what: 'One Piece (1999) S1E1: the live-action show’s 64-minute file was first', show: 'One Piece (1999)', season: 1, episode: 1, first: 2, versions: [
    ['ONE.PIECE.S01E01.1080p.NF.WEB-DL.DD+5.1.Atmos.H.264-No1.mkv', 64, false], ['One.Piece.2023.S01E01.Romance.Dawn.720p.mkv', 61, false], ['One Piece - 001 - I am Luffy [1080p].mkv', 24, true], ['One.Piece.S01E01.DVDRip.480p.x265.mkv', 0, null, 'name']]},
  {what: 'Shōgun (2024) S1E1: nothing wrong, nothing moves', show: 'Shōgun (2024)', season: 1, episode: 1, first: 0, versions: [
    ['Shogun.2024.S01E01.Anjin.2160p.DSNP.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-FLUX.mkv', 70, true], ['Shogun.2024.S01E01.1080p.WEB.H264-SuccessfulCrab.mkv', 69, true], ['Shogun.S01E01.720p.HEVC.x265-MeGusta.mkv', 0, true]]},
  {what: 'Frieren S2E1 named “S2 - 01”: not two episodes, nothing moves', show: 'Frieren', season: 2, episode: 1, first: 0, versions: [
    ['[SubsPlease] Sousou no Frieren S2 - 01 (1080p) [ABCD1234].mkv', 24, true], ['Frieren S02E01-1080p WEB x264.mkv', 24, true]]},
];
// A film (none were in the recorded lists): the same film's 1998 namesake, a sample with no length, one in a Sample folder, and
// a 90-minute file with nothing to explain it. Its extended cut and its IMAX cut run longer by design, and keep their places.
const FILM_CASE = {what: 'a film: its 1998 namesake, two samples and a file far too short go below the film; its other cuts keep their places', id: packedId(1, 990105), name: 'The Film', year: 2024, runtime: 124, first: 1, versions: [
  ['The.Film.1998.1080p.BluRay.x264-OLD.mkv', 0, false], ['The.Film.2024.Extended.Cut.2160p.UHD.BluRay.mkv', 151, true], ['The.Film.2024.1080p.BluRay.x264-GROUP.sample.mkv', 0, false], ['The.Film.2024.1080p.WEB-DL.DDP5.1.H.264-GROUP.mkv', 124, true],
  ['Sample/The.Film.2024.2160p.UHD.BluRay.mkv', 0, false], ['The.Film.2024.720p.WEBRip.x264.mkv', 90, false], ["The Film (2024) Director's Cut IMAX 1080p.mp4", 140, true], ['The Film (2024) 720p.mp4', 123, true]]};
const linkOf = ([file, , , by]) => by === 'name' ? `https://addon.test/play/k1/stream?name=${encodeURIComponent('The Show')}&torrent_name=${encodeURIComponent(file)}` : `https://addon.test/play/k1/${file.split('/').map(encodeURIComponent).join('/')}`;
const fileOf = path => {const at = new URL(path); return at.searchParams.get('torrent_name') ?? at.pathname.split('/').slice(3).map(decodeURIComponent).join('/');};
// Her server's side, kept by title id: the versions in its own order (the first carries the title's own id, the rest an id of their
// own, as AIOStreams gives them), the title's details, and her show lists. `asked`: each show list asked for, by show id.
const VERSIONS = new Map(), SHOW_LISTS = new Map(), versionsSeen = {shows: [], streams: [], playbackBodies: []};
for (const [title, show] of Object.entries(SHOWS)) {
  const id = packedId(2, show.tmdb), all = show.seasons.flatMap((names, at) => names.map((name, n) => ({season: at + 1, episode: n + 1, name}))), span = show.years[1] - show.years[0];
  SHOW_LISTS.set(id, all.map(({season, episode, name}, n) => ({Id: packedId(4, show.tmdb, season, episode), Type: 'Episode', Name: name, SeriesName: show.name, SeriesId: id, ParentIndexNumber: season, IndexNumber: episode, RunTimeTicks: show.runtime * 6e8, PremiereDate: `${show.years[0] + Math.round(span * n / Math.max(1, all.length - 1))}-03-01T00:00:00.0000000Z`})));
  show.id = id; show.title = title;
}
for (const one of VERSION_CASES) one.id = packedId(4, SHOWS[one.show].tmdb, one.season, one.episode);
// Shows packed by their IMDb id, as AIOMetadata packs most titles (here.ts, `from` 1), whose episodes name the show with a year or
// a country where the show's own item does not: the hub searches TMDB by the item's name (front.ts, kinOf). TMDB lists another
// show under Dark's name (the stand-in below); Bridge's answer is kept already; TMDB has nothing for Kingdom's search. Each is
// asked for S1E2, with versions as AIOStreams gives them: `audio` their audio languages.
const KIN_SHOWS = {Dark: {imdb: 5753856, tmdb: 70523, series: 'Dark (2017)', versions: [['Home.Before.Dark.S01E02.1080p.WEB.mkv', 50, ['eng']], ['Dark.S01E02.German.1080p.WEB.mkv', 52, ['ger']], ['Dark.S01E02.1080p.NF.WEB-DL.mkv', 52, ['ger', 'eng']]]},
  'The Bridge': {imdb: 1733785, tmdb: 45016, series: 'The Bridge (2011)', versions: [['Under.the.Bridge.S01E02.1080p.mkv', 58, ['eng']], ['The.Bridge.S01E02.1080p.mkv', 58, ['swe']], ['The.Bridge.S01E02.720p.mkv', 58, ['swe', 'eng']]]},
  Kingdom: {imdb: 6611916, tmdb: 70593, series: 'Kingdom (2019)', versions: [['Kingdom.S01E02.1080p.mkv', 50, ['kor']], ['Kingdom.S01E02.720p.mkv', 51, ['kor']]]}};
for (const [name, show] of Object.entries(KIN_SHOWS)) {
  Object.assign(show, {id: packedId(2, show.imdb, 0xffff, 0xffff, 1), episode: packedId(4, show.imdb, 1, 2, 1)});
  SHOWS[name] = {tmdb: show.tmdb, name: show.series, runtime: 52, years: [2017, 2020], seasons: [['Secrets', 'Lies', 'Past and Present']], id: show.id, title: name};
  SHOW_LISTS.set(show.id, ['Secrets', 'Lies', 'Past and Present'].map((title, n) => ({Id: packedId(4, show.imdb, 1, n + 1, 1), Type: 'Episode', Name: title, SeriesName: show.series, SeriesId: show.id, ParentIndexNumber: 1, IndexNumber: n + 1, RunTimeTicks: 52 * 6e8, PremiereDate: '2017-12-01T00:00:00.0000000Z'})));
  HELD[show.id] = {Id: show.id, Type: 'Series', Name: name, ProviderIds: {Tmdb: String(show.tmdb), Imdb: `tt${String(show.imdb).padStart(7, '0')}`}};
  VERSIONS.set(show.episode, {item: {id: show.episode, show: name, season: 1, episode: 2}, sources: show.versions.map(([file, length, audio], n) => ({Id: n === 0 ? show.episode : `ms${n}${show.episode.slice(-6)}`, Name: `⚡ 🚀 1080p\n🎬 ${name} · S01 E02`, Path: `https://addon.test/play/k1/${file}`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', RunTimeTicks: length * 6e8, MediaStreams: audio.map((Language, Index) => ({Type: 'Audio', Index, Codec: 'eac3', Language}))}))});
}
for (const item of [...VERSION_CASES, FILM_CASE]) {
  VERSIONS.set(item.id, {item, sources: item.versions.map((version, n) => ({Id: n === 0 ? item.id : `ms${String(n).padStart(3, '0')}${item.id.slice(-6)}`, Name: `Version ${n + 1}`, Path: linkOf(version), Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', ...(version[1] ? {RunTimeTicks: version[1] * 6e8} : {})}))});
}
// Trakt: single-use refresh tokens, and every call as Ada logged. Each title above runs 6000 seconds. `refuse` turns that many
// writes away with a 429, as Trakt's Cloudflare does to the shared addresses Workers call from; `refuseReads` does it to reads.
// `retryAfter`: the seconds a refusal says to wait (Retry-After); 0 for one second, as every 429 in prod's logs of 1-4 Dec 2026
// said a time. `noRetryAfter`: refusals say none. (The hub waits for the whole site after any of them: trakt.ts, traktPause.)
// `pace`: as Trakt's own limit of one write a second per person: a write within that many milliseconds of the last one taken is
// turned away (429, Retry-After 1), so a burst only gets through one at a time.
// `times`: when each write was taken (Date.now()), beside `calls`. `unknown`: IMDb ids Trakt does not know, so a watchlist add of
// one comes back in its `not_found` list, as Trakt echoes what it could not find, and is not added.
// `activity`: what Trakt's /sync/last_activities says changed last (sync.ts reads it first).
// `watched`: every show she watched, each with its seasons, and each episode with when it was last watched (/sync/watched/shows,
// level.ts), and `watchedMovies` every film; /shows/<Trakt id>/progress/watched gives one show's `last_episode`. `big`: the list of
// shows comes back over a megabyte long.
const trakt = {calendar: {shows: [], dvd: []}, hidden: {progress_watched: [], dropped: []}, activity: {movies: {watched_at: '2020-01-01T00:00:00.000Z', paused_at: '2020-01-01T00:00:00.000Z'}, episodes: {watched_at: '2020-01-01T00:00:00.000Z', paused_at: '2020-01-01T00:00:00.000Z'}}, history: [], watched: [], playback: null, watchlist: null, calls: [], reads: [], issued: 0, valid: new Set(), refresh: '', expiresIn: 7 * 86400, refreshed: [], revoked: [], stop: 201, refuse: 0, refused: [], refuseReads: false, retryAfter: 0, pace: 0, lastWrite: 0, times: [], unknown: new Set(), removals: [], added: [], playId: 5000};
// The hub keeps Trakt's paused list a few minutes: a test that changes the list has the kept one forgotten, as if time had passed.
let paused = null;
Object.defineProperty(trakt, 'playback', {get: () => paused, set: value => {paused = value; try {sql("DELETE FROM rows_cache WHERE kind = 'playback'");} catch { /* before the database is there */ }}});
// What Ada's Trakt holds, for the rows the hub serves: a watchlist with a film, a show (twice: once by an episode) and a film known
// only by its TMDB id; 45 recommended films; one show with an episode to watch.
const film = n => ({title: `Film ${n}`, year: 2000, ids: {trakt: n, imdb: `tt${String(9000000 + n)}`, tmdb: 9000 + n}});
const WATCHLIST = [{type: 'movie', movie: {title: 'Meta Movie', ids: {imdb: 'tt0133093', tmdb: 603}}}, {type: 'show', show: {title: 'Meta Show', ids: {imdb: 'tt0944947', tmdb: 1399}}},
    {type: 'episode', episode: {season: 1, number: 1}, show: {title: 'Meta Show', ids: {imdb: 'tt0944947', tmdb: 1399}}}, {type: 'movie', movie: {title: 'Fight Club', ids: {imdb: null, tmdb: 550}}}, {type: 'movie', movie: {title: 'No ids', ids: {}}}];
// Her Trakt history, newest first (set by the tests below), and her MDBList: plays per title, and what it lists as watched lately.
const DAY = 86400, ago = days => new Date((Math.floor(Date.now() / 1000) - Math.round(days * DAY)) * 1000).toISOString();
const MOVIE = {inception: {title: 'Inception', ids: {imdb: 'tt1375666', tmdb: 27205}}, fight: {title: 'Fight Club', ids: {imdb: 'tt0137523', tmdb: 550}}, pulp: {title: 'Pulp Fiction', ids: {imdb: 'tt0110912', tmdb: 680}},
  gump: {title: 'Forrest Gump', ids: {imdb: 'tt0109830', tmdb: 13}}, knight: {title: 'The Dark Knight', ids: {imdb: 'tt0468569', tmdb: 155}}, heat: {title: 'Heat', ids: {imdb: 'tt0113277', tmdb: 949}}};
const BB = {title: 'Breaking Bad', ids: {imdb: 'tt0903747', tmdb: 1396}};
// `all`: every call made to MDBList, as its method and address without the key.
const lists = {plays: {}, recent: {movies: [], shows: [], episodes: []}, second: null, more: [], refuse: false, playback: null, watchlist: [], reads: [], all: [], saved: [], activity: {}, dropped: []};
const READS = {
  '/sync/watchlist/all/added/desc': () => trakt.watchlist ?? WATCHLIST,
  '/sync/history': () => trakt.history,
  // Every film and show she watched, as Trakt lists them whole (no pages): each show with its seasons and episodes.
  '/sync/watched/movies': () => trakt.watchedMovies ?? [],
  '/sync/watched/shows': () => trakt.watched.map(({none: _, ...entry}) => entry),
  '/sync/playback': () => trakt.playback ?? [],
  '/recommendations/movies': Array.from({length: 45}, (_, n) => film(n + 1)),
  '/recommendations/shows': [{title: 'Breaking Bad', ids: {imdb: 'tt0903747', tmdb: 1396}}],
  '/sync/progress/up_next': () => trakt.upNext ?? [{show: {title: 'Breaking Bad', ids: {imdb: 'tt0903747', tmdb: 1396}}, progress: {aired: 62, completed: 10}}],
  // The shows she hid from her progress on Trakt, and the ones she dropped (New for you leaves both out).
  '/users/hidden/progress_watched': () => trakt.hidden.progress_watched, '/users/hidden/dropped': () => trakt.hidden.dropped,
  // Her own lists (one private), one she liked, and what her private list holds, in its own order.
  '/users/me/lists': [{name: 'Heist nights', privacy: 'private', item_count: 2, ids: {trakt: 501, slug: 'heist-nights'}}],
  '/users/likes/lists': [{type: 'list', list: {name: 'Liked one', privacy: 'public', item_count: 1, ids: {trakt: 777}}}],
  '/users/me/lists/501/items': [{type: 'movie', movie: MOVIE.pulp}, {type: 'show', show: BB}],
  '/lists/777/items': [{type: 'person', person: {name: 'Someone'}}, {type: 'movie', movie: {...MOVIE.gump, votes: 40}}, {type: 'show', show: {...BB, votes: 900}}],
};
// Lists anyone may look up on Trakt with the site's app alone: one public, one private.
const PUBLIC = {'/users/someone/lists/heist': {name: 'Heist classics', privacy: 'public', item_count: 9, ids: {trakt: 9001}}, '/users/someone/lists/secret': {name: 'Secret', privacy: 'private', item_count: 3, ids: {trakt: 9002}}};
const issue = () => {const n = ++trakt.issued; trakt.valid.add(`trakt-access-${n}`); trakt.refresh = `trakt-refresh-${n}`; return {access_token: `trakt-access-${n}`, refresh_token: trakt.refresh, expires_in: trakt.expiresIn, created_at: Math.floor(Date.now() / 1000), token_type: 'bearer', scope: 'public'};};
// A 429 as Trakt gives it (above).
const tooMany = answer => {answer.writeHead(429, {'content-type': 'application/json', ...(trakt.noRetryAfter ? {} : {'retry-after': String(trakt.retryAfter || 1)})}); return answer.end('{}');};
function traktAnswer(request, path, body, send, answer) {
  // Renewing and revoking, on Trakt's sign-in host: plain JSON. Renewing takes a moment, so reports that arrive together find it under way.
  if (path.startsWith('/oauth/')) {
    if (request.headers['content-type'] !== 'application/json' || !request.headers['user-agent'] || body.client_id !== 'local-trakt-client' || body.client_secret !== undefined) return send(403, {});
    if (path === '/oauth/token') {trakt.refreshed.push(body); if (body.refresh_token !== trakt.refresh) return send(400, {error: 'invalid_grant'}); trakt.expiresIn = 7 * 86400; return new Promise(done => setTimeout(done, 300)).then(() => send(200, issue()));}
    if (path === '/oauth/revoke') {trakt.revoked.push(body); trakt.valid.delete(body.token); return send(200, {});}
    return send(404, {});
  }
  if (request.headers['trakt-api-key'] !== 'local-trakt-client' || request.headers['trakt-api-version'] !== '2' || !request.headers['user-agent'] || request.headers['content-type'] !== 'application/json') return send(403, {});
  const auth = (request.headers.authorization ?? '').replace('Bearer ', '');
  if (!auth && PUBLIC[path]) {trakt.reads.push({where: path}); return send(200, PUBLIC[path]);}
  if (!auth && path.startsWith('/users/')) return send(404, {});
  if (!trakt.valid.has(auth)) return send(401, {});
  // (When each call of anyone's came, read or write, taken or not.)
  (trakt.when ??= []).push(Date.now());
  if (path === '/users/settings') return send(200, {user: {username: 'adatrakt'}});
  // Reads for the rows the hub serves. Kept apart from the calls that write, which the tests below count exactly.
  const [where, query] = path.split('?');
  if (request.method === 'GET' && where === '/sync/last_activities') {trakt.reads.push({where, auth}); return trakt.refuseReads ? tooMany(answer) : send(200, trakt.activity);}
  // Her calendars (New for you): new episodes of her shows, and films on her watchlist as they come out to watch at home, for the
  // days asked for, 33 at most as Trakt allows.
  const calendar = request.method === 'GET' && /^\/calendars\/my\/(shows|dvd)\/(\d{4}-\d\d-\d\d)\/(\d+)$/.exec(where);
  if (calendar) {
    trakt.reads.push({where: `/calendars/my/${calendar[1]}`, query: `${calendar[2]}/${calendar[3]}`, auth}); if (trakt.refuseReads) return tooMany(answer);
    const from = Date.parse(calendar[2]), to = from + Number(calendar[3]) * 86400e3;
    return Number(calendar[3]) > 33 ? send(400, {}) : send(200, trakt.calendar[calendar[1]].filter(item => {const at = Date.parse(item.first_aired ?? item.released); return at >= from && at < to;}));
  }
  // One show's progress, as Trakt works it out: specials left out unless asked for, and `last_episode` the latest aired episode
  // she watched, or with last_activity=watched the one she watched most lately (the highest of those watched at the same moment).
  // null for a show Trakt has no such episode for (`none`).
  const progress = request.method === 'GET' && /^\/shows\/(\d+)\/progress\/watched$/.exec(where);
  if (progress) {
    trakt.reads.push({where: '/shows/progress/watched', query, auth}); if (trakt.refuseReads) return tooMany(answer);
    const entry = trakt.watched.find(item => item.show.ids.trakt === Number(progress[1])), ask = new URLSearchParams(query ?? ''); if (!entry) return send(404, {});
    const seasons = entry.seasons.filter(season => season.number > 0 || ask.get('specials') === 'true'), all = seasons.flatMap(season => season.episodes.map(episode => ({season: season.number, number: episode.number, at: Date.parse(episode.last_watched_at)})));
    const nth = episode => episode.season * 10000 + episode.number, last = all.sort((a, b) => (ask.get('last_activity') === 'watched' ? b.at - a.at : 0) || nth(b) - nth(a))[0];
    return send(200, {aired: all.length, completed: all.length, last_watched_at: all.length ? new Date(Math.max(...all.map(episode => episode.at))).toISOString() : null, reset_at: null, next_episode: null,
      seasons: seasons.map(season => ({number: season.number, aired: season.episodes.length, completed: season.episodes.length, episodes: season.episodes.map(episode => ({number: episode.number, completed: true, last_watched_at: episode.last_watched_at}))})),
      last_episode: last && !entry.none ? {season: last.season, number: last.number, title: 'An episode', ids: {trakt: 1}} : null});
  }
  // As Trakt answers now (2026-12-02): every show, without its seasons.
  if (request.method === 'GET' && where === '/sync/watched/shows' && trakt.bare) {trakt.reads.push({where, query, auth}); return send(200, trakt.watched.map(({none: _, seasons: __, ...entry}) => entry));}
  if (request.method === 'GET' && where === '/sync/watched/shows' && trakt.big) {trakt.reads.push({where, query, auth}); answer.writeHead(200, {'content-type': 'application/json'}); return answer.end(`[${' '.repeat(1_100_000)}]`);}
  // One kind of her history (films or episodes), each play with its history id, between `start_at` and `end_at`: what the hub
  // added by a tick (`added`, below), newest first. Read to find the one play a tick made here added (front.ts, ticked).
  const kind = request.method === 'GET' && /^\/sync\/history\/(movies|episodes)$/.exec(where);
  if (kind) {
    trakt.reads.push({where, query, auth}); if (trakt.refuseReads) return tooMany(answer);
    // `failReads`: that many of these reads meet a fault on Trakt's side first (a 503, which sets no wait).
    if (trakt.failReads > 0) {trakt.failReads--; return send(503, {});}
    const ask = new URLSearchParams(query ?? ''), from = Date.parse(ask.get('start_at') ?? '') || 0, to = Date.parse(ask.get('end_at') ?? '') || Infinity;
    const all = trakt.added.filter(play => play.type === (kind[1] === 'movies' ? 'movie' : 'episode') && Date.parse(play.watched_at) >= from && Date.parse(play.watched_at) <= to).sort((a, b) => Date.parse(b.watched_at) - Date.parse(a.watched_at)), limit = Number(ask.get('limit')) || 100, page = Number(ask.get('page')) || 1;
    answer.writeHead(200, {'content-type': 'application/json', 'x-pagination-page-count': String(Math.max(1, Math.ceil(all.length / limit)))}); return answer.end(JSON.stringify(all.slice((page - 1) * limit, page * limit)));
  }
  // Her paused spots of one kind (films or episodes), each with its playback id, as Trakt lists them: read to find the one an app
  // cleared from Continue Watching (trakt.ts, unpause).
  const spots = request.method === 'GET' && /^\/sync\/playback\/(movies|episodes)$/.exec(where);
  if (spots) {trakt.reads.push({where, query, auth}); if (trakt.refuseReads) return tooMany(answer); return send(200, (trakt.playback ?? []).filter(spot => spot.type === (spots[1] === 'movies' ? 'movie' : 'episode')));}
  if (request.method === 'GET' && READS[where]) {
    trakt.reads.push({where, query, auth}); if (trakt.refuseReads) return tooMany(answer);
    // Paged as Trakt pages, by `page` and `limit` with its page count; history between `start_at` and `end_at`.
    const ask = new URLSearchParams(query ?? ''), from = Date.parse(ask.get('start_at') ?? '') || 0, to = Date.parse(ask.get('end_at') ?? '') || Infinity;
    const all = (typeof READS[where] === 'function' ? READS[where]() : READS[where]).filter(item => !item.watched_at || (Date.parse(item.watched_at) >= from && Date.parse(item.watched_at) <= to));
    const limit = Number(ask.get('limit')) || 100, page = Number(ask.get('page')) || 1;
    answer.writeHead(200, {'content-type': 'application/json', 'x-pagination-page': String(page), 'x-pagination-page-count': String(Math.max(1, Math.ceil(all.length / limit)))});
    return answer.end(JSON.stringify(ask.has('page') ? all.slice((page - 1) * limit, page * limit) : all));
  }
  // A list of hers, or one she liked, that is not there (deleted, or made private, on Trakt): 404, as Trakt answers.
  if (request.method === 'GET' && /^\/(users\/me\/)?lists\/\d+\/items$/.test(where)) {trakt.reads.push({where, query, auth}); return send(404, {});}
  if (trakt.refuse > 0) {trakt.refuse--; trakt.refused.push({path, body}); return tooMany(answer);}
  // `hold`: the next history write is held that long before Trakt takes it, as one slow to arrive (a new connection, a busy line).
  if (trakt.hold > 0 && path === '/sync/history') {const ms = trakt.hold; trakt.hold = 0; return new Promise(done => setTimeout(done, ms)).then(() => traktAnswer(request, path, body, send, answer));}
  if (trakt.pace && Date.now() - trakt.lastWrite < trakt.pace) {trakt.refused.push({path, body}); return tooMany(answer);}
  // (A removal by DELETE is kept with its method, as no other call here is one.)
  trakt.lastWrite = Date.now(); trakt.times.push(trakt.lastWrite); trakt.calls.push({path: request.method === 'DELETE' ? `DELETE ${path}` : path, body, auth});
  // A paused spot removed by its id (DELETE /sync/playback/{id}): 204, or 404 for one she does not have.
  const unpaused = request.method === 'DELETE' && /^\/sync\/playback\/(\d+)$/.exec(path);
  if (unpaused) {const id = Number(unpaused[1]), had = (trakt.playback ?? []).some(spot => spot.id === id); trakt.playback = (trakt.playback ?? []).filter(spot => spot.id !== id); answer.writeHead(had ? 204 : 404); return answer.end();}
  // A show dropped, or taken off her dropped shows, as Trakt's docs give the calls (POST /users/hidden/dropped and its /remove:
  // shows by their ids): kept in her hidden list, which the hub reads for her rows.
  if (path === '/users/hidden/dropped' || path === '/users/hidden/dropped/remove') {
    const same = (a, b) => (!!a.imdb && a.imdb === b.imdb) || (!!a.tmdb && a.tmdb === b.tmdb), shows = body.shows ?? [];
    if (path.endsWith('/remove')) {const before = trakt.hidden.dropped.length; trakt.hidden.dropped = trakt.hidden.dropped.filter(entry => !shows.some(show => same(show.ids, entry.show.ids))); return send(200, {deleted: {shows: before - trakt.hidden.dropped.length}, not_found: {shows: []}});}
    for (const show of shows) if (!trakt.hidden.dropped.some(entry => same(show.ids, entry.show.ids))) trakt.hidden.dropped.push({hidden_at: new Date().toISOString(), type: 'show', show: {title: 'Dropped', ids: show.ids}});
    return send(201, {added: {shows: shows.length}, not_found: {shows: []}});
  }
  // Her watchlist, added to and removed from as Trakt's docs give the two calls: movies and shows by their ids; 201 with what was
  // added (listed now) or was there already, 200 with what was deleted. Only once a test has given her a watchlist of its own.
  if (path === '/sync/watchlist' || path === '/sync/watchlist/remove') {
    const all = [...(body.movies ?? []).map(movie => ['movie', movie]), ...(body.shows ?? []).map(show => ['show', show])], list = trakt.watchlist ?? [];
    const lost = all.filter(([, media]) => trakt.unknown.has(media.ids?.imdb)), sent = all.filter(item => !lost.includes(item)), notFound = {movies: lost.filter(([type]) => type === 'movie').map(([, media]) => media), shows: lost.filter(([type]) => type === 'show').map(([, media]) => media)};
    const same = ([type, media]) => entry => entry.type === type && ((media.ids?.imdb && entry[type].ids.imdb === media.ids.imdb) || (media.ids?.tmdb && entry[type].ids.tmdb === media.ids.tmdb));
    const there = sent.filter(item => list.some(same(item))), count = items => ({movies: items.filter(([type]) => type === 'movie').length, shows: items.filter(([type]) => type === 'show').length});
    if (path === '/sync/watchlist') {
      if (trakt.watchlist) for (const [type, media] of sent.filter(item => !there.includes(item))) trakt.watchlist.unshift({type, [type]: {title: 'Hearted', ids: media.ids}, listed_at: new Date().toISOString()});
      return send(201, {added: count(sent.filter(item => !there.includes(item))), existing: count(there), not_found: notFound});
    }
    if (trakt.watchlist) trakt.watchlist = list.filter(entry => !sent.some(item => same(item)(entry)));
    return send(200, {deleted: count(there), not_found: notFound});
  }
  // Plays taken off her history, as Trakt's docs give the call (POST /sync/history/remove: films by their ids, episodes under
  // their show by season and number; every play of each goes; 200 with what was deleted). Each one that got through is kept
  // here for good, whatever a test does with `calls`, so the tests can say that nothing else ever sends one.
  if (path === '/sync/history/remove') {
    trakt.removals.push(body);
    // By history id, one play each; by a film's ids, or an episode's show, season and number, every play of it.
    const named = play => play.type === 'movie' ? (body.movies ?? []).some(movie => movie.ids?.tmdb === play.movie.ids.tmdb) : (body.shows ?? []).some(show => show.ids?.tmdb === play.show.ids.tmdb && (show.seasons ?? []).some(season => season.number === play.episode.season && (season.episodes ?? []).some(episode => episode.number === play.episode.number)));
    trakt.added = trakt.added.filter(play => !(body.ids ?? []).includes(play.id) && !named(play));
    return send(200, {deleted: {movies: body.movies?.length ?? 0, episodes: (body.shows ?? []).flatMap(show => (show.seasons ?? []).flatMap(season => season.episodes ?? [])).length}, not_found: {movies: [], shows: [], seasons: [], episodes: [], ids: []}});
  }
  // A history add (a tick): each film or episode is a play of its own, with a history id, kept as Trakt keeps it (to the second).
  if (path === '/sync/history') {
    // ("released", for an episode: Trakt's docs have it take the episode's first airing; kept here as the word.)
    const second = at => at === 'released' ? at : new Date(Math.floor(Date.parse(at) / 1000) * 1000).toISOString();
    for (const movie of body.movies ?? []) trakt.added.push({id: ++trakt.playId, watched_at: second(movie.watched_at), action: 'watch', type: 'movie', movie: {ids: movie.ids}});
    for (const show of body.shows ?? []) for (const season of show.seasons ?? []) for (const episode of season.episodes ?? []) trakt.added.push({id: ++trakt.playId, watched_at: second(episode.watched_at), action: 'watch', type: 'episode', episode: {season: season.number, number: episode.number}, show: {ids: show.ids}});
  }
  return send(path === '/scrobble/stop' ? trakt.stop : 201, {});
}
/* The stand-ins answer at two addresses (UP, and TWO below), as two servers of each kind would: a setup is kept on the one it was made
   on, and only that one answers for it. `dead`: '<server>:aiom' or '<server>:aios', that server's AIOMetadata or AIOStreams answers
   nothing (the connection is cut). `asked`: each call to either, as '<server>:<kind> <method> <path>'. `refuse`: {server, after, how},
   that server's AIOMetadata makes `after` setups more, then answers every one after with `how` (0: the connection is cut). */
const standIn = async (request, answer) => {
  const send = (status, body) => {answer.writeHead(status, {'content-type': 'application/json'}); answer.end(JSON.stringify(body));};
  let raw = ''; for await (const chunk of request) raw += chunk; const body = raw ? JSON.parse(raw) : {};
  const on = request.socket.localPort === STANDIN ? 'one' : 'two', kind = /^\/(api\/config|api\/own-page|api\/dashboard|(jellyfin|stremio)\/[0-9a-f]{8}-)/.test(request.url) ? 'aiom' : /^\/(api\/v1|jellyfin|stremio)\//.test(request.url) ? 'aios' : '';
  if (kind) fake.asked.push(`${on}:${kind} ${request.method} ${request.url.split('?')[0]}`);
  if (kind && fake.dead.has(`${on}:${kind}`)) return request.socket.destroy();
  // What a server says it is, as the hub asks before keeping its address (api.ts, setHost).
  if (request.url === '/api/config' && request.method === 'GET') return send(200, {addonVersion: '4.2.3'});
  // Whether people's own pages are on there (`ownPages` false: off), as AIOMetadata 4.2.3 says it (ownPage.ts, ownPageStatus).
  if (request.url === '/api/own-page/status') return send(200, {enabled: fake.ownPages !== false, hours: 12});
  // A setup's own page and its history, as AIOMetadata 4.2.3 has them (ownPage.ts, historyTransfer.ts; shapes as the server gave them, 4 Dec):
  // a session by the setup's password, the whole history as one file, and a file taken in as a job (202), its state asked after. The
  // history is the setup's own (`history` on it), what the server holds for that person; an import adds only, the newer state of a title
  // winning and a viewing never twice. Each call is noted in `fake.pages` ('<server> <what> <setup>'). `importAs`: the state a job is
  // left in ('running', 'failed'); `importRefuse`: what an import answers instead.
  const own = /^\/api\/own-page\/([0-9a-f-]{36})\/session$/.exec(request.url), board = /^\/api\/dashboard\/jellyfin\/([0-9a-f-]{36})\/(export|import)(\?apply=1)?$/.exec(request.url);
  if (own || board) {
    const uuid = (own ?? board)[1], home = fake.homes.get(uuid), what = own ? 'session' : `${request.method === 'GET' && board[2] === 'import' ? 'state' : board[2]}${board?.[3] ? '+apply' : ''}`; fake.pages.push(`${on} ${what} ${uuid}`);
    if (fake.ownPages === false) return send(own ? 404 : 401, {error: 'Personal Jellyfin pages are off on this server'});
    if (!home || (home.server ?? 'one') !== on) return send(own ? 401 : 404, {});
    if (own) return home.password === body.password ? send(200, {token: `page-${uuid}`, profiles: [{key: '', name: 'Main', locked: false, open: true}]}) : send(401, {});
    if (request.headers['x-own-page'] !== `page-${uuid}`) return send(401, {error: 'Sign in again'});
    if (board[2] === 'export') return send(200, {format: 'aiometadata-history', version: 1, exportedAt: new Date().toISOString(), profiles: [{key: '', name: 'Main'}], ...structuredClone(home.history ?? {playstate: [], watches: [], ratings: [], watchlist: [], dropped: []}), matches: [], playlists: []});
    if (request.method === 'GET') return send(200, {job: home.job ?? null});
    if (fake.importRefuse) return send(fake.importRefuse, {error: 'refused'});
    if (request.headers['content-type'] !== 'application/octet-stream' || body.format !== 'aiometadata-history') return send(400, {error: 'This is not a watch history export'});
    const held = home.history ??= {playstate: [], watches: [], ratings: [], watchlist: [], dropped: []};
    const keyOf = {playstate: row => row.videoId, watches: row => `${row.videoId}@${row.watchedAt}`, ratings: row => row.metaId, watchlist: row => row.metaId, dropped: row => row.metaId};
    let writes = 0;
    for (const [section, key] of Object.entries(keyOf)) for (const row of body[section] ?? []) {
      // (`unresolved`: titles this server cannot take in, as one it cannot find left a setup one short on 6 Dec.)
      if (fake.unresolved?.has(row.metaId)) continue;
      const at = held[section].findIndex(mine => key(mine) === key(row));
      if (at < 0) {held[section].push(row); writes++;} else if (section !== 'watches' && Date.parse(row.updatedAt) > Date.parse(held[section][at].updatedAt)) {held[section][at] = row; writes++;}
    }
    if (!board[3]) return send(200, {writes});
    home.job = {status: fake.importAs ?? 'done', done: writes, total: writes}; return send(202, {writes, job: {status: 'running'}});
  }
  if (request.url === '/api/v1/status') return send(200, {data: {settings: {protected: false, presets: ['custom', 'stremthruStore', 'torrentio', 'comet', 'meteor', 'stremthruTorz'].map(ID => ({ID}))}}});
  const [id, pass] = request.headers.authorization?.startsWith('Basic ') ? atob(request.headers.authorization.slice(6)).split(':') : [];
  const mine = () => fake.configs.get(id)?.password === pass && (fake.configs.get(id).server ?? 'one') === (request.socket.localPort === STANDIN ? 'one' : 'two') ? fake.configs.get(id) : null;
  // The address a hub calls when Home changes (worker/notice.ts; the test run sends every such call here, with the address's own
  // path). Each call is kept as it came. `status`: what it answers; 0 hangs up without answering; 302 sends it elsewhere.
  if (request.url.startsWith('/notice/')) {
    notice.calls.push({method: request.method, path: request.url, body: raw, headers: request.headers});
    if (!notice.status) return request.socket.destroy();
    answer.writeHead(notice.status, notice.status === 302 ? {location: `${UP}/notice/followed`} : {}); return answer.end();
  }
  if (request.url.startsWith('/trakt/')) return traktAnswer(request, request.url.slice(6), body, send, answer);
  if (request.url.startsWith('/mdblist/')) lists.all.push(`${request.method} ${request.url.split('?')[0]}`);
  // TMDB's public lists, by number: one with titles, one empty.
  if (request.url.startsWith('/tmdb3/list/')) {const id = request.url.split('/')[3].split('?')[0]; return !request.url.includes('api_key=good-tmdb-key') ? send(401, {}) : id === '8300' ? send(200, {name: 'Festival picks', item_count: 14}) : id === '8301' ? send(200, {name: 'Empty', item_count: 0}) : send(404, {});}
  // TMDB for For you, and FlixPatrol's public charts. Every ask is noted (`fake.tmdb`).
  // MDBList's public export of a list, by its user and name (no key): the ready-made rows' lists (worker/suggest.ts).
  if (request.url.startsWith('/mdbsite/lists/')) {const slug = request.url.slice(15).split('/json')[0]; return SITE_LISTS[slug] ? send(200, SITE_LISTS[slug]) : send(404, {});}
  // Wikidata and Wikipedia's page views, for Right now (worker/moments.ts).
  if (request.url.startsWith('/wikidata/')) {
    const ask = new URL(request.url, 'http://x').searchParams; fake.wiki.push(ask.get('action'));
    return ask.get('action') === 'wbgetclaims' ? send(200, {claims: {P570: fake.died[ask.get('entity')] ? [{mainsnak: {datavalue: {value: {time: `+${fake.died[ask.get('entity')]}T00:00:00Z`}}}}] : []}})
      : send(200, {entities: Object.fromEntries(ask.get('ids').split('|').map(id => [id, {sitelinks: {enwiki: {title: `Page ${id}`}}}]))});
  }
  const views = /^\/wikimedia\/.*\/Page_(Q\d+)\/daily\//.exec(request.url);
  if (views) {fake.wiki.push(views[1]); return send(200, {items: [...Array(36).fill(9000), ...(fake.talk[views[1]] ?? [9000, 9100])].map(views => ({views}))});}
  // Search (worker/search.ts): TMDB's export of its TV networks, Wikipedia's suggestions (none), and what TMDB says for a few searches
  // (FOUND, below), `findSlow` ms late when set.
  if (request.url.startsWith('/tmdbfiles/p/exports/tv_network_ids_')) {answer.writeHead(200, {'content-type': 'application/octet-stream'}); answer.end(gzipSync('{"id":49,"name":"HBO"}\n{"id":2,"name":"ABC"}\n')); return;}
  if (request.url.startsWith('/wikipedia/')) {const ask = new URL(request.url, 'http://x').searchParams; fake.wikipedia.push({search: ask.get('search'), agent: request.headers['user-agent']}); return send(200, [ask.get('search'), [], [], []]);}
  if (request.url.startsWith('/tmdb3/')) {
    const [where, query] = request.url.slice(7).split('?'), ask = new URLSearchParams(query ?? ''), found = FOUND(where, ask);
    if (found !== undefined) {fake.tmdb.push(where); if (fake.findSlow && !/^(genre|configuration|watch)\//.test(where)) await new Promise(done => setTimeout(done, fake.findSlow)); return found ? send(200, found) : send(404, {});}
  }
  if (request.url.startsWith('/tmdb3/')) {
    const [where, query] = request.url.slice(7).split('?'), ask = new URLSearchParams(query ?? ''); fake.tmdb.push(where); if (where.startsWith('discover/')) fake.searches.push(Object.fromEntries([...ask].filter(([name]) => name !== 'api_key')));
    // `tmdbDown`: TMDB asked, and not answering.
    if (fake.tmdbDown) return send(503, {});
    if (ask.get('api_key') !== 'good-tmdb-key') return send(401, {});
    // A search by a show's name (front.ts, kinOf): Dark's own entry, a longer name that holds it, and one with too few votes.
    if (where === 'search/tv') return ask.get('query') !== 'Dark' ? send(404, {}) : send(200, {page: 1, total_pages: 1, results: [{id: 70523, name: 'Dark', original_name: 'Dark', vote_count: 6400}, {id: 97175, name: 'Home Before Dark', original_name: 'Home Before Dark', vote_count: 250}, {id: 97176, name: 'Dark Winds', original_name: 'Dark Winds', vote_count: 2}]});
    // Under a limit no director here has a rated film.
    const answer = TMDB[where] ?? (where === 'discover/movie' ? {results: ask.get('with_crew') && ask.get('certification') ? [] : ask.get('with_crew') === '525' ? NOLAN : ask.get('with_cast') ? films(60000 + Number(ask.get('with_cast')) * 100, 12) : (ask.get('primary_release_date.lte') ?? '').startsWith('20') && ask.get('primary_release_date.gte')?.startsWith('20') && !ask.get('vote_count.gte') ? COMING() : ask.get('with_keywords') === '207317' ? XMAS : films(8000 + 100 * ((Number(ask.get('page')) || 1) - 1), 20)} : where === 'discover/tv' ? {results: films(8500, 20)} : /^person\/\d+\/movie_credits$/.test(where) && ask.has('language') ? {crew: films(8200, 8).map(item => ({...item, job: 'Director', vote_count: 900, popularity: 5}))} : null);
    return answer ? send(200, answer) : send(404, {});
  }
  // Every file has Netflix's two charts; the world's has HBO Max's films too, and the UK's Netflix's kids films and Prime Video's
  // overall chart (which mixes films and shows, so For you never offers it).
  const chart = /^\/flix\/([a-z-]+)\.json$/.exec(request.url);
  if (chart) {
    fake.flix.push(chart[1]);
    const of = (catalog_id, platform, from, media_type) => ({catalog_id, platform, entries: films(from, 10).map((item, n) => ({rank: n + 1, title: item.title, tmdb: {id: item.id, media_type}}))});
    return send(200, {region: chart[1], charts: [of('netflix.movies', 'Netflix', 7700, 'movie'), of('netflix.series', 'Netflix', 7800, 'tv'), ...(chart[1] === 'global' ? [of('hbo-max.movies', 'HBO Max', 7750, 'movie')] : []),
      ...(chart[1] === 'united-kingdom' ? [of('netflix.kids-movies', 'Netflix', 7650, 'movie'), of('amazon-prime.overall', 'Amazon Prime', 7660, 'movie')] : [])]});
  }
  if (request.url.startsWith('/tmdb')) return send(request.url.includes('api_key=good-tmdb-key') ? 200 : 401, {});
  // AIOMetadata's own Letterboxd lookup: the list's Letterboxd identifier, then the list through StremThru.
  if (request.url === '/api/letterboxd/extract-identifier') return /letterboxd\.com\/someone\/list\/noir\/$/.test(body.url) ? send(200, {identifier: 'aBc12', isWatchlist: false}) : send(404, {error: 'not found'});
  if (request.url === '/api/letterboxd/list') return body.identifier === 'aBc12' ? send(200, {data: {title: 'Noir essentials', items: [{id: 1}, {id: 2}]}}) : send(404, {});
  // AIOMetadata's own Trakt connection, as it describes a Token ID.
  if (request.url === '/api/oauth/token/info') {fake.tokenInfo = (fake.tokenInfo ?? 0) + 1; return send(404, {});}
  if (request.url.startsWith('/mdblist/user')) return send(request.url.includes('apikey=ada-mdblist-key') ? 200 : 403, {username: 'adalists'});
  if (request.url.startsWith('/mdblist/') && !request.url.includes('apikey=ada-mdblist-key')) return send(403, {});
  // Her own MDBList lists, and a public one looked up by its link.
  if (request.url.startsWith('/mdblist/lists/user?')) return send(200, [{id: 4242, name: 'Award winners', slug: 'award-winners', items: 60, mediatype: 'movie'}]);
  // The lists she liked on MDBList, and each list's best-known title (asked for as its first by votes on IMDb): one answered as a
  // single list, one split into movies and shows, the two shapes MDBList's reference gives.
  if (request.url.startsWith('/mdblist/lists/liked?')) {
    const all = lists.liked ?? [{id: 6161, name: 'Liked there', slug: 'liked-there', items: 5, mediatype: 'show', user_name: 'someone'}], ask = new URL(request.url, UP).searchParams, offset = Number(ask.get('offset')) || 0, limit = Math.min(50, Number(ask.get('limit')) || 50);
    return lists.noLiked ? send(500, {}) : send(200, {lists: all.slice(offset, offset + limit), pagination: {page: offset / limit + 1, limit, offset, total: all.length, has_more: offset + limit < all.length}});
  }
  const best = /^\/mdblist\/lists\/(\d+)\/items\?(.*)$/.exec(request.url);
  if (best) {
    const ask = new URLSearchParams(best[2]); if (ask.get('sort') !== 'imdbvotes' || ask.get('order') !== 'desc' || ask.get('limit') !== '1') return send(400, {});
    return best[1] === '4242' ? send(200, [{id: 680, rank: 1, title: 'Pulp Fiction', mediatype: 'movie', ids: {tmdb: 680}}]) : best[1] === '6161' ? send(200, {movies: [], shows: [{id: 1396, rank: 1, title: 'Breaking Bad', mediatype: 'show'}]}) : send(404, {});
  }
  if (request.url.startsWith('/mdblist/lists/someone/a-list?')) return send(200, [{id: 5151, name: 'A list', mediatype: 'show'}]);
  if (request.url.startsWith('/mdblist/sync/history/movie/tmdb/603')) return send(200, {plays: fake.watched.some(body => body.movies?.length) ? [{season_num: null}] : []});
  if (request.url.startsWith('/mdblist/sync/history/show/tmdb/1399')) return send(200, {plays: [{season_num: 1, episode_num: 1}]});
  if (request.url.startsWith('/mdblist/sync/playback')) return send(200, lists.playback ?? []);
  if (request.url.startsWith('/mdblist/') && lists.refuse) return send(503, {});
  const history = /^\/mdblist\/sync\/history\/(movie|show)\/tmdb\/(\d+)/.exec(request.url);
  if (history && lists.plays[`${history[1]}/${history[2]}`]) return send(200, {type: history[1], play_count: lists.plays[`${history[1]}/${history[2]}`].length, truncated: false, plays: lists.plays[`${history[1]}/${history[2]}`]});
  if (history) return send(200, {type: history[1], play_count: 0, truncated: false, plays: []});
  // When her watchlist and dropped shows last changed, and her dropped shows (since a moment, as MDBList's docs give it).
  if (request.url.startsWith('/mdblist/sync/last_activities')) return send(200, lists.activity);
  if (request.url.startsWith('/mdblist/sync/dropped?') && request.method === 'GET') {
    const since = Date.parse(new URL(request.url, UP).searchParams.get('since') ?? '') || 0;
    return send(200, {shows: lists.dropped.filter(row => Date.parse(row.dropped_at) >= since), pagination: {offset: 0, limit: 100, has_more: false}});
  }
  // MDBList's watched list in pages, as MDBList answers: `second`, when set, and each of `more` is a further page, asked for by the
  // cursor the page before it gave. (A cursor no page gave is turned away.)
  if (request.url.startsWith('/mdblist/sync/watched?') && request.method === 'GET') {
    lists.reads.push(request.url.split('?')[0]); const cursor = new URL(request.url, 'http://x').searchParams.get('cursor');
    const pages = [lists.recent, ...(lists.second ? [lists.second] : []), ...lists.more], n = cursor ? Number(/^page-(\d+)$/.exec(cursor)?.[1]) - 1 : 0; if (!pages[n]) return send(400, {});
    return send(200, n + 1 < pages.length ? {...pages[n], pagination: {has_more: true, next_cursor: `page-${n + 2}`}} : pages.length > 1 ? {...pages[n], pagination: {has_more: false}} : pages[n]);
  }
  // Titles added to it, in one go; those it lists already it leaves as they are.
  if (request.url.startsWith('/mdblist/watchlist/items/add')) {lists.saved.push(body); return send(200, {added: {movies: body.movies.length, shows: body.shows.length}, existing: {movies: 0, shows: 0}});}
  // Her MDBList watchlist, newest added first, as one list of films and shows (unified), by offset and limit.
  if (request.url.startsWith('/mdblist/watchlist/items?')) {
    const ask = new URL(request.url, UP).searchParams, offset = Number(ask.get('offset')) || 0, limit = Number(ask.get('limit')) || 100; lists.reads.push(`/watchlist/items@${offset}`);
    return ask.get('unified') === 'true' && ask.get('sort') === 'added' && ask.get('order') === 'desc' ? send(200, lists.watchlist.slice(offset, offset + limit)) : send(400, {});
  }
  if (request.url.startsWith('/mdblist/sync/watched')) {fake.watched.push(body); return send(200, {added: {movies: 1}, not_found: {movies: [], shows: [], episodes: []}});}
  if (request.url.startsWith('/mdblist/scrobble/pause')) {fake.pauses.push(body); return send(201, {action: 'pause'});}
  if (request.url === '/api/config/save') {
    if (fake.refuse?.server === on && fake.refuse.after-- <= 0) return fake.refuse.how ? send(fake.refuse.how, {}) : request.socket.destroy();
    if (!body.config?.apiKeys?.tmdb) return send(400, {}); const uuid = uuidOf(++fake.made); fake.homes.set(uuid, {server: on, password: body.password, config: {...body.config, configVersion: 1}}); return send(200, {success: true, userUUID: uuid});
  }
  if (/^\/api\/config\/(load|update)\//.test(request.url)) {fake.most = Math.max(fake.most, ++fake.busy); await new Promise(done => setTimeout(done, fake.slow)); fake.busy--;}
  // `setupsDown`: the setups cannot be read or written, as when AIOMetadata is down.
  if (fake.setupsDown && request.url.startsWith('/api/config/')) return send(503, {});
  if (request.url.startsWith('/api/config/')) {
    const home = fake.homes.get(request.url.split('/').pop()); if (!home || (home.server ?? 'one') !== on || home.password !== body.password) return send(401, {});
    if (request.url.includes('/load/')) return send(200, {success: true, config: {...home.config, keptByTheServer: true}});
    if (request.url.includes('/update/')) {if (body.baseVersion !== home.config.configVersion) return send(409, {}); home.config = {...body.config, configVersion: home.config.configVersion + 1}; return send(200, {success: true});}
    if (request.url.includes('/delete-user/')) {fake.homes.delete(request.url.split('/').pop()); return send(200, {success: true});}
  }
  // A row's titles, told apart by setup, so whose answer came back shows.
  const row = /^\/stremio\/([^/]+)\/catalog\/([^/]+)\/([^/]+)\.json$/.exec(request.url);
  if (row) {fake.catalogs.push(`${row[1]}/${row[2]}/${row[3]}`); return send(200, {metas: [1, 2].map(n => ({poster: `https://img.test/${row[1]}/${row[3]}/${n}.jpg`}))});}
  if (request.url.startsWith('/stremio/')) return send(200, {metas: []});
  if (request.url.startsWith('/api/v1/user')) {
    if (request.method === 'POST') {let n = fake.configs.size + 1; while (fake.configs.has(`cfg-${n}`)) n++; const uuid = `cfg-${n}`; fake.configs.set(uuid, {server: on, password: body.password, config: body.config}); return send(201, {success: true, data: {uuid}});}
    if (!mine()) return send(401, {});
    if (request.method === 'GET') return send(200, {success: true, data: {userData: {...mine().config}, encryptedPassword: 'enc+pw/1'}});
    if (request.method === 'PUT') {mine().config = body.config; return send(200, {success: true});}
    if (request.method === 'DELETE') {fake.configs.delete(id); return send(200, {success: true});}
  }
  if (request.url === '/jellyfin/System/Ping') {answer.writeHead(200, {'content-type': 'text/plain'}); return answer.end('Jellyfin Server');}
  if (request.url === '/jellyfin/System/Info/Public') return send(200, {Id: on === 'one' ? 'aiosserverid' : 'aiosserverid2', ServerName: 'AIOStreams'});
  const jf = /^\/jellyfin\/([0-9a-f-]{36})(\/.*)$/.exec(request.url);
  if (jf) {
    const [, uuid, rest] = jf, home = fake.homes.get(uuid); if (!home || (home.server ?? 'one') !== on) return send(404, {});
    if (/^\/Items\/[^/]+\/Images\//.test(rest)) {answer.writeHead(200, {'content-type': 'image/jpeg'}); return answer.end('jpeg');}
    // What a player app asks first, with no sign-in (`noPlayers`: a server whose Jellyfin part is off).
    if (rest === '/System/Info/Public') return fake.noPlayers ? send(404, {}) : send(200, {Id: uuid, ServerName: 'AIOMetadata', Version: '10.10.7'});
    if (rest === '/Users/AuthenticateByName') {
      if (!home.config.jellyfinAppPassword || body.Pw !== home.config.jellyfinAppPassword) return send(401, {});
      fake.signIns++; return send(200, {AccessToken: `aiom-token-${uuid}`, ServerId: uuid, User: {Id: uuid, Name: home.config.jellyfinUserName, ServerId: uuid}, SessionInfo: {UserId: uuid, Id: uuid.replace(/-/g, '')}});
    }
    // `lost`: the server answers "not found" to everything; a list under GONE is not found whatever else it answers.
    if (fake.lost) return send(404, {});
    if (!(request.headers.authorization ?? '').includes(`Token="aiom-token-${uuid}"`)) return send(401, {});
    if (rest.includes(GONE)) return send(404, {});
    // What a Home is made of, for the kept copies' tests (homeOf): `homeWait` late, or `homeDown`: cut off, a page, or that status.
    if (fake.postWait && request.method === 'POST') await new Promise(done => setTimeout(done, fake.postWait));
    const homes = fake.home && request.method === 'GET' ? fake.home(rest, uuid, request.headers) : undefined;
    if (homes !== undefined) {
      fake.homeAsked.push(rest); const down = typeof fake.homeDown === 'function' ? fake.homeDown(rest, uuid) : fake.homeDown; if (fake.homeWait) await new Promise(done => setTimeout(done, fake.homeWait));
      if (down === 'cut') return request.socket.destroy();
      if (down === 'page') {answer.writeHead(200, {'content-type': 'text/html'}); return answer.end('<p>Back soon</p>');}
      return down ? send(down, {}) : send(200, homes);
    }
    if (rest === '/System/Info') return send(200, {Id: uuid, ServerName: 'AIOMetadata', LocalAddress: `${UP}/jellyfin/${uuid}`});
    if (rest === '/Users') return send(200, [{Id: uuid, Name: home.config.jellyfinUserName}]);
    // Playback reports, each noted by its address (`reported`); `reportDown` by the address: a status, 'cut', or {late: ms} then 204.
    if (rest.startsWith('/Sessions/Playing')) {
      const at = rest.split('?')[0], down = fake.reportDown?.[at]; (fake.reported ??= []).push(at);
      if (down === 'cut') return request.socket.destroy();
      if (down?.late) await new Promise(done => setTimeout(done, down.late));
      return send(typeof down === 'number' ? down : 204, {});
    }
    if (rest.startsWith('/UserViews')) return send(200, {Items: [{Id: VIEW, Name: 'Trending Movies', CollectionType: 'movies'}]});
    // The right file first: a title's versions (PlaybackInfo, MediaSources) and its details with them, as AIOStreams answers them:
    // one asked for by its own id comes alone; otherwise all of them, the first under the title's own id. A play from the stream
    // address goes to the version named (the first for the title's own id or none). And her show lists, each one asked noted.
    // `playback`: what a title's versions come back as, by its id (undefined: as below).
    const playing_ = /^\/Items\/([^/?]+)\/PlaybackInfo/.exec(rest), given = playing_ && fake.playback?.(decodeURIComponent(playing_[1]));
    if (given) return send(200, given);
    const offered = /^\/Items\/([^/?]+)\/(PlaybackInfo|MediaSources)(?:\?|$)/.exec(rest) ?? /^\/Users\/[^/]+\/Items\/([^/?]+)(?:\?|$)/.exec(rest), versioned = offered && VERSIONS.get(decodeURIComponent(offered[1]));
    if (versioned) {
      const query = new URLSearchParams(rest.split('?')[1] ?? ''), named = query.get('MediaSourceId') ?? (typeof body.MediaSourceId === 'string' ? body.MediaSourceId : '');
      if (offered[2]) versionsSeen.playbackBodies.push(named);
      const one = named && named !== versioned.item.id ? versioned.sources.find(source => source.Id === named) : null, MediaSources = one ? [one] : versioned.sources, {item} = versioned;
      if (offered[2]) return send(200, {MediaSources, PlaySessionId: 'ps1'});
      const show = item.show && SHOWS[item.show];
      return send(200, show ? {Id: item.id, Type: 'Episode', Name: show.seasons[item.season - 1][item.episode - 1], SeriesName: show.name, SeriesId: show.id, ParentIndexNumber: item.season, IndexNumber: item.episode, RunTimeTicks: show.runtime * 6e8, MediaSources}
        : {Id: item.id, Type: 'Movie', Name: item.name, ProductionYear: item.year, RunTimeTicks: item.runtime * 6e8, MediaSources});
    }
    const streamed = /^\/Videos\/([^/?]+)\/stream(?:\.\w+)?(?:\?|$)/.exec(rest), playing = streamed && VERSIONS.get(decodeURIComponent(streamed[1]));
    if (playing) {
      const named = [...new URLSearchParams(rest.split('?')[1] ?? '')].find(([key]) => key.toLowerCase() === 'mediasourceid')?.[1] ?? '';
      versionsSeen.streams.push(named); const source = playing.sources.find(item => item.Id === named) ?? playing.sources[0];
      // `streamDown`: the server forgot its versions (404), failed (a status), hung up ('cut') or answered late ({late: ms}).
      const down = fake.streamDown;
      if (down === 'cut') return request.socket.destroy();
      if (down?.late) await new Promise(done => setTimeout(done, down.late));
      if (typeof down === 'number') return send(down, {});
      answer.writeHead(302, {location: source.Path}); return answer.end();
    }
    const showList = /^\/Shows\/([^/?]+)\/Episodes/.exec(rest), listed = showList && SHOW_LISTS.get(decodeURIComponent(showList[1]));
    if (listed) {versionsSeen.shows.push(decodeURIComponent(showList[1])); return send(200, {Items: listed, TotalRecordCount: listed.length});}
    // A heart made or taken away (a favourite), by either address apps use, as the live probes of AIOMetadata 4.1.0 found them:
    // only for a title the server has; kept by setup, and read back as UserData.IsFavorite on the title (below).
    // A show's rating, as apps drop one (Likes=false): noted with what it said.
    const rating = request.method === 'POST' && /^\/(?:Users\/[^/]+\/Items|UserItems)\/([^/?]+)\/Rating/i.exec(rest);
    if (rating) {(fake.rated ??= []).push({uuid, id: decodeURIComponent(rating[1]), likes: new URL(request.url, UP).searchParams.get('Likes')}); return send(200, {});}
    const fav = /^\/(?:Users\/[^/]+\/FavoriteItems|UserFavoriteItems)\/([^/?]+)/.exec(rest), favs = fake.favs.get(uuid) ?? fake.favs.set(uuid, new Set()).get(uuid);
    if (fav && (request.method === 'POST' || request.method === 'DELETE')) {
      const id = decodeURIComponent(fav[1]); if (!HELD[id]) return send(404, {});
      if (request.method === 'POST') favs.add(id); else favs.delete(id);
      fake.hearts.push({uuid, id, on: request.method === 'POST'}); return send(200, {IsFavorite: favs.has(id)});
    }
    // Ticking and keeping a spot, as AIOMetadata takes them, each read back after (the card's writes into Here).
    const own = /^\/Users\/[^/]+\/(PlayedItems|Items)\/([^/?]+)(\/UserData)?/.exec(rest), held = own && HELD[decodeURIComponent(own[2])];
    // A tick taken away (marked unwatched), by either address apps use: not watched, and no spot (assumed of AIOMetadata, as of Jellyfin).
    const untick = request.method === 'DELETE' && /^\/(?:Users\/[^/]+\/PlayedItems|UserPlayedItems)\/([^/?]+)/.exec(rest);
    // (On a season's id, every episode under it: DELETE undoes a season's tick, as probed.)
    if (untick) {const id = decodeURIComponent(untick[1]); for (const item of [HELD[id], ...(HELD[id]?.Type === 'Season' ? Object.values(HELD).filter(item => item.SeasonId === id) : [])]) if (item) item.UserData = {...item.UserData, Played: false, PlaybackPositionTicks: 0}; fake.unticks.push(id); return send(200, {Played: false});}
    // A tick keeps the date it came with (DatePlayed) exactly, as AIOMetadata does; now when none came.
    // A tick on a season's id ticks every episode under it, all with the date it came with (probed on AIOMetadata, 29 Nov).
    if (own && own[1] === 'PlayedItems' && request.method === 'POST' && held?.Type === 'Season') {const at = new URLSearchParams(rest.split('?')[1]).get('DatePlayed'); fake.seasonTicks.push({id: held.Id, at}); for (const item of Object.values(HELD).filter(item => item.SeasonId === held.Id)) item.UserData = {...item.UserData, Played: true, LastPlayedDate: at ?? new Date().toISOString()}; return send(200, {Played: true});}
    // `refuseTicks`: titles whose tick it turns away (a 400), as a server that cannot take one would.
    if (own && own[1] === 'PlayedItems' && request.method === 'POST' && fake.downTicks.has(decodeURIComponent(own[2]))) return send(503, {});
    if (own && own[1] === 'PlayedItems' && request.method === 'POST' && fake.refuseTicks.has(decodeURIComponent(own[2]))) return send(400, {});
    if (own && own[1] === 'PlayedItems' && request.method === 'POST') {if (held) {const at = new URLSearchParams(rest.split('?')[1]).get('DatePlayed'); held.UserData = {...held.UserData, Played: true, LastPlayedDate: at ?? new Date().toISOString()}; fake.ticks.push({id: held.Id, at});} return send(200, {Played: true});}
    // A spot replaces the one held, with the date last played it came with (never later than now; now when none came), and
    // leaves watched alone.
    if (own && own[3] && request.method === 'POST') {if (held) {held.UserData = {...held.UserData, PlaybackPositionTicks: body.PlaybackPositionTicks, LastPlayedDate: new Date(Math.min(Date.parse(body.LastPlayedDate ?? '') || Date.now(), Date.now())).toISOString()}; fake.positions.push({id: held.Id, ticks: body.PlaybackPositionTicks, at: body.LastPlayedDate});} return held ? send(200, {}) : send(400, {});}
    if (own && own[3]) return held ? send(200, held.UserData ?? {}) : send(404, {});
    // A show's episodes, each with its season's id and whether she watched it; one season's alone when asked (SeasonId).
    if (rest.startsWith('/Shows/')) {const series = decodeURIComponent(rest.split('/')[2]), season = new URLSearchParams(rest.split('?')[1] ?? '').get('SeasonId'); fake.listings.push(season ?? series); return send(200, {Items: Object.values(HELD).filter(item => item.SeriesId === series && item.Listed !== false && (!season || item.SeasonId === season))});}
    // Her Favorites, asked for the way an app's Favorites screen does (unobserved on AIOMetadata 4.1.0: assumed): the films and
    // shows she hearted, up to Limit, each saying it is hearted. `unfiltered`: a server that ignores the filter and lists them all.
    if (rest.startsWith(`/Users/${uuid}/Items?`) && /[?&]IsFavorite=true(&|$)/.test(rest) && /[?&]Filters=IsFavorite(&|$)/.test(rest)) {
      fake.favReads++; const limit = Number(new URLSearchParams(rest.split('?')[1]).get('Limit')) || 100;
      return send(200, {Items: Object.values(HELD).filter(item => (item.Type === 'Movie' || item.Type === 'Series') && (fake.unfiltered || favs.has(item.Id))).slice(0, limit).map(item => favs.has(item.Id) ? {...item, UserData: {...item.UserData, IsFavorite: true}} : item)});
    }
    if (rest.startsWith(`/Users/${uuid}/Items?Ids=`)) fake.idsAsked.push(Object.fromEntries(new URLSearchParams(rest.split('?')[1])));
    // (`idsDown`: asked for titles by id, it fails.)
    if (rest.startsWith(`/Users/${uuid}/Items?Ids=`) && fake.idsDown) return send(503, {});
    if (rest.startsWith(`/Users/${uuid}/Items?Ids=`)) return send(200, {Items: decodeURIComponent(rest.split('Ids=')[1].split('&')[0]).split(',').map(id => HELD[id]).filter(Boolean).map(item => favs.has(item.Id) ? {...item, UserData: {...item.UserData, IsFavorite: true}} : item)});
    if (rest.startsWith(`/Users/${uuid}/Items/`)) {const id = rest.split('/').pop().split('?')[0], {UserData, ...held} = HELD[id] ?? {}; return send(200, {Id: ITEM, Name: 'Meta Movie', ...held, RunTimeTicks: 6000e7, ServerId: uuid, UserData: {Key: uuid}, Poster: `${UP}/jellyfin/${uuid}/Items/${ITEM}/Images/Primary`});}
    // No suggestions without LumiereDB, as on the servers in use (`hintsAsked` counts the asks); a search finds one film and one
    // show, and says what it was asked.
    if (rest.startsWith('/Search/Hints')) fake.hintsAsked = (fake.hintsAsked ?? 0) + 1;
    if (rest.startsWith('/Search/Hints')) return send(200, {SearchHints: fake.hints ?? [], TotalRecordCount: fake.hints?.length ?? 0});
    if (rest.startsWith(`/Users/${uuid}/Items?searchTerm=`)) {fake.searched.push(Object.fromEntries(new URLSearchParams(rest.split('?')[1]))); if (fake.searchSlow) await new Promise(done => setTimeout(done, fake.searchSlow)); return fake.noSearch ? send(503, {}) : fake.searchEmpty ? send(200, {Items: [], TotalRecordCount: 0}) : send(200, {Items: [{Id: ITEM, ServerId: uuid, Name: 'Meta Movie', Type: 'Movie', ProductionYear: 2020, ImageTags: {Primary: 'x'}}, {Id: 'b'.repeat(32), Name: 'Meta Show', Type: 'Series'}], TotalRecordCount: 2});}
    return send(200, {Seen: rest});
  }
  send(404, {});
};
http.createServer(standIn).listen(STANDIN, '127.0.0.1').unref();
// The second of each server, for moving to (worker/native.ts, moveHome): the same stand-ins at another address.
const second = http.createServer(standIn); await new Promise(done => second.listen(0, '127.0.0.1', done)); second.unref();
const TWO = `http://127.0.0.1:${second.address().port}`;

const owner = client(), at = () => `/h/${hub.code}`;
let adaSite;
let hub;
const app = (token, device = 'phone-1') => ({authorization: `MediaBrowser Client="Test", Device="Phone", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`});
const raw = async (path, token, init = {}) => {const answer = await fetch(BASE + at() + path, {...init, headers: {'content-type': 'application/json', ...app(token), ...init.headers}, redirect: 'manual'}); return {status: answer.status, text: await answer.text(), location: answer.headers.get('location')};};
const players = () => [...fake.configs.values()][0].config;
const playerOf = name => [...fake.homes.entries()].find(([, home]) => home.config.jellyfinUserName === name);
const syncAll = async () => {for (let i = 0; i < 4; i++) {const got = (await owner('POST', '/api/sync', {})).body; if (!got.more) return got;} return null;};

test('a hub with two people, a debrid key and a TMDB key', async () => {
  const offer = (await client()('GET', '/api/open')).body;
  assert.equal((await owner('POST', '/api/signup', {password: 'correct horse', code: 'local-claim', hub: offer.hub, proof: offer.proof})).status, 200);
  hub = (await owner('GET', '/api/state')).body.hub;
  // The Home a new hub starts with: act on it tonight, chosen for you, what's popular, browse, evergreen, look back; the For you
  // places where the hub fills them; Up Next and the Popular rows off at the end.
  assert.deepEqual(hub.rows.map(row => `${row.id}${row.on ? '' : ' off'}`), ['new-for-you', 'watchlist', 'for-you-1', 'recommended-movies', 'recommended-series', 'trending-movies', 'trending-series', 'for-you-2', 'movies-by-service',
    'movies-by-genre', 'for-you-3', 'top-movies', 'top-series', 'mixed-genre', 'recently-watched', 'up-next off', 'popular-movies off', 'popular-series off']);
  assert.deepEqual(hub.rows.filter(row => ['new-for-you', 'watchlist', 'recently-watched', 'up-next'].includes(row.id)).map(row => [row.origin, row.core]), Array(4).fill(['hub', true]));
  // (What follows was written against a Home as hubs made before that order have it saved: only the shared rows, each of a
  // person's own rows and the For you places taking the place they are given when a Home does not hold them. It is saved so here,
  // as a manager could, which also keeps those hubs' Homes tested as they are.)
  const BEFORE = ['trending-movies', 'trending-series', 'movies-by-service', 'top-movies', 'top-series', 'movies-by-genre', 'mixed-genre', 'popular-movies', 'popular-series'];
  assert.equal((await owner('PUT', '/api/hub', {...hub, rows: BEFORE.map(id => hub.rows.find(row => row.id === id))})).status, 200); hub = (await owner('GET', '/api/state')).body.hub;
  assert.deepEqual(hub.rows.map(row => row.id), BEFORE);
  assert.equal((await owner('PUT', '/api/groups/mein', {name: 'Mein', rows: null, settings: {}})).status, 200);
  assert.equal((await owner('PUT', '/api/groups/friends', {name: 'Friends', rows: null, settings: {quality: 'saver'}})).status, 200);
  const person = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/ada', {...person, name: 'Ada', groupId: 'mein'})).status, 200);
  assert.equal((await owner('PUT', '/api/people/ben', {...person, name: 'Ben', groupId: 'friends', settings: {spoilers: true, limit: 'kids', skip: false}})).status, 200);
  assert.equal((await owner('PUT', '/api/services/TorBox', {key: 'tb-key'})).status, 200);
  assert.equal((await owner('PUT', '/api/keys/tmdb', {key: 'good-tmdb-key'})).status, 200);
});
test('each person gets their own AIOMetadata setup, pointed at their own streams', async () => {
  assert.deepEqual(await syncAll(), {state: 'ok'});
  // The hub's own Home setup, and one player setup per person; no separate Home setups for groups or people.
  assert.equal(fake.homes.size, 3);
  const [, ada] = playerOf('Ada'), [, ben] = playerOf('Ben');
  assert.equal(ada.config.jellyfinResumeSource, 'auto'); assert.deepEqual(ada.config.jellyfinUsers, []); assert.ok(ada.config.jellyfinAppPassword.length > 20);
  assert.equal(ada.config.apiKeys.tmdb, 'good-tmdb-key'); assert.equal(ada.config.blurThumbs, false); assert.equal(ben.config.blurThumbs, true);
  // Ada changes nothing, so she gets the plain stream address; Ben's group and his own changes travel as one variant.
  assert.equal(ada.config.jellyfinStreamUrl, `${UP}/stremio/cfg-1/${encodeURIComponent('enc+pw/1')}/manifest.json`);
  assert.equal(ben.config.jellyfinStreamUrl, `${UP}/stremio/cfg-1/${encodeURIComponent('enc+pw/1')}/v/hub-c-ben/manifest.json`);
  const combined = players().variants.find(item => item.id === 'hub-c-ben');
  assert.ok(combined.script.includes('set preferredEncodes = ["HEVC","AV1"]')); assert.ok(!combined.script.includes('manifestUrl'));
  // AIOStreams only finds streams here: one variant per person who differs and nothing else of ours, no users, no Home.
  assert.deepEqual(players().variants.map(item => item.id), ['hub-c-ben']);
  assert.ok(!(players().presets ?? []).some(item => item.instanceId === 'h01' && item.enabled));
  assert.ok(!(players().catalogModifications ?? []).length);
  // What production carries on AIOStreams (the content limit, skipping intros) is set on each person's own server.
  assert.equal(ada.config.ageRating, 'None'); assert.equal(ben.config.ageRating, 'PG');
  // Kids also leaves out titles without a rating; nobody else's setup carries the setting at all.
  assert.equal(ben.config.allowUnratedContent, false); assert.equal('allowUnratedContent' in ada.config, false);
  // Moving off Kids lets them back in; moving back leaves them out again.
  const putBen = async limit => {const me = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ben');
    return owner('PUT', '/api/people/ben', {name: me.name, groupId: me.groupId, rows: me.rows, settings: {...me.settings, limit}, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v});};
  assert.equal((await putBen('teen')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal('allowUnratedContent' in playerOf('Ben')[1].config, false);
  assert.equal((await putBen('kids')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Ben')[1].config.allowUnratedContent, false);
  assert.equal(ada.config.jellyfinSkipSource, 'auto'); assert.equal(ben.config.jellyfinSkipSource, 'off');
  // Both are ready to sign in, as far as the site can tell.
  const shown = (await owner('GET', '/api/state')).body.hub.people;
  assert.ok(shown.every(person => person.ready !== false), JSON.stringify(shown.map(person => [person.id, person.ready])));
  // Nothing changed, so a second sync writes nothing.
  const versions = [...fake.homes.values()].map(home => home.config.configVersion);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual([...fake.homes.values()].map(home => home.config.configVersion), versions);
  // People move over one by one: once their own setup's sign-in is kept, AIOStreams keeps no user for them.
  assert.deepEqual(players().jellyfin?.personas ?? [], []);
});
test('a change at the hub reaches everyone who has not changed it for themselves', async () => {
  const state = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, spoilers: true, unreleased: false}})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(playerOf('Ada')[1].config.blurThumbs, true); assert.equal(playerOf('Ada')[1].config.hideUnreleasedDigital, false);
  assert.equal(playerOf('Ben')[1].config.hideUnreleasedDigital, false);
  // A person's own MDBList key goes into their setup alone, with play reporting on.
  assert.deepEqual((await owner('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'});
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const [, ada] = playerOf('Ada'), [, ben] = playerOf('Ben');
  assert.equal(ada.config.apiKeys.mdblist, 'ada-mdblist-key'); assert.equal(ada.config.mdblistWatchTracking, true); assert.equal(ada.config.playbackReporting, true);
  assert.equal(ben.config.apiKeys.mdblist, undefined); assert.equal(ben.config.mdblistWatchTracking, false);
  // What is saved in an app goes on to her MDBList with her MDBList sync on, and stays on the server for anyone without it.
  assert.deepEqual([ada.config.jellyfinWatchlistServices, ben.config.jellyfinWatchlistServices], [['mdblist'], ['server']]);
});
test('the stream label reaches AIOStreams: Standard to start with, another for whoever picks it, the manager’s own text, Standard for a hub still holding the old starting label, and that label itself for one that picks Full', async () => {
  const as = text => ({id: 'custom', definitions: {custom: text}}), line = text => `set formatter = ${JSON.stringify(as(text))}`;
  const putHub = async formatter => {const state = (await owner('GET', '/api/state')).body.hub; return (await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, formatter}})).status;};
  const putAda = async change => {const me = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ada'), settings = {...me.settings, ...change}; if (change.formatter === undefined) delete settings.formatter;
    return (await owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, settings, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status;};
  const adas = () => players().variants.find(item => item.id === 'hub-c-ada')?.script.split('\n') ?? [];
  // A new hub: Standard, for everyone, in the one AIOStreams setup.
  assert.equal((await owner('GET', '/api/state')).body.hub.defaults.formatter, 'standard'); assert.deepEqual(players().formatter, as(labels.standard));
  // Ada picks Compact: it travels as her one change, at her own stream address. Following the hub again takes it away.
  assert.equal(await putAda({formatter: 'compact'}), 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(adas(), [line(labels.compact)]); assert.ok(playerOf('Ada')[1].config.jellyfinStreamUrl.endsWith('/v/hub-c-ada/manifest.json')); assert.deepEqual(players().formatter, as(labels.standard));
  // The names the ready-made labels had for a day both mean Standard now: no change of hers from a hub on Standard.
  for (const was of ['detailed', 'short']) {assert.equal(await putAda({formatter: 'compact'}), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(adas(), [line(labels.compact)]); assert.equal(await putAda({formatter: was}), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(adas(), [], was);}
  assert.equal(await putAda({formatter: undefined}), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(adas(), []); assert.ok(!playerOf('Ada')[1].config.jellyfinStreamUrl.includes('/v/'));
  // The manager's own text goes as written.
  const own = {name: '{stream.resolution}', description: '{stream.filename}', custom: true};
  assert.equal(await putHub(own), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(players().formatter, as({name: own.name, description: own.description}));
  // A hub from before the ready-made labels: what it has stored is the label it started with, as bare text, and its setup was
  // given a shorter label for a day (here Compact). Nobody chose that old label, so it means Standard now: its next sync
  // sends Standard, with nothing saved by anyone. Full, picked, sends the old label to the letter, with the note on files that
  // hold more than one episode at the end of its first line.
  const old = {name: labels.fullWas.name, description: labels.fullWas.description};
  assert.equal(await putHub('compact'), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(players().formatter, as(labels.compact));
  assert.equal(await putHub(old), 200); assert.deepEqual((await owner('GET', '/api/state')).body.hub.defaults.formatter, old);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(players().formatter, as(labels.standard)); assert.deepEqual(adas(), []);
  assert.equal(await putHub('full'), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(players().formatter, as(labels.full));
  assert.ok(labels.full.name.startsWith(old.name)); assert.equal(labels.full.description, old.description);
  assert.equal(await putHub('standard'), 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(players().formatter, as(labels.standard));
});
let token, jf, uuid;
test('an app signs in through the hub and never sees the setup, its address or its private routes', async () => {
  const details = (await owner('GET', '/api/people/ada/signin')).body; jf = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  [uuid] = playerOf('Ada');
  const signed = await raw('/Users/AuthenticateByName', '', {method: 'POST', body: JSON.stringify({Username: 'Ada', Pw: details.password})});
  assert.equal(signed.status, 200, signed.text);
  const answer = JSON.parse(signed.text); token = answer.AccessToken; jf = answer.User.Id;
  assert.equal(answer.ServerId, 'aiosserverid'); assert.equal(answer.User.Name, 'Ada');
  assert.ok(!signed.text.includes(uuid) && !signed.text.includes(uuid.replace(/-/g, '')) && !signed.text.includes('aiom-token') && !signed.text.includes('/jellyfin/'));
  const info = await raw('/System/Info', token), item = await raw(`/Users/${jf}/Items/${ITEM}`, token), pub = await raw('/System/Info/Public');
  assert.equal(JSON.parse(info.text).ServerName, 'AIOHub'); assert.equal(JSON.parse(pub.text).ServerName, 'AIOHub'); assert.equal(JSON.parse(info.text).Id, 'aiosserverid');
  assert.ok(!info.text.includes(uuid) && !info.text.includes(UP));
  const shown = JSON.parse(item.text); assert.equal(shown.UserData.Key, jf); assert.equal(shown.Poster, `${BASE}${at()}/Items/${ITEM}/Images/Primary`);
  assert.deepEqual(JSON.parse((await raw('/Users', token)).text).map(user => user.Id), [jf]);
  for (const path of ['/AIOStreams/Users', '/AIOStreams/Activity', '/AIOStreams/History/Export', '/AIOStreams/Token']) assert.equal((await raw(path, token)).status, 403, path);
  assert.equal((await raw('/Sessions/Playing', token, {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 0})})).status, 204);
});
// Some apps search by suggestions alone, and AIOMetadata has none to give.
test('suggestions as someone types come from their server’s own search where it has none, within the kinds and number the app asked for, and a server seen to have none is not asked for them again', async () => {
  fake.searched = []; fake.hintsAsked = 0; const hints = async (query, headers = {}) => JSON.parse((await raw(`/Search/Hints?${query}`, token, {headers})).text);
  // (A running copy that has seen no server's suggestions yet.)
  fake.noSearch = true; await hints('searchTerm=me', {'x-test-cold': '1'}); fake.noSearch = false; fake.searched = []; fake.hintsAsked = 0;
  const got = await hints(`searchTerm=meta&IncludeItemTypes=Movie,Series&Limit=8&userId=${jf}`);
  assert.deepEqual(got.SearchHints.map(item => [item.ItemId, item.Id, item.Name, item.Type, item.ProductionYear, item.PrimaryImageTag, item.IsFolder]), [[ITEM, ITEM, 'Meta Movie', 'Movie', 2020, 'x', false], ['b'.repeat(32), 'b'.repeat(32), 'Meta Show', 'Series', undefined, undefined, true]]); assert.equal(got.TotalRecordCount, 2);
  assert.deepEqual(fake.searched, [{searchTerm: 'meta', IncludeItemTypes: 'Movie,Series', Recursive: 'true', Limit: '8'}]); assert.ok(!JSON.stringify(got).includes(uuid));
  // Its suggestions were empty where its search found titles: from now on it is not asked for them, its search alone is (one call,
  // not two). All kinds when none are named; a kind it can't search, or nothing typed, asks nothing more.
  assert.equal(fake.hintsAsked, 1);
  await hints('SearchTerm=a%26b'); assert.deepEqual(fake.searched[1], {searchTerm: 'a&b', IncludeItemTypes: 'Movie,Series', Recursive: 'true', Limit: '20'}); assert.equal(fake.hintsAsked, 1);
  for (const query of ['searchTerm=meta&IncludeItemTypes=Person', 'searchTerm=%20']) assert.deepEqual(await hints(query), {SearchHints: [], TotalRecordCount: 0}); assert.equal(fake.searched.length, 2);
  // A search that fails leaves them empty.
  fake.noSearch = true; assert.deepEqual(await hints('searchTerm=meta'), {SearchHints: [], TotalRecordCount: 0}); fake.noSearch = false;
  // A server with its own is passed on, once a running copy has not seen it without (a new one, here).
  fake.hints = [{ItemId: ITEM, Name: 'Its own'}]; assert.deepEqual((await hints('searchTerm=meta', {'x-test-cold': '1'})).SearchHints.map(item => item.Name), ['Its own']); assert.equal(fake.searched.length, 3); fake.hints = undefined;
});
// Search (worker/search.ts): what was typed is read with TMDB and their own server answers for the titles found.
test('a search is the hub’s own when it has titles for the words: titles by name, a keyword’s titles that say it first, a director by three known titles, their server’s items under the ids its own search gives, within their limit and unreleased setting, their server’s search asked only when it answers, the words kept nowhere', async () => {
  const held = (kind, tmdb, Name, more = {}) => {const Id = packedId(kind, tmdb); HELD[Id] = {Id, Type: kind === 1 ? 'Movie' : 'Series', Name, ServerId: uuid, ...more};};
  held(1, 9101, 'Metro Land', {OfficialRating: 'PG', ProviderIds: {Tmdb: '9101', Imdb: 'tt0091010'}}); held(1, 9102, 'Metro Land 2', {OfficialRating: 'R'}); held(2, 9103, 'Metro Land', {ProviderIds: {Tmdb: '9103', Imdb: 'tt0091030'}});
  held(1, 9104, 'Solo Flight'); for (const [at, name] of ['Big Picture', 'Quiet Town', 'Zombie Night'].entries()) held(1, 9121 + at, name, {OfficialRating: 'PG'}); for (const at of [0, 1, 2]) held(1, 9111 + at, `Roe ${at + 1}`);
  const find = async (query, path = `/Users/${jf}/Items`, more = {}) => {const began = Date.now(), answer = await fetch(`${BASE}${at()}${path}?${query}`, {headers: {...app(token), ...more}}), body = await answer.json(); return {how: answer.headers.get('x-hub-search'), ms: Date.now() - began, body, names: (body.Items ?? body.SearchHints ?? []).map(item => item.Name), text: JSON.stringify(body)};};
  const setAda = async change => {const me = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, settings: {...me.settings, ...change}, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status, 200);};
  // Titles by name, best first; the film out a month is left out ("Hide unreleased titles" is on to start with). Their server's
  // items, each under its IMDb id where it has one, so it is the same item their own search gives; nothing of the setup shows.
  // TMDB's searches alone are counted (not its words, read behind: search.ts, warm). The words read first: a copy made to read
  // them anew, then asked until it has them (they may not have been made yet).
  const searches = () => fake.tmdb.filter(where => /^(search|discover|person)\//.test(where)).length;
  fake.searchSlow = 2000; await find('searchTerm=solo%20flight', undefined, {'x-test-cold': '1'});
  for (let n = 0; n < 20 && (await find('searchTerm=solo%20flight')).how !== 'titles'; n++) await new Promise(done => setTimeout(done, 300));
  await setAda({unreleased: true, limit: 'all'}); fake.tmdb = []; fake.idsAsked = []; fake.wikipedia = []; fake.searched = [];
  const metro = await find('searchTerm=Metro%20Land&IncludeItemTypes=Movie,Series&Recursive=true&Limit=20&Fields=Overview');
  assert.deepEqual([metro.how, metro.names, metro.body.TotalRecordCount], ['titles', ['Metro Land', 'Metro Land'], 2]);
  assert.deepEqual(metro.body.Items.map(item => item.Id), [packedId(1, 91010, 0xffff, 0xffff, 1), packedId(2, 91030, 0xffff, 0xffff, 1)]);
  assert.ok(!metro.text.includes(uuid) && !metro.text.includes(UP)); assert.equal(metro.body.Items[0].ServerId, 'aiosserverid');
  assert.deepEqual(fake.idsAsked.map(asked => [asked.Ids.split(',').length, asked.Fields]), [[2, 'Overview,ProviderIds']]);
  // Found by name: Wikipedia is not asked, and TMDB a few times at most. Their own search is not asked at all.
  assert.deepEqual(fake.wikipedia, []); assert.ok(searches() <= 16, fake.tmdb.join()); assert.equal(fake.searched.length, 0);
  // Asked again, and as suggestions: TMDB is not asked again (ten minutes in memory). Only films, or a page further on.
  const asked = searches(), hints = await find('searchTerm=metro%20land&IncludeItemTypes=Movie,Series&Limit=8', '/Search/Hints');
  assert.deepEqual([hints.how, hints.body.SearchHints.map(item => [item.Name, item.Type])], ['titles', [['Metro Land', 'Movie'], ['Metro Land', 'Series']]]);
  assert.deepEqual((await find('searchTerm=metro%20land&IncludeItemTypes=Movie')).names, ['Metro Land']); assert.deepEqual((await find('searchTerm=metro%20land&StartIndex=1&Limit=1')).body.Items.map(item => item.Id), [packedId(2, 91030, 0xffff, 0xffff, 1)]);
  assert.equal(searches(), asked);
  // A title named just as typed is listed though not out yet (it is what she asked for), the hub's answer all the same.
  assert.deepEqual(await find('searchTerm=metro%20land%202').then(got => [got.how, got.names]), ['titles', ['Metro Land 2', 'Metro Land']]);
  // Every page is the hub's, on any device, with one count: the next one, one past the end (empty), another device's.
  const pages = await Promise.all(['StartIndex=1&Limit=1', 'StartIndex=10&Limit=10'].map(page => find(`searchTerm=metro%20land&${page}`)).concat(find('searchTerm=metro%20land&StartIndex=1&Limit=1', undefined, app(token, 'phone-2'))));
  assert.deepEqual(pages.map(got => [got.how, got.names, got.body.TotalRecordCount]), [['titles', ['Metro Land'], 2], ['titles', [], 2], ['titles', ['Metro Land'], 2]]); assert.equal(fake.searched.length, 0);
  // Unreleased shown when she turns that off. Under a Kids limit only what the ratings kept for her let through (none kept, so
  // nothing is left: their server's own search answers; api.test.mjs has the rest).
  await setAda({unreleased: false}); assert.deepEqual((await find('searchTerm=metro%20land')).names, ['Metro Land', 'Metro Land', 'Metro Land 2']);
  await setAda({limit: 'kids'}); assert.deepEqual(await find('searchTerm=metro%20land').then(got => [got.how, got.names]), [null, ['Meta Movie', 'Meta Show']]); await setAda({limit: 'all'});
  // One title alone is asked of their server beside another (one that does not exist), never alone.
  fake.idsAsked = []; assert.deepEqual((await find('searchTerm=solo%20flight')).names, ['Solo Flight']); assert.deepEqual(fake.idsAsked.map(asked => asked.Ids.split(',').length), [2]);
  // A keyword: its titles that say it first, by votes. One whose titles never say it is a theme all the same (the guard is off:
  // search.ts, GUARD).
  assert.deepEqual(await find('searchTerm=zombie').then(got => [got.how, got.names.slice(0, 3)]), ['kw', ['Quiet Town', 'Zombie Night', 'Big Picture']]);
  assert.deepEqual(await find('searchTerm=heist%20movies').then(got => [got.how, got.names.slice(0, 3)]), ['kw', ['Big Picture', 'Quiet Town', 'Zombie Night']]);
  // A director by name, when three of their titles have 100 votes or more; with two, not a person, nothing found: Wikipedia is
  // asked what it may have meant (saying who asks), and with nothing there their own search's answer is sent.
  assert.deepEqual(await find('searchTerm=Jane%20Roe').then(got => [got.how, got.names]), ['person', ['Roe 1', 'Roe 2', 'Roe 3']]);
  fake.wikipedia = []; assert.deepEqual(await find('searchTerm=John%20Roe').then(got => [got.how, got.names]), [null, ['Meta Movie', 'Meta Show']]);
  assert.deepEqual(fake.wikipedia.map(asked => asked.search), ['John Roe']); assert.match(fake.wikipedia[0].agent, /^AIOHub\/1\.0 \(.+https:\/\/\S+\)$/);
  // Not the hub's: one letter, people or episodes, a search inside a library or among favourites. TMDB is not asked.
  fake.searchSlow = 0; const before = searches();
  for (const query of ['searchTerm=m', 'searchTerm=metro&IncludeItemTypes=Person', 'searchTerm=metro&IncludeItemTypes=Movie,Episode', 'searchTerm=metro&ParentId=b2aa0000', 'searchTerm=metro&Filters=IsFavorite']) assert.equal((await find(query)).how, null, query);
  assert.equal(searches(), before);
  // The hub's whatever their server would have taken, its search never asked. TMDB slower than HEDGE (2 s): their server's search
  // is asked then, and its answer sent.
  fake.searchSlow = 3000; const quick = await find('searchTerm=metro%20land'); fake.searchSlow = 0; assert.equal(quick.how, 'titles'); assert.ok(quick.ms < 1000, `${quick.ms} ms`);
  fake.searched = []; const lateAt = Date.now(); fake.findSlow = 4000; const late = await find('searchTerm=zombie%20films'); fake.findSlow = 0;
  assert.deepEqual([late.how, late.names, fake.searched.length], [null, ['Meta Movie', 'Meta Show'], 1]); assert.ok(late.ms >= 1900 && late.ms < 3500, `${late.ms} ms`);
  // Their server's search would have had nothing ("dune 2021" in Odin, 4 Dec): the hub's answer, suggestions too.
  held(1, 9131, 'Dune'); held(1, 9132, 'Harbor Lights'); fake.searchEmpty = true; fake.findSlow = 600;
  assert.deepEqual(await find('searchTerm=dune%202021').then(got => [got.how, got.names]), ['titles', ['Dune']]);
  assert.deepEqual(await find('searchTerm=harbor%20lights&Limit=8', '/Search/Hints').then(got => [got.how, got.names]), ['titles', ['Harbor Lights']]);
  fake.searchEmpty = false; fake.findSlow = 0;
  // A few letters are their server's at once and ask TMDB nothing. Words taken back a letter while typing are searched as any
  // others: the same words, the same side.
  const asked2 = searches(); assert.equal((await find('searchTerm=heat')).how, null); assert.equal(searches(), asked2);
  assert.equal((await find('searchTerm=metro%20landing')).how, null); assert.equal((await find('searchTerm=metro%20land')).how, 'titles');
  // Their server failing to give the titles: its own search's answer; failing that too, what it says, as without the hub.
  fake.idsDown = true; fake.searched = []; assert.deepEqual(await find('searchTerm=metro%20land').then(got => [got.how, got.names, fake.searched.length]), [null, ['Meta Movie', 'Meta Show'], 1]);
  fake.noSearch = true; assert.equal((await fetch(`${BASE}${at()}/Users/${jf}/Items?searchTerm=metro%20land`, {headers: app(token)})).status, 503); fake.noSearch = false; fake.idsDown = false;
  // A running copy that has read nothing yet (TMDB's words, any plan) reads the words then, and the answer is the hub's at once.
  const cold = await find('searchTerm=heist%20films', undefined, {'x-test-cold': '1'}); assert.deepEqual([cold.how, cold.names.slice(0, 3)], ['kw', ['Big Picture', 'Quiet Town', 'Zombie Night']]);
  // Nuvio's four requests at once (films and shows, each twice) in a copy that has read nothing: one search of TMDB, their server
  // asked for titles once a kind, its search never.
  await find('searchTerm=me', undefined, {'x-test-cold': '1'}); fake.searched = []; fake.idsAsked = []; const titled = () => fake.tmdb.filter(where => where === 'search/movie').length, before4 = titled();
  const nuvio = await Promise.all(['Movie', 'Movie', 'Series', 'Series'].map(kind => find(`searchTerm=metro%20land&IncludeItemTypes=${kind}`)));
  assert.deepEqual(nuvio.map(got => [got.how, got.names]), [['titles', ['Metro Land', 'Metro Land 2']], ['titles', ['Metro Land', 'Metro Land 2']], ['titles', ['Metro Land']], ['titles', ['Metro Land']]]);
  assert.deepEqual([titled() - before4, fake.idsAsked.length, fake.searched.length], [1, 2, 0]);
  // The words are kept nowhere: TMDB's words alone are, for the whole site.
  await new Promise(done => setTimeout(done, 300)); assert.deepEqual(sql("SELECT hub, person, kind FROM rows_cache WHERE hub = '#site'"), [{hub: '#site', person: '#tmdb', kind: 'search:words'}]);
  assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE kind LIKE '%metro%' OR items LIKE '%metro%' OR kind LIKE '%roe%' OR kind LIKE '%zombie%'"), []);
  assert.ok(JSON.parse(sql("SELECT items FROM rows_cache WHERE hub = '#site'")[0].items).networks.some(([name]) => name === 'hbo'));
  // (The search let go above still asks TMDB for a while: it ends here, not in a later test's count.)
  await new Promise(done => setTimeout(done, Math.max(0, lateAt + 4500 - Date.now())));
});
test('a Home searches TMDB by title and person alone, unless someone chose otherwise on AIOMetadata', async () => {
  const [, home] = playerOf('Ada'), off = {'tmdb.search': true, 'mal.search.series': false, 'mal.search.movie': false, 'tvdb.collections.search': false}, providers = {movie: 'tmdb.search', series: 'tmdb.search', anime_series: 'mal.search.series', anime_movie: 'mal.search.movie'};
  assert.deepEqual(home.config.search, {enabled: true, providers, engineEnabled: off});
  const before = structuredClone(home.config.search), was = (await owner('GET', '/api/state')).body.hub.defaults.posters, save = async posters => {const state = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, posters}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});};
  // As the hub made it before: brought up to date, with anything else in it kept.
  home.config.search = {enabled: true, providers: {movie: 'tmdb.search', series: 'trakt.search'}, engineEnabled: {'tmdb.search': true, people_search_movie: false}, searchNames: {movie: 'Films'}}; await save(was === 'plain' ? 'better' : 'plain');
  assert.deepEqual(playerOf('Ada')[1].config.search, {enabled: true, providers: {...providers, series: 'trakt.search'}, engineEnabled: {...off, people_search_movie: false}, searchNames: {movie: 'Films'}});
  // Anime engines someone named there stay as they have them.
  const theirs = {enabled: true, providers: {movie: 'tmdb.search', series: 'tmdb.search', anime_series: 'kitsu.search.series', anime_movie: 'mal.search.movie'}, engineEnabled: {'tmdb.search': true}};
  playerOf('Ada')[1].config.search = structuredClone(theirs); await save(was); assert.deepEqual(playerOf('Ada')[1].config.search, theirs); playerOf('Ada')[1].config.search = before;
});
// Cloudflare blanks sign-ins and ids in a copy's request log, so each app request from a signed-in person writes one line of its
// own saying who: their id within the hub, and nothing else (front.ts). The Worker's output is kept where tests/run.sh says.
test('each app request from a signed-in person notes who it was in the log, by their id within the hub and nothing else', async () => {
  const log = process.env.AIOHUB_LOG; assert.ok(log && existsSync(log), 'the Worker’s output is kept (tests/run.sh, AIOHUB_LOG)');
  const from = readFileSync(log, 'utf8').length, noted = () => readFileSync(log, 'utf8').slice(from).split('\n').map(line => line.trim()).filter(line => line.includes('"person"'));
  assert.equal((await raw('/System/Info', token)).status, 200);
  let lines = noted(); for (let i = 0; i < 50 && !lines.length; i++) {await new Promise(done => setTimeout(done, 100)); lines = noted();}
  assert.ok(lines.length >= 1 && lines.every(line => line === '{"person":"ada"}'), JSON.stringify(lines));
  const all = readFileSync(log, 'utf8'); assert.ok(!all.includes(token), 'never the sign-in');
});
// The right file first (worker/versions.ts, front.ts): the recorded cases, through the hub's player address as an app asks.
test('the right file first: the versions likely to be another title go below the rest, nothing is removed, no right file moves down, the first keeps the title’s id, one look-up per show, and a version named later is the one played', async () => {
  const offered = async (path, body) => {const got = await raw(path, token, body === undefined ? {} : {method: 'POST', body: JSON.stringify(body)}); assert.equal(got.status, 200, got.text); return JSON.parse(got.text).MediaSources;};
  for (const one of [...VERSION_CASES, FILM_CASE]) {
    const sources = await offered(`/Items/${one.id}/PlaybackInfo?UserId=${jf}&StartTimeTicks=0&IsPlayback=true`, {UserId: jf, MaxStreamingBitrate: 120000000}), files = sources.map(source => fileOf(source.Path)), was = one.versions.map(([file]) => file);
    assert.equal(files[0], was[one.first], one.what);
    assert.deepEqual([...files].sort(), [...was].sort(), `${one.what}: every version is still offered`);
    for (const [file, , good] of one.versions) if (good) assert.ok(files.indexOf(file) <= was.indexOf(file), `${one.what}: a right file is never moved down (${file})`);
    const right = one.versions.filter(([, , good]) => good).map(([file]) => files.indexOf(file)), wrong = one.versions.filter(([, , good]) => good === false).map(([file]) => files.indexOf(file));
    if (one.first) assert.ok(Math.max(...right) < Math.min(...wrong), `${one.what}: every wrong file below every right one`);
    assert.equal(sources[0].Id, one.id, `${one.what}: the first version carries the title’s own id`); assert.equal(new Set(sources.map(source => source.Id)).size, sources.length);
  }
  // One look-up of each show's episode list, however many of its episodes were asked for.
  for (const title of new Set(VERSION_CASES.map(one => one.show))) assert.equal(versionsSeen.shows.filter(id => id === SHOWS[title].id).length, 1, title);
  // The title's own details carry its versions too: the same order, with no second look-up.
  const dm = VERSION_CASES[0], server = VERSIONS.get(dm.id).sources, detail = JSON.parse((await raw(`/Users/${jf}/Items/${dm.id}`, token)).text);
  assert.equal(fileOf(detail.MediaSources[0].Path), dm.versions[dm.first][0]); assert.equal(detail.MediaSources[0].Id, dm.id); assert.equal(versionsSeen.shows.filter(id => id === SHOWS[dm.show].id).length, 1);
  // The version moved first has the title's id, and the one that had it has the moved one's own: an app that plays the version
  // with the title's id (jellyfin-web) plays the right file.
  const [first, ...rest] = await offered(`/Items/${dm.id}/PlaybackInfo?UserId=${jf}`, {UserId: jf}), right = server.find(source => source.Path === first.Path), demoted = rest.find(source => source.Path === server[0].Path);
  assert.equal(demoted.Id, right.Id); assert.notEqual(right.Id, dm.id);
  // Played from the server's stream address by the id it was shown, as jellyfin-web does when it cannot play a file itself: her
  // server is asked for the right one by its own id.
  const streamed = await raw(`/Videos/${dm.id}/stream.mkv?mediaSourceId=${first.Id}`, token);
  assert.equal(streamed.status, 302); assert.equal(streamed.location, first.Path); assert.equal(versionsSeen.streams.at(-1), right.Id);
  // The exchange is kept for any other running copy of the Worker, by hub and person (rows_cache, 'first:' and the title).
  assert.deepEqual(sql(`SELECT person, items FROM rows_cache WHERE kind = 'first:${dm.id.replace(/-/g, '')}'`).map(row => [row.person, JSON.parse(row.items)]), [['ada', {held: dm.id, other: right.Id}]]);
  // Picked by hand from the list, the moved-down file by the id it was shown is answered alone, and it is that file; the right
  // one named by the title's id comes alone too, under that id.
  const chosen = await offered(`/Items/${dm.id}/PlaybackInfo?UserId=${jf}&MediaSourceId=${demoted.Id}`, {UserId: jf, MediaSourceId: demoted.Id});
  assert.deepEqual(chosen.map(source => source.Path), [server[0].Path]); assert.equal(versionsSeen.playbackBodies.at(-1), dm.id);
  const again = await offered(`/Items/${dm.id}/PlaybackInfo?UserId=${jf}&MediaSourceId=${dm.id}`, {UserId: jf, MediaSourceId: dm.id});
  assert.deepEqual(again.map(source => [source.Path, source.Id]), [[right.Path, dm.id]]); assert.equal(versionsSeen.playbackBodies.at(-1), right.Id);
  // A title where nothing moves keeps no exchange, and its versions come exactly as her server sent them.
  const calm = VERSION_CASES.find(one => one.show === 'Shōgun (2024)'), as = await offered(`/Items/${calm.id}/PlaybackInfo?UserId=${jf}`, {UserId: jf});
  assert.deepEqual(as, VERSIONS.get(calm.id).sources); assert.deepEqual(sql(`SELECT 1 FROM rows_cache WHERE kind = 'first:${calm.id.replace(/-/g, '')}'`), []);
});
// A play goes on when her server forgets the version (front.ts, keepStreams): the address each version had, kept from PlaybackInfo,
// sealed, by hub, person and title, is where the app is sent when the stream request fails. No real stream is ever fetched here:
// the stand-in's addresses are made up, and the 302 is not followed.
test('when her server forgets a version (404), fails (5xx), hangs up or is too slow, the stream goes to the address PlaybackInfo gave for it, kept sealed by hub, person and title for six hours; a refusal still reaches the app, and with nothing kept, or kept too long ago, the server’s own answer stands; never logged', async () => {
  const dm = VERSION_CASES[0], kind = `stream:${dm.id.replace(/-/g, '').toLowerCase()}`, kept = () => sql(`SELECT person, at, items FROM rows_cache WHERE kind = '${kind}'`);
  const offered = async () => JSON.parse((await raw(`/Items/${dm.id}/PlaybackInfo?UserId=${jf}`, token, {method: 'POST', body: JSON.stringify({UserId: jf})})).text).MediaSources;
  const play = (id, headers = {}) => raw(`/Videos/${dm.id}/stream.mkv?mediaSourceId=${id}&static=true`, token, {headers});
  sql(`DELETE FROM rows_cache WHERE kind LIKE 'stream:%'`); const logFrom = readFileSync(process.env.AIOHUB_LOG, 'utf8').length;
  const [first, second] = await offered(); await idle();
  // Kept for Ada alone, sealed: no address of it readable in the database.
  const row = kept(); assert.deepEqual(row.map(one => one.person), ['ada']); assert.ok(row[0].items.startsWith('v1.'));
  for (const source of VERSIONS.get(dm.id).sources) assert.ok(!row[0].items.includes(source.Path) && !row[0].items.includes(new URL(source.Path).host));
  try {
    // Her server answers as ever: its own answer, nothing stands in.
    assert.equal((await play(first.Id)).location, first.Path);
    // Forgotten (404), failed (502), hung up: the app is sent where that version was, by the id it was shown (the first moved
    // up holds the title's id: versions.ts), and the second the same.
    for (const down of [404, 502, 'cut']) {
      fake.streamDown = down; const one = await play(first.Id), two = await play(second.Id);
      assert.deepEqual([one.status, one.location, two.status, two.location], [302, first.Path, 302, second.Path], String(down));
    }
    // Too slow (the test asks for a shorter wait than the 5 s): the same, without waiting for it.
    fake.streamDown = {late: 3000}; const began = Date.now(), slow = await play(first.Id, {'x-test-wait': '500'});
    assert.deepEqual([slow.status, slow.location], [302, first.Path]); assert.ok(Date.now() - began < 2500, `${Date.now() - began} ms`); await idle();
    // A refusal (403) reaches the app as it was.
    fake.streamDown = 403; assert.equal((await play(first.Id)).status, 403);
    // Kept six hours ago: her server's 404 stands. A title nothing was kept for: the same.
    fake.streamDown = 404; sql(`UPDATE rows_cache SET at = at - 6 * 3600 WHERE kind = '${kind}'`); assert.equal((await play(first.Id)).status, 404);
    sql(`DELETE FROM rows_cache WHERE kind = '${kind}'`); assert.equal((await play(first.Id)).status, 404);
    // Never logged: what was done is, and how the server answered, without the address or whose it was.
    const log = readFileSync(process.env.AIOHUB_LOG, 'utf8').slice(logFrom);
    assert.match(log, /\{"stream":"kept","was":404\}/); assert.match(log, /\{"stream":"kept","was":"late"\}/);
    for (const source of VERSIONS.get(dm.id).sources) assert.ok(!log.includes(new URL(source.Path).host));
  } finally {fake.streamDown = undefined; await idle(); sql(`DELETE FROM rows_cache WHERE kind LIKE 'stream:%'`);}
});
// What the apps are offered for subtitles when they ask to play (front.ts, subtitlesOf): counted by hub, person and hour, counts
// only, so a subtitle source that stops working shows, and since when. A title's details alone are not a play and count nothing.
test('subtitles offered at each play: only her languages from the subtitle sources reach the app, a failed one never does, a file’s own tracks all stay; counted, never named: one in her language that came back, one marked as failed, none at all, a first version whose own tracks name no language, one whose own tracks hold her language, and no versions at all', async () => {
  const sum = () => sql("SELECT coalesce(sum(asked), 0) AS asked, coalesce(sum(found), 0) AS found, coalesce(sum(failed), 0) AS failed, coalesce(sum(none), 0) AS none, coalesce(sum(unlabelled), 0) AS unlabelled, coalesce(sum(itself), 0) AS itself, coalesce(sum(empty), 0) AS empty FROM subtitles WHERE person = 'ada'")[0];
  const sub = (fields) => ({Type: 'Subtitle', Codec: 'subrip', IsTextSubtitleStream: true, IsExternal: false, ...fields});
  const film = (tmdb, streams) => {const id = packedId(1, tmdb); VERSIONS.set(id, {item: {id, name: 'Subtitled', year: 2026, runtime: 100}, sources: streams.map((MediaStreams, n) => ({Id: n === 0 ? id : `ms${n}${id.slice(-6)}`, Name: `Version ${n + 1}`, Path: `https://files.example/sub-${tmdb}-${n}.mkv`, Protocol: 'Http', IsRemote: true, Container: 'mkv', MediaStreams}))}); return id;};
  const mixed = film(990301, [[sub({Index: 2}), sub({Index: 3})], [sub({Index: 2, Language: 'eng', DisplayTitle: 'English subrip'}), sub({Index: 3, Codec: 'webvtt', IsExternal: true, Language: '[\u274c] [\u274c] opensubtitles ', Title: '[\u274c] [\u274c] OpenSubtitles - fetch failed'})], [sub({Index: 2, Codec: 'webvtt', IsExternal: true, Language: 'eng', Title: 'Subtitled.2026.en'}), sub({Index: 3, Codec: 'webvtt', IsExternal: true, Language: 'tur', Title: 'Subtitled.2026.tr'}), sub({Index: 4, Language: 'tur'})]]);
  const bare = film(990302, [[{Type: 'Video', Codec: 'h264'}, {Type: 'Audio', Codec: 'aac', Language: 'eng'}], [sub({Index: 2, Language: 'fre'})]]);
  // A first version whose own tracks hold English (not only for foreign lines), and a title with no versions at all.
  const own = film(990303, [[sub({Index: 2, Language: 'eng', IsForced: false}), sub({Index: 3, Language: 'fre', IsForced: true})], [sub({Index: 2, Language: 'eng'})]]), empty = film(990304, []);
  const before = sum(), play = id => raw(`/Items/${id}/PlaybackInfo?UserId=${jf}`, token, {method: 'POST', body: JSON.stringify({UserId: jf})});
  const got = await play(mixed); assert.equal(got.status, 200); assert.equal((await play(bare)).status, 200); assert.equal((await play(own)).status, 200);
  const nothing = await play(empty); assert.equal(nothing.status, 200); assert.deepEqual(JSON.parse(nothing.text).MediaSources, []);
  // Her languages are the hub's English: the Turkish one from a subtitle source and the failed one are left out; the file's own
  // Turkish track and the unnamed ones stay, each with its own Index.
  assert.deepEqual(JSON.parse(got.text).MediaSources.map(source => source.MediaStreams.map(stream => [stream.Index, stream.Language ?? '', stream.IsExternal])), [[[2, '', false], [3, '', false]], [[2, 'eng', false]], [[2, 'eng', true], [4, 'tur', false]]]);
  assert.equal((await raw(`/Users/${jf}/Items/${mixed}`, token)).status, 200);
  let after = sum(); for (let i = 0; i < 50 && after.asked < before.asked + 4; i++) {await new Promise(done => setTimeout(done, 100)); after = sum();}
  assert.deepEqual(Object.fromEntries(Object.keys(before).map(key => [key, after[key] - before[key]])), {asked: 4, found: 1, failed: 1, none: 2, unlabelled: 1, itself: 1, empty: 1});
  // Counts only: the table holds no title, item or track.
  assert.deepEqual(sql("SELECT name FROM pragma_table_info('subtitles')").map(row => row.name), ['hub', 'person', 'hour', 'asked', 'found', 'failed', 'none', 'unlabelled', 'itself', 'empty']);
  VERSIONS.delete(mixed); VERSIONS.delete(bare); VERSIONS.delete(own); VERSIONS.delete(empty);
});
// The right file first, with what TMDB lists under the show's own name and her languages (front.ts, kinOf; versions.ts): one TMDB
// search a show, asked when it is first opened and kept by hub and show, so no later play asks TMDB.
test('the right file first, with TMDB and her languages: another show’s longer name goes down, a version she can follow comes first under the title’s id, one TMDB search a show is kept by hub with no person in it, a kept one is used without asking, and a search that fails moves nothing', async () => {
  const searches = () => fake.tmdb.filter(where => where.startsWith('search/')).length, before = searches(), kinRow = show => sql(`SELECT hub, person, items FROM rows_cache WHERE kind = 'kin:${show.id.replace(/-/g, '')}'`);
  const offered = async id => {const got = await raw(`/Items/${id}/PlaybackInfo?UserId=${jf}`, token, {method: 'POST', body: JSON.stringify({UserId: jf})}); assert.equal(got.status, 200, got.text); return JSON.parse(got.text).MediaSources;};
  const settle = async check => {for (let i = 0; i < 50 && !check(); i++) await new Promise(done => setTimeout(done, 100));};
  // Dark S1E2, opened (its details), then played twice. TMDB is searched once, for "Dark" (the show's item; its episodes say
  // "Dark (2017)"): Home Before Dark goes down; the German-only version (Ada's languages are English) gives its place to the next
  // one ready to play with English audio, which takes the episode's own id.
  const dark = KIN_SHOWS.Dark;
  assert.equal((await raw(`/Users/${jf}/Items/${dark.episode}`, token)).status, 200); await settle(() => kinRow(dark).length);
  for (const time of [1, 2]) {
    const sources = await offered(dark.episode);
    assert.deepEqual(sources.map(source => fileOf(source.Path)), ['Dark.S01E02.1080p.NF.WEB-DL.mkv', 'Dark.S01E02.German.1080p.WEB.mkv', 'Home.Before.Dark.S01E02.1080p.WEB.mkv'], `play ${time}`);
    assert.equal(sources[0].Id, dark.episode); assert.equal(new Set(sources.map(source => source.Id)).size, 3);
  }
  assert.equal(searches() - before, 1);
  const [kept] = kinRow(dark);
  assert.deepEqual([kept.hub, kept.person, JSON.parse(kept.items)], [sql('SELECT id FROM hubs')[0].id, '#tmdb', {title: 'Dark', names: ['Dark', 'Dark'], others: [{name: 'Home Before Dark', original: 'Home Before Dark', votes: 250}]}]);
  // The Bridge's answer is kept already (another person opened it): it is used, and TMDB is not asked.
  const bridge = KIN_SHOWS['The Bridge'];
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${kept.hub}', '#tmdb', 'kin:${bridge.id.replace(/-/g, '')}', ${Math.floor(Date.now() / 1000)}, '${JSON.stringify({title: 'The Bridge', names: ['The Bridge', 'Bron/Broen'], others: [{name: 'Under the Bridge', original: 'Under the Bridge', votes: 90}]})}')`);
  assert.deepEqual((await offered(bridge.episode)).map(source => fileOf(source.Path)), ['The.Bridge.S01E02.720p.mkv', 'The.Bridge.S01E02.1080p.mkv', 'Under.the.Bridge.S01E02.1080p.mkv']);
  assert.equal(searches() - before, 1);
  // TMDB has nothing for Kingdom: its versions come as they were sent (Korean audio, and nothing she can follow to put first), and
  // nothing is kept, so it is asked again another time.
  const kingdom = KIN_SHOWS.Kingdom;
  assert.deepEqual(await offered(kingdom.episode), VERSIONS.get(kingdom.episode).sources); await settle(() => searches() - before === 2);
  assert.equal(searches() - before, 2); assert.deepEqual(kinRow(kingdom), []);
});
/* The right file first, by the 4 Dec 2026 versions study (worker/versions.ts, reasons): its recorded lists, as its own code read
   them (tests/versions-study.json.gz: the 114 titles it was worked out on, the 65 fresh ones it was checked on, and the 54 titles
   of the subtitles study). No hub is needed: these call versions.ts as it is. */
const STUDY = JSON.parse(gunzipSync(readFileSync(new URL('./versions-study.json.gz', import.meta.url))).toString());
const {arranged, reasons, suspect} = await import('../worker/versions.ts');
// A recorded version as an app is sent it: its names in its link (as the study rebuilt them), its measured length, its size and
// the label's 🎬 line under a first line.
const studied = list => list.versions.map(([file, folder, route, ticks, size, line]) => {
  const at = new URL(`https://files.example/${route ? 'sample/' : ''}play`); at.searchParams.set('filename', file); if (folder) at.searchParams.set('torrent_name', folder);
  return {Path: at.href, RunTimeTicks: ticks, Size: size, Name: `⚡ 🚀 1080p\n${line}`};
});
const kinOf = list => ({title: list.kin.title, names: list.kin.names, others: list.kin.others.map(([name, original, votes]) => ({name, original, votes}))});
const movedOf = why => why.filter(Boolean).length === why.length ? [] : why.flatMap((reason, at) => reason ? [at] : []);
const CHALLENGER = /New.Challenger.?.?.?15/;
test('the right file first, by the versions study: on all 179 recorded lists the hub moves exactly what the study’s code moved, and its rules of before say what they said, but for six right files of one show its title rule wrongly moved; without TMDB, the rules of before and the length exceptions alone', () => {
  let versions = 0, took = 0, moved = 0;
  for (const [name, lists, total, alone] of [['fifth', STUDY.fifth, 165, 127], ['eleventh', STUDY.eleventh, 39, 31]]) {
    let count = 0, without = 0;
    for (const list of lists) {
      const sources = studied(list), today = sources.map(source => suspect(source, list.facts));
      // Fighting Spirit S2E15: "New Challenger" is the title of the season's last episode and the season's own name, which these
      // files carry before the episode's number: they are the right episode (see versions.ts, title).
      const freed = today.flatMap((reason, at) => reason !== list.today[at] ? [list.versions[at][0]] : []);
      if (list.what.startsWith('Fighting Spirit')) assert.ok(freed.length === 6 && freed.every(file => CHALLENGER.test(file)) && list.today.filter(Boolean).length === 6, list.what);
      else assert.deepEqual(freed, [], `${name} ${list.what}: the rules of before say what they said`);
      const started = performance.now(), why = reasons(sources, list.facts, kinOf(list)); took += performance.now() - started;
      assert.deepEqual(movedOf(why), list.what.startsWith('Fighting Spirit') ? [] : list.moved, `${name} ${list.what}: ${why.map(reason => reason || '-').join(' ')}`);
      count += movedOf(why).length; versions += sources.length;
      // Without TMDB's answer (not asked, failed or late): the rules of before with the length exceptions alone, no kin and no
      // group; the stated time found wrong is made without the same-name check, which moves two lists' files less.
      for (const kin of [null, {title: list.kin.title, names: [], others: null}]) {
        const alone = movedOf(reasons(sources, list.facts, kin)), apart = /^(Star Trek 1966|The Voice 2011)/.test(list.what);
        if (!apart) assert.deepEqual(alone, movedOf(why.map(reason => reason === 'kin' || reason === 'group' ? '' : reason)), `${name} ${list.what}: without TMDB`);
        if (kin) without += alone.length;
      }
    }
    assert.equal(count, total, name); assert.equal(without, alone, `${name}: without TMDB`); moved += count;
  }
  // Small: all 3,422 versions of the 179 lists are worked out in well under a second (about 0.1 s on a laptop).
  assert.equal(versions, 3422); assert.equal(moved, 204); assert.ok(took < 1500, `${took} ms`);
});
// Each rule on its own, as small cases that show what it is for. Names are made up; lengths in minutes.
const version = (file, length = 0, name = '', size = 2e9) => ({Path: `https://files.example/play/${encodeURIComponent(file)}`, RunTimeTicks: length * 6e8, Size: size, Name: `⚡ 🚀 1080p${name ? `\n🎬 ${name} · S01 E04` : ''}`});
const episode = (name, runtime, extra = {}) => ({runtime, years: [2017, 2020], name: ` ${name.toLowerCase()} `, own: ' the past and the present ', others: [], number: 4, episode: ' the past and the present ', title: name, ...extra});
const why = (sources, facts, kin) => reasons(sources, facts, kin).map(reason => reason || '-').join(' ');
test('the right file first, by the versions study: a length is not judged on another cut, a misread length or a stated time every version disagrees with; a longer name of another work before a season tag goes down; an episode’s versions under another show’s name go down together', () => {
  const none = {title: 'Dark', names: ['Dark'], others: []};
  // Length: a film's other cuts by name, an episode named extended, a length under a minute on a big file: not judged.
  const film = {runtime: 147, years: [1979, 1979], name: ' apocalypse now ', own: '', others: [], film: true, title: 'Apocalypse Now'};
  assert.equal(why([version('Apocalypse.Now.1979.Redux.1080p.mkv', 202), version('Apocalypse.Now.1979.Final.Cut.mkv', 183), version('Apocalypse.Now.1979.1080p.mkv', 60)], film, null), '- - length');
  assert.equal(why([version('Dark.S01E04.Extended.1080p.mkv', 80), version('Dark.S01E04.1080p.mkv', 0.5, '', 3e9), version('Dark.S01E04.720p.mkv', 0.5, '', 5e7), version('Dark.S01E04.mkv', 52)], episode('Dark', 52), none), '- - length -');
  // A stated time every measured version disagrees with, and two or more under the show's own name agree: the time is wrong, so
  // nothing goes down for its length (Columbo's episodes run 75 to 98 minutes; one server states 45)...
  const columbo = [version('Columbo.S01E04.mkv', 74, 'Columbo'), version('Columbo.S01E04.DVDRip.mkv', 75, 'Columbo'), version('Columbo.S01E04.WEB.mkv', 0)];
  assert.equal(why(columbo, episode('Columbo', 45), {title: 'Columbo', names: ['Columbo'], others: []}), '- - -');
  assert.equal(why(columbo, episode('Columbo', 45), null), '- - -', 'TMDB did not answer: the same');
  // ... unless TMDB has another work of the same name (the agreeing ones may be that one's), or one measured version fits.
  assert.equal(why(columbo, episode('Columbo', 45), {title: 'Columbo', names: ['Columbo'], others: [{name: 'Columbo', original: 'Columbo', votes: 12}]}), 'length length -');
  assert.equal(why([...columbo, version('Columbo.S01E04.HDTV.mkv', 46, 'Columbo')], episode('Columbo', 45), null), 'length length - -');
  // Kin: another work's longer name that holds the title's own, then a season or episode tag, goes down: not with 2 votes, not
  // without a tag, not when the file carries this episode's own title.
  const kin = {title: 'Dark', names: ['Dark'], others: [{name: 'Home Before Dark', original: 'Home Before Dark', votes: 210}, {name: 'Dark Winds', original: 'Dark Winds', votes: 2}]};
  assert.equal(why([version('Home.Before.Dark.S01E04.1080p.mkv', 50), version('Dark.S01E04.1080p.mkv', 52), version('Home.Before.Dark.2020.US.S01E04.mkv'), version('Dark.Winds.S01E04.mkv'), version('Home.Before.Dark.1080p.mkv'), version('Home.Before.Dark.S01E04.The.Past.and.the.Present.mkv')], episode('Dark', 52), kin), 'kin - kin - - -');
  assert.equal(why([version('Home.Before.Dark.S01E04.1080p.mkv', 50), version('Dark.S01E04.1080p.mkv', 52)], episode('Dark', 52), {...kin, others: null}), '- -', 'TMDB did not answer: no kin');
  // Group: AIOStreams read another show's name from these (not this show's, not holding it), and every measured one is far too
  // long: all of them go down, the unmeasured one too. Not when one measured fits, and never for a film.
  const nocturne = [version('Lazarus.S01E04.1080p.mkv', 24, 'Lazarus'), version('Lazarus.S01E04.720p.mkv', 0, 'Lazarus'), version('Nocturne.S01E04.mkv', 45, 'Nocturne'), version('Nocturne.S01E04.720p.mkv', 0, 'Nocturne')];
  const answered = {title: 'Nocturne', names: ['Nocturne'], others: []};
  assert.equal(why(nocturne, episode('Nocturne', 45), answered), 'length group - -');
  assert.equal(why(nocturne, episode('Nocturne', 45), null), 'length - - -', 'TMDB did not answer: no group');
  assert.equal(why([...nocturne, version('Lazarus.S01E04.WEB.mkv', 44, 'Lazarus')], episode('Nocturne', 45), answered), 'length - - - -');
  assert.equal(why(nocturne.map(source => ({...source, Name: source.Name.split('\n')[0]})), episode('Nocturne', 45), answered), 'length - - -', 'a label that shows no name: no group');
  // Title: another episode's title straight before this episode's number is the season's name; elsewhere it still goes down.
  const ippo = episode('Fighting Spirit', 25, {number: 15, own: ' itagakis debut fight ', episode: ' itagaki s debut fight ', others: [' new challenger ', ' the first step ']});
  assert.equal(why([version('Hajime no Ippo - New Challenger - 15.mkv', 23), version('[SZN] Hajime no Ippo New Challenger - 015 [720p].mkv'), version('Hajime.no.Ippo.S02E15.New.Challenger.mkv'), version('Hajime no Ippo - The First Step - 15.mkv')], ippo, null), '- - title -');
});
test('the right file first, the person’s language: a first version whose audio is known and not theirs, with no subtitle of theirs, gives its place to the next unsuspected one ready the same way that they can follow; on the 54 titles of the subtitles study that moves two', () => {
  const reader = {audio: ['eng', 'en'], subtitles: ['eng', 'en'], marks: ['⚡', '⏳', '☁️']}, facts = {runtime: 0, years: null, name: '', own: '', others: []};
  const sources = versions => versions.map(([mark, audio, own, ext], at) => ({Id: `v${at}`, Name: `${mark} 🚀 1080p`, MediaStreams: [...audio.map(Language => ({Type: 'Audio', Language})), ...own.map(([Language, forced]) => ({Type: 'Subtitle', Language, IsExternal: false, IsForced: !!forced})), ...ext.map(([Language, failed]) => ({Type: 'Subtitle', Language, IsExternal: true, Title: failed ? '[❌] OpenSubtitles' : 'OpenSubtitles'}))]}));
  const moved = STUDY.languages.flatMap(title => {const got = arranged(sources(title.versions), facts, 'v0', null, reader); return got.language ? [[title.what, got.sources.map(source => source.Id).slice(0, 2), got.pair]] : [];});
  // Babylon Berlin S5E4 and 100 Days of Deception opened on a Russian dub with no English subtitles; the one moved first takes the
  // title's own id (the same exchange as a version moved down).
  assert.deepEqual(moved, [['Babylon Berlin', ['v0', 'v5'], {held: 'v0', other: 'v5'}], ['100 Days of Deception', ['v0', 'v1'], {held: 'v0', other: 'v1'}]]);
  const made = (...list) => sources(list);
  // Only one ready the same way (a file to be fetched takes minutes): the ready one with English subtitles is taken over the English
  // one still to be fetched before it. Not one that is suspect. Never a first whose audio is not known. Nothing for someone with
  // no audio languages saved; their subtitles count, not a forced one or one that failed.
  assert.deepEqual(arranged(made(['⚡', ['rus'], [], []], ['⏳', ['eng'], [], []], ['⚡', ['ger'], [['eng', 0]], []]), facts, 'v0', null, reader).sources.map(source => source.Id), ['v0', 'v2', 'v1']);
  assert.deepEqual(arranged(made(['⚡', ['rus'], [], []], ['⏳', ['eng'], [], []], ['⚡', ['ger'], [], []]), facts, 'v0', null, reader).sources.map(source => source.Id), ['v0', 'v1', 'v2']);
  assert.deepEqual(arranged(made(['⚡', ['rus'], [], []], ['⚡', ['eng'], [], []]), facts, 'v0', null, reader).pair, {held: 'v0', other: 'v1'});
  assert.equal(arranged(made(['⚡', ['rus'], [], []], ['⏳', ['eng'], [], []]), facts, 'v0', null, reader).language, false);
  assert.equal(arranged(made(['⚡', ['rus'], [['eng', 1]], []], ['⚡', ['eng'], [], []]), facts, 'v0', null, reader).language, true, 'a forced subtitle alone is not one to follow');
  assert.equal(arranged(made(['⚡', ['rus'], [], [['eng', 1]]], ['⚡', ['eng'], [], []]), facts, 'v0', null, reader).language, true, 'nor one that failed');
  assert.equal(arranged(made(['⚡', ['rus'], [], [['eng', 0]]], ['⚡', ['eng'], [], []]), facts, 'v0', null, reader).language, false);
  assert.equal(arranged(made(['⚡', ['und'], [], []], ['⚡', ['eng'], [], []]), facts, 'v0', null, reader).language, false, 'audio not known: never moved');
  assert.equal(arranged(made(['⚡', ['rus'], [], []], ['⚡', ['eng'], [], []]), facts, 'v0', null, undefined).language, false);
  const sample = made(['⚡', ['rus'], [], []], ['⚡', ['eng'], [], []], ['⚡', ['ger'], [], [['eng', 0]]]); sample[1].Path = 'https://files.example/play/Film.2024.sample.mkv'; sample[0].Path = 'https://files.example/play/Film.2024.mkv'; sample[2].Path = 'https://files.example/play/Film.2024.720p.mkv';
  assert.deepEqual(arranged(sample, {...facts, film: true}, 'v0', null, reader).sources.map(source => source.Id), ['v0', 'v2', 'v1'], 'the sample goes down and is not taken: the next one is, under the title’s id');
  assert.equal(arranged(sample, {...facts, film: true}, 'v0', null, reader).pair.other, 'v2');
});
test('an app signed in before its person’s sign-in changed carries on without signing in again', async () => {
  const rename = async name => {const ada = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name, groupId: ada.groupId, rows: ada.rows, settings: ada.settings, can: ada.can, trakt: ada.trakt, lists: ada.lists, v: ada.v})).status, 200); await syncAll();};
  // A new name means a new sign-in on her own server, kept without a session: the app's next request makes one.
  await rename('Ada Lovelace'); assert.equal((await raw('/System/Info', token)).status, 200);
  await rename('Ada'); assert.equal((await raw('/System/Info', token)).status, 200);
});
test('a person copies what they watched here to their MDBList, after seeing the plan', async () => {
  // A film played, an episode stopped partway, another ticked as watched: all through the hub, which keeps a note of each.
  const say = (path, body) => raw(path, token, {method: 'POST', body: JSON.stringify(body)});
  assert.equal((await say('/Sessions/Playing/Stopped', {ItemId: EP, PositionTicks: 600e7})).status, 204);
  assert.equal((await say(`/Users/${jf}/PlayedItems/${EP_HELD}`, {})).status, 200);
  await new Promise(resolve => setTimeout(resolve, 500));
  // On Activity, the tick is a line of its own.
  const ticked = (await owner('GET', '/api/activity')).body.sittings.filter(row => row.person === 'ada' && row.item === EP_HELD);
  assert.deepEqual(ticked.map(row => [row.item, row.parts, row.playing]), [[EP_HELD, 'marked', 0]]);
  // Only Ada, from her own page.
  assert.equal((await owner('GET', '/api/people/ada/carry')).status, 403);
  const ada = client(), link = (await owner('GET', '/api/people/ada/signin')).body.link.split('/join/')[1];
  assert.equal((await ada('POST', '/api/join', {token: link, password: 'ada own password'})).status, 200); adaSite = ada;
  const shown = await ada('GET', '/api/people/ada/carry');
  assert.equal(shown.status, 200, JSON.stringify(shown.body));
  assert.deepEqual(shown.body.watched.map(entry => [entry.title, entry.detail, entry.at]), [['Meta Movie', 'Movie', '2026-11-01T20:00:00.000Z']]);
  assert.deepEqual(shown.body.partway.map(entry => [entry.title, entry.detail, entry.pct]), [['Meta Show', 'Season 1 · Episode 2', 40]]);
  assert.equal(shown.body.already, 1); assert.equal(fake.watched.length, 0, 'looking writes nothing');
  const done = await ada('POST', '/api/people/ada/carry', {});
  assert.deepEqual(done.body, {watched: 1, partway: 1, trakt: 0, missed: 0, more: false, left: 0});
  assert.deepEqual(fake.watched, [{movies: [{ids: {tmdb: 603, imdb: 'tt0133093'}, watched_at: '2026-11-01T20:00:00.000Z'}]}]);
  assert.deepEqual(fake.pauses, [{show: {ids: {tmdb: 1399}, season: {number: 1, episode: {number: 2}}}, progress: 40}]);
  // Done once: a second look offers nothing, and nothing is sent twice.
  const again = await ada('GET', '/api/people/ada/carry');
  assert.equal(again.body.watched.length + again.body.partway.length, 0);
  await ada('POST', '/api/people/ada/carry', {}); assert.equal(fake.watched.length, 1); assert.equal(fake.pauses.length, 1);
});
// Trouble at a server (worker/servers.ts), from the app calls that pass through: a minute (x-test-ago says which) of at least ten,
// a third or more failed, is a span. A minute is written by the first call after it; a clean one writes nothing.
test('the rule for trouble at a server, over plain calls: an outage in bursts is one span; a busy evening with titles gone and a player reporting one for hours is none', {skip: !process.features.typescript}, async () => {
  const {bad, joins, judge, settle, shown, spansOf, QUIET} = await import('../worker/servers.ts'), {TROUBLE_QUIET} = await import('../src/data.ts').catch(() => ({TROUBLE_QUIET: Number(/TROUBLE_QUIET = (\d+)/.exec(readFileSync('src/data.ts', 'utf8'))[1])}));
  assert.equal(QUIET, TROUBLE_QUIET, 'the page and the Worker agree');
  const how = (method, path, status = 404, ms = 15) => judge(method, path, status, ms);
  // Sure routes, in any case, with the hub's address or not; a 404 by something in particular is put aside, an error of theirs is not.
  for (const path of ['/UserViews', '/h/K7M2X9/UserViews?userId=u', '/Users/u/Views', '/Users/Me', '/Users/u', '/System/Info', '/System/Info/Public', '/Users/u/Items/Resume', '/UserItems/Resume', '/Items/Latest', '/Users/u/Items/Latest?Limit=20', '/Shows/NextUp']) {assert.equal(how('GET', path), 'failed', path); assert.equal(how('GET', path, 200), 'ok'); assert.equal(how('GET', path, 401), null);}
  assert.deepEqual([how('GET', '/Shows/NextUp?SeriesId=s'), how('GET', '/Items/Latest?ParentId=p'), how('GET', '/Items/Latest?ParentId=p', 502)], ['aside', 'aside', 'failed']);
  // Lists: a 404 aside, whatever they were asked for by; their own errors, no answer and over ten seconds are not.
  assert.deepEqual([how('GET', '/Items'), how('GET', '/Users/u/Items?ParentId=p'), how('GET', '/Items', 500), how('GET', '/Items', 0), how('GET', '/Items', 200, 10_001), how('GET', '/Items', 200, 10_000), how('GET', '/Items', 400)], ['aside', 'aside', 'failed', 'failed', 'failed', 'ok', 'ok']);
  // Every other route only ever beside sure failures; pictures, files and live connections never.
  assert.deepEqual([how('GET', '/Items/x'), how('GET', '/Items/x/PlaybackInfo', 200, 25_000), how('POST', '/Sessions/Playing/Progress'), how('POST', '/UserViews'), how('POST', '/Sessions/Playing', 204)], ['aside', 'aside', 'aside', 'aside', 'ok']);
  assert.deepEqual(['/Items/x/Images/Primary', '/Videos/x/stream', '/Items/x/Download', '/socket'].map(path => how('GET', path)), [null, null, null, null]);
  assert.deepEqual([settle({calls: 4, failed: 1, aside: 20}), settle({calls: 4, failed: 2, aside: 20})], [{calls: 4, failed: 1}, {calls: 24, failed: 22}]);
  assert.deepEqual([bad(9, 9), bad(10, 3), bad(10, 4), bad(12, 4)], [false, false, true, true]);
  assert.deepEqual([joins({since: 0, until: 60}, 660), joins({since: 0, until: 60}, 720)], [true, false]); assert.deepEqual([shown({minutes: 1}), shown({minutes: 2})], [false, true]);
  // An hour like 2 Dec: every ninth minute a burst nothing is found in, stalls between. One span. (Made-up calls.)
  const T = Date.UTC(2026, 11, 2, 20, 3), call = (second, method, path, status = 200, ms = 15) => ({at: T + second * 1000, method, path, status, ms}), out = [];
  for (let minute = 0; minute <= 54; minute += 9) for (let n = 0; n < 30; n++) out.push(call(minute * 60 + n, n % 2 ? 'POST' : 'GET', n % 2 ? '/Sessions/Playing/Progress' : n % 6 ? `/Users/u/Items?ParentId=${n}` : '/UserViews', 404));
  for (let minute = 1; minute < 54; minute += 3) out.push(call(minute * 60, 'GET', '/UserViews', 200, 15_000));
  const [span, ...rest] = spansOf(out.reverse()); assert.deepEqual([rest, span.since, span.until, span.failed, span.minutes], [[], T / 1000, T / 1000 + 55 * 60, 210, 7]);
  // One bad minute alone is a span, and not one to say.
  const alone = spansOf(Array.from({length: 12}, (_, n) => call(n, 'GET', '/UserViews', 404))); assert.deepEqual(alone.map(item => [item.minutes, shown(item)]), [[1, false]]);
  // A busy evening: two thousand calls in two hours, 44 lists and 66 reports not found, close together, a lone error.
  const evening = []; for (let n = 0; n < 1900; n++) evening.push(call(n * 3.8, n % 3 ? 'POST' : 'GET', n % 3 ? '/Sessions/Playing/Progress' : '/Users/u/Items/Resume'));
  for (let n = 0; n < 66; n++) evening.push(call(1800 + n * 2, 'POST', '/Sessions/Playing/Progress', 404)); for (let n = 0; n < 44; n++) evening.push(call(4000 + n, 'GET', '/Items', 404)); evening.push(call(4010, 'GET', '/UserViews', 502));
  assert.deepEqual(spansOf(evening), []);
});
test('a burst of “not found” from her AIOMetadata server is kept as a span of trouble, extended while it goes on, and shown to the manager alone; a title or a list that is gone and a few slips are not', async () => {
  // Calls in one minute, then `lost` more of the first that the server answers with "not found" (all begun away from a minute's end).
  const burst = async (ago, paths, lost = 0) => {
    if (Date.now() % 60_000 > 45_000) await new Promise(done => setTimeout(done, 60_500 - Date.now() % 60_000));
    const began = Math.floor((Date.now() - ago * 1000) / 60_000) * 60, ask = path => raw(path, token, {headers: {'x-test-ago': String(ago)}});
    for (const path of paths) await ask(path);
    fake.lost = true; try {for (let n = 0; n < lost; n++) assert.equal((await ask('/UserViews')).status, 404);} finally {fake.lost = false;}
    await idle(); return began;
  };
  const many = (path, count) => Array(count).fill(path), later = () => burst(-60, ['/System/Info']), rows = text => query(text)[0].results, clear = () => query('DELETE FROM server_trouble; DELETE FROM server_minutes; DELETE FROM server_people');
  const spans = () => rows('SELECT server, started, ended, failed, total, minutes FROM server_trouble ORDER BY started'), minutes = () => rows('SELECT minute, calls, failed FROM server_minutes');
  await burst(0, ['/System/Info']); clear();
  // Gone: twelve of one title, and a list under something gone, beside lists that answer and (a minute after) alone.
  assert.equal((await raw(`/Users/${jf}/Items?ParentId=${GONE}`, token)).status, 404);
  await burst(3600, [...many(`/Users/${jf}/Items/${GONE}`, 12), ...many(`/Users/${jf}/Items?ParentId=${GONE}`, 12), '/UserViews']); await burst(3540, many(`/Users/${jf}/Items?ParentId=${GONE}`, 12));
  // Two slips in a minute of twelve are written, and are no trouble.
  const slips = await burst(3480, many('/UserViews', 10), 2); await later();
  assert.deepEqual(spans(), []); assert.deepEqual(minutes(), [{minute: slips, calls: 12, failed: 2}]);
  // With it, one mark for her: who had failures is counted (docs/failover.md), never named.
  const marks = () => rows('SELECT minute, mark FROM server_people ORDER BY minute'), ids = rows('SELECT id FROM people').map(row => row.id);
  assert.deepEqual(marks().map(row => row.minute), [slips]); assert.match(marks()[0].mark, /^[0-9a-f]{16}$/); assert.ok(!ids.some(id => marks()[0].mark.includes(id)));
  // A burst: nothing found, lists by what they are under among it. Four in twelve the minute after, and three clean minutes do not
  // end it; more than ten do, and the next is a span of its own.
  const first = await burst(1200, many(`/Users/${jf}/Items?ParentId=${GONE}`, 6), 8); await burst(1140, many('/UserViews', 8), 4); await burst(900, [], 10);
  const second = await burst(60, [], 10); await later();
  const kept = spans(); assert.deepEqual(kept, [{server: 'aiometadata', started: first, ended: kept[0]?.ended, failed: 28, total: 36, minutes: 3}, {server: 'aiometadata', started: second, ended: second + 60, failed: 10, total: 10, minutes: 1}]);
  assert.ok(Math.abs(kept[0].ended - first - 360) <= 60, JSON.stringify(kept));
  // One mark a minute with failures in it, however many she had, and a different one each minute: she cannot be followed across them.
  const each = marks().filter(row => row.minute >= first);
  assert.equal(each.length, 4, JSON.stringify(each.map(row => row.minute - first))); assert.equal(new Set(each.map(row => row.minute)).size, 4); assert.equal(new Set(each.map(row => row.mark)).size, 4);
  // Another running copy of the Worker saw the same minute: their counts add up in its row (the other's part put in directly).
  clear(); const third = Math.floor(Date.now() / 60_000) * 60 - 600, hubId = rows('SELECT id FROM hubs')[0].id;
  query(`INSERT INTO server_minutes (hub, server, minute, calls, failed) VALUES ('${hubId}', 'aiometadata', ${third}, 6, 3)`);
  if (Date.now() % 60_000 > 45_000) await new Promise(done => setTimeout(done, 60_500 - Date.now() % 60_000));
  const ago = Math.floor(Date.now() / 60_000) * 60 - third; assert.equal(await burst(ago, [], 5), third); await later();
  assert.deepEqual(spans(), [{server: 'aiometadata', started: third, ended: third + 60, failed: 8, total: 11, minutes: 1}]);
  // One bad minute says nothing. A second, and the span is sent, from the first. (More of a minute already bad is no second one.)
  const sent = async () => (await owner('GET', '/api/state')).body.hub.trouble; assert.equal(await sent(), undefined);
  if (Date.now() % 60_000 > 40_000) await new Promise(done => setTimeout(done, 60_500 - Date.now() % 60_000));
  assert.equal(await burst(Math.floor(Date.now() / 60_000) * 60 - third, [], 2), third); await later(); assert.deepEqual(spans().map(span => [span.failed, span.minutes]), [[10, 1]]);
  const last = await burst(Math.floor(Date.now() / 60_000) * 60 - third - 60, [], 10); await later();
  // The manager is sent it; a person, signed in to the same hub, never.
  assert.deepEqual(await sent(), [{server: 'aiometadata', since: third, until: last + 60, failed: 20, total: 23}]);
  const hers = (await adaSite('GET', '/api/state')).body; assert.equal(hers.role, 'person'); assert.ok(!('trouble' in hers.hub));
  clear(); assert.equal((await owner('GET', '/api/state')).body.hub.trouble, undefined);
});
test('watched titles asked for library by library come from everything watched, as in a real Jellyfin library', async () => {
  // Trakt's own Jellyfin sync asks this way. A library here is a catalog row, which only holds what it shows today.
  const asked = async query => JSON.parse((await raw(`/Items?${query}`, token)).text).Seen;
  const byLibrary = await asked(`userId=${jf}&parentId=${VIEW}&isPlayed=true&recursive=true&includeItemTypes=Movie`);
  assert.ok(!byLibrary.toLowerCase().includes('parentid') && byLibrary.includes('isPlayed=true'), byLibrary);
  // Under a show, or when not asking for what was watched, the question goes on exactly as asked.
  assert.ok((await asked(`userId=${jf}&parentId=${SHOW}&isPlayed=true&recursive=true`)).includes(`parentId=${SHOW}`));
  assert.ok((await asked(`userId=${jf}&parentId=${VIEW}&recursive=true`)).includes(`parentId=${VIEW}`));
});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// `ago`: how many seconds ago the report was made (a test header, front.ts), to play for a while in no time.
const say = (path, body, ago = 0) => raw(path, token, {method: 'POST', body: JSON.stringify(body), headers: ago ? {'x-test-ago': String(ago)} : {}});
// Reports are passed on in the background, after the app has its answer: wait for Trakt to have heard, then a moment more.
const heard = async count => {for (let i = 0; i < 50 && trakt.calls.length < count; i++) await pause(100); await pause(300); return trakt.calls.map(({path, body}) => ({path, body}));};
// What the page does once Trakt's sign-in has come back to it: the login it got from Trakt is handed to the hub.
const connect = async (username = 'adatrakt', slug = undefined) => {
  const got = issue(), linked = await adaSite('POST', '/api/people/ada/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username, ...(slug ? {slug} : {}), redirect: `${BASE}/api/trakt/callback`});
  assert.equal(linked.status, 200, JSON.stringify(linked.body)); assert.deepEqual(linked.body, {state: 'connected'});
};
// Trakt's asking the hub to wait (one wait for the whole site, after any refusal: trakt.ts, traktPause) is over.
const waited = () => sql("DELETE FROM runs WHERE job = 'trakt-pause'");
// Ada with her Trakt and nothing else, for as long as `check` runs: her plays here set aside, and her MDBList key too (`keyed`
// false) or her MDBList empty. What was kept of her MDBList and of the day's look goes, as when a key is removed.
const traktAlone = async (check, keyed = false) => {
  // (What the Worker was still doing, such as keeping her Recently Watched, is over first: it would keep what is set aside here.)
  await idle();
  const was = lists.recent; lists.recent = {movies: [], shows: [], episodes: []};
  sql(`UPDATE plays SET person = 'ada#away' WHERE person = 'ada'; DELETE FROM rows_cache WHERE person = 'ada' AND (kind = 'mdb_history' OR kind = 'ahead')${keyed ? '' : "; UPDATE secrets SET kind = 'mdblist#away' WHERE owner = 'ada' AND kind = 'mdblist'"}`);
  try {return await check();} finally {sql("DELETE FROM plays WHERE person = 'ada'; UPDATE plays SET person = 'ada' WHERE person = 'ada#away'; UPDATE secrets SET kind = 'mdblist' WHERE owner = 'ada' AND kind = 'mdblist#away'; DELETE FROM rows_cache WHERE person = 'ada' AND (kind = 'mdb_history' OR kind = 'ahead')"); lists.recent = was;}
};
// The same, and what was kept meanwhile is due, as if the time had passed.
const resumed = () => sql("DELETE FROM runs WHERE job = 'trakt-pause'; UPDATE trakt_outbox SET next = 0");
const sql = command => query(command)[0].results;
// A test begun within seconds of a change to someone's accounts starts once the hub's own save after it is over (pushedAt, above),
// so that save never lands in the middle of the test. (It took place during the test before's last steps when each `sql` took a
// second; with `sql` quick it would come a few seconds into the next test.)
beforeEach(async () => {if (Date.now() - pushedAt < 8000) await idle();});
const waiting = () => sql('SELECT kind, path FROM trakt_outbox ORDER BY id');
// At 03:00 UTC unless told otherwise: before the day's Trakt and MDBList look, which the drift tests run on purpose.
// (Asked once more when the connection it went out on had just been closed by the dev server: Node keeps connections open between
// requests, and one left idle for the seconds a `sql` takes can be closed at the far end as the next request is written to it. Such
// a request never reached the Worker.)
// Bringing places level (level.ts) starts by itself whenever a sync is turned on. The tests about other things take each run as
// it was before it: what it started is let go first. The tests about it set `levelling`.
let levelling = false;
// Whether something of hers moved since the last time this was asked (worker/kept.ts): her kept copies wait for a fresh answer then.
const movedOnce = () => {const was = sql("SELECT moved FROM kept_people WHERE person = 'ada'")[0]?.moved ?? 0; sql('UPDATE kept_people SET moved = 0'); return was > 0;};
const cron = (time = Date.UTC(2026, 0, 1, 3)) => {
  if (!levelling) sql('DELETE FROM level');
  const run = () => fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}&time=${time}`).then(answer => answer.text());
  return run().catch(error => ['ECONNRESET', 'UND_ERR_SOCKET', 'EPIPE'].includes(error?.cause?.code) ? run() : Promise.reject(error));
};
// A person's own rows (Trakt's public Trending charts are shared rows, not anyone's own).
// (Their own rows: not the public charts, nor what their For you places hold until the first pick.)
const rowsOf = config => config.catalogs.filter(item => /^(trakt|custom)\./.test(item.id) && !/^trakt\.(trending|popular)\.|foryou_(popular|acclaimed)_/.test(item.id)).map(item => [item.id, item.type, item.name, item.enabled]);
test('Trakt is connected one way, to the hub: the older way, a Token ID from AIOMetadata’s own Trakt page, is gone, and nothing of AIOMetadata’s own Trakt reaches her setup', async () => {
  // Ada and Ben were picked for long ago (with nothing picked) for the places and limit they have, so a run before five leaves them
  // be until the For you tests; someone never picked for, or whose places, kinds of pick or limit changed, would be picked at any hour.
  sql(`INSERT INTO foryou (hub, person, day, sig) SELECT hub, id, '2000-01-01', json_array(CASE id WHEN 'ben' THEN 'kids' ELSE 'all' END, json_array(), json_array('right-now', 'for-you-1', 'for-you-2', 'for-you-3')) FROM people`);
  // No route takes a Token ID (or removes one), whoever asks, and AIOMetadata is never asked about one.
  const asked = fake.tokenInfo ?? 0;
  for (const [method, body] of [['POST', {tokenId: 'aiom-trakt-token-id-1'}], ['DELETE', undefined]]) {assert.equal((await adaSite(method, '/api/people/ada/trakt', body)).status, 404, method); assert.equal((await owner(method, '/api/people/ada/trakt', body)).status, 404, method);}
  assert.equal(fake.tokenInfo ?? 0, asked);
  // Before Trakt is connected to the hub: no Token ID and no Trakt rows of AIOMetadata's own in her setup, nor any hiding by them;
  // the site says nothing of an older link.
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const [, ada] = playerOf('Ada');
  assert.equal(ada.config.apiKeys.traktTokenId, undefined); assert.equal(ada.config.hideWatchedTrakt, false);
  assert.ok(!ada.config.catalogs.some(item => /^trakt\.(watchlist|recommendations|upnext|unwatched)/.test(item.id)), ada.config.catalogs.map(item => item.id).join());
  const shown = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal('aiomTrakt' in shown, false); assert.equal(shown.history, null);
});
test('back from Trakt’s sign-in the browser goes straight on to the page; the login the page then hands over is kept, never shown', async () => {
  const back = await fetch(`${BASE}/api/trakt/callback?code=a1b2c3&state=s-t_9`, {redirect: 'manual'});
  assert.equal(back.status, 302); assert.equal(back.headers.get('location'), '/#/trakt?code=a1b2c3&state=s-t_9');
  const before = (await owner('GET', '/api/state')).body.hub;
  assert.equal(before.scrobble, true); assert.equal(before.traktClient, 'local-trakt-client'); assert.equal(before.people.find(person => person.id === 'ada').history, null);
  // No login, a sign-in that came back somewhere else, or nobody signed in here: nothing is kept.
  assert.equal((await adaSite('POST', '/api/people/ada/scrobble/link', {access: '', refresh: 'r'})).status, 400);
  assert.equal((await adaSite('POST', '/api/people/ada/scrobble/link', {access: 'a', refresh: 'r', redirect: 'https://elsewhere.example/steal'})).status, 400);
  assert.equal((await client()('POST', '/api/people/ada/scrobble/link', {access: 'a', refresh: 'r'})).status, 401);
  // The device code way is gone.
  assert.equal((await adaSite('POST', '/api/people/ada/scrobble', {})).status, 404);
  await connect();
  const after = await owner('GET', '/api/state'), text = JSON.stringify(after.body);
  assert.deepEqual(after.body.hub.people.find(person => person.id === 'ada').history, {username: 'adatrakt', again: false});
  assert.ok(!text.includes('trakt-access') && !text.includes('trakt-refresh'));
});
let served;
test('with Trakt connected to the hub, her setup reads her Trakt rows from the hub, and AIOMetadata’s own Trakt is no longer used', async () => {
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const [, ada] = playerOf('Ada'), [, ben] = playerOf('Ben');
  // The same rows, in the same order and under the same names, now imported from the hub's own addon; Up Next and New for you stay off.
  // With Trakt and MDBList both connected there is one Watchlist all the same.
  assert.deepEqual(rowsOf(ada.config), [['custom.aiohub_rows.all.watchlist', 'all', 'Watchlist', true], ['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', true],
    ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', true], ['custom.aiohub_rows.series.up_next', 'series', 'Up Next', false], ['custom.aiohub_rows.all.upnext_new', 'all', 'New for you', false],
    ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', true]]);
  // AIOMetadata leaves rating posters off any catalog whose id says upnext or up_next, unless the catalog says it shows the show's
  // own poster. The hub's Up Next and New for you list whole titles, so they say so: exactly those two, and no other catalog
  // carries anything of the kind (every other one is as it was, to the byte).
  assert.deepEqual(ada.config.catalogs.filter(item => item.id.startsWith('custom.') && item.metadata !== undefined).map(item => [item.id, item.metadata]).sort(), [['custom.aiohub_rows.all.upnext_new', {useShowPosterForUpNext: true}], ['custom.aiohub_rows.series.up_next', {useShowPosterForUpNext: true}]]);
  assert.ok(ada.config.catalogs.filter(item => item.id.startsWith('custom.')).every(item => /upnext|up_next/.test(item.id) === (item.metadata?.useShowPosterForUpNext === true)));
  served = ada.config.catalogs.filter(item => item.id.startsWith('custom.') && !/foryou_/.test(item.id));
  for (const item of served) {
    assert.equal(item.source, 'custom'); assert.ok(item.cacheTTL > 0 && item.cacheTTL <= 900); assert.equal(item.showInHome, true);
    assert.match(item.sourceUrl, new RegExp(`^${BASE}/api/rows/r[\\w-]{20,}/catalog/${item.type}/[a-z_]+\\.json$`));
  }
  // Ahead of the shared rows, as before, and nothing of AIOMetadata's own Trakt left: no Token ID, no hiding by it.
  assert.equal(ada.config.catalogs.findIndex(item => item.id.startsWith('custom.')), 0);
  assert.equal(ada.config.apiKeys.traktTokenId, undefined); assert.equal(ada.config.hideWatchedTrakt, false);
  // Ben has no Trakt, no MDBList and has played nothing here yet: nothing of his own, not even an empty Recently Watched.
  assert.deepEqual(rowsOf(ben.config), []);
  // The address is made once: a second sync sends nothing.
  const version = ada.config.configVersion; assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Ada')[1].config.configVersion, version);
  // A row switched off on top of her group's Home, as it was kept until 2026-12-03 (the site makes it a Home of her own now): it is
  // read as it was, only that row changes, and a save that says nothing of it leaves it off.
  const before = rowsOf(ada.config), put = async extra => {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
    return owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, settings: me.settings, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v, ...extra});};
  assert.equal((await put({picks: {'recently-watched': false, 'not-a-row': true}})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config), before.map(row => row[0] === 'custom.aiohub_rows.all.history' ? [...row.slice(0, 3), false] : row));
  assert.equal((await put({})).status, 200);
  const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal(me.rows, null); assert.deepEqual(me.picks, {'recently-watched': false});
  // What she switched on or off before the two watchlists became one, and Recently Aired became New for you, still counts:
  // MDBList's watchlist on keeps the Watchlist on even with Trakt's off, and Recently Aired on is New for you on.
  const rowNow = id => rowsOf(playerOf('Ada')[1].config).find(row => row[0] === id).slice(2);
  assert.equal((await put({picks: {'recently-watched': false, watchlist: false}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowNow('custom.aiohub_rows.all.watchlist'), ['Watchlist', false]);
  assert.equal((await put({picks: {'recently-watched': false, watchlist: false, 'mdblist-watchlist': true, 'recently-aired': true}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowNow('custom.aiohub_rows.all.watchlist'), ['Watchlist', true]); assert.deepEqual(rowNow('custom.aiohub_rows.all.upnext_new'), ['New for you', true]);
  assert.ok(!rowsOf(playerOf('Ada')[1].config).some(([id]) => /mdblist_watchlist|recently_aired/.test(id)), 'nothing is under an address from before');
  assert.equal((await put({picks: {'recently-watched': false}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowNow('custom.aiohub_rows.all.watchlist'), ['Watchlist', true]); assert.deepEqual(rowNow('custom.aiohub_rows.all.upnext_new'), ['New for you', false]);
  // Said as gone (the site does, when she goes back to the group's Home), nothing of it is left; then as it was, for what comes next.
  assert.equal((await put({picks: null})).status, 200); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').picks, undefined); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(rowNow('custom.aiohub_rows.all.history'), ['Recently Watched', true]);
  assert.equal((await put({picks: {'recently-watched': false}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  // The manager places the Trakt rows in the hub's Home and sets how each starts: Watchlist after Trending Movies, New for you
  // on (kept here as a hub saved it before, as Recently Aired, next to an MDBList watchlist that was off). Ada follows that, with
  // her own choice on top; Ben, without Trakt, gets nothing of it. Each row from before turns into what it is now, where it was.
  const hubNow = (await owner('GET', '/api/state')).body.hub, traktRow = (id, title = id, on = true) => ({id, title, kind: 'Series', source: 'Trakt', origin: 'hub', on, core: true});
  const placedRows = [hubNow.rows[0], traktRow('watchlist'), traktRow('mdblist-watchlist', 'Watchlist', false), traktRow('recently-aired', 'Recently Aired for You'), ...hubNow.rows.slice(1)];
  assert.equal((await owner('PUT', '/api/hub', {hostUrl: hubNow.hostUrl, serverName: hubNow.serverName, addons: hubNow.addons, defaults: hubNow.defaults, rows: placedRows, order: hubNow.groups.map(group => group.id), v: hubNow.v})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const catalogs = playerOf('Ada')[1].config.catalogs.map(item => item.id), at = id => catalogs.indexOf(id);
  assert.ok(at('tmdb.trending') < at('custom.aiohub_rows.all.watchlist') && at('custom.aiohub_rows.all.watchlist') < at('custom.aiohub_rows.all.upnext_new'), catalogs.join(' '));
  assert.deepEqual(rowNow('custom.aiohub_rows.all.upnext_new'), ['New for you', true]); assert.deepEqual(rowNow('custom.aiohub_rows.all.watchlist'), ['watchlist', true]);
  assert.equal(at('custom.aiohub_rows.movie.recommended'), at('custom.aiohub_rows.all.watchlist') + 1, 'a row the hub did not place follows the one before it');
  // Saved, the hub's Home holds them under what they are now: one Watchlist, and New for you.
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.rows.slice(1, 3).map(row => [row.id, row.title, row.on]), [['watchlist', 'watchlist', true], ['new-for-you', 'New for you', true]]);
  assert.deepEqual(rowsOf(playerOf('Ben')[1].config).map(([id]) => id), []);
  const back = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {hostUrl: back.hostUrl, serverName: back.serverName, addons: back.addons, defaults: back.defaults, rows: hubNow.rows, order: back.groups.map(group => group.id), v: back.v})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  // Her Trakt rows are the hub's alone: the site says nothing of an older link, and her rows are as served.
  const shown = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal('aiomTrakt' in shown, false); assert.equal(shown.trakt, true);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config).map(([id]) => id), served.map(item => item.id));
  assert.equal(trakt.reads.length, 0, 'nothing is read from Trakt until AIOMetadata asks');
});
// Her Trakt sync turned on, as she does it from her own page. Its turn in the cron is put off, so the tests of sending that follow
// are only that; what comes back from Trakt is tested further down, where her turn is made due on purpose.
const syncOn = async (earlier = false) => {assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier})).status, 200); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");};
const matchingOf = async () => (await adaSite('GET', '/api/state')).body.hub.people[0].matching;
test('connecting Trakt alone sends nothing: a film played through, a tick and the cron say nothing to Trakt, and nothing is kept to send, until she turns sync on', async () => {
  // Connected by herself a moment ago: sync is off until she answers the one question.
  assert.deepEqual(await matchingOf(), {on: false, earlier: false, passed: false, ask: true, good: 0, failing: null, why: null, waiting: null, moves: true});
  const STAR = pack('movie', 'tt0076759'), state = () => sql(`SELECT scrobbled, scrobbled_at, position FROM plays WHERE item = '${STAR}'`)[0];
  HELD[STAR] = {Id: STAR, Type: 'Movie', Name: 'Star Wars', ProviderIds: {Tmdb: '11', Imdb: 'tt0076759'}, RunTimeTicks: 6000e7, UserData: {}};
  trakt.calls = []; trakt.refused = []; trakt.reads = [];
  // Ten minutes of it played (so nothing about it is brief), paused, carried on, finished at 90%, then ticked as watched.
  await say('/Sessions/Playing', {ItemId: STAR, PositionTicks: 0}, 700); await pause(400);
  await say('/Sessions/Playing/Progress', {ItemId: STAR, PositionTicks: 300e7, IsPaused: false}, 400); await pause(400);
  await say('/Sessions/Playing/Progress', {ItemId: STAR, PositionTicks: 600e7, IsPaused: true}, 100); await pause(400);
  await say('/Sessions/Playing/Progress', {ItemId: STAR, PositionTicks: 600e7, IsPaused: false}); await pause(400);
  await say('/Sessions/Playing/Stopped', {ItemId: STAR, PositionTicks: 5400e7}); await pause(600);
  await say(`/Users/${jf}/PlayedItems/${STAR}`, {}); await pause(800);
  // The hub noted the play for her Activity, as for anyone. Trakt heard nothing, was refused nothing, and nothing waits for it.
  assert.ok(state().position > 0, 'kept here'); assert.equal(state().scrobbled, null); assert.equal(state().scrobbled_at, null);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.refused, []); assert.deepEqual(waiting(), []);
  // Left running by an app that went quiet: the five-minute cron has nothing to stop on Trakt for her, and reads nothing of hers.
  await say('/Sessions/Playing', {ItemId: STAR, PositionTicks: 5400e7}); await pause(400);
  sql(`UPDATE plays SET updated = updated - 3600 WHERE item = '${STAR}'`); await cron(); await pause(500);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []); assert.deepEqual(trakt.reads.filter(read => ['/sync/last_activities', '/sync/playback', '/sync/watched/shows'].includes(read.where)), [], 'and Trakt is not asked what she watched elsewhere');
  // A play left marked as "told" from before sync was what sending goes by, and a call of hers still in the outbox from then
  // (as for someone connected before this, with sync off): the cron sends neither, and lets both go.
  sql(`UPDATE plays SET scrobbled = 'playing', updated = unixepoch() - 3600 WHERE item = '${STAR}'`);
  sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', '${STAR}', 'stop', '/scrobble/stop', '{"movie":{"ids":{"tmdb":11}},"progress":90}', unixepoch() - 60, 1, 0, 0 FROM hubs`);
  sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', 'carry', 'mark', '/sync/history', '{"movies":[]}', unixepoch() - 60, 1, unixepoch() + 9000, 0 FROM hubs`);
  await cron(); await pause(500);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.refused, []); assert.deepEqual(waiting(), [], 'dropped, due or not'); assert.equal(state().scrobbled, null);
  // Only she can turn it on, from her own page: her manager is refused, and it stays off.
  assert.equal((await owner('POST', '/api/people/ada/matching', {on: true})).status, 403); assert.equal((await matchingOf()).on, false);
  // Star Wars is taken away again, for the tests after.
  sql(`DELETE FROM plays WHERE item = '${STAR}'; DELETE FROM sittings WHERE item = '${STAR}'`);
  // She turns it on: from here what she watches goes to Trakt as it plays (the tests that follow).
  await syncOn(); assert.equal((await matchingOf()).on, true); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').matching.on, true);
});
test('with sync on, a film played, paused, carried on, skipped ahead and finished reaches Trakt as start (at once), pause, start, start, stop', async () => {
  const film = {movie: {ids: {tmdb: 27205, imdb: 'tt1375666'}}};
  // Its first ten minutes play over ten minutes (reports dated back), so the stop at the end counts (see brief in trakt.ts).
  // Trakt hears of it as it starts, so it shows her as watching at once; the reports that follow add nothing.
  await say('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0}, 700);
  assert.deepEqual(await heard(1), [{path: '/scrobble/start', body: {...film, progress: 0}}], 'the start, at once'); assert.equal(sql(`SELECT scrobbled FROM plays WHERE item = '${FILM}'`)[0].scrobbled, 'playing');
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 30e7, IsPaused: false}, 670); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 150e7, IsPaused: false}, 550); await pause(400); assert.equal(trakt.calls.length, 1);
  // Plain progress is not passed on; a pause is, at once, and only once however often the app says it is still paused.
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 180e7, IsPaused: false}, 520);
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 600e7, IsPaused: true}, 100); await heard(2);
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 600e7, IsPaused: true});
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 600e7, IsPaused: false}); await heard(3);
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 620e7, IsPaused: false});
  // Skipped ahead half an hour: Trakt is told the new place.
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 2400e7, IsPaused: false}); await heard(4);
  await say('/Sessions/Playing/Stopped', {ItemId: FILM, PositionTicks: 5400e7});
  assert.deepEqual(await heard(5), [
    {path: '/scrobble/start', body: {...film, progress: 0}}, {path: '/scrobble/pause', body: {...film, progress: 10}},
    {path: '/scrobble/start', body: {...film, progress: 10}}, {path: '/scrobble/start', body: {...film, progress: 40}},
    {path: '/scrobble/stop', body: {...film, progress: 90}},
  ]);
  assert.ok(trakt.calls.every(call => call.auth === 'trakt-access-1'));
  // The app then ticks it as watched, as many do: Trakt already counted the stop, so nothing more is sent.
  await say(`/Users/${jf}/PlayedItems/${FILM}`, {}); await pause(800);
  assert.equal(trakt.calls.length, 5);
});
test('an episode goes by its show’s ids with its season and number, and a repeated stop (409) counts as done', async () => {
  trakt.calls = []; trakt.stop = 409;
  const episode = {show: {ids: {tmdb: 1399}}, episode: {season: 1, number: 3}};
  await say('/Sessions/Playing', {ItemId: EP3, PositionTicks: 0}, 300); await heard(1);
  await say('/Sessions/Playing/Progress', {ItemId: EP3, PositionTicks: 280e7, IsPaused: false}, 20); await pause(400);
  await say('/Sessions/Playing/Stopped', {ItemId: EP3, PositionTicks: 5700e7});
  assert.deepEqual(await heard(2), [{path: '/scrobble/start', body: {...episode, progress: 0}}, {path: '/scrobble/stop', body: {...episode, progress: 95}}]);
  trakt.stop = 201;
});
test('with sync on, nothing of the paused gate reaches Trakt or her plays: from a paused app, or from one still on its version after', async () => {
  trakt.calls = []; const GATE = '6a7e0000000000000000000000000000';
  const kept = () => sql(`SELECT (SELECT count(*) FROM plays WHERE item = '${FILM}') AS plays, (SELECT max(updated) FROM plays WHERE item = '${FILM}') AS updated, (SELECT count(*) FROM sittings WHERE item = '${FILM}') AS sittings, (SELECT count(*) FROM trakt_outbox) AS waiting`)[0], before = kept();
  const paused = async on => {const ada = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: ada.name, groupId: ada.groupId, rows: ada.rows, settings: ada.settings, can: ada.can, paused: on, trakt: ada.trakt, lists: ada.lists, v: ada.v})).status, 200);};
  // Paused, on an app signed in afresh: the film's reports, gate or not, are answered and dropped.
  await paused(true);
  const details = (await owner('GET', '/api/people/ada/signin')).body, signed = JSON.parse((await raw('/Users/AuthenticateByName', '', {method: 'POST', body: JSON.stringify({Username: 'Ada', Pw: details.password}), headers: {authorization: 'MediaBrowser Client="Test", Device="TV", DeviceId="gate-aiom"'}})).text);
  const gated = (path, body) => raw(path, signed.AccessToken, {method: 'POST', body: JSON.stringify(body), headers: {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="gate-aiom", Token="${signed.AccessToken}"`}});
  for (const [path, ticks] of [['/Sessions/Playing', 0], ['/Sessions/Playing/Progress', 4e7], ['/Sessions/Playing/Stopped', 8e7]]) assert.equal((await gated(path, {ItemId: FILM, MediaSourceId: GATE, PositionTicks: ticks})).status, 204, path);
  assert.equal((await gated('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0})).status, 204);
  // Not paused any more, an app still on the gate's version: its reports are dropped too.
  await paused(false);
  for (const path of ['/Sessions/Playing', '/Sessions/Playing/Stopped']) assert.equal((await say(path, {ItemId: FILM, MediaSourceId: GATE, PositionTicks: 8e7})).status, 204, path);
  await pause(1500);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(kept(), before);
  sql("DELETE FROM devices WHERE device = 'gate-aiom'");
});
test('an episode opened, run to the end and left within two minutes (seen it already) is no watch: Trakt hears it start and then pause, never a stop or a tick, and it is not on Activity', async () => {
  // A sitting of its own (the one above was over an hour ago), and Trakt not yet told this one was watched.
  const data = HELD[EP3].UserData, ticks = fake.ticks.length, was = sql(`SELECT position, playing, updated, scrobbled, scrobbled_at, parts FROM plays WHERE item = '${EP3}'`)[0], value = v => v == null ? 'NULL' : typeof v === 'number' ? v : `'${v}'`;
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE item = '${EP3}'`); sql(`UPDATE plays SET scrobbled = NULL WHERE item = '${EP3}'`);
  trakt.calls = [];
  const episode = {show: {ids: {tmdb: 1399}}, episode: {season: 1, number: 3}};
  await say('/Sessions/Playing', {ItemId: EP3, PositionTicks: 0}); await heard(1);
  await say('/Sessions/Playing/Progress', {ItemId: EP3, PositionTicks: 5600e7, IsPaused: false}); await heard(2);
  assert.equal(sql(`SELECT scrobbled FROM plays WHERE item = '${EP3}'`)[0].scrobbled, 'playing');
  // Trakt shows it as being watched from the start, and where she skipped to. Its stop at 95% is not sent as a stop, which Trakt
  // would count as watched: a pause goes instead, under 80%, so "watching now" ends and nothing is added to her history. The
  // app's tick as it moves on, and the cron after, send nothing.
  await say('/Sessions/Playing/Stopped', {ItemId: EP3, PositionTicks: 5700e7}); await heard(3);
  await say(`/Users/${jf}/PlayedItems/${EP3}`, {}); await pause(400);
  sql(`UPDATE plays SET updated = updated - 3600 WHERE item = '${EP3}'`); await cron(); await pause(400);
  assert.deepEqual(trakt.calls.map(({path, body}) => ({path, body})), [{path: '/scrobble/start', body: {...episode, progress: 0}}, {path: '/scrobble/start', body: {...episode, progress: 93.33}}, {path: '/scrobble/pause', body: {...episode, progress: 1}}]);
  assert.ok(!trakt.calls.some(call => call.path === '/scrobble/stop' || call.path === '/sync/history'), 'not counted as watched');
  assert.deepEqual(waiting(), []); assert.equal(sql(`SELECT scrobbled FROM plays WHERE item = '${EP3}'`)[0].scrobbled, 'stopped');
  // Activity keeps the earlier sitting, where a few minutes were played, and leaves this one out.
  const shown = (await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === EP3);
  assert.deepEqual(shown.map(row => row.parts), ['0-280']);
  // Put back as it was, for the tests after (the card's comparison, For you).
  sql(`DELETE FROM sittings WHERE item = '${EP3}' AND parts != '0-280'`); sql(`UPDATE sittings SET started = started + 7200, updated = updated + 7200 WHERE item = '${EP3}'`);
  sql(`UPDATE plays SET ${Object.entries(was).map(([key, v]) => `${key} = ${value(v)}`).join(', ')} WHERE item = '${EP3}'`); HELD[EP3].UserData = data; fake.ticks.length = ticks;
});
test('a peek is no watch: a title opened for half a minute shows on Trakt as being watched and ends with a pause, never a stop; an earlier spot is put back; a title Trakt counted as watched stays so; a real sitting goes as it always did', async () => {
  const BLADE = pack('movie', 'tt0083658'), film = {movie: {ids: {tmdb: 78, imdb: 'tt0083658'}}}, state = () => sql(`SELECT scrobbled, scrobbled_at FROM plays WHERE item = '${BLADE}'`)[0];
  // Each part below is a sitting of its own: the one before is made to have ended two hours ago.
  const later = () => sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE item = '${BLADE}'`);
  HELD[BLADE] = {Id: BLADE, Type: 'Movie', Name: 'Blade Runner', ProviderIds: {Tmdb: '78', Imdb: 'tt0083658'}, RunTimeTicks: 6000e7, UserData: {}};
  trakt.calls = []; trakt.refused = [];
  // Opened and closed thirty seconds in: Trakt hears the start at once, and at the end one pause in place of the stop (from 1%,
  // the least Trakt keeps), so "watching now" ends. No stop, nothing in her history, nothing left waiting, and nothing from the
  // cron after.
  await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 0}, 40); assert.deepEqual(await heard(1), [{path: '/scrobble/start', body: {...film, progress: 0}}]); assert.equal(state().scrobbled, 'playing');
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 30e7, IsPaused: false}, 10); await pause(300);
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 30e7});
  assert.deepEqual(await heard(2), [{path: '/scrobble/start', body: {...film, progress: 0}}, {path: '/scrobble/pause', body: {...film, progress: 1}}]);
  assert.deepEqual(trakt.refused, []); assert.deepEqual(waiting(), []); assert.equal(state().scrobbled, 'stopped');
  sql(`UPDATE plays SET updated = updated - 3600 WHERE item = '${BLADE}'`); await cron(); await pause(400); assert.equal(trakt.calls.length, 2);
  // Again, paused in between, with a start of it still waiting to be sent from a moment Trakt was not answering: the pause
  // goes as it happens, and the pause at the end takes the waiting start's place.
  later(); trakt.calls = [];
  await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 0}, 40); await heard(1);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 30e7, IsPaused: false}, 10); await pause(300);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 30e7, IsPaused: true}, 5); await heard(2); assert.equal(state().scrobbled, 'paused');
  sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', '${BLADE}', 'start', '/scrobble/start', '{}', unixepoch(), 1, unixepoch() + 9000, 0 FROM hubs`);
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 30e7});
  assert.deepEqual((await heard(3)).map(call => [call.path, call.body.progress]), [['/scrobble/start', 0], ['/scrobble/pause', 0.5], ['/scrobble/pause', 1]]);
  assert.deepEqual(waiting(), []); assert.equal(state().scrobbled, 'stopped'); trakt.calls = [];
  // The hub's own Activity is as it was: the sitting is there while it is under way, and left out once over (too little played).
  assert.deepEqual((await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === BLADE), []);
  // A real sitting, played past two minutes: one start as it begins and none for the reports after. A pause, carrying on and
  // the stop go as they always did, and Trakt keeps the spot the stop left (5%).
  later(); await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 30e7}, 200);
  assert.deepEqual(await heard(1), [{path: '/scrobble/start', body: {...film, progress: 0.5}}]); assert.equal(state().scrobbled, 'playing');
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 90e7, IsPaused: false}, 140); await pause(400);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 180e7, IsPaused: false}, 50);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 240e7, IsPaused: false}); await pause(400); assert.equal(trakt.calls.length, 1, 'one start, not one a report');
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 240e7, IsPaused: true}); await heard(2);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 240e7, IsPaused: false}); await heard(3);
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 300e7});
  assert.deepEqual((await heard(4)).map(call => [call.path, call.body.progress]), [['/scrobble/start', 0.5], ['/scrobble/pause', 4], ['/scrobble/start', 4], ['/scrobble/stop', 5]]);
  // Hours later a peek at it, skipped far ahead and closed within the minute: the start wiped the spot Trakt kept, so the pause
  // at the end puts back where she had left it (5%), not where the peek got to.
  later(); trakt.calls = [];
  await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 300e7}, 30); await heard(1);
  await say('/Sessions/Playing/Progress', {ItemId: BLADE, PositionTicks: 5500e7, IsPaused: false}, 10); await heard(2);
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 5520e7});
  assert.deepEqual((await heard(3)).map(call => [call.path, call.body.progress]), [['/scrobble/start', 5], ['/scrobble/start', 91.67], ['/scrobble/pause', 5]]);
  assert.equal(state().scrobbled, 'stopped'); assert.deepEqual(waiting(), []);
  // (That peek is taken away again: the sitting carried on below is the real one.)
  sql(`DELETE FROM sittings WHERE item = '${BLADE}' AND started = (SELECT max(started) FROM sittings WHERE item = '${BLADE}')`); sql(`UPDATE sittings SET started = started + 7200, updated = updated + 7200 WHERE item = '${BLADE}' AND started = (SELECT max(started) FROM sittings WHERE item = '${BLADE}')`);
  // Carried on a few minutes later (the same sitting, which already counts): it starts at once, as before.
  trakt.calls = []; await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 300e7});
  assert.deepEqual(await heard(1), [{path: '/scrobble/start', body: {...film, progress: 5}}]);
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 4800e7}); await heard(2); assert.equal(state().scrobbled, 'watched');
  // Hours later she opens it for a moment and closes it: a start and a pause, no stop. The watch Trakt holds stays, and the
  // title still counts as watched here from when it was, so the app's tick from the list soon after is not sent as a second play.
  const told = state(); later(); trakt.calls = [];
  await say('/Sessions/Playing', {ItemId: BLADE, PositionTicks: 0}, 20); await heard(1); assert.equal(state().scrobbled, 'playing');
  await say('/Sessions/Playing/Stopped', {ItemId: BLADE, PositionTicks: 15e7});
  assert.deepEqual((await heard(2)).map(call => [call.path, call.body.progress]), [['/scrobble/start', 0], ['/scrobble/pause', 1]]);
  assert.deepEqual(state(), told, 'as Trakt last knew it');
  sql(`UPDATE sittings SET updated = updated - 120 WHERE item = '${BLADE}'`); await say(`/Users/${jf}/PlayedItems/${BLADE}`, {}); await pause(800);
  assert.equal(trakt.calls.length, 2); assert.deepEqual(waiting(), []);
  // Blade Runner is taken away again, for the tests after.
  sql(`DELETE FROM plays WHERE item = '${BLADE}'; DELETE FROM sittings WHERE item = '${BLADE}'`);
});
test('a file that runs longer than listed: Trakt gets the listed episode as watched from a stop past its end, and a pause there stays a pause', async () => {
  // Listed at 6000 seconds, as every title here; the file runs on. A report past the listed length by more than the margin (5%
  // here) flags it (front.ts, note). How far in is still told against the listed length, 100 at most: a start and a stop go as
  // they always did, so the stop counts as a watch of the listed title. Only the pause is held under 80%, where Trakt keeps a spot.
  const LONG = pack('movie', 'tt0071562'), film = {movie: {ids: {tmdb: 240, imdb: 'tt0071562'}}}, state = () => sql(`SELECT scrobbled, over FROM plays WHERE item = '${LONG}'`)[0];
  HELD[LONG] = {Id: LONG, Type: 'Movie', Name: 'The Long Cut', ProviderIds: {Tmdb: '240', Imdb: 'tt0071562'}, UserData: {}};
  trakt.calls = [];
  await say('/Sessions/Playing', {ItemId: LONG, PositionTicks: 0}, 700); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: LONG, PositionTicks: 150e7, IsPaused: false}, 550); await heard(1); assert.equal(state().over, 0);
  // Skipped to past the listed end, paused there, carried on, stopped.
  await say('/Sessions/Playing/Progress', {ItemId: LONG, PositionTicks: 6400e7, IsPaused: false}, 100); await heard(2); assert.equal(state().over, 6400);
  await say('/Sessions/Playing/Progress', {ItemId: LONG, PositionTicks: 6400e7, IsPaused: true}); await heard(3); assert.equal(state().scrobbled, 'paused');
  await say('/Sessions/Playing/Progress', {ItemId: LONG, PositionTicks: 6400e7, IsPaused: false}); await heard(4);
  await say('/Sessions/Playing/Stopped', {ItemId: LONG, PositionTicks: 6400e7});
  assert.deepEqual(await heard(5), [
    {path: '/scrobble/start', body: {...film, progress: 0}}, {path: '/scrobble/start', body: {...film, progress: 100}},
    {path: '/scrobble/pause', body: {...film, progress: 79.99}}, {path: '/scrobble/start', body: {...film, progress: 100}},
    {path: '/scrobble/stop', body: {...film, progress: 100}},
  ]);
  assert.deepEqual(state(), {scrobbled: 'watched', over: 6400}); assert.deepEqual(waiting(), []);
  // Taken away again, for the tests after.
  sql(`DELETE FROM plays WHERE item = '${LONG}'; DELETE FROM sittings WHERE item = '${LONG}'`); trakt.calls = [];
});
test('ticking a title as watched adds it to Trakt history', async () => {
  trakt.calls = []; sql(`UPDATE sittings SET updated = updated - 120 WHERE item = '${ITEM}'`); // its brief play earlier is over: this tick is from the list
  assert.equal((await say(`/Users/${jf}/PlayedItems/${ITEM}`, {})).status, 200);
  const [call] = await heard(1);
  assert.equal(call.path, '/sync/history'); assert.deepEqual(call.body.movies.map(({ids}) => ids), [{tmdb: 603, imdb: 'tt0133093'}]);
  assert.ok(Math.abs(Date.parse(call.body.movies[0].watched_at) - Date.now()) < 60_000); assert.equal(trakt.calls.length, 1);
});
test('a play left running by an app that went quiet is stopped on Trakt by the five-minute cron', async () => {
  // One film left at 85%, one at the very start; then half an hour without a report, as if the app was closed.
  trakt.calls = [];
  // (The first played for a few minutes up to there.)
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 4900e7}, 300); await say('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0});
  await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 5100e7, IsPaused: false}, 100); await heard(2); await pause(400);
  sql("UPDATE plays SET updated = updated - 3600 WHERE scrobbled IN ('playing', 'paused')");
  trakt.calls = [];
  await cron();
  // Only the film left at 85% is sent (Trakt records it as watched). The one left at the very start has nothing to keep, and the
  // episode whose stop Trakt already had (409) was done then, so neither is sent.
  assert.deepEqual(await heard(1), [{path: '/scrobble/stop', body: {movie: {ids: {tmdb: 550, imdb: 'tt0137523'}}, progress: 85}}]);
  await cron(); await pause(500); assert.equal(trakt.calls.length, 1);
});
test('a call Trakt turns away (429) is kept and goes through a few seconds later, after the app has its answer', async () => {
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1;
  assert.equal((await say('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0})).status, 204);
  for (let i = 0; i < 100 && !trakt.calls.length; i++) await pause(100);
  assert.deepEqual(trakt.refused.map(call => call.path), ['/scrobble/start']); assert.deepEqual(trakt.calls.map(call => call.path), ['/scrobble/start']);
  await pause(300); assert.deepEqual(waiting(), []);
});
test('while Trakt keeps refusing, calls wait in order: a stop ends a waiting pause, a tick stays, a start whose title has gone quiet is let go', async () => {
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1000;
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 600e7, IsPaused: true}); await pause(400);
  sql(`UPDATE sittings SET parts = '0-600' WHERE item = '${FILM}'`); // ten minutes played, so its stop counts (see brief in trakt.ts)
  await say('/Sessions/Playing/Stopped', {ItemId: FILM, PositionTicks: 5400e7}); await pause(400);
  await say(`/Users/${jf}/PlayedItems/${EP}`, {}); await pause(400);
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 0});
  await idle(); // the tries soon after, in the background, are over
  assert.deepEqual(waiting().map(row => row.kind), ['stop', 'mark', 'start']); assert.equal(trakt.calls.length, 0);
  assert.ok(trakt.refused.every(call => ['/scrobble/pause', '/scrobble/stop'].includes(call.path)), 'only the first in line is tried');
  // Trakt takes calls again an hour on. The finished film goes to history at the time it was stopped; the tick keeps its own
  // time; the start from an hour ago, of a film not heard from since, would be wrong by now, so it is let go.
  sql("UPDATE trakt_outbox SET next = 0, made = made - 3600"); sql(`UPDATE plays SET updated = updated - 3600 WHERE item = '${LEFT}'`); trakt.refuse = 0;
  const ticked = JSON.parse(sql("SELECT body FROM trakt_outbox WHERE kind = 'mark'")[0].body);
  movedOnce(); await cron(); const sent = await heard(2);
  assert.deepEqual(sent.map(call => call.path), ['/sync/history', '/sync/history']); await idle(); assert.ok(movedOnce(), 'taken later: her Home moved');
  assert.deepEqual(sent[0].body.movies.map(({ids}) => ids), [{tmdb: 27205, imdb: 'tt1375666'}]); assert.ok(Math.abs(Date.parse(sent[0].body.movies[0].watched_at) - (Date.now() - 3600_000)) < 120_000);
  assert.deepEqual(sent[1].body, ticked); assert.deepEqual(sent[1].body.shows[0].seasons, [{number: 1, episodes: [{number: 2, watched_at: ticked.shows[0].seasons[0].episodes[0].watched_at}]}]);
  assert.deepEqual(waiting(), []); await cron(); await pause(500); assert.equal(trakt.calls.length, 2);
});
test('a start that had to wait is sent as the title is by then: still playing, with how far in it has got; paused since, as a pause; stopped since, not at all; a short wait is sat out without the cron', async () => {
  const film = {movie: {ids: {tmdb: 550, imdb: 'tt0137523'}}}, held = () => sql("SELECT at FROM runs WHERE job = 'trakt-pause' AND at > unixepoch()");
  const state = () => sql(`SELECT scrobbled FROM plays WHERE item = '${LEFT}'`)[0].scrobbled;
  // Trakt says to wait five minutes as she starts a film. Nothing is tried meanwhile; the film plays on.
  sql(`UPDATE plays SET scrobbled = 'stopped' WHERE item = '${LEFT}'`); trakt.calls = []; trakt.refused = []; trakt.refuse = 1; trakt.retryAfter = 300;
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 600e7});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  await pause(400); assert.deepEqual(waiting().map(row => row.kind), ['start']); assert.equal(held().length, 1); trakt.refuse = 0;
  await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 780e7, IsPaused: false}); await pause(400); assert.deepEqual(trakt.calls, []);
  // The wait over, minutes later, the cron sends it first of all: as a start from where the film is now (13%), not where it began.
  sql('UPDATE trakt_outbox SET made = made - 200'); resumed(); await cron();
  assert.deepEqual(await heard(1), [{path: '/scrobble/start', body: {...film, progress: 13}}]); assert.deepEqual(waiting(), []); assert.equal(state(), 'playing');
  // The same, paused by the time the wait is over: Trakt is told it is paused there.
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1;
  await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 4000e7, IsPaused: false});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  await pause(400); trakt.refuse = 0; assert.deepEqual(waiting().map(row => row.kind), ['start']);
  await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 4200e7, IsPaused: true}); await pause(400); assert.deepEqual(waiting().map(row => row.kind), ['pause']);
  sql('UPDATE trakt_outbox SET made = made - 200'); resumed(); await cron();
  assert.deepEqual(await heard(1), [{path: '/scrobble/pause', body: {...film, progress: 70}}]); assert.deepEqual(waiting(), []);
  // Stopped by the time the wait is over (the stop itself already let go here, as if Trakt had taken it): the start is never sent.
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1;
  await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 4200e7, IsPaused: false});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  await pause(400); trakt.refuse = 0; assert.deepEqual(waiting().map(row => row.kind), ['start']);
  sql(`UPDATE plays SET scrobbled = 'stopped' WHERE item = '${LEFT}'`); sql('UPDATE trakt_outbox SET made = made - 200'); resumed(); await cron(); await pause(600);
  assert.deepEqual(trakt.calls, [], 'no start after its stop'); assert.deepEqual(waiting(), []);
  // A wait of a few seconds is sat out within the request: the call goes a second after it ends, with no cron run.
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1; trakt.retryAfter = 3;
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 4200e7});
  for (let i = 0; i < 150 && !trakt.calls.length; i++) await pause(100);
  assert.deepEqual(trakt.refused.map(call => call.path), ['/scrobble/start']); assert.deepEqual(trakt.calls.map(call => call.path), ['/scrobble/start']); await pause(300); assert.deepEqual(waiting(), []);
  // A wait of half a minute is too long for the request and ends before the next cron run would come: the run under way when
  // Trakt said so waits it out and sends the call a second after, with no run after it.
  await say('/Sessions/Playing/Stopped', {ItemId: LEFT, PositionTicks: 4200e7}); await heard(2);
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1; trakt.retryAfter = 30;
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 4200e7});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  const refusedAt = Date.now(); await pause(400); assert.deepEqual(waiting().map(row => row.kind), ['start']); trakt.refuse = 0; await cron();
  for (let i = 0; i < 400 && !trakt.calls.length; i++) await pause(100);
  assert.deepEqual(trakt.calls.map(call => call.path), ['/scrobble/start']); assert.ok(Date.now() - refusedAt >= 29_000, 'not before the wait ends'); await pause(300); assert.deepEqual(waiting().map(row => row.kind), []);
  // The pause that ends a peek (a sitting too short to count) is never let go while it waits, though the title has stopped by
  // then: it is what takes "watching now" away and puts her earlier spot back (70%, where she had paused it above).
  await say('/Sessions/Playing/Stopped', {ItemId: LEFT, PositionTicks: 4200e7}); await heard(2);
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE item = '${LEFT}'`); trakt.calls = []; trakt.refused = []; trakt.retryAfter = 0;
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 5000e7}, 20); await heard(1); trakt.refuse = 1; trakt.retryAfter = 300;
  await say('/Sessions/Playing/Stopped', {ItemId: LEFT, PositionTicks: 5020e7});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  await pause(400); trakt.refuse = 0; assert.deepEqual(trakt.refused.map(call => [call.path, call.body.progress]), [['/scrobble/pause', 70]]); assert.deepEqual(waiting().map(row => row.kind), ['pause']); assert.equal(state(), 'stopped');
  sql('UPDATE trakt_outbox SET made = made - 400'); resumed(); await cron();
  assert.deepEqual((await heard(2)).map(call => [call.path, call.body.progress]), [['/scrobble/start', 83.33], ['/scrobble/pause', 70]]); assert.deepEqual(waiting(), []);
  sql(`DELETE FROM sittings WHERE item = '${LEFT}' AND started = (SELECT max(started) FROM sittings WHERE item = '${LEFT}')`); sql(`UPDATE sittings SET started = started + 7200, updated = updated + 7200 WHERE item = '${LEFT}'`);
  trakt.retryAfter = 0; sql(`UPDATE plays SET scrobbled = 'stopped' WHERE item = '${LEFT}'`); trakt.calls = []; trakt.refused = [];
});
test('told how long to wait (429 with Retry-After), new calls are kept untried, in order, until the wait is over; a 429 that says no time waits five minutes', async () => {
  // (Longer than the cron itself would wait out: trakt.ts, waitOut.)
  trakt.calls = []; trakt.refused = []; trakt.refuse = 1; trakt.retryAfter = 280;
  const time = Math.floor(Date.now() / 1000), held = () => sql("SELECT at, count FROM runs WHERE job = 'trakt-pause' AND at > unixepoch()");
  // How long the waits held this copy today, for Background work (util.ts WAITED): only what each added, one row a day.
  const today = new Date().toISOString().slice(0, 10), waited = () => sql(`SELECT count FROM runs WHERE job = 'trakt-waited:${today}'`)[0]?.count ?? 0;
  sql("DELETE FROM runs WHERE job LIKE 'trakt-waited:%'");
  await say('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0});
  for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
  assert.deepEqual(trakt.refused.map(call => call.path), ['/scrobble/start']);
  // The wait is kept once for the whole site, naming nobody, as long as Trakt said and a second, and her page can say until when.
  await pause(300); assert.equal(held().length, 1); assert.ok(held()[0].at > time + 270 && held()[0].at <= time + 295, JSON.stringify(held()));
  const told = (await owner('GET', '/api/state')).body.hub; assert.equal(told.people.find(person => person.id === 'ada').matching.until, held()[0].at);
  // Background work says it too, for the whole hub (the Trakt group's line: "Trakt asked us to wait until …").
  assert.equal(told.jobs.traktUntil, held()[0].at);
  // As long as Trakt said, and the second: 281 s, from when it was heard.
  const first = waited(); assert.ok(first >= 279 && first <= 283, String(first)); assert.equal(told.jobs.traktWaited, first);
  // Trakt would take calls again, but it said to wait: what she does meanwhile is kept, not tried. A pause takes the place of the
  // waiting start of the same film, as it always did; a start of another film goes behind it.
  trakt.refuse = 0;
  await say('/Sessions/Playing/Progress', {ItemId: FILM, PositionTicks: 600e7, IsPaused: true}); await pause(400);
  await say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 0});
  await idle(); // the tries soon after, in the background, are over
  await cron(); await pause(500);
  assert.deepEqual(waiting().map(row => row.kind), ['pause', 'start']); assert.deepEqual(trakt.calls, [], 'nothing reaches Trakt during the wait'); assert.equal(trakt.refused.length, 1, 'and nothing more is turned away');
  assert.ok(sql('SELECT next FROM trakt_outbox').every(row => row.next > time + 150), 'each is due when the wait is over');
  // The wait is over: they go through, in the order they came.
  resumed(); await cron(); const sent = await heard(2);
  assert.deepEqual(sent.map(call => call.path), ['/scrobble/pause', '/scrobble/start']); assert.deepEqual(waiting(), []);
  const over = (await owner('GET', '/api/state')).body.hub; assert.equal(over.people.find(person => person.id === 'ada').matching.until, undefined); assert.equal(over.jobs.traktUntil, undefined);
  // A refusal that says no time waits five minutes (and a second), not a few seconds: nothing is tried again before then.
  trakt.retryAfter = 0; trakt.noRetryAfter = true; trakt.calls = []; trakt.refused = []; trakt.refuse = 1;
  try {
    const from = Math.floor(Date.now() / 1000);
    await say('/Sessions/Playing/Progress', {ItemId: LEFT, PositionTicks: 300e7, IsPaused: true});
    for (let i = 0; i < 100 && !trakt.refused.length; i++) await pause(100);
    await idle(); assert.deepEqual(trakt.refused.map(call => call.path), ['/scrobble/pause']); assert.deepEqual(trakt.calls, []);
    assert.ok(held()[0].at >= from + 300 && held()[0].at <= from + 305, JSON.stringify(held())); assert.deepEqual(waiting().map(row => row.kind), ['pause']);
    await cron(); await pause(500); assert.deepEqual(trakt.calls, [], 'not tried by the cron either'); assert.equal(trakt.refused.length, 1);
    // Another refusal that says no time, within the hour after that wait ends: ten minutes this time.
    sql("UPDATE runs SET at = unixepoch() - 60 WHERE job = 'trakt-pause'"); sql('UPDATE trakt_outbox SET next = 0'); trakt.refuse = 1; const again = Math.floor(Date.now() / 1000);
    await cron(); for (let i = 0; i < 100 && trakt.refused.length < 2; i++) await pause(100); await idle();
    assert.equal(trakt.refused.length, 2); assert.deepEqual(trakt.calls, []); assert.ok(held()[0].at >= again + 600 && held()[0].at <= again + 606, JSON.stringify(held())); assert.equal(held()[0].count, 2);
    // Each wait counted once, for what it added after the one before had ended: 281 + 301 + 601 seconds, give or take a second each.
    assert.ok(Math.abs(waited() - (first + 301 + 601)) <= 3, String(waited())); assert.equal((await owner('GET', '/api/state')).body.hub.jobs.traktWaited, waited());
  } finally {trakt.noRetryAfter = false; trakt.refuse = 0;}
  resumed(); await cron(); await heard(1); assert.deepEqual(waiting(), []);
});
test('a connection near its end is renewed once, and the new pair is kept', async () => {
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  assert.deepEqual(trakt.revoked, [{token: 'trakt-access-1', client_id: 'local-trakt-client'}]);
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').history, null);
  // Connected again with an hour left: the next calls renew it first, once, however many arrive together.
  // (A new connection starts with sync off, whatever it was before: she turns it on again.)
  trakt.expiresIn = 3600; await connect(); assert.equal((await matchingOf()).on, false); await syncOn(); trakt.calls = [];
  await Promise.all([say('/Sessions/Playing', {ItemId: FILM, PositionTicks: 0}), say('/Sessions/Playing', {ItemId: LEFT, PositionTicks: 0})]);
  await heard(2);
  assert.deepEqual(trakt.refreshed, [{refresh_token: 'trakt-refresh-2', client_id: 'local-trakt-client', redirect_uri: `${BASE}/api/trakt/callback`, grant_type: 'refresh_token'}]);
  assert.deepEqual(trakt.calls.map(call => call.path).sort(), ['/scrobble/start', '/scrobble/start']);
  // The renewed pair is what is used from then on, and it is not renewed again.
  trakt.calls = []; await say(`/Users/${jf}/PlayedItems/${LEFT}`, {}); await heard(1);
  assert.equal(trakt.calls[0].auth, 'trakt-access-3'); assert.equal(trakt.refreshed.length, 1);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').history, {username: 'adatrakt', again: false});
});
// What the page lists as missing on either side (the day's look is shown even when nothing is).
const missing = drift => drift ? [...drift.toMdblist, ...drift.toTrakt] : [];
// What the day's look found for her, less what she left out, as the hub keeps it (it is no part of what a page loads any more:
// the cron copies it across by itself). Each play with the key she would leave it out by.
const lookOf = () => {
  const row = sql("SELECT result, skipped, at FROM drift WHERE person = 'ada'")[0]; if (!row?.result) return null;
  const found = JSON.parse(row.result), skip = new Set(JSON.parse(row.skipped ?? '[]')), keyOf = miss => `${miss.kind}/${miss.tmdb}${miss.season == null ? '' : `:${miss.season}:${miss.episode}`}@${miss.at}`;
  const keep = list => list.filter(miss => !skip.has(keyOf(miss))).map(miss => ({...miss, key: keyOf(miss)}));
  return {checked: row.at, toMdblist: keep(found.toMdblist), toTrakt: keep(found.toTrakt)};
};
test('once a day her Trakt and MDBList are compared over two weeks, a few steps a run, only with her Trakt sync on; what differs is hers alone and goes across by itself', async () => {
  const T = {e3: ago(1), inception: ago(2), e2: ago(3), e1: ago(3.1), pulp: ago(4), fight: ago(5), gump: ago(6), knight: ago(7), old: ago(20)}, plus = (time, hours) => new Date(Date.parse(time) + hours * 3600e3).toISOString();
  trakt.history = [{watched_at: T.inception, type: 'movie', movie: MOVIE.inception}, {watched_at: T.e2, type: 'episode', episode: {season: 1, number: 2}, show: BB}, {watched_at: T.e1, type: 'episode', episode: {season: 1, number: 1}, show: BB},
    {watched_at: T.fight, type: 'movie', movie: MOVIE.fight}, {watched_at: T.gump, type: 'movie', movie: MOVIE.gump}, {watched_at: T.knight, type: 'movie', movie: MOVIE.knight}, {watched_at: T.old, type: 'movie', movie: MOVIE.pulp}];
  // MDBList noted the same first episode ten minutes later and Fight Club three hours later (the same viewings), has an episode and
  // a film Trakt lacks, and lacks Inception and the second episode. A play from three weeks ago is outside the window.
  lists.plays = {'show/1396': [{season_num: 1, episode_num: 1, watched_at: plus(T.e1, 1 / 6)}, {season_num: 1, episode_num: 3, watched_at: T.e3}, {season_num: 1, episode_num: 1, watched_at: T.old}],
    'movie/550': [{watched_at: plus(T.fight, 3)}], 'movie/680': [{watched_at: T.pulp}], 'movie/13': [{watched_at: T.gump}], 'movie/155': [{watched_at: T.knight}]};
  lists.recent = {movies: [MOVIE.fight, MOVIE.pulp, MOVIE.gump, MOVIE.knight].map(movie => ({last_watched_at: T.fight, movie})), shows: [], episodes: [{last_watched_at: T.e3, episode: {season: 1, number: 3, show: BB}}]};
  assert.deepEqual(waiting(), []); trakt.calls = []; const posted = fake.watched.length;
  // Before four in the morning (UTC) nothing is looked at.
  await cron(); assert.deepEqual(sql('SELECT * FROM drift'), []);
  // (What she watched here and MDBList lacks is sent by a daily step of its own, tested next: counted as done here, so this test is
  // only the look.)
  sql("INSERT INTO drift (hub, person, day, lists_day) SELECT id, 'ada', '', '9999-12-31' FROM hubs");
  const day = Date.UTC(2026, 5, 1, 4, 5);
  // With her Trakt sync off the day's look does not run at all: neither Trakt nor MDBList is asked, and nothing is kept.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); trakt.reads = []; lists.reads = [];
  await cron(day); await cron(day + 60e3);
  assert.deepEqual(sql('SELECT day, work, result FROM drift'), [{day: '', work: null, result: null}]); assert.deepEqual(trakt.reads, []); assert.deepEqual(lists.reads, []);
  // On again, with her earlier plays ticked (below, what MDBList has from before sync was turned on may go to Trakt too).
  await syncOn(true);
  // The day's look: six titles to ask MDBList about, so it takes two runs.
  await cron(day); assert.equal(sql('SELECT work IS NOT NULL AS busy FROM drift')[0].busy, 1);
  await cron(day + 300e3); assert.deepEqual(sql('SELECT day, work FROM drift'), [{day: '2026-06-01', work: null}]);
  assert.equal(trakt.reads.filter(read => read.where === '/sync/history').length, 1, 'Trakt is read once for the look');
  assert.match(trakt.reads.find(read => read.where === '/sync/history').query, /start_at=.*end_at=.*page=1&limit=100/);
  // Looking wrote nothing anywhere.
  assert.deepEqual(trakt.calls, []); assert.equal(fake.watched.length, posted);
  const mine = lookOf(), line = miss => [miss.name, miss.season ?? null, miss.episode ?? null, new Date(miss.at * 1000).toISOString()];
  assert.deepEqual(mine.toMdblist.map(line), [['Inception', null, null, T.inception], ['Breaking Bad', 1, 2, T.e2]]);
  assert.deepEqual(mine.toTrakt.map(line), [['Breaking Bad', 1, 3, T.e3], ['Pulp Fiction', null, null, T.pulp]]);
  // What it saw in both places is noted for each, dated by the play: one missing later was deleted there.
  {const seen = sql("SELECT place, play FROM sent WHERE person = 'ada' AND play LIKE 's:%' ORDER BY play, place"); assert.ok(seen.length >= 2 && seen.length % 2 === 0, JSON.stringify(seen)); assert.deepEqual([...new Set(seen.map(row => row.place))].sort(), ['mdblist', 'trakt']);}
  assert.ok(mine.checked > 0, 'when it was checked');
  // It is hers: no page is given any of it (hers or her manager's), and the manager cannot touch it.
  assert.ok(!('drift' in (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'))); assert.ok(!('drift' in (await adaSite('GET', '/api/state')).body.hub.people[0]));
  assert.equal((await owner('POST', '/api/people/ada/drift', {})).status, 403);
  // A play she says is not right is left out, now and in later looks, and is never copied.
  const pulp = mine.toTrakt.find(miss => miss.name === 'Pulp Fiction');
  assert.equal((await owner('POST', '/api/people/ada/drift', {skip: pulp.key})).status, 403);
  assert.equal((await adaSite('POST', '/api/people/ada/drift', {skip: pulp.key})).status, 200);
  assert.deepEqual(lookOf().toTrakt.map(line), [['Breaking Bad', 1, 3, T.e3]]);
  // What she watched here before (some of it before sync was on) would go to Trakt too; here she leaves it out, so what goes
  // below is only the day's look. (Copying watched-here plays is tested on its own, further down.)
  const here = (await adaSite('GET', '/api/people/ada/carry')).body;
  assert.ok(here.trakt && here.lists && here.watched.some(entry => entry.trakt === 'add'), JSON.stringify(here));
  for (const entry of [...here.watched, ...here.partway]) assert.equal((await adaSite('POST', '/api/people/ada/drift', {skip: entry.key})).status, 200);
  // Nothing is copied from her page any more (a press there only ever leaves plays out): the next run does it by itself.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/drift', {})).body, {}); await pause(300); assert.deepEqual(trakt.calls, []); assert.equal(fake.watched.length, posted);
  // The next run copies exactly the missing plays across, each with its own date, once.
  await cron(day + 600e3); await heard(1);
  assert.deepEqual(trakt.calls.map(({path, body}) => ({path, body})), [{path: '/sync/history', body: {shows: [{ids: {tmdb: 1396, imdb: 'tt0903747'}, seasons: [{number: 1, episodes: [{number: 3, watched_at: T.e3}]}]}]}}]);
  assert.deepEqual(fake.watched.slice(posted), [{movies: [{ids: {tmdb: 27205, imdb: 'tt1375666'}, watched_at: T.inception}], shows: [{ids: {tmdb: 1396, imdb: 'tt0903747'}, seasons: [{number: 1, episodes: [{number: 2, watched_at: T.e2}]}]}]}]);
  assert.deepEqual(missing(lookOf()), []);
  // The next day both have everything but the play she skipped, which stays out: nothing is shown.
  trakt.history.unshift({watched_at: T.e3, type: 'episode', episode: {season: 1, number: 3}, show: BB});
  lists.plays['movie/27205'] = [{watched_at: T.inception}]; lists.plays['show/1396'].push({season_num: 1, episode_num: 2, watched_at: T.e2}); trakt.calls = [];
  await cron(day + DAY * 1e3); await cron(day + DAY * 1e3 + 300e3);
  assert.deepEqual(sql('SELECT day, work IS NULL AS done FROM drift'), [{day: '2026-06-02', done: 1}]);
  assert.deepEqual(missing(lookOf()), []); assert.deepEqual(trakt.calls, []);
  // A day MDBList does not answer: no differences are made up from it, and the look is tried again on the next run.
  lists.refuse = true; await cron(day + 2 * DAY * 1e3);
  assert.deepEqual(sql('SELECT day, json_extract(work, \'$.tries\') AS tries FROM drift'), [{day: '2026-06-03', tries: 1}]);
  assert.deepEqual(missing(lookOf()), []);
  lists.refuse = false; await cron(day + 2 * DAY * 1e3 + 300e3); await cron(day + 2 * DAY * 1e3 + 600e3);
  assert.equal(sql('SELECT work FROM drift')[0].work, null); assert.deepEqual(missing(lookOf()), []);
});
test('once a day what she watched here and her MDBList lacks is sent by itself: once, with its name kept, never what she left out, and only after she played something', async () => {
  // A film her server holds as watched, played through the hub an hour ago, which MDBList never heard of. Everything else she
  // watched here she left out in the test above.
  const JAWS = pack('movie', 'tt0073195'), left = () => sql("SELECT lists_day, lists_at FROM drift WHERE person = 'ada'")[0], sent = from => fake.watched.slice(from).flatMap(body => body.movies ?? []).map(movie => movie.ids.tmdb);
  HELD[JAWS] = {Id: JAWS, Type: 'Movie', Name: 'Jaws', ProviderIds: {Tmdb: '578', Imdb: 'tt0073195'}, RunTimeTicks: 6000e7, UserData: {Played: true, LastPlayedDate: ago(0.04)}};
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', '${JAWS}', 'Jaws', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 3600, '' FROM hubs`);
  sql("UPDATE drift SET lists_day = NULL WHERE person = 'ada'"); assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].lists, true);
  const day = Date.UTC(2026, 5, 10, 4, 5), posted = fake.watched.length, pauses = fake.pauses.length;
  // Before four in the morning (UTC) nothing is sent. From then, a run the other steps leave alone looks, and sends it.
  await cron(Date.UTC(2026, 5, 10, 3)); assert.equal(fake.watched.length, posted); assert.equal(left().lists_day, null);
  // (Runs a minute apart here, to stay before five, when the day's For you picking starts.)
  for (let run = 0; run < 12 && !left().lists_at; run++) await cron(day + run * 60e3);
  assert.equal(left().lists_day, '2026-06-10'); assert.ok(left().lists_at > 0, 'a whole look');
  assert.deepEqual(sent(posted), [578]); assert.equal(fake.pauses.length, pauses, 'nothing she left out');
  assert.equal(fake.watched.at(-1).movies[0].watched_at, HELD[JAWS].UserData.LastPlayedDate, 'with the date she watched it');
  // Kept with its name, for What was synced on her own page (never the manager's), and counted in Background work.
  const did = (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.find(item => item.title === 'Jaws');
  assert.deepEqual({...did, at: 0}, {title: 'Jaws', detail: 'Movie', to: 'mdblist', spot: false, at: 0}); assert.equal((await owner('GET', '/api/people/ada/matching/synced')).status, 403);
  const jobs = (await owner('GET', '/api/state')).body.hub.jobs; assert.equal(jobs.listers, 1); assert.ok(jobs.listed > 0);
  // The same day it is not looked at again; the next day, with nothing played since, neither her server nor MDBList is asked.
  const signIns = fake.signIns; await cron(day + 40 * 60e3); assert.equal(fake.signIns, signIns);
  sql("UPDATE plays SET updated = updated - 3 * 86400 WHERE person = 'ada'");
  for (let run = 0; run < 6; run++) await cron(day + DAY * 1e3 + run * 60e3);
  assert.equal(left().lists_day, '2026-06-11'); assert.equal(fake.signIns, signIns, 'nothing played since'); assert.deepEqual(sent(posted), [578]);
  // She deletes it from her MDBList and watches something else here: the look runs, and Jaws stays deleted (sent once).
  sql(`UPDATE plays SET updated = unixepoch() WHERE person = 'ada' AND item = '${JAWS}'`);
  for (let run = 0; run < 6 && left().lists_day !== '2026-06-12'; run++) await cron(day + 2 * DAY * 1e3 + run * 60e3);
  assert.equal(left().lists_day, '2026-06-12'); assert.ok(fake.signIns > signIns, 'looked'); assert.deepEqual(sent(posted), [578]);
  // MDBList not answering: quietly tried again the next day, and nothing is made up.
  sql(`UPDATE plays SET updated = unixepoch() WHERE person = 'ada' AND item = '${JAWS}'; DELETE FROM sent WHERE person = 'ada' AND play = 'w:movie/578'; UPDATE drift SET day = '2026-06-13', work = NULL WHERE person = 'ada'`); lists.refuse = true;
  const at = left().lists_at; for (let run = 0; run < 6 && left().lists_day !== '2026-06-13'; run++) await cron(day + 3 * DAY * 1e3 + run * 60e3);
  lists.refuse = false; assert.equal(left().lists_day, '2026-06-13'); assert.equal(left().lists_at, at); assert.deepEqual(sent(posted), [578]);
  // Jaws is taken away again, for the tests after.
  sql(`DELETE FROM plays WHERE person = 'ada' AND item = '${JAWS}'; DELETE FROM sent WHERE person = 'ada' AND play = 'w:movie/578'; UPDATE drift SET work = NULL WHERE person = 'ada'; UPDATE plays SET updated = updated + 3 * 86400 WHERE person = 'ada'`);
});
test('with both syncs on, what she adds to her MDBList watchlist or drops there outside her apps reaches Trakt within the hour: only adds, only what changed after the first look, never what the hub or her apps did, never an import or a show on hold', async () => {
  const me = (await adaSite('GET', '/api/state')).body.hub.people[0]; assert.equal(me.lists, true); assert.equal(me.matching?.on, true);
  const due = () => sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"), marks = () => JSON.parse(sql("SELECT marks FROM sync WHERE person = 'ada'")[0].marks ?? 'null');
  const asked = () => lists.all.filter(call => call === 'GET /mdblist/sync/last_activities').length, secs = Math.floor(Date.now() / 1000), at = seconds => new Date((secs - seconds) * 1000).toISOString();
  const listed = (imdb, tmdb, title, seconds, mediatype = 'movie') => ({id: tmdb, mediatype, imdb_id: imdb, title, watchlist_at: at(seconds)}), show = (imdb, tmdb, title, seconds, hold = false) => ({dropped_at: at(seconds), on_hold: hold, show: {title, ids: {imdb, tmdb}}});
  const had = lists.watchlist; assert.deepEqual(waiting(), []);
  // What MDBList had before the hub first looked is never copied: the first look only notes where it starts, and asks nothing.
  lists.watchlist = [listed('tt0113277', 949, 'Heat', 3 * 3600)]; lists.dropped = [show('tt0903747', 1396, 'Breaking Bad', 3 * 3600)];
  lists.activity = {watchlisted_at: at(3 * 3600), dropped_at: at(3 * 3600)};
  sql("UPDATE sync SET marks = NULL WHERE person = 'ada'"); trakt.calls = []; const before = asked();
  due(); await cron(); assert.ok(marks()?.l >= secs, JSON.stringify(marks())); assert.equal(asked(), before); assert.deepEqual(trakt.calls, []);
  // As if that first look was two hours ago. Since then: a film and a show saved on MDBList's site, a film saved a minute ago
  // (not settled yet), a film the hub noted as saved in her app then, a show dropped there, one put on hold, and one dropped in
  // her app (the hub noted it then). Heat and Breaking Bad are still from before.
  sql(`UPDATE sync SET marks = json_object('l', ${secs - 7200}, 'd', ${secs - 7200}, 'm', 0) WHERE person = 'ada'`);
  sql(`INSERT INTO hearts (hub, person, key, item, state, listed, at, seen) SELECT id, 'ada', 'movie:tt0109830', '', 'own', 0, ${secs - 3600}, 0 FROM hubs WHERE true ON CONFLICT DO NOTHING`);
  sql(`INSERT INTO drops (hub, person, key, item, state, at) SELECT id, 'ada', 'series:tt0386676', '', 'own', ${secs - 3600} FROM hubs WHERE true ON CONFLICT DO NOTHING`);
  lists.watchlist = [listed('tt0137523', 550, 'Fight Club', 60), listed('tt1375666', 27205, 'Inception', 3600), listed('tt0109830', 13, 'Forrest Gump', 3600),
    listed('tt0475784', 63247, 'Westworld', 1800, 'show'), ...lists.watchlist];
  lists.dropped = [show('tt0944947', 1399, 'Game of Thrones', 1800), show('tt0306414', 1438, 'The Wire', 1800, true), show('tt0386676', 2316, 'The Office', 3600), ...lists.dropped];
  lists.activity = {watchlisted_at: at(60), dropped_at: at(1800)};
  due(); await cron(); await heard(2);
  assert.deepEqual(trakt.calls.map(({path, body}) => ({path, body})), [
    {path: '/sync/watchlist', body: {movies: [{ids: {imdb: 'tt1375666', tmdb: 27205}}], shows: [{ids: {imdb: 'tt0475784', tmdb: 63247}}]}},
    {path: '/users/hidden/dropped', body: {shows: [{ids: {imdb: 'tt0944947', tmdb: 1399}}]}}]);
  assert.equal(asked(), before + 1); assert.deepEqual(waiting(), []);
  // The show it dropped is the hub's on Trakt now, so un-dropping it in an app takes it off again. Both are on her own list of what
  // was synced, saying where they came from.
  assert.deepEqual(sql("SELECT state FROM drops WHERE person = 'ada' AND key = 'series:tt0944947'"), [{state: 'own'}]);
  const synced = (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.filter(item => /Dropped on|Saved on/.test(item.detail)).map(item => [item.title, item.detail, item.to]);
  assert.deepEqual(synced.sort(), [['Game of Thrones', 'Dropped on MDBList', 'trakt'], ['Inception', 'Saved on MDBList', 'trakt'], ['Westworld', 'Saved on MDBList', 'trakt']]);
  // Within the hour MDBList is not asked again.
  trakt.calls = []; due(); await cron(); assert.equal(asked(), before + 1); assert.deepEqual(trakt.calls, []);
  // An hour on, Fight Club has settled (dated an hour back, as is the mark): it goes, and nothing goes twice.
  sql(`UPDATE sync SET marks = json_set(marks, '$.l', json_extract(marks, '$.l') - 3600, '$.d', json_extract(marks, '$.d') - 3600, '$.m', 0) WHERE person = 'ada'`);
  lists.watchlist[0] = listed('tt0137523', 550, 'Fight Club', 3600 + 60);
  due(); await cron(); await heard(1);
  assert.deepEqual(trakt.calls.map(({path, body}) => ({path, body})), [{path: '/sync/watchlist', body: {movies: [{ids: {imdb: 'tt0137523', tmdb: 550}}]}}]);
  // An import of more than a hundred titles at once is left alone, and so is everything already looked at.
  trakt.calls = []; sql("UPDATE sync SET marks = json_set(marks, '$.l', json_extract(marks, '$.l') - 3600, '$.m', 0) WHERE person = 'ada'");
  lists.watchlist = [...Array.from({length: 101}, (_, n) => listed(`tt99${String(n).padStart(5, '0')}`, 990000 + n, `Imported ${n}`, 1200)), ...lists.watchlist]; lists.activity = {...lists.activity, watchlisted_at: at(1200)};
  due(); await cron(); await pause(300); assert.deepEqual(trakt.calls, []);
  // With her Trakt sync off nothing is asked or sent; turned on again, the next look starts afresh from then.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true})).status, 200);
  assert.equal(marks(), null);
  lists.watchlist = had; lists.dropped = []; lists.activity = {};
  sql("DELETE FROM hearts WHERE person = 'ada' AND key IN ('movie:tt1375666', 'series:tt0475784', 'movie:tt0137523', 'movie:tt0109830'); DELETE FROM drops WHERE person = 'ada' AND key IN ('series:tt0944947', 'series:tt0386676'); DELETE FROM sent WHERE person = 'ada' AND (play LIKE 'ml:%' OR play LIKE 'md:%'); UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
});
test('the rows address answers with IMDb ids from her Trakt, page by page, renewing the connection when Trakt refuses it', async () => {
  const get = async url => {const answer = await fetch(url); return {status: answer.status, body: await answer.json().catch(() => null)};};
  const address = served[0].sourceUrl.split('/catalog/')[0];
  const manifest = (await get(`${address}/manifest.json`)).body;
  assert.deepEqual(manifest.resources, ['catalog']);
  assert.deepEqual(manifest.catalogs.map(item => `${item.type}/${item.id}`), ['all/watchlist', 'all/history', 'movie/recommended', 'series/recommended', 'series/up_next', 'all/upnext_new']);
  // Trakt no longer takes the access token it has: the first read renews the connection once, then carries on.
  const renewed = trakt.refreshed.length; trakt.valid.clear(); trakt.reads = [];
  const list = await get(served[0].sourceUrl);
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.metas, [{id: 'tt0133093', type: 'movie', name: 'Meta Movie'}, {id: 'tt0944947', type: 'series', name: 'Meta Show'}, {id: 'tmdb:550', type: 'movie', name: 'Fight Club'}]);
  assert.equal(trakt.refreshed.length, renewed + 1); assert.equal(trakt.reads.at(-1).auth, `trakt-access-${trakt.issued}`);
  // Recommendations leave out what is on the watchlist or collected, and come twenty at a time, the way AIOMetadata pages.
  const films = served.find(item => item.id === 'custom.aiohub_rows.movie.recommended').sourceUrl;
  const first = (await get(films)).body.metas, last = (await get(films.replace(/\.json$/, '/skip=40.json'))).body.metas, past = (await get(films.replace(/\.json$/, '/skip=60.json'))).body.metas;
  assert.equal(first.length, 20); assert.deepEqual(first[0], {id: 'tt9000001', type: 'movie', name: 'Film 1'}); assert.deepEqual(last.map(item => item.id), ['tt9000041', 'tt9000042', 'tt9000043', 'tt9000044', 'tt9000045']); assert.deepEqual(past, []);
  const asked = trakt.reads.filter(read => read.where === '/recommendations/movies');
  assert.equal(asked.length, 1, 'later pages come from what was just read'); assert.match(asked[0].query, /ignore_collected=true/); assert.match(asked[0].query, /ignore_watchlisted=true/);
  const next = (await get(served.find(item => item.id === 'custom.aiohub_rows.series.up_next').sourceUrl)).body.metas;
  assert.deepEqual(next, [{id: 'tt0903747', type: 'series', name: 'Breaking Bad'}]);
  assert.match(trakt.reads.filter(read => read.where === '/sync/progress/up_next')[0].query ?? '', /limit=50/);
  // New for you: new episodes of her shows and films on her watchlist now out to watch at home, newest first, a show once by its
  // newest episode. Never a special, anything still to come, a show she dropped or hid from her progress on Trakt, or a title Trakt
  // has as watched. The first time, three calendars back (Trakt gives about a month at a time), her latest plays and what she hid.
  const FARGO = {title: 'Fargo', ids: {imdb: 'tt2802850', tmdb: 60622}}, LOST = {title: 'Lost', ids: {imdb: 'tt0411008', tmdb: 4607}}, DEXTER = {title: 'Dexter', ids: {imdb: 'tt0773262', tmdb: 1405}}, date = days => ago(days).slice(0, 10);
  trakt.calendar = {shows: [{first_aired: ago(9), episode: {season: 5, number: 2}, show: BB}, {first_aired: ago(2), episode: {season: 5, number: 3}, show: BB}, {first_aired: ago(40), episode: {season: 2, number: 1}, show: FARGO},
    {first_aired: ago(3), episode: {season: 0, number: 7}, show: {title: 'A special', ids: {imdb: 'tt7000001', tmdb: 70001}}}, {first_aired: ago(-0.5), episode: {season: 9, number: 1}, show: {title: 'Not out yet', ids: {imdb: 'tt7000002', tmdb: 70002}}},
    {first_aired: ago(6), episode: {season: 6, number: 1}, show: LOST}, {first_aired: ago(7), episode: {season: 8, number: 1}, show: DEXTER}],
    dvd: [{released: date(4), movie: MOVIE.heat}, {released: date(70), movie: MOVIE.gump}, {released: date(20), movie: MOVIE.pulp}, {released: date(-1), movie: MOVIE.knight}]};
  // Pulp Fiction she watched on Trakt soon after it came out, with over a hundred plays since: her plays are read as far back as the calendars.
  trakt.hidden = {progress_watched: [{type: 'show', show: DEXTER}], dropped: [...Array.from({length: 250}, (_, n) => ({type: 'show', show: {title: `Left ${n}`, ids: {tmdb: 970000 + n}}})), {type: 'show', show: LOST}]};
  trakt.history = [...Array.from({length: 120}, (_, n) => ({watched_at: ago(1 + n / 100), type: 'movie', movie: film(500 + n)})), {watched_at: ago(19), type: 'movie', movie: MOVIE.pulp}];
  const fresh = served.find(item => item.id === 'custom.aiohub_rows.all.upnext_new').sourceUrl, newOf = async (url = fresh) => (await get(url)).body.metas.map(item => item.name);
  const later = () => sql("UPDATE rows_cache SET at = at - 3600 WHERE person = 'ada' AND kind = 'new'");
  // Trakt turning the hub away the first time: nothing yet, and the next look still reads all three calendars.
  trakt.refuseReads = true; assert.deepEqual(await newOf(), []); trakt.refuseReads = false; waited(); later(); trakt.reads = [];
  assert.deepEqual((await get(fresh)).body.metas, [{id: 'tt0903747', type: 'series', name: 'Breaking Bad'}, {id: 'tt0113277', type: 'movie', name: 'Heat'}, {id: 'tt2802850', type: 'series', name: 'Fargo'}, {id: 'tt0109830', type: 'movie', name: 'Forrest Gump'}]);
  assert.deepEqual(trakt.reads.map(read => read.where), ['/calendars/my/shows', '/calendars/my/dvd', '/calendars/my/shows', '/calendars/my/dvd', '/calendars/my/shows', '/calendars/my/dvd', '/sync/history', '/sync/history', '/users/hidden/progress_watched', '/users/hidden/dropped', '/users/hidden/dropped'], 'every page of what she dropped');
  assert.ok(trakt.reads.slice(0, 6).every(read => /^\d{4}-\d\d-\d\d\/33$/.test(read.query)), 'a calendar is asked for 33 days at a time'); assert.equal(new Set(trakt.reads.slice(0, 6).map(read => read.query)).size, 3);
  // Asked again within minutes, nothing is read. Her address from before, for Recently Aired, still answers: the shows.
  trakt.reads = []; assert.deepEqual(await newOf(), ['Breaking Bad', 'Heat', 'Fargo', 'Forrest Gump']); assert.deepEqual(await newOf(`${address}/catalog/series/recently_aired.json`), ['Breaking Bad', 'Fargo']); assert.deepEqual(trakt.reads, []);
  // A title leaves once she started it here, at once and with nothing asked of Trakt: two minutes or more of it played, not less.
  const hubIs = sql('SELECT id FROM hubs')[0].id, heat = pack('movie', 'tt0113277'), played = (item, title, detail, parts) => sql(`INSERT INTO plays (hub, person, item, title, detail, parts, updated) VALUES ('${hubIs}', 'ada', '${item}', '${title}', '${detail}', '${parts}', unixepoch()) ON CONFLICT (hub, person, item) DO UPDATE SET parts = excluded.parts`);
  played(heat, 'Heat', 'Movie', '0-90'); assert.deepEqual(await newOf(), ['Breaking Bad', 'Heat', 'Fargo', 'Forrest Gump']);
  played(heat, 'Heat', 'Movie', '0-90 300-340'); assert.deepEqual(await newOf(), ['Breaking Bad', 'Fargo', 'Forrest Gump']);
  // A show leaves once its newest episode is started, not an earlier one.
  played(pack('episode', 'tt0903747', 5, 2), 'Breaking Bad', 'Season 5 · Episode 2', '0-900'); assert.deepEqual(await newOf(), ['Breaking Bad', 'Fargo', 'Forrest Gump']);
  played(pack('episode', 'tt0903747', 5, 3), 'Breaking Bad', 'Season 5 · Episode 3', '0-900'); assert.deepEqual(await newOf(), ['Fargo', 'Forrest Gump']); assert.deepEqual(trakt.reads, []);
  sql(`DELETE FROM plays WHERE person = 'ada' AND item IN ('${heat}', '${pack('episode', 'tt0903747', 5, 2)}', '${pack('episode', 'tt0903747', 5, 3)}')`);
  // Later it is read again: the latest calendar only, and her latest plays (what she hid is kept a day). Trakt has an earlier
  // episode as watched, so the show stays. Pulp Fiction, which left as watched, stays away though her latest plays no longer say so.
  trakt.history = [{watched_at: ago(0.5), type: 'episode', episode: {season: 5, number: 2}, show: BB}]; later();
  assert.deepEqual(await newOf(), ['Breaking Bad', 'Heat', 'Fargo', 'Forrest Gump']); assert.deepEqual(trakt.reads.map(read => read.where), ['/calendars/my/shows', '/calendars/my/dvd', '/sync/history']);
  // The newest episode watched on Trakt: the show leaves. A newer one out brings it back. Fargo and Forrest Gump, out longer ago
  // than the calendar read now reaches, stay until she starts them.
  trakt.history = [{watched_at: ago(0.2), type: 'episode', episode: {season: 5, number: 3}, show: BB}]; later(); assert.deepEqual(await newOf(), ['Heat', 'Fargo', 'Forrest Gump']);
  trakt.calendar.shows.push({first_aired: ago(0.1), episode: {season: 5, number: 4}, show: BB}); later(); assert.deepEqual(await newOf(), ['Breaking Bad', 'Heat', 'Fargo', 'Forrest Gump']);
  // While Trakt turns the hub away: the list as it was.
  later(); trakt.refuseReads = true; assert.deepEqual(await newOf(), ['Breaking Bad', 'Heat', 'Fargo', 'Forrest Gump']); trakt.refuseReads = false; waited(); trakt.history = [];
  // Kept by hub and person, with what left: never under a bare name.
  assert.deepEqual(sql("SELECT person, kind FROM rows_cache WHERE kind IN ('new', 'hidden') ORDER BY kind"), [{person: 'ada', kind: 'hidden'}, {person: 'ada', kind: 'new'}]);
  // Asked again within minutes, Trakt is not asked again.
  const reads = trakt.reads.length; await get(served[0].sourceUrl); assert.equal(trakt.reads.length, reads);
  // Later, while Trakt turns the hub away: the last list it gave, and Trakt is not asked again on every page.
  sql('UPDATE rows_cache SET at = at - 3600'); trakt.refuseReads = true;
  assert.deepEqual((await get(served[0].sourceUrl)).body.metas.map(item => item.id), ['tt0133093', 'tt0944947', 'tmdb:550']); assert.equal(trakt.reads.length, reads + 1);
  assert.equal((await get(served[0].sourceUrl)).body.metas.length, 3); assert.equal(trakt.reads.length, reads + 1);
  trakt.refuseReads = false; waited();
  // Recently Watched: newest first, films and shows together, a show once however many of its episodes were watched.
  trakt.history = [{watched_at: ago(1), type: 'episode', episode: {season: 1, number: 3}, show: BB}, {watched_at: ago(2), type: 'movie', movie: MOVIE.inception},
    {watched_at: ago(3), type: 'episode', episode: {season: 1, number: 2}, show: BB}, {watched_at: ago(5), type: 'movie', movie: MOVIE.fight}];
  const watched = served.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl;
  // (With her Trakt and nothing else it is Trakt's history as it comes. What she finished here and her MDBList join it otherwise:
  // tested further down.)
  const theirs = [{id: 'tt0903747', type: 'series', name: 'Breaking Bad'}, {id: 'tt1375666', type: 'movie', name: 'Inception'}, {id: 'tt0137523', type: 'movie', name: 'Fight Club'}];
  await traktAlone(async () => assert.deepEqual((await get(watched)).body.metas, theirs));
  const joined = (await get(watched)).body.metas, byId = list => [...list].sort((a, b) => a.id.localeCompare(b.id)); assert.deepEqual(byId(joined.filter(item => theirs.some(title => title.id === item.id))), byId(theirs), 'Trakt’s titles as Trakt names them, each once'); assert.equal(new Set(joined.map(item => item.id)).size, joined.length);
  // A long watchlist: a further page of a hundred is read only when someone scrolls that far, and never past Trakt's last.
  trakt.watchlist = Array.from({length: 230}, (_, n) => ({type: 'movie', movie: film(n + 100)})); sql("DELETE FROM rows_cache WHERE kind LIKE 'watchlist%'");
  const pages = () => trakt.reads.filter(read => read.where === '/sync/watchlist/all/added/desc').map(read => new URLSearchParams(read.query).get('page')), at20 = skip => get(served[0].sourceUrl.replace(/\.json$/, `/skip=${skip}.json`)).then(got => got.body.metas.map(item => item.id));
  trakt.reads = [];
  assert.deepEqual((await get(served[0].sourceUrl)).body.metas.length, 20); assert.deepEqual(pages(), ['1']);
  assert.deepEqual(await at20(80), Array.from({length: 20}, (_, n) => `tt${9000180 + n}`)); assert.deepEqual(pages(), ['1']);
  assert.deepEqual(await at20(100), Array.from({length: 20}, (_, n) => `tt${9000200 + n}`)); assert.deepEqual(pages(), ['1', '2']);
  assert.deepEqual(await at20(220), Array.from({length: 10}, (_, n) => `tt${9000320 + n}`)); assert.deepEqual(pages(), ['1', '2', '3']);
  assert.deepEqual(await at20(240), []); assert.deepEqual(await at20(400), []); assert.deepEqual(pages(), ['1', '2', '3']);
  trakt.watchlist = null; sql("DELETE FROM rows_cache WHERE kind LIKE 'watchlist%'");
  // One Watchlist from both: her Trakt's and her MDBList's as one list, newest added first. A title on both is there once, as
  // Trakt has it and where Trakt puts it (MDBList knows this one only by its TMDB id, and says it was added later).
  const both = async () => {sql("DELETE FROM rows_cache WHERE kind LIKE '%watchlist%'"); return (await get(served[0].sourceUrl)).body.metas.map(item => item.id);};
  trakt.watchlist = [{type: 'movie', listed_at: ago(1), movie: MOVIE.inception}, {type: 'show', listed_at: ago(5), show: BB}, {type: 'movie', listed_at: ago(9), movie: MOVIE.pulp}];
  lists.watchlist = [{id: 1396, mediatype: 'show', imdb_id: null, title: 'Breaking Bad', ids: {imdb: null, tmdb: 1396}, watchlist_at: ago(2)}, {id: 13, mediatype: 'movie', imdb_id: 'tt0109830', title: 'Forrest Gump', watchlist_at: ago(7)}];
  assert.deepEqual(await both(), ['tt1375666', 'tt0903747', 'tt0109830', 'tt0110912']);
  // A title only MDBList has, added there after everything on Trakt, leads. Titles MDBList stamped with one shared moment (a
  // watchlist copied over in one go: more than five alike) say nothing of when each was added, however late the stamp: they
  // come last, in MDBList's own order, and the one of them Trakt has too stays where Trakt puts it.
  const stamp = ago(0.2), copied = n => ({id: 9100 + n, mediatype: 'movie', imdb_id: `tt${9100000 + n}`, title: `Copied ${n}`, watchlist_at: stamp}), earlier = lists.watchlist;
  lists.watchlist = [{id: 680, mediatype: 'movie', imdb_id: 'tt0110912', title: 'Pulp Fiction', watchlist_at: stamp}, ...[1, 2, 3, 4, 5].map(copied), {id: 949, mediatype: 'movie', imdb_id: 'tt0113277', title: 'Heat', watchlist_at: ago(0.5)}, ...earlier];
  assert.deepEqual(await both(), ['tt0113277', 'tt1375666', 'tt0903747', 'tt0109830', 'tt0110912', 'tt9100001', 'tt9100002', 'tt9100003', 'tt9100004', 'tt9100005']);
  // Five alike are a handful, not a copy: placed by their date like any other.
  lists.watchlist = lists.watchlist.filter(item => item.id !== 680);
  assert.deepEqual((await both()).slice(0, 7), ['tt9100001', 'tt9100002', 'tt9100003', 'tt9100004', 'tt9100005', 'tt0113277', 'tt1375666']);
  lists.watchlist = earlier;
  // Where MDBList does not say when a title was added, each list keeps its own order and they take turns.
  lists.watchlist = [lists.watchlist[1], lists.watchlist[0]].map(({watchlist_at: _, ...item}) => item);
  assert.deepEqual(await both(), ['tt1375666', 'tt0109830', 'tt0903747', 'tt0110912']);
  // Only one of them holding anything: that one, as it is.
  trakt.watchlist = []; assert.deepEqual(await both(), ['tt0109830', 'tmdb:1396']);
  trakt.watchlist = null; lists.watchlist = []; sql("DELETE FROM rows_cache WHERE kind LIKE '%watchlist%'");
  // Without the token, or with a made-up one, there is nothing here.
  assert.equal((await get(`${BASE}/api/rows/rnotarealtokenatallnotreal/manifest.json`)).status, 404);
  assert.equal((await get(`${address}/catalog/movie/nothing.json`)).status, 404);
  // Disconnected from the hub with no other Trakt: the rows only Trakt fills leave her Home on the next sync, and the address
  // answers with nothing of Trakt's. The Watchlist stays for her MDBList, and Recommended for what she watched.
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.ok(!rowsOf(playerOf('Ada')[1].config).some(([id]) => /\.(up_next|upnext_new)$/.test(id)), 'no Trakt rows left'); assert.deepEqual((await get(fresh)).body, {metas: []});
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').trakt, false);
  assert.deepEqual((await get(served[0].sourceUrl)).body, {metas: []});
});
test('Recently Watched is what each person watched, from whichever of Trakt, MDBList and their watching here they have, and nobody sees anyone else’s', async () => {
  const get = async url => {const answer = await fetch(url); return {status: answer.status, body: await answer.json().catch(() => null)};};
  const urlOf = (name, id) => playerOf(name)[1].config.catalogs.find(item => item.id === id).sourceUrl, hubId = sql('SELECT id FROM hubs')[0].id;
  // Trakt gone, her MDBList key still there: the Watchlist is her MDBList's now, at the same address; Recommended stays (worked
  // out from what she watched, further down); Recently Watched keeps its address.
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config), [['custom.aiohub_rows.all.watchlist', 'all', 'Watchlist', true], ['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', true],
    ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', true], ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', false]]);
  assert.equal(urlOf('Ada', 'custom.aiohub_rows.all.watchlist'), served[0].sourceUrl);
  // A Home of her own made before she had any account, so with no Watchlist on it: the Watchlist comes first, on.
  const plain = (await owner('GET', '/api/state')).body.hub, self = plain.people.find(person => person.id === 'ada');
  assert.equal((await owner('PUT', '/api/people/ada', {...self, rows: plain.rows})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config)[0], ['custom.aiohub_rows.all.watchlist', 'all', 'Watchlist', true]); assert.equal(playerOf('Ada')[1].config.catalogs[0].id, 'custom.aiohub_rows.all.watchlist');
  assert.equal((await owner('PUT', '/api/people/ada', {...self, rows: null, v: (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').v})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  const adaWatched = urlOf('Ada', 'custom.aiohub_rows.all.history');
  assert.equal(adaWatched, served.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl);
  // From her MDBList: films and shows together, newest first, a show once however many of its episodes she watched. (What she
  // finished here is set aside for this, and joins the row further down.)
  // (Her MDBList's pages outlive a Trakt disconnect, so what earlier tests left of them goes.)
  sql("UPDATE plays SET person = 'ada#away' WHERE person = 'ada'"); sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'mdb\\_%' ESCAPE '\\'");
  lists.recent = {movies: [{last_watched_at: ago(3), movie: MOVIE.pulp}, {last_watched_at: ago(1), movie: MOVIE.gump}], shows: [], episodes: [{last_watched_at: ago(2), episode: {season: 1, number: 4, show: BB}}, {last_watched_at: ago(4), episode: {season: 1, number: 3, show: BB}}]};
  lists.reads = [];
  const fromLists = [{id: 'tt0109830', type: 'movie', name: 'Forrest Gump'}, {id: 'tt0903747', type: 'series', name: 'Breaking Bad'}, {id: 'tt0110912', type: 'movie', name: 'Pulp Fiction'}];
  assert.deepEqual((await get(adaWatched)).body.metas, fromLists);
  // Kept like Trakt's rows: asked again within minutes, MDBList is not asked again.
  assert.deepEqual((await get(adaWatched)).body.metas, fromLists); assert.deepEqual(lists.reads, ['/mdblist/sync/watched']);
  // Her MDBList watchlist, newest added first: IMDb ids where MDBList has them, else TMDB.
  lists.watchlist = [{id: 27205, mediatype: 'movie', imdb_id: 'tt1375666', title: 'Inception', ids: {imdb: 'tt1375666', tmdb: 27205}}, {id: 1396, mediatype: 'show', imdb_id: 'tt0903747', title: 'Breaking Bad'}, {id: 550, mediatype: 'movie', imdb_id: null, title: 'Fight Club', ids: {imdb: null, tmdb: 550}}];
  const theirList = urlOf('Ada', 'custom.aiohub_rows.all.watchlist'); sql("DELETE FROM rows_cache WHERE kind LIKE 'mdb_watchlist%'"); lists.reads = [];
  // The address her setup had for it before still answers, until the setup is next brought in step.
  assert.equal((await get(theirList.replace('/all/watchlist.json', '/all/mdblist_watchlist.json'))).body.metas.length, 3); assert.deepEqual(lists.reads, ['/watchlist/items@0']); lists.reads = [];
  assert.deepEqual((await get(theirList)).body.metas, [{id: 'tt1375666', type: 'movie', name: 'Inception'}, {id: 'tt0903747', type: 'series', name: 'Breaking Bad'}, {id: 'tmdb:550', type: 'movie', name: 'Fight Club'}]);
  // A long one is read a hundred at a time, a further page only once someone scrolls that far, and never past its end.
  lists.watchlist = Array.from({length: 150}, (_, n) => ({id: 9000 + n, mediatype: 'movie', imdb_id: `tt${9000000 + n}`, title: `Film ${n}`})); sql("DELETE FROM rows_cache WHERE kind LIKE 'mdb_watchlist%'"); lists.reads = [];
  const at20 = skip => get(theirList.replace(/\.json$/, `/skip=${skip}.json`)).then(got => got.body.metas.map(item => item.id));
  assert.equal((await get(theirList)).body.metas.length, 20); assert.deepEqual(lists.reads, ['/watchlist/items@0']);
  assert.deepEqual(await at20(100), Array.from({length: 20}, (_, n) => `tt${9000100 + n}`)); assert.deepEqual(lists.reads, ['/watchlist/items@0', '/watchlist/items@100']);
  assert.equal((await at20(140)).length, 10); assert.deepEqual(await at20(160), []); assert.equal(lists.reads.length, 2);
  assert.deepEqual(sql("SELECT person, kind FROM rows_cache WHERE kind LIKE 'mdb%' ORDER BY kind"), [{person: 'ada', kind: 'mdb_history'}, {person: 'ada', kind: 'mdb_watchlist'}, {person: 'ada', kind: 'mdb_watchlist.2'}, {person: 'ada', kind: 'mdb_watchlist.3'}], 'each page kept on its own, and the end after the last');
  // Ben has neither. His first play here puts Recently Watched and the Recommended rows on his Home by itself, without anyone opening the site.
  assert.deepEqual(rowsOf(playerOf('Ben')[1].config), []);
  const bensSignin = (await owner('GET', '/api/people/ben/signin')).body, bensApp = JSON.parse((await raw('/Users/AuthenticateByName', '', {method: 'POST', body: JSON.stringify({Username: 'Ben', Pw: bensSignin.password})})).text);
  assert.equal((await raw('/Sessions/Playing', bensApp.AccessToken, {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 0})})).status, 204);
  for (let n = 0; n < 50 && !rowsOf(playerOf('Ben')[1].config).length; n++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual(rowsOf(playerOf('Ben')[1].config), [['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', true], ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', true], ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', true]]);
  const benWatched = urlOf('Ben', 'custom.aiohub_rows.all.history');
  assert.notEqual(benWatched, adaWatched);
  sql("DELETE FROM plays WHERE person = 'ben'");
  // What he finished here, newest first, a show once, known by its id on his own server. An id it can't place is left out, and so
  // is a film he only began.
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration) VALUES ('${hubId}', 'ben', '${pack('movie', 'tt0114709')}', 'Toy Story', 'Movie', 100, 6000, 6000), ('${hubId}', 'ben', '${pack('episode', 'tt0944947', 1, 2)}', 'Meta Show', 'Season 1 · Episode 2', 300, 3000, 3000),
    ('${hubId}', 'ben', '${pack('episode', 'tt0944947', 1, 1)}', 'Meta Show', 'Season 1 · Episode 1', 200, 3000, 3000), ('${hubId}', 'ben', 'not-a-title-id', 'Unknown', 'Movie', 400, 6000, 6000), ('${hubId}', 'ben', '${pack('movie', 'tt0114710')}', 'Only Begun', 'Movie', 500, 600, 6000)`);
  const bens = [{id: 'tt0944947', type: 'series', name: 'Meta Show'}, {id: 'tt0114709', type: 'movie', name: 'Toy Story'}];
  // Ben is on Kids, and a row the hub makes lists only what is known to be rated for it (worker/limit.ts): nothing yet, and
  // both titles wait to be looked up. Reading the row asked TMDB nothing.
  const tmdbAsked = fake.tmdb.length; assert.deepEqual((await get(benWatched)).body.metas, []); assert.equal(fake.tmdb.length, tmdbAsked);
  assert.deepEqual(JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ben' AND kind = 'certs'")[0].items).want, [{id: 'tt0944947', type: 'series'}, {id: 'tt0114709', type: 'movie'}]);
  // Looked up since (as the cron step keeps it: which title each IMDb id is on TMDB, and its US rating), both are for children.
  sql(`UPDATE rows_cache SET items = '${JSON.stringify({certs: {m862: 'G', s1399: 'TV-PG'}, ids: {'movie:tt0114709': 862, 'series:tt0944947': 1399}, miss: {}, want: []})}' WHERE person = 'ben' AND kind = 'certs'`);
  assert.deepEqual((await get(benWatched)).body.metas, bens);
  // His address has nothing else of anyone's: no MDBList watchlist, no Trakt rows. Hers never has his plays, and his never her lists.
  const benAt = benWatched.split('/catalog/')[0];
  for (const row of ['all/mdblist_watchlist', 'all/watchlist', 'movie/recommended']) assert.deepEqual((await get(`${benAt}/catalog/${row}.json`)).body, {metas: []}, row);
  assert.deepEqual((await get(adaWatched)).body.metas, fromLists);
  // The hub's own Home (no single person) has none of these rows.
  const hubHome = [...fake.homes.values()].find(home => !home.config.jellyfinUserName);
  assert.ok(hubHome && !hubHome.config.catalogs.some(item => /^custom\./.test(item.id)), 'the hub’s Home has no one’s own rows');
  // With what she finished here back, it joins her MDBList's in the one row, each title once.
  sql("UPDATE plays SET person = 'ada' WHERE person = 'ada#away'");
  const both = (await get(adaWatched)).body.metas, finished = sql(`SELECT count(*) AS n FROM plays WHERE person = 'ada' AND unwatched = 0 AND duration > 0 AND position >= duration * 0.9`)[0].n;
  assert.ok(fromLists.every(title => both.some(item => item.id === title.id)), JSON.stringify(both)); assert.equal(new Set(both.map(item => item.id)).size, both.length); assert.ok(finished === 0 || both.length > fromLists.length, 'what she finished here is in it too');
  // Without her MDBList key: what she finished here, never Ben's, and her MDBList answers are let go.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist/key')).status, 200);
  assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind LIKE 'mdb%'"), []);
  assert.deepEqual((await get(theirList)).body, {metas: []});
  const hers = (await get(adaWatched)).body.metas, mine = sql("SELECT title FROM plays WHERE person = 'ada' ORDER BY updated DESC").map(row => row.title);
  // (Newest first among what she finished: one she only began, however lately, is not in it.)
  assert.ok(hers.length > 0 && hers.every(item => mine.includes(item.name)), JSON.stringify(hers));
  assert.ok(!hers.some(item => item.name === 'Toy Story'));
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config), [['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', true], ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', true], ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', false]]);
  // Her key back, as before.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'});
  lists.recent = {movies: [], shows: [], episodes: []}; lists.watchlist = [];
});
const hubRows = async rows => {const state = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...state, rows})).status, 200); return syncAll();};
const catalogsOf = name => playerOf(name)[1].config.catalogs, collectionsOf = name => playerOf(name)[1].config.collections ?? [];
test('suggested rows reach the player apps: TMDB ones with the TMDB key alone, MDBList ones where a key reads them', async () => {
  const before = (await owner('GET', '/api/state')).body.hub.rows, add = (id, title, kind = 'Collection') => ({id, title, kind, source: 'TMDB', origin: 'hub', on: true});
  // Bond (one TMDB collection), Wizarding World (two, as tabs), Marvel (a TMDB search and an MDBList list), Star Wars (MDBList only),
  // and a single MDBList list. The hub has no MDBList key; Ada has her own, Ben has none.
  await hubRows([add('sg.bond', 'James Bond', 'Movies, in order'), add('sg.wizarding-world', 'Wizarding World'), add('sg.mcu', 'Marvel Cinematic Universe'), add('sg.star-wars', 'Star Wars'), add('mdblist.33459.movie', 'Best Picture Winners', 'Movies'), ...before]);
  const bond = catalogsOf('Ben').find(item => item.id === 'tmdb.collection.645');
  assert.deepEqual({...bond}, {id: 'tmdb.collection.645', type: 'movie', name: 'James Bond', source: 'tmdb', metadata: {listId: '645', sortDirection: 'asc', hideUnreleased: true}, enabled: true, showInHome: true});
  // The rows for children Ben gets under the Kids limit are left aside here (see the Kids test below).
  const tabs = name => Object.fromEntries(collectionsOf(name).filter(item => item.id.startsWith('aiohub-') && !/sg-(kids-channels|animation-studios)$/.test(item.id)).map(item => [item.id, item.folders.map(folder => [folder.title, folder.sources[0].catalogId])]));
  assert.deepEqual(tabs('Ben'), {'aiohub-sg-wizarding-world': [['Harry Potter', 'tmdb.collection.1241'], ['Fantastic Beasts', 'tmdb.collection.435259']], 'aiohub-sg-mcu': [['Movies', 'tmdb.discover.movie.mcu.aiohub']]});
  assert.deepEqual(tabs('Ada'), {'aiohub-sg-wizarding-world': [['Harry Potter', 'tmdb.collection.1241'], ['Fantastic Beasts', 'tmdb.collection.435259']], 'aiohub-sg-mcu': [['Movies', 'tmdb.discover.movie.mcu.aiohub'], ['Shows', 'mdblist.32047']], 'aiohub-sg-star-wars': [['Movies', 'mdblist.198749'], ['Shows', 'mdblist.162861']]});
  // A tab's source is in the setup, on, and kept off Home; the search carries its params, the content limit applies as everywhere.
  const mcu = catalogsOf('Ben').find(item => item.id === 'tmdb.discover.movie.mcu.aiohub');
  assert.equal(mcu.enabled, true); assert.equal(mcu.showInHome, false); // Ben is under the Kids limit: TMDB itself is asked for rated titles only, so the tab comes full.
  assert.deepEqual(mcu.metadata.discover.params, {with_keywords: '180547', sort_by: 'primary_release_date.asc', 'with_runtime.gte': '60', 'primary_release_date.lte': '__tmdb_date__:today:to', certification_country: 'US', certification: 'G|PG'});
  assert.deepEqual(catalogsOf('Ada').find(item => item.id === 'tmdb.discover.movie.mcu.aiohub').metadata.discover.params, {with_keywords: '180547', sort_by: 'primary_release_date.asc', 'with_runtime.gte': '60', 'primary_release_date.lte': '__tmdb_date__:today:to'});
  assert.equal(catalogsOf('Ben').some(item => item.id.startsWith('mdblist.')), false, 'nothing that needs MDBList without a key');
  assert.ok(catalogsOf('Ada').some(item => item.id === 'mdblist.33459' && item.showInHome));
  // Taken off Home again: gone from both setups, and nothing else of theirs changed.
  await hubRows(before);
  for (const name of ['Ada', 'Ben']) {assert.deepEqual(tabs(name), {}); assert.deepEqual(catalogsOf(name).filter(item => /^tmdb\.(collection|discover)\.(?!\w+\.(trending|network|studio|popular|fy|anime|creatures|animated|zombies|service)[-.])|^mdblist\.(33459|32047|198749)$/.test(item.id)).map(item => item.id), []);}
});
test('a pasted link is checked where the list lives; one that can’t be used says why', async () => {
  const find = (who, link) => who('POST', '/api/lists', {link});
  assert.deepEqual((await find(owner, 'https://trakt.tv/users/someone/lists/heist?sort=rank')).body, {id: 'trakt.list.9001', title: 'Heist classics', kind: 'Movies & shows', source: 'Trakt'});
  assert.match((await find(owner, 'https://trakt.tv/users/someone/lists/secret')).body.message, /isn’t public/);
  assert.deepEqual((await find(owner, 'https://www.themoviedb.org/list/8300-festival')).body, {id: 'tmdb.list.8300', title: 'Festival picks', kind: 'Movies & shows', source: 'TMDB'});
  assert.match((await find(owner, 'themoviedb.org/list/8301')).body.message, /empty/);
  assert.deepEqual((await find(owner, 'https://letterboxd.com/someone/list/noir/')).body, {id: 'letterboxd.aBc12', title: 'Noir essentials', kind: 'Movies', source: 'Letterboxd'});
  assert.equal((await find(owner, 'https://letterboxd.com/someone/list/nothing-here/')).status, 404);
  // MDBList: the hub has no key, so the manager is told; Ada's own key reads it from her page.
  assert.match((await find(owner, 'https://mdblist.com/lists/someone/a-list')).body.message, /MDBList key first/);
  assert.deepEqual((await find(adaSite, 'https://mdblist.com/lists/someone/a-list')).body, {id: 'mdblist.5151.series', title: 'A list', kind: 'Series', source: 'MDBList'});
  assert.match((await find(owner, 'https://trakt.tv/shows/breaking-bad')).body.message, /not a list link/);
  assert.match((await find(owner, 'https://example.com/list')).body.message, /Trakt, Letterboxd, MDBList or TMDB/);
  // Each becomes a row the player apps get, in the list's own order.
  const before = (await owner('GET', '/api/state')).body.hub.rows, row = (id, title) => ({id, title, kind: 'List', source: 'Link', origin: 'hub', on: true});
  await hubRows([row('trakt.list.9001', 'Heist classics'), row('tmdb.list.8300', 'Festival picks'), row('letterboxd.aBc12', 'Noir essentials'), ...before]);
  const got = id => {const item = catalogsOf('Ben').find(catalog => catalog.id === id); return item && [item.type, item.source, item.showInHome, item.metadata];};
  assert.deepEqual([got('trakt.list.9001'), got('tmdb.list.8300'), got('letterboxd.aBc12')], [['all', 'trakt', true, {privacy: 'public'}], ['all', 'tmdb', true, {listId: '8300'}], ['all', 'letterboxd', true, {isWatchlist: false, identifier: 'aBc12'}]]);
  await hubRows(before);
  assert.equal(catalogsOf('Ben').some(item => /^(trakt|tmdb)\.list\.|^letterboxd\./.test(item.id)), false);
});
test('her own lists and what her watching suggests are hers alone, from her own page', async () => {
  trakt.expiresIn = 7 * 86400; await connect();
  // Never the manager's to see, even for her.
  assert.equal((await owner('GET', '/api/people/ada/lists')).status, 403); assert.equal((await owner('GET', '/api/people/ada/because')).status, 403);
  const got = (await adaSite('GET', '/api/people/ada/lists')).body.lists;
  // Her own lists as one row to add, the ones she liked as another, then each list by itself.
  assert.deepEqual(got, [{id: 'trakt-lists', title: 'My lists', kind: 'Collection · 2 lists', source: 'Trakt and MDBList · your lists'}, {id: 'trakt-liked-lists', title: 'Lists I liked', kind: 'Collection · 2 lists', source: 'Trakt and MDBList · lists you liked'}, {id: 'trakt-mine.501', title: 'Heist nights', kind: 'List · 2 titles', source: 'Trakt · your list'}, {id: 'trakt-liked.777', title: 'Liked one', kind: 'List · 1 title', source: 'Trakt · liked'}, {id: 'mdblist.4242.movie', title: 'Award winners', kind: 'List · 60 titles', source: 'MDBList · your list'},
    // Her MDBList lists too, her own and the ones she liked there, each read with her own key.
    {id: 'mdblist.6161.series', title: 'Liked there', kind: 'List · 5 titles', source: 'MDBList · liked'}]);
  // Kept a while, for her alone: asking again reads neither service.
  const reads = trakt.reads.length; assert.deepEqual((await adaSite('GET', '/api/people/ada/lists')).body.lists, got); assert.equal(trakt.reads.length, reads);
  assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'lists'"), [{person: 'ada'}]);
  // "Because you watched": from her own Trakt pages and plays only. Ben watching Pixar never reaches her suggestions. Which titles
  // each ready-made row holds is learnt first, once a week, from the rows' own sources: a TMDB collection, an MDBList list read by
  // name with no key. Nothing is known before that.
  const id = sql('SELECT id FROM hubs')[0].id;
  sql("DELETE FROM rows_cache WHERE kind = 'titles'"); assert.deepEqual((await adaSite('GET', '/api/people/ada/because')).body.because, {});
  TMDB['collection/119'] = {parts: [{id: 120}, {id: 121}, {id: 122}]}; SITE_LISTS['mouad-alr-e76a0d/star-wars-movies-release-order'] = [{id: 11, imdb_id: 'tt0076759', mediatype: 'movie', title: 'Star Wars'}];
  for (let n = 0; n < 15 && !sql("SELECT 1 FROM rows_cache WHERE kind = 'titles'").length; n++) await cron();
  const learnt = JSON.parse(sql("SELECT items FROM rows_cache WHERE kind = 'titles'")[0].items).rows;
  assert.deepEqual([learnt['tt0076759'], learnt['m:11'], learnt['m:120'], learnt['m:122']], ['sg.star-wars', 'sg.star-wars', 'sg.middle-earth', 'sg.middle-earth']);
  // The stand-ins hold only those two, so what else did not answer is asked for again within hours; a source gone quiet meanwhile
  // loses nothing it gave before.
  delete SITE_LISTS['mouad-alr-e76a0d/star-wars-movies-release-order']; sql("UPDATE rows_cache SET at = 1, items = json_set(items, '$.next', 0) WHERE kind = 'titles'");
  for (let n = 0; n < 15 && sql("SELECT at FROM rows_cache WHERE kind = 'titles'")[0].at === 1; n++) await cron();
  const again = JSON.parse(sql("SELECT items FROM rows_cache WHERE kind = 'titles'")[0].items);
  assert.equal(again.rows['tt0076759'], 'sg.star-wars'); assert.ok(again.next < Date.now() / 1000 + 7 * 3600, 'tried again within hours');
  delete TMDB['collection/119'];
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${id}', 'ada', 'history.9', 0, '[{"id":"tt0076759","type":"movie","name":"Star Wars"},{"id":"tmdb:120","type":"movie","name":"The Fellowship of the Ring"}]'), ('${id}', 'ben', 'history', 0, '[{"id":"tt0114709","type":"movie","name":"Toy Story"}]')`);
  assert.deepEqual((await adaSite('GET', '/api/people/ada/because')).body.because, {'sg.star-wars': 'Star Wars', 'sg.middle-earth': 'The Fellowship of the Ring'});
  // Her private Trakt list on her Home: served by the hub through her own login, in the list's order, like her watchlist.
  const ada = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal((await owner('PUT', '/api/people/ada', {...ada, rows: [{id: 'trakt-mine.501', title: 'Heist nights', kind: 'List', source: 'Trakt · your list', origin: 'own', on: true}, ...(await owner('GET', '/api/state')).body.hub.rows]})).status, 200);
  await syncAll();
  const served = catalogsOf('Ada').find(item => item.id === 'custom.aiohub_rows.all.list_mine_501');
  assert.ok(served?.showInHome && served.enabled, 'her list is a row in her setup');
  const metas = await (await fetch(served.sourceUrl)).json();
  assert.deepEqual(metas.metas.map(meta => meta.id), ['tt0110912', 'tt0903747']);
  assert.ok(trakt.reads.some(read => read.where === '/users/me/lists/501/items' && /page=1/.test(read.query ?? '')));
  assert.deepEqual(sql("SELECT person, kind FROM rows_cache WHERE kind LIKE 'list_mine_501%' ORDER BY kind"), [{person: 'ada', kind: 'list_mine_501'}, {person: 'ada', kind: 'list_mine_501.2'}]);
  // Nobody else's setup has it.
  assert.equal(catalogsOf('Ben').some(item => /list_mine/.test(item.id)), false);
  assert.equal((await owner('PUT', '/api/people/ada', {...ada, rows: null, v: (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').v})).status, 200);
  await syncAll(); assert.equal(catalogsOf('Ada').some(item => /list_mine/.test(item.id)), false);
  // Her own Trakt lists as one row (shelf.ts), as someone who added My Trakt lists before the ones she liked had a row of their
  // own has it. The cron works out each list's picture, the backdrop of its film or show (the best-known: most rated on Trakt; none
  // for one whose best-known has none on TMDB), for her own and the ones she liked alike, and her setup gets a collection: a wide
  // tile for each of her own lists, opening that list. The ones she liked are not in it, nor anywhere until she adds their row.
  const later = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/people/ada', {...ada, rows: [{id: 'trakt-lists', title: 'My Trakt lists', kind: 'Collection · 2 lists', source: 'Trakt · all your lists', origin: 'own', on: true}, ...later.rows], v: later.people.find(person => person.id === 'ada').v})).status, 200);
  for (let i = 0; i < 8 && !sql("SELECT 1 FROM rows_cache WHERE kind = 'shelf'").length; i++) await cron();
  assert.deepEqual(JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'shelf'")[0].items), [
    {id: 'trakt-mine.501', title: 'Heist nights', first: 'movie/680', cover: ''}, {id: 'mdblist-mine.4242.movie', title: 'Award winners', first: 'movie/680', cover: ''},
    {id: 'trakt-liked.777', title: 'Liked one', first: 'tv/1396', cover: 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg'}, {id: 'mdblist-liked.6161.series', title: 'Liked there', first: 'tv/1396', cover: 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg'}]);
  // MDBList was asked with her own key alone (the stand-in turns any other away), for her lists, the ones she liked and each one's best-known title.
  for (const call of ['GET /mdblist/lists/user', 'GET /mdblist/lists/liked', 'GET /mdblist/lists/4242/items', 'GET /mdblist/lists/6161/items']) assert.ok(lists.all.includes(call), call);
  await syncAll();
  const shelf = collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-lists');
  const tiles = shelf => shelf?.folders.map(folder => [folder.title, folder.shape, folder.coverImageUrl, folder.sources[0].catalogId]);
  // A tile for each of her own lists, Trakt's first: a Trakt list opens as the hub serves it, an MDBList list as her own setup
  // reads it, with her own key (the one her setup carries).
  const MINE = [['Heist nights', 'LANDSCAPE', '', 'custom.aiohub_rows.all.list_mine_501'], ['Award winners', 'LANDSCAPE', '', 'mdblist.4242']];
  assert.deepEqual(tiles(shelf), MINE); assert.equal(playerOf('Ada')[1].config.apiKeys.mdblist, 'ada-mdblist-key');
  assert.deepEqual(catalogsOf('Ada').filter(item => item.id === 'mdblist.4242').map(item => [item.type, item.source, item.enabled, item.showInHome]), [['movie', 'mdblist', true, false]]);
  // Sent under the name the row had before ("My Trakt lists"), it is read as the name it has now.
  assert.equal(shelf.title, 'My lists');
  assert.ok(catalogsOf('Ada').some(item => item.id === 'custom.aiohub_rows.all.list_mine_501' && !item.showInHome), 'each list is there for its tile, not as a row of its own');
  assert.equal(collectionsOf('Ada').some(item => item.id === 'aiohub-trakt-liked-lists'), false); assert.equal(catalogsOf('Ada').some(item => /list_liked/.test(item.id)), false);
  assert.equal(collectionsOf('Ben').some(item => /^aiohub-trakt-/.test(item.id)), false);
  // Trakt lists I liked, added from Add row: a row of its own after the one above it, from what was worked out already.
  const withLiked = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal((await owner('PUT', '/api/people/ada', {...withLiked, rows: [{...withLiked.rows[0], title: 'Heists and more'}, {id: 'trakt-liked-lists', title: 'Trakt lists I liked', kind: 'Collection · 1 list', source: 'Trakt · lists you liked', origin: 'own', on: true}, ...withLiked.rows.slice(1)]})).status, 200);
  await syncAll();
  assert.deepEqual(tiles(collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-liked-lists')), [['Liked one', 'LANDSCAPE', 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg', 'custom.aiohub_rows.all.list_liked_777'], ['Liked there', 'LANDSCAPE', 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg', 'mdblist.6161']]);
  assert.deepEqual(tiles(collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-lists')), MINE);
  assert.ok(catalogsOf('Ada').some(item => item.id === 'custom.aiohub_rows.all.list_liked_777' && !item.showInHome));
  // A row she renamed keeps her name; the other, saved under its name from before, shows the one it has now.
  assert.equal(collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-lists').title, 'Heists and more'); assert.equal(collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-liked-lists').title, 'Lists I liked');
  // Her Home says which pictures are whose, so each row on the site shows its own.
  assert.deepEqual((await adaSite('GET', '/api/state')).body.hub.people[0].shelfTiles, [{id: 'trakt-mine.501', title: 'Heist nights', image: ''}, {id: 'mdblist-mine.4242.movie', title: 'Award winners', image: ''}, {id: 'trakt-liked.777', title: 'Liked one', image: 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg', liked: true}, {id: 'mdblist-liked.6161.series', title: 'Liked there', image: 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg', liked: true}]);
  // Her lists in the order and under the names she chose on this Home, one of them hidden: no tile, and no catalog for it. It is kept
  // by the list, with one that is not among her lists just now; a list not named yet comes last, shown.
  const choose = async chosen => {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
    assert.equal((await owner('PUT', '/api/people/ada', {...me, rows: me.rows.map(row => row.id === 'trakt-lists' ? {...row, tiles: chosen} : row)})).status, 200); await syncAll(); return tiles(collectionsOf('Ada').find(item => item.id === 'aiohub-trakt-lists'));};
  const CHOSEN = [{id: 'trakt-mine.999', hidden: true}, {id: 'trakt-mine.501', hidden: true}, {id: 'mdblist-mine.4242.movie', title: 'Prize winners'}];
  assert.deepEqual(await choose(CHOSEN), [['Prize winners', 'LANDSCAPE', '', 'mdblist.4242']]); assert.ok(!catalogsOf('Ada').some(item => item.id === 'custom.aiohub_rows.all.list_mine_501'));
  assert.deepEqual((await adaSite('GET', '/api/state')).body.hub.people[0].rows.find(row => row.id === 'trakt-lists').tiles, CHOSEN);
  assert.deepEqual(await choose([{id: 'mdblist-mine.4242.movie'}]), [MINE[1], MINE[0]], 'a list not named comes last, shown');
  // All of them hidden: no row.
  assert.equal(await choose([{id: 'trakt-mine.501', hidden: true}, {id: 'mdblist-mine.4242.movie', hidden: true}]), undefined); assert.deepEqual(await choose([]), MINE);
  // Asked again within the day, nothing is worked out again.
  const asked = fake.tmdb.length; await cron(); assert.equal(fake.tmdb.length, asked);
  // Her Home says when the row was last worked out. Her lists as Add row reads them are the same, so a visit leaves it be.
  const shelfAt = () => sql("SELECT at FROM rows_cache WHERE person = 'ada' AND kind = 'shelf'")[0].at, checked = shelfAt();
  assert.ok(checked > 0); assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].shelfAt, checked);
  await adaSite('GET', '/api/people/ada/lists'); assert.equal(shelfAt(), checked);
  // Trakt not answering is no change.
  sql("UPDATE rows_cache SET at = 0 WHERE person = 'ada' AND kind = 'lists'"); trakt.refuseReads = true;
  // (Nor as no lists: what was last read stands in, and the page is told it is not the whole answer. Nothing is shared from it.)
  const late = (await adaSite('GET', '/api/people/ada/lists')).body; assert.equal(late.partial, true); assert.ok(late.lists.some(item => item.id.startsWith('trakt-mine.')), JSON.stringify(late));
  assert.notEqual((await adaSite('POST', '/api/people/ada/share', {list: late.lists.find(item => item.id.startsWith('trakt-mine.')).id, on: true})).status, 200);
  trakt.refuseReads = false; waited(); assert.equal(shelfAt(), checked);
  // A list renamed on Trakt since: her next visit, with no call of its own to Trakt, has the row worked out again on the next run.
  const mineLists = READS['/users/me/lists']; READS['/users/me/lists'] = [{...mineLists[0], name: 'Heist nights, extended'}];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'"); trakt.reads = [];
  await adaSite('GET', '/api/people/ada/lists');
  assert.deepEqual(trakt.reads.map(read => read.where), ['/users/me/lists', '/users/likes/lists']); assert.equal(shelfAt(), 0);
  assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].shelfAt, 0);
  for (let i = 0; i < 8 && !shelfAt(); i++) await cron();
  assert.deepEqual(JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'shelf'")[0].items).map(list => list.title), ['Heist nights, extended', 'Award winners', 'Liked one', 'Liked there']);
  READS['/users/me/lists'] = mineLists;
  // "Check my lists now": hers or her manager's to ask, for a Home with the row on, once a minute at most.
  assert.equal((await adaSite('POST', '/api/people/ben/shelf', {})).status, 403); assert.equal((await owner('POST', '/api/people/ben/shelf', {})).status, 409);
  assert.equal((await adaSite('POST', '/api/people/ada/shelf', {})).status, 429, 'just checked');
  sql("UPDATE rows_cache SET at = at - 120 WHERE person = 'ada' AND kind = 'shelf'");
  assert.equal((await adaSite('POST', '/api/people/ada/shelf', {})).status, 200); assert.equal(shelfAt(), 0);
  // The manager's Background work has it due now (under way).
  assert.equal((await owner('GET', '/api/state')).body.hub.jobs.shelfDue, 0);
  assert.equal((await owner('POST', '/api/people/ada/shelf', {})).status, 200); assert.equal(shelfAt(), 0);
  for (let i = 0; i < 8 && !shelfAt(); i++) await cron();
  assert.ok(shelfAt() > 0); assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'shelf'"), [{person: 'ada'}]);
  assert.equal((await owner('PUT', '/api/people/ada', {...ada, rows: null, v: (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').v})).status, 200);
  await syncAll(); assert.equal(collectionsOf('Ada').some(item => item.id === 'aiohub-trakt-lists'), false);
  // Taken off her Home it is never worked out again, so it is not due either.
  assert.equal((await owner('GET', '/api/state')).body.hub.jobs.shelfDue, null);
  // Trakt disconnected: her lists, like everything read from her Trakt, are forgotten. What never came from it stays: ratings, MDBList's
  // pages, her versions' sizes.
  sql("INSERT INTO rows_cache (hub, person, kind, at, items) SELECT hubs.id, 'ada', k.value, 1, '{}' FROM hubs, json_each('[\"certs\",\"mdb_history\",\"size:x\",\"seen\",\"watchlist.1\"]') k WHERE true ON CONFLICT DO NOTHING");
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); const left = sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind NOT LIKE 'first:%' AND kind NOT LIKE 'history%'").map(row => row.kind);
  assert.deepEqual(left.filter(kind => !/^(certs$|mdb_|size:)/.test(kind)), []); for (const kind of ['certs', 'mdb_history', 'size:x']) assert.ok(left.includes(kind), kind);
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind IN ('certs', 'mdb_history', 'size:x')");
});
/* Lists shared with the hub (worker/shared.ts). Dot joins for it (and leaves after); Ben is the manager's to switch on for. */
test('lists shared with the hub: hers alone to share, her own or ones she liked; on nobody’s Home until added (by them, or for them by the manager), as one “Shared by Ada” row with a tile a list or a list as a row of its own; read with her login, one copy for all, under each one’s limit; never in another hub; gone as lists go', async () => {
  trakt.expiresIn = 7 * 86400; await connect(); await syncAll();
  const hubId = sql('SELECT id FROM hubs')[0].id, shareAs = (who, person, list, on = true) => who('POST', `/api/people/${person}/share`, {list, on});
  // Hers alone, from her own page, and only her Trakt lists (her own, or ones she liked there): not an MDBList one, one she does
  // not have, or anyone else's.
  assert.equal((await shareAs(owner, 'ada', 'trakt-mine.501')).status, 403); assert.equal((await shareAs(adaSite, 'ben', 'trakt-mine.501')).status, 403);
  assert.equal((await shareAs(adaSite, 'ada', 'mdblist.4242.movie')).status, 400); assert.equal((await shareAs(adaSite, 'ada', 'trakt-mine.502')).status, 404);
  assert.deepEqual(sql('SELECT * FROM shared_lists'), []);
  for (const list of ['trakt-mine.501', 'trakt-liked.777']) assert.equal((await shareAs(adaSite, 'ada', list)).status, 200);
  const kept = sql('SELECT list, id, sharer, name FROM shared_lists ORDER BY at, rowid'), byList = Object.fromEntries(kept.map(row => [row.list, row]));
  assert.deepEqual(kept.map(row => [row.list, row.name]).sort(), [['trakt-liked.777', 'Liked one'], ['trakt-mine.501', 'Heist nights']]);
  assert.equal(new Set(kept.map(row => row.sharer)).size, 1, 'one id for her, whichever list'); assert.equal(new Set(kept.map(row => row.id)).size, 2);
  // Shared again, it is the same row under the same ids.
  assert.equal((await shareAs(adaSite, 'ada', 'trakt-mine.501')).status, 200); assert.deepEqual(sql('SELECT list, id, sharer, name FROM shared_lists ORDER BY at, rowid'), kept);
  const row = `shared-by.${kept[0].sharer}`, mineId = byList['trakt-mine.501'].id, likedId = byList['trakt-liked.777'].id;
  // Her lists' pictures are worked out ahead for her as a sharer, as for her own lists rows (she has neither on).
  for (let i = 0; i < 8 && !sql("SELECT 1 FROM rows_cache WHERE person = 'ada' AND kind = 'shelf'").length; i++) await cron();
  // Dot, someone else in the hub, joins with her own page. What each is told: Dot, the row, Ada's name and each list's name and
  // picture; Ada, which list of hers each is; the manager, whose they are.
  assert.equal((await owner('PUT', '/api/people/dot', {name: 'Dot', groupId: 'mein', rows: null, settings: {}, can: {arrange: true, add: true, playback: false}, trakt: false, lists: false})).status, 200);
  const dot = client(), link = (await owner('GET', '/api/people/dot/signin')).body.link.split('/join/')[1];
  assert.equal((await dot('POST', '/api/join', {token: link, password: 'dot own password'})).status, 200); await syncAll();
  const sharedTo = async who => (await who('GET', '/api/state')).body.hub.shared, order = list => [...list].sort((a, b) => a.title.localeCompare(b.title));
  const tiles = [{id: `shared.${mineId}`, title: 'Heist nights', cover: ''}, {id: `shared.${likedId}`, title: 'Liked one', cover: 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg'}];
  const seen = async who => (await sharedTo(who)).map(share => ({...share, lists: order(share.lists)}));
  assert.deepEqual(await seen(dot), [{id: row, from: 'Ada', lists: tiles}]);
  assert.deepEqual(await seen(adaSite), [{id: row, from: 'Ada', by: 'ada', lists: tiles.map((tile, n) => ({...tile, list: ['trakt-mine.501', 'trakt-liked.777'][n]}))}]);
  assert.deepEqual(await seen(owner), [{id: row, from: 'Ada', by: 'ada', lists: tiles}]);
  // Two shared within a second: the one shared first stays first, whatever their ids (a mark of chance) are.
  sql("UPDATE shared_lists SET at = 5, id = CASE list WHEN 'trakt-mine.501' THEN 'ffffffffffff' ELSE '000000000000' END");
  assert.deepEqual((await sharedTo(owner))[0].lists.map(list => list.title), ['Heist nights', 'Liked one']);
  for (const item of kept) sql(`UPDATE shared_lists SET id = '${item.id}' WHERE list = '${item.list}'`);
  // On nobody's Home until added: nobody's apps have it yet.
  const home = name => [...fake.homes.values()].find(item => item.config.jellyfinUserName === name).config, shelfOf = name => home(name).collections?.find(item => item.id === `aiohub-${row.replace('.', '-')}`);
  for (const name of ['Ada', 'Ben', 'Dot']) assert.equal(shelfOf(name), undefined, name);
  // Dot's and Ben's kept as a switch on top of their group's Home, as it was until 2026-12-03: it still shows.
  const me = (await dot('GET', '/api/state')).body.hub.people[0];
  assert.equal((await dot('PUT', '/api/people/dot', {name: me.name, groupId: me.groupId, rows: me.rows, picks: {[row]: true}, settings: me.settings, can: me.can, trakt: me.trakt, lists: me.lists, v: me.v})).status, 200);
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  assert.equal((await owner('PUT', '/api/people/ben', {name: ben.name, groupId: ben.groupId, rows: ben.rows, picks: {...ben.picks, [row]: true}, settings: ben.settings, can: ben.can, paused: ben.paused, trakt: ben.trakt, lists: ben.lists, v: ben.v})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  // One row, a wide tile a list, each opening the list as the hub serves it.
  const folders = name => order(shelfOf(name)?.folders ?? []).map(folder => [folder.title, folder.shape, folder.coverImageUrl, folder.sources[0].catalogId]);
  const FOLDERS = [['Heist nights', 'LANDSCAPE', '', `custom.aiohub_rows.all.list_shared_${mineId}`], ['Liked one', 'LANDSCAPE', tiles[1].cover, `custom.aiohub_rows.all.list_shared_${likedId}`]];
  for (const name of ['Ben', 'Dot']) {assert.equal(shelfOf(name)?.title, 'Shared by Ada', name); assert.deepEqual(folders(name), FOLDERS, name);}
  assert.equal(shelfOf('Ada'), undefined, 'her own is not offered back to her');
  // Someone who may not add rows can still make a Home of their own with the row they had on; a list as a row would be adding.
  {const may = async add => {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'dot'); assert.equal((await owner('PUT', '/api/people/dot', {...me, can: {...me.can, add}})).status, 200);};
    await may(false); const me = (await dot('GET', '/api/state')).body.hub.people[0], {[row]: kept_} = me.picks; assert.equal(kept_, true);
    const had = {id: row, title: 'Shared by Ada', kind: 'Collection · 2 lists', source: 'Trakt', origin: 'own', on: true}, put = rows => dot('PUT', '/api/people/dot', {name: me.name, groupId: me.groupId, rows, picks: null, settings: me.settings, can: me.can, trakt: me.trakt, lists: me.lists, v: me.v});
    assert.equal((await put([had, {id: `shared.${mineId}`, title: 'Heist nights', kind: 'List', source: 'Shared by Ada', origin: 'own', on: true}])).status, 403); assert.equal((await put([had])).status, 200); await may(true);}
  // Dot makes it a Home of her own: the same row with one list hidden and the other named anew there, and the hidden one as a row of
  // its own, opening the same list. Nothing is kept the old way. Her Home is hers: Ben's is as it was.
  const listRow = id => home('Dot').catalogs.find(item => item.id === `custom.aiohub_rows.all.list_shared_${id}`), dotNow = (await dot('GET', '/api/state')).body.hub.people[0];
  const dotRows = [{id: `shared.${mineId}`, title: 'Heist nights', kind: 'List', source: 'Shared by Ada', origin: 'own', on: true}, {id: row, title: 'Shared by Ada', kind: 'Collection · 2 lists', source: 'Trakt', origin: 'own', on: true, tiles: [{id: `shared.${likedId}`, title: 'Loved'}, {id: `shared.${mineId}`, hidden: true}]}];
  assert.equal((await dot('PUT', '/api/people/dot', {name: dotNow.name, groupId: dotNow.groupId, rows: dotRows, picks: null, settings: dotNow.settings, can: dotNow.can, trakt: dotNow.trakt, lists: dotNow.lists, v: dotNow.v})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  const dotKept = (await dot('GET', '/api/state')).body.hub.people[0]; assert.deepEqual(dotKept.rows, dotRows); assert.equal(dotKept.picks, undefined);
  assert.deepEqual(folders('Dot'), [['Loved', 'LANDSCAPE', tiles[1].cover, FOLDERS[1][3]]]); assert.deepEqual(folders('Ben'), FOLDERS);
  assert.deepEqual([listRow(mineId).name, listRow(mineId).enabled, listRow(mineId).showInHome], ['Heist nights', true, true]); assert.equal(listRow(likedId).showInHome, false);
  // Off, it is not sent at all.
  const toggled = async on => {const me = (await dot('GET', '/api/state')).body.hub.people[0]; assert.equal((await dot('PUT', '/api/people/dot', {name: me.name, groupId: me.groupId, rows: me.rows.map(item => item.id === `shared.${mineId}` ? {...item, on} : item), picks: null, settings: me.settings, can: me.can, trakt: me.trakt, lists: me.lists, v: me.v})).status, 200); await syncAll();};
  await toggled(false); assert.equal(listRow(mineId), undefined); await toggled(true); assert.ok(listRow(mineId));
  const urlOf = (name, id) => home(name).catalogs.find(item => item.id === `custom.aiohub_rows.all.list_shared_${id}`).sourceUrl;
  assert.equal(home('Ben').catalogs.find(item => item.id === `custom.aiohub_rows.all.list_shared_${mineId}`).showInHome, false);
  // Read by the hub with Ada's login, though Dot has no Trakt; in each list's order (her own list, and the one she liked).
  const ids = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'list\\_%' ESCAPE '\\'"); trakt.reads = [];
  assert.deepEqual(await ids(urlOf('Dot', mineId)), ['tt0110912', 'tt0903747']); assert.deepEqual(await ids(urlOf('Dot', likedId)), ['tt0109830', 'tt0903747']);
  const listReads = () => trakt.reads.filter(read => /^\/(users\/me\/)?lists\/(501|777)\/items$/.test(read.where));
  assert.ok(listReads().length >= 2 && listReads().every(read => read.auth === `trakt-access-${trakt.issued}`), JSON.stringify(trakt.reads));
  // One copy, kept as Ada's own (her own rows of them read the same), whoever reads it: Ben's reads ask Trakt nothing. Ben's
  // content limit (Kids) still holds: nothing until a title is rated for it, then only that.
  const reads = listReads().length; assert.deepEqual(await ids(urlOf('Ben', mineId)), []); assert.equal(listReads().length, reads);
  assert.deepEqual([...new Set(sql("SELECT person FROM rows_cache WHERE kind LIKE 'list\\_%' ESCAPE '\\'").map(item => item.person))], ['ada']);
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ben', 'certs', 0, '{"certs":{"m680":"PG","s1396":"TV-MA"},"ids":{},"want":[],"miss":{}}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = json_set(rows_cache.items, '$.certs.m680', 'PG', '$.certs.s1396', 'TV-MA')`);
  assert.deepEqual(await ids(urlOf('Ben', mineId)), ['tt0110912']);
  // Renamed on Trakt: when her own lists are next read, it is renamed for everyone.
  const listsWere = READS['/users/me/lists']; READS['/users/me/lists'] = [{...listsWere[0], name: 'Heist nights, extended'}];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'"); await adaSite('GET', '/api/people/ada/lists');
  assert.deepEqual(order((await sharedTo(dot))[0].lists).map(list => list.title), ['Heist nights, extended', 'Liked one']); READS['/users/me/lists'] = listsWere;
  // Never in another hub, whatever id is asked for. Eve, in a hub of her own with a list she shared there: her rows address finds
  // nothing under Ada's id, and Dot's finds nothing under Eve's; nobody here is told of Eve's.
  const token = 'r-eve-rows-token', other = `INSERT INTO hubs (id, code, owner, data, created) SELECT 'elsewhere', 'elsewhere-code', 'elsewhere-owner', data, 0 FROM hubs WHERE id = '${hubId}';
    INSERT INTO groups (hub, id, name, data, created) VALUES ('elsewhere', 'all', 'All', '{"rows":null,"settings":{}}', 0);
    INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES ('elsewhere', 'eve', 'all', 'Eve', '{"rows":null,"settings":{},"can":{"arrange":true,"add":true,"playback":false},"trakt":false,"lists":false}', 'jf-eve', 'invite-eve', 0);
    INSERT INTO rows_keys (id, hub, person) VALUES ('${createHash('sha256').update(token).digest('hex')}', 'elsewhere', 'eve');
    INSERT INTO secrets (hub, owner, kind, value) VALUES ('elsewhere', 'eve', 'trakt-scrobble', 'sealed');
    INSERT INTO shared_lists (hub, person, list, id, sharer, name, at) VALUES ('elsewhere', 'eve', 'trakt-mine.501', 'abcdefabcdef', 'fedcbafedcba', 'Eve’s list', 0)`;
  sql(other);
  try {
    const eve = `${urlOf('Dot', mineId).split('/api/rows/')[0]}/api/rows/${token}/catalog/all`;
    trakt.reads = [];
    assert.deepEqual(await ids(`${eve}/list_shared_${mineId}.json`), []); assert.deepEqual(trakt.reads, [], 'nothing of Ada’s is read for another hub');
    assert.deepEqual(await ids(urlOf('Dot', mineId).replace(mineId, 'abcdefabcdef')), []);
    assert.deepEqual((await sharedTo(dot)).map(item => item.id), [row]); assert.deepEqual((await sharedTo(owner)).map(item => item.id), [row]);
  } finally {await idle(); sql("DELETE FROM shared_lists WHERE hub = 'elsewhere'; DELETE FROM requests WHERE hub = 'elsewhere'; DELETE FROM requests_people WHERE hub = 'elsewhere'; DELETE FROM secrets WHERE hub = 'elsewhere'; DELETE FROM rows_keys WHERE hub = 'elsewhere'; DELETE FROM people WHERE hub = 'elsewhere'; DELETE FROM groups WHERE hub = 'elsewhere'; DELETE FROM hubs WHERE id = 'elsewhere'");}
  // Renamed too on Dot's Home, where it was not given a name of its own.
  await syncAll(); assert.equal(listRow(mineId).name, 'Heist nights, extended');
  // One list shared no more: its tile goes from everyone's row, and the hub's setups are due to be brought in step.
  sql('DELETE FROM foryou_sync'); assert.equal((await shareAs(adaSite, 'ada', 'trakt-mine.501', false)).status, 200);
  assert.deepEqual((await sharedTo(dot))[0].lists.map(list => list.title), ['Liked one']); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), [{hub: hubId}]);
  assert.deepEqual(await ids(urlOf('Ben', mineId)), []);
  assert.deepEqual(await syncAll(), {state: 'ok'}); for (const [name, title] of [['Ben', 'Liked one'], ['Dot', 'Loved']]) assert.deepEqual(folders(name).map(folder => folder[0]), [title], name);
  assert.equal(listRow(mineId), undefined, 'and so does the row that was that list');
  // The one she liked made private (Trakt says it is not there), seen as it is read: gone, and with nothing shared the row goes.
  const likedWere = READS['/lists/777/items']; READS['/lists/777/items'] = undefined; sql("UPDATE rows_cache SET at = 0 WHERE person = 'ada' AND kind LIKE 'list\\_liked\\_777%' ESCAPE '\\'"); sql('DELETE FROM foryou_sync');
  assert.deepEqual(await ids(urlOf('Dot', likedId)), []); assert.deepEqual(sql('SELECT * FROM shared_lists'), []); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), [{hub: hubId}]);
  assert.equal(await sharedTo(dot), undefined); assert.deepEqual(await syncAll(), {state: 'ok'}); for (const name of ['Ben', 'Dot']) assert.equal(shelfOf(name), undefined, name);
  READS['/lists/777/items'] = likedWere;
  // Shared again later: a new row id, off again for everyone. Deleted on Trakt, seen when her own lists are read: gone.
  assert.equal((await shareAs(adaSite, 'ada', 'trakt-mine.501')).status, 200); assert.notEqual(sql('SELECT sharer FROM shared_lists')[0].sharer, kept[0].sharer);
  READS['/users/me/lists'] = []; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'"); await adaSite('GET', '/api/people/ada/lists');
  assert.deepEqual(sql('SELECT * FROM shared_lists'), []); READS['/users/me/lists'] = listsWere; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'");
  // A list she liked that is on the second page of those Trakt gives is hers to share like any other. With more of them than are
  // read (five hundred), one not among those read is not taken for gone; once all of them are read, it is. Her MDBList's too are
  // read past the first page.
  const likesWere = READS['/users/likes/lists'], likes = count => Array.from({length: count}, (_, n) => ({type: 'list', list: {name: `Like ${n}`, item_count: 1, ids: {trakt: 20000 + n}}})), again = async () => {sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'"); return (await adaSite('GET', '/api/people/ada/lists')).body.lists;};
  READS['/users/likes/lists'] = [...likes(149), ...likesWere]; lists.liked = Array.from({length: 60}, (_, n) => ({id: 7000 + n, name: `Liked there ${n}`, items: 1, mediatype: 'show'}));
  trakt.reads = []; assert.ok((await again()).some(item => item.id === 'trakt-liked.777')); assert.deepEqual(trakt.reads.map(read => read.where), ['/users/me/lists', '/users/likes/lists', '/users/likes/lists']);
  assert.ok((await again()).some(item => item.id === 'mdblist.7059.series')); lists.liked = undefined;
  assert.equal((await shareAs(adaSite, 'ada', 'trakt-liked.777')).status, 200); await again(); assert.deepEqual(sql('SELECT list FROM shared_lists'), [{list: 'trakt-liked.777'}]);
  READS['/users/likes/lists'] = [...likes(500), ...likesWere]; trakt.reads = []; assert.ok(!(await again()).some(item => item.id === 'trakt-liked.777')); assert.equal(trakt.reads.filter(read => read.where === '/users/likes/lists').length, 5);
  assert.deepEqual(sql('SELECT list FROM shared_lists'), [{list: 'trakt-liked.777'}], 'not read is not gone');
  READS['/users/likes/lists'] = likes(499); await again(); assert.deepEqual(sql('SELECT list FROM shared_lists'), []);
  READS['/users/likes/lists'] = likesWere; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'");
  // Dot shares one too (a list of the same name on her own Trakt) and leaves the hub: hers goes with her, Ada's stays.
  assert.equal((await shareAs(adaSite, 'ada', 'trakt-mine.501')).status, 200); const got = issue();
  assert.equal((await dot('POST', '/api/people/dot/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'dottrakt', redirect: `${BASE}/api/trakt/callback`})).status, 200);
  assert.equal((await shareAs(dot, 'dot', 'trakt-mine.501')).status, 200);
  assert.deepEqual((await sharedTo(adaSite)).map(item => item.from).sort(), ['Ada', 'Dot']);
  assert.equal((await owner('DELETE', '/api/people/dot')).status, 200);
  assert.deepEqual(sql('SELECT person FROM shared_lists'), [{person: 'ada'}]); assert.deepEqual((await sharedTo(owner)).map(item => item.from), ['Ada']);
  // Ada disconnects Trakt: hers goes too.
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  assert.deepEqual(sql('SELECT * FROM shared_lists'), []); assert.equal(await sharedTo(owner), undefined);
  // (Ben's Home as it was.)
  const after = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'), {[row]: _, ...picks} = after.picks ?? {};
  assert.equal((await owner('PUT', '/api/people/ben', {name: after.name, groupId: after.groupId, rows: after.rows, picks, settings: after.settings, can: after.can, paused: after.paused, trakt: after.trakt, lists: after.lists, v: after.v})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
});
/* AIOMetadata's id for a film, a show or an episode (under its show), as the hub works it out (worker/here.ts). */
const pack = (kind, imdb, season, episode) => {
  const b = Buffer.alloc(16); b[0] = 0xa1; b[1] = ({movie: 1, series: 2, episode: 4}[kind] << 4) | 1; b[2] = kind === 'movie' ? 1 : 2; b.writeUIntBE(Number(imdb.slice(2)), 3, 6);
  b.writeUInt16BE(kind === 'episode' ? season : 0xffff, 9); b.writeUInt16BE(kind === 'episode' ? episode : 0xffff, 11); b[13] = 1; const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
test('two places are compared and copied across: paused points both ways, a move back Here that echoes nowhere, Here and Trakt (only with Trakt sync on), a move to MDBList', async () => {
  trakt.expiresIn = 7 * 86400; await connect(); trakt.calls = []; trakt.reads = [];
  // Connected, with sync off: anything between her progress and Trakt is refused, looking included, and Trakt is not asked.
  for (const [method, pair] of [['GET', 'here-trakt'], ['POST', 'here-trakt'], ['GET', 'mdblist-trakt'], ['POST', 'mdblist-trakt']]) {
    const got = await adaSite(method, `/api/people/ada/compare/${pair}`, method === 'GET' ? undefined : {}); assert.deepEqual([got.status, got.body.message], [409, 'Trakt sync is off. Turn it on first.']);
  }
  assert.equal((await adaSite('POST', '/api/people/ada/matching/pass', {})).status, 409);
  await pause(300); assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.reads, []);
  // She turns it on (with her earlier plays ticked: everything here was watched before now).
  await syncOn(true);
  const T = ago(2), BBS = pack('series', 'tt0903747');
  // What Ada's server holds of titles the other places have: unticked, with running times; one episode it numbers differently.
  for (const [id, item] of [[pack('movie', 'tt0137523'), {Type: 'Movie', Name: 'Fight Club'}], [pack('movie', 'tt1375666'), {Type: 'Movie', Name: 'Inception'}], [pack('movie', 'tt0110912'), {Type: 'Movie', Name: 'Pulp Fiction'}], [pack('movie', 'tt0109830'), {Type: 'Movie', Name: 'Forrest Gump'}],
    [pack('episode', 'tt0903747', 1, 3), {Type: 'Episode', SeriesId: BBS, ParentIndexNumber: 1, IndexNumber: 3}], [pack('episode', 'tt0903747', 2, 9), {Type: 'Episode', SeriesId: BBS, ParentIndexNumber: 2, IndexNumber: 9, Listed: false}]]) HELD[id] = {Id: id, RunTimeTicks: 6000e7, UserData: {}, ...item};
  const compare = (method, pair, body) => adaSite(method, `/api/people/ada/compare/${pair}`, body), forget = () => sql('UPDATE drift SET here = NULL');
  // Only Ada, from her own page.
  assert.equal((await owner('GET', '/api/people/ada/compare/here-trakt')).status, 403);
  assert.equal((await compare('GET', 'sideways')).status, 400);
  // A look that fails says why, in words the page shows as they are, with a status that tells a service that did not answer (503,
  // worth asking again) from something to change first (409). A failed look is never kept.
  const failing = async pair => {forget(); const got = await compare('GET', pair); return [got.status, got.body.message];};
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'playback'"); trakt.refuseReads = true;
  assert.deepEqual(await failing('mdblist-trakt'), [503, 'Trakt didn’t answer just now.']); trakt.refuseReads = false;
  // Trakt said to wait: the answer says until when, her page's state too, and until then nothing of hers is read from Trakt,
  // whoever asks, even though Trakt would answer again.
  forget(); const told = await compare('GET', 'mdblist-trakt'), asked = trakt.reads.length;
  assert.equal(told.status, 503); assert.ok(told.body.until > Date.now() / 1000 && told.body.until < Date.now() / 1000 + 3601, 'until when');
  forget(); assert.equal((await compare('GET', 'mdblist-trakt')).body.until, told.body.until); assert.equal(trakt.reads.length, asked, 'not asked meanwhile');
  waited(); forget(); assert.equal((await compare('GET', 'mdblist-trakt')).status, 200, 'and read again once the wait is over');
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'playback'");
  lists.refuse = true; assert.deepEqual(await failing('mdblist-here'), [503, 'MDBList isn’t taking requests from your key right now. If this lasts a day, paste a new key.']); lists.refuse = false;
  // No player setup made for her yet: said as it is, not as if she had watched nothing.
  sql("UPDATE secrets SET kind = 'aside' WHERE owner = 'ada' AND kind = 'upstream-aiom'");
  assert.deepEqual(await failing('here-trakt'), [409, 'Your player setup isn’t made yet.']);
  sql("UPDATE secrets SET kind = 'upstream-aiom' WHERE owner = 'ada' AND kind = 'aside'");
  assert.deepEqual(sql("SELECT here FROM drift WHERE person = 'ada' AND here IS NOT NULL"), []);

  // On MDBList with Trakt: a paused point MDBList has goes to Trakt, and one Trakt has goes to MDBList (under 80%, dated now).
  lists.playback = [{type: 'movie', progress: 50, paused_at: T, movie: MOVIE.inception}]; trakt.playback = [{type: 'movie', progress: 30.5, paused_at: T, movie: MOVIE.gump}];
  const points = (await compare('GET', 'mdblist-trakt')).body;
  assert.deepEqual(points.lines.map(line => [line.title, line.pct, line.lists, line.trakt]), [['Inception', 50, 'has', 'add'], ['Forrest Gump', 31, 'add', 'has']]);
  const pauses = fake.pauses.length; assert.deepEqual((await compare('POST', 'mdblist-trakt', {})).body, {added: 2, unmatched: 0, more: false, left: 0, switched: false});
  assert.deepEqual((await heard(1)).map(call => [call.path, call.body]), [['/scrobble/pause', {movie: {ids: MOVIE.inception.ids}, progress: 50}]]);
  assert.deepEqual(fake.pauses.slice(pauses), [{movie: {ids: MOVIE.gump.ids}, progress: 31}]);
  // Looked at again at once, with both sides still answering as before: what was just sent is not offered again.
  assert.deepEqual((await compare('GET', 'mdblist-trakt')).body.lines.map(line => line.title), ['Forrest Gump']);

  // Moving back Here. Not before she starts it, and not while her setup still passes ticks on to MDBList.
  lists.playback = [{type: 'movie', progress: 50, paused_at: T, movie: MOVIE.inception}]; trakt.playback = [];
  lists.recent = {movies: [{last_watched_at: T, movie: MOVIE.fight}], episodes: [{last_watched_at: T, episode: {season: 1, number: 3, show: BB}}, {last_watched_at: T, episode: {season: 2, number: 9, show: BB}}]};
  assert.equal((await compare('POST', 'mdblist-here', {switch: true})).status, 409);
  assert.equal((await adaSite('POST', '/api/people/ada/moving', {to: 'here'})).status, 200);
  assert.match((await compare('POST', 'mdblist-here', {switch: true})).body.message, /still switching/);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const [, ada] = playerOf('Ada'); assert.equal(ada.config.playbackReporting, false); assert.equal(ada.config.mdblistWatchTracking, false); assert.equal(ada.config.apiKeys.mdblist, undefined);
  assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].moving, 'here');
  const back = (await compare('GET', 'mdblist-here')).body;
  assert.deepEqual(back.lines.map(line => [line.title, line.detail, line.pct ?? null, line.here, line.lists]).sort(), [['Breaking Bad', 'Season 1 · Episode 3', null, 'add', 'has'], ['Breaking Bad', 'Season 2 · Episode 9', null, 'add', 'has'], ['Fight Club', 'Movie', null, 'add', 'has'], ['Inception', 'Movie', 50, 'add', 'has']]);
  // The move: ticked with the date MDBList had, the spot kept; the episode Ada's server numbers differently is left out. Nothing
  // reaches Trakt or MDBList (no echo), and only then is she switched.
  const before = {trakt: trakt.calls.length, watched: fake.watched.length, pauses: fake.pauses.length}, ticked = fake.ticks.length, kept = fake.positions.length;
  assert.deepEqual((await compare('POST', 'mdblist-here', {switch: true})).body, {added: 3, unmatched: 1, more: false, left: 0, switched: true});
  assert.deepEqual(fake.ticks.slice(ticked).map(tick => [HELD[tick.id].Name ?? `S${HELD[tick.id].ParentIndexNumber}E${HELD[tick.id].IndexNumber}`, tick.at]).sort(), [['Fight Club', T], ['S1E3', T]]);
  // A spot her server had none of: kept with when it was left there, so Continue Watching orders it truthfully.
  assert.deepEqual(fake.positions.slice(kept).map(point => [HELD[point.id].Name, point.ticks, point.at]), [['Inception', 3000e7, T]]);
  await pause(500); assert.deepEqual({trakt: trakt.calls.length, watched: fake.watched.length, pauses: fake.pauses.length}, before, 'nothing echoed to a tracker');
  const me = (await adaSite('GET', '/api/state')).body.hub.people[0]; assert.equal(me.lists, false); assert.equal(me.moving, null);
  // Her key stays saved, unused for progress: her setup records, reports and hides nothing, and only reads her lists with it.
  assert.equal(me.listsKept, true); assert.equal(me.listsName, 'adalists'); assert.deepEqual(sql("SELECT kind FROM secrets WHERE owner = 'ada' AND kind = 'mdblist'"), [{kind: 'mdblist'}]);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const idle = playerOf('Ada')[1].config;
  assert.deepEqual([idle.playbackReporting, idle.mdblistWatchTracking, idle.hideWatchedMdblist, idle.apiKeys.mdblist], [false, false, false, 'ada-mdblist-key']);
  assert.ok(!JSON.stringify(idle).includes('$reads'));
  // Her own lists are still read with it.
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'lists'"); assert.ok((await adaSite('GET', '/api/people/ada/lists')).body.lists.some(item => item.id === 'mdblist.4242.movie'));

  // Here and Trakt (Trakt only now). Out: plays here that never reached Trakt, and a spot as a paused point. In: a film watched
  // elsewhere and a spot Trakt holds. A play that reached Trakt as it happened is not offered again.
  // (Earlier tests ticked some of these through her apps: here one stays partway and one unwatched.)
  HELD[EP].UserData = {PlayedPercentage: 40}; HELD[LEFT].UserData = {}; HELD[FILM].UserData = {};
  sql(`UPDATE plays SET scrobbled = 'watched', updated = unixepoch() + 5 WHERE person = 'ada' AND item = '${ITEM}'`); forget();
  trakt.history = [{watched_at: ago(1), type: 'movie', movie: MOVIE.pulp}]; trakt.playback = [{type: 'movie', progress: 20, paused_at: ago(1), movie: MOVIE.gump}];
  const both = (await compare('GET', 'here-trakt')).body, line = item => [item.title, item.detail, item.here, item.trakt, item.elsewhere ?? false, item.pct ?? null];
  assert.ok(!both.lines.some(item => item.title === 'Meta Movie'), 'reached Trakt live: not offered');
  assert.deepEqual(both.lines.map(line).sort(), [['Forrest Gump', 'Movie', 'add', 'has', true, 20], ['Meta Show', 'Season 1 · Episode 1', 'has', 'add', false, null], ['Meta Show', 'Season 1 · Episode 2', 'has', 'add', false, 40], ['Pulp Fiction', 'Movie', 'add', 'has', true, null]]);
  const ticks = fake.ticks.length; trakt.calls = [];
  const added = (await compare('POST', 'here-trakt', {})).body; assert.equal(added.added, 4, JSON.stringify(added));
  const sent = await heard(2);
  assert.deepEqual(sent.map(call => call.path).sort(), ['/scrobble/pause', '/sync/history']);
  assert.deepEqual(sent.find(call => call.path === '/scrobble/pause').body, {show: {ids: {tmdb: 1399}}, episode: {season: 1, number: 2}, progress: 40});
  assert.deepEqual(sent.find(call => call.path === '/sync/history').body.shows[0].seasons, [{number: 1, episodes: [{number: 1, watched_at: sent.find(call => call.path === '/sync/history').body.shows[0].seasons[0].episodes[0].watched_at}]}]);
  assert.deepEqual(fake.ticks.slice(ticks).map(tick => HELD[tick.id].Name), ['Pulp Fiction']); assert.equal(fake.positions.at(-1).ticks, 1200e7);
  assert.deepEqual((await compare('GET', 'here-trakt')).body.lines.length, 0, 'done once, nothing offered again');

  // Choosing MDBList from her own page takes up the key she saved before, with nothing to paste. Nothing reports there until her
  // plays have moved over.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {reuse: true, moving: true})).body, {username: 'adalists'});
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Ada')[1].config.playbackReporting, false);
  const moving = (await adaSite('GET', '/api/state')).body.hub.people[0]; assert.equal(moving.lists, false); assert.equal(moving.moving, 'mdblist');
  // Her saves move with it: her server reads them from itself or from MDBList, never both. The film and the show she saved in her
  // apps go to her MDBList watchlist before the switch, in one go.
  const own = playerOf('Ada')[0], SAVED = pack('movie', 'tt7100001'), SHOW = pack('series', 'tt7100002'), ONLY = pack('movie', 'tt7100003');
  HELD[SAVED] = {Id: SAVED, Type: 'Movie', Name: 'Saved Here', ProviderIds: {Imdb: 'tt7100001', Tmdb: '7101'}, UserData: {}}; HELD[SHOW] = {Id: SHOW, Type: 'Series', Name: 'Saved Show', ProviderIds: {Imdb: 'tt7100002', Tmdb: '7102'}, UserData: {}};
  HELD[ONLY] = {Id: ONLY, Type: 'Movie', Name: 'Saved On MDBList', ProviderIds: {Imdb: 'tt7100003', Tmdb: '7103'}, UserData: {}};
  fake.favs.set(own, new Set([SAVED, SHOW])); lists.saved = [];
  const to = (await compare('POST', 'here-mdblist', {switch: true})).body; assert.equal(to.switched, true, JSON.stringify(to));
  assert.deepEqual(lists.saved, [{movies: [{imdb: 'tt7100001'}], shows: [{imdb: 'tt7100002'}]}]);
  // Her saves just went to MDBList: the look for changes made there starts afresh, so they are never taken for hers to copy.
  assert.equal(sql("SELECT marks FROM sync WHERE person = 'ada'")[0]?.marks ?? null, null);
  assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].lists, true);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Ada')[1].config.playbackReporting, true);
  // The manager choosing Here for her keeps the key too; Remove key is what lets it go. A key pasted again takes effect at once.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(playerOf('Ada')[1].config.mdblistWatchTracking, false); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').listsKept, true);
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist/key')).status, 200); assert.deepEqual(sql("SELECT kind FROM secrets WHERE owner = 'ada' AND kind = 'mdblist'"), []);
  assert.equal((await adaSite('POST', '/api/people/ada/mdblist', {reuse: true})).status, 400, 'nothing saved to take up');
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'});
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Ada')[1].config.mdblistWatchTracking, true);
  lists.playback = null; trakt.playback = null; trakt.history = [];
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
});
test('Trakt sync: hers to turn on, asked after her own sign-in with what she watched here before listed; caught up at once, earlier plays only if ticked; the manager’s switch copies first', async () => {
  const me = async () => (await adaSite('GET', '/api/state')).body.hub.people[0];
  // Saves come back with it: one only MDBList's watchlist has is hearted on her server; one she has both here and there is left alone.
  const own = playerOf('Ada')[0], ONLY = pack('movie', 'tt7100003'), SAVED = pack('movie', 'tt7100001'), wrote = fake.hearts.length;
  lists.watchlist = [['tt7100003', 7103], ['tt7100001', 7101]].map(([imdb, tmdb]) => ({id: tmdb, mediatype: 'movie', imdb_id: imdb, title: imdb, watchlist_at: ago(2)}));
  // Switching her progress: back here (copying what only MDBList has first), then to MDBList (copying what only here has), each
  // switching once it is across. Only counts come back. Hers to do now that she has joined; looking was always hers alone.
  assert.equal((await adaSite('POST', '/api/people/ada/moving', {to: 'here'})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await owner('POST', '/api/people/ada/compare/mdblist-here', {})).status, 403, 'copying anything else is hers');
  assert.equal((await owner('GET', '/api/people/ada/compare/mdblist-here')).status, 403);
  movedOnce(); const back = (await adaSite('POST', '/api/people/ada/compare/mdblist-here', {switch: true})).body; assert.ok(movedOnce(), 'hearted on her server: her Home moved');
  assert.equal(back.switched, true, JSON.stringify(back)); assert.deepEqual(Object.keys(back).sort(), ['added', 'left', 'more', 'switched', 'unmatched']);
  assert.deepEqual(fake.hearts.slice(wrote), [{uuid: own, id: ONLY, on: true}]); assert.ok(fake.favs.get(own).has(SAVED)); lists.watchlist = [];
  assert.equal((await me()).lists, false); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await adaSite('POST', '/api/people/ada/mdblist', {reuse: true, moving: true})).status, 200); assert.equal((await me()).moving, 'mdblist');
  assert.equal((await adaSite('POST', '/api/people/ada/compare/here-mdblist', {switch: true})).body.switched, true); assert.equal((await me()).lists, true);
  fake.favs.delete(own); for (const id of [ONLY, SAVED, pack('series', 'tt7100002')]) delete HELD[id];
  // Back to progress here for what follows.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});

  // Something she watched here long ago, before any Trakt was connected (her other plays here were copied or left out earlier).
  const MEMENTO = pack('movie', 'tt0209144');
  HELD[MEMENTO] = {Id: MEMENTO, Type: 'Movie', Name: 'Memento', ProviderIds: {Tmdb: '77', Imdb: 'tt0209144'}, RunTimeTicks: 6000e7, UserData: {Played: true, LastPlayedDate: ago(30)}};
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', '${MEMENTO}', 'Memento', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 30 * 86400, '' FROM hubs`);
  // Her manager cannot connect it for her now that she has joined, and nothing of its sync is ever a manager's.
  const theirs = issue(), refused = await owner('POST', '/api/people/ada/scrobble/link', {access: theirs.access_token, refresh: theirs.refresh_token, lasts: theirs.expires_in, created: theirs.created_at, username: 'adatrakt', redirect: `${BASE}/api/trakt/callback`});
  assert.equal(refused.status, 403); assert.equal(refused.body.message, 'Ada manages their own accounts.'); assert.equal((await me()).matching, null); assert.deepEqual(sql("SELECT kind FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'"), []);
  for (const [method, path] of [['POST', ''], ['GET', ''], ['GET', '/synced'], ['POST', '/pass']]) assert.equal((await owner(method, `/api/people/ada/matching${path}`, method === 'GET' ? undefined : {on: true})).status, 403);
  // Connected by herself: asked on her page, with how many things she watched here before connecting.
  const got = issue();
  assert.equal((await adaSite('POST', '/api/people/ada/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'adatrakt', redirect: `${BASE}/api/trakt/callback`})).status, 200);
  assert.equal((await me()).matching.ask, true);
  // With sync off nothing of hers is compared with Trakt, so nothing is offered yet.
  assert.deepEqual((await adaSite('GET', '/api/people/ada/matching')).body, {earlier: 0, plays: []});
  // A film she watched on Trakt yesterday, which her server has unticked; and a spot Trakt holds that is later than hers.
  const HEAT = pack('movie', 'tt0113277'), KNIGHT = pack('movie', 'tt0468569'), GUMP = pack('movie', 'tt0109830');
  HELD[HEAT] = {Id: HEAT, Type: 'Movie', Name: 'Heat', RunTimeTicks: 6000e7, UserData: {}}; HELD[KNIGHT] = {Id: KNIGHT, Type: 'Movie', Name: 'The Dark Knight', RunTimeTicks: 6000e7, UserData: {}};
  HELD[GUMP] = {...HELD[GUMP], UserData: {PlaybackPositionTicks: 600e7, LastPlayedDate: ago(3)}};
  trakt.history = [{watched_at: ago(1), type: 'movie', movie: MOVIE.heat}]; trakt.playback = [{type: 'movie', progress: 50, paused_at: ago(1), movie: MOVIE.gump}];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'playback'"); trakt.calls = []; const ticks = fake.ticks.length, spots = fake.positions.length;
  // She says yes, without her earlier plays: caught up at once from her page. Trakt's film is ticked here and its later spot kept;
  // nothing from before connecting reaches Trakt.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier: false})).status, 200);
  assert.equal((await me()).matching.ask, false); assert.equal((await me()).matching.on, true);
  const caught = (await adaSite('POST', '/api/people/ada/matching/pass', {})).body;
  assert.equal(caught.trakt, 0, JSON.stringify(caught)); assert.equal(caught.home, 2, JSON.stringify(caught));
  assert.deepEqual(fake.ticks.slice(ticks).map(tick => HELD[tick.id].Name), ['Heat']); assert.deepEqual(fake.positions.slice(spots).map(spot => [HELD[spot.id].Name, spot.ticks]), [['Forrest Gump', 3000e7]]);
  await pause(300); assert.deepEqual(trakt.calls, [], 'nothing from before connecting');
  // Her history is brought in as sync turns on, and that counts what Trakt lacks from before: offered on her page, each with what
  // it is called and when, and its key (for one she unticks), as many as the count says. Still nothing of it is sent.
  const asked = await counted(), before = asked.earlier; assert.ok(before > 0, 'all her plays came before this connection');
  assert.equal(asked.plays.length, before); assert.deepEqual(Object.keys(asked.plays[0]).sort(), ['at', 'detail', 'key', 'title']);
  assert.ok(asked.plays.some(play => play.title === 'Memento' && play.detail === 'Movie' && Math.abs(play.at - (Date.now() / 1000 - 30 * 86400)) < 600), JSON.stringify(asked.plays));
  await pause(300); assert.ok(!trakt.calls.some(call => call.path === '/sync/history'), 'nor by bringing her history in');
  // What was synced, on her own page: each with its name, where it went, and whether it was a paused spot.
  const did = (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced;
  // The spot took the place of an earlier one of hers, so it reads as updated; the film was added.
  assert.deepEqual(did.slice(0, 2).map(item => [item.title, item.detail, item.to, item.spot, !!item.updated]).sort(), [['Forrest Gump', 'Movie', 'here', true, true], ['Heat', 'Movie', 'here', false, false]]); assert.ok(did[0].at > Date.now() / 1000 - 60);
  assert.equal(HELD[GUMP].UserData.LastPlayedDate, trakt.playback[0].paused_at, 'dated when it was left on Trakt');
  // Ticking her earlier plays too: they go to Trakt through the outbox (here Trakt turns the first try away, so it waits there).
  // Nothing more goes to Trakt until the wait it asked for is over (trakt.ts, traktPause), so the pass stops there and says until when.
  trakt.refuse = 1;
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier: true})).status, 200);
  const earlier = (await adaSite('POST', '/api/people/ada/matching/pass', {})).body; assert.ok(earlier.until > Date.now() / 1000, JSON.stringify(earlier));
  assert.ok((await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.some(item => item.title === 'Memento' && item.to === 'trakt' && !item.spot));
  // Agreed to: nothing is offered any more.
  assert.deepEqual((await adaSite('GET', '/api/people/ada/matching')).body, {earlier: 0, plays: []});
  assert.ok(waiting().some(call => call.path === '/sync/history'), 'kept in the outbox'); assert.equal(trakt.refused.at(-1).path, '/sync/history');
  // The five-minute run sends it once it is due (a couple of seconds on).
  await pause(2500); await cron(); assert.deepEqual(waiting(), []);
  assert.ok(trakt.calls.some(call => call.path === '/sync/history' && call.body.movies?.some(movie => movie.ids.tmdb === 77)), 'Memento, from before connecting, reached Trakt');
  // Sent once: another pass sends nothing more.
  trakt.calls = []; assert.equal((await adaSite('POST', '/api/people/ada/matching/pass', {})).body.trakt, 0); await pause(300); assert.deepEqual(trakt.calls, []);
  // The manager sees that it is on, and the Background work row counts her.
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').matching.on, true);
  assert.equal((await owner('GET', '/api/state')).body.hub.jobs.matching, 1);
  // Background work says how often her turn comes: one person each five-minute run, so every 20 minutes at least, and longer once
  // more than four people sync, whichever hub they are in. Only the minutes are given, never how many people.
  assert.equal((await owner('GET', '/api/state')).body.hub.syncEvery, 20); assert.equal((await adaSite('GET', '/api/state')).body.hub.syncEvery, 20, 'and to her own page');
  sql(`INSERT INTO sync (hub, person, matching) VALUES ${[1, 2, 3, 4, 5].map(n => `('elsewhere', 'p${n}', 1)`).join(', ')}; INSERT INTO secrets (hub, owner, kind, value) VALUES ${[1, 2, 3, 4, 5].map(n => `('elsewhere', 'p${n}', 'trakt-scrobble', 'x')`).join(', ')}`);
  const {jobs, syncEvery} = (await owner('GET', '/api/state')).body.hub; assert.equal(syncEvery, 30); assert.deepEqual([jobs.dailyHour, jobs.recsHour], [4, 23]); assert.equal(jobs.matching, 1); assert.equal(jobs.syncAll, undefined);
  sql("DELETE FROM sync WHERE hub = 'elsewhere'; DELETE FROM secrets WHERE hub = 'elsewhere'");
});
test('the cron keeps her in sync: one cheap look a turn, real work only when Trakt moved; adds only, deletions stay deleted, a later spot wins', async () => {
  const due = () => sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"), reads = () => trakt.reads.map(read => read.where);
  const stamp = (watched, paused = trakt.activity.movies.paused_at) => {trakt.activity = {movies: {watched_at: watched, paused_at: paused}, episodes: {watched_at: '2020-01-01T00:00:00.000Z', paused_at: '2020-01-01T00:00:00.000Z'}};};
  const KNIGHT = pack('movie', 'tt0468569'), ALIEN = pack('movie', 'tt0078748'), ticks = () => fake.ticks.map(tick => HELD[tick.id].Name);
  HELD[ALIEN] = {Id: ALIEN, Type: 'Movie', Name: 'Alien', RunTimeTicks: 6000e7, UserData: {}};
  stamp(ago(1)); due(); await cron(); assert.ok(sql("SELECT stamps FROM sync WHERE person = 'ada'")[0].stamps, 'the stamps are kept after a good look');
  // A show dropped (or taken back) on Trakt's own site: the list of them kept for her rows is read afresh, within one look and
  // not a day later. The first look only notes where Trakt is; nothing is written anywhere.
  {
    const dropped = when => {trakt.activity = {...trakt.activity, shows: {dropped_at: when, hidden_at: '2020-01-01T00:00:00.000Z'}};}, kept = () => sql("SELECT at FROM rows_cache WHERE person = 'ada' AND kind = 'hidden'")[0]?.at, calls = trakt.calls.length;
    const shown = () => sql("INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, 'ada', 'hidden', 5000, '[]' FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET at = 5000");
    sql("UPDATE sync SET stamps = json_remove(stamps, '$.h') WHERE person = 'ada'"); shown(); dropped(ago(0.02)); due(); await cron(); assert.equal(kept(), 5000, 'the first look notes it');
    due(); await cron(); assert.equal(kept(), 5000, 'not moved, not read again');
    dropped(ago(0.01)); due(); await cron(); assert.equal(kept(), 0, 'moved: read afresh'); assert.equal(trakt.calls.length, calls);
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'hidden'"); const {shows, ...rest} = trakt.activity; trakt.activity = rest;
  }
  // A turn with nothing to do asks Trakt one cheap question and nothing else (what is older came over once, as sync was turned on).
  // (A run of its own for the hub's setups first, if anything flagged them: index.ts, resend.)
  due(); await cron(); trakt.reads = []; due(); await cron(); assert.deepEqual(reads(), ['/sync/last_activities']);
  // Nothing moved: Trakt is asked one cheap question and nothing else, and the run is not busy (For you may still run after it).
  trakt.reads = []; due(); await cron(); assert.deepEqual(reads(), ['/sync/last_activities']);
  // A film on Trakt she left out on her own page stays out of sync too: never ticked here.
  const SEVEN = pack('movie', 'tt0114369'); HELD[SEVEN] = {Id: SEVEN, Type: 'Movie', Name: 'Se7en', RunTimeTicks: 6000e7, UserData: {}};
  assert.equal((await adaSite('POST', '/api/people/ada/drift', {skip: 'i:movie/807'})).status, 200);
  trakt.history.unshift({watched_at: ago(0.02), type: 'movie', movie: {title: 'Se7en', ids: {imdb: 'tt0114369', tmdb: 807}}}); stamp(ago(0.02));
  const left = fake.ticks.length; due(); await cron(); assert.deepEqual(ticks().slice(left), [], 'left out'); assert.ok(!HELD[SEVEN].UserData.Played);
  // A film finished in another Trakt app: ticked here on her next turn.
  trakt.history.unshift({watched_at: ago(0.01), type: 'movie', movie: MOVIE.knight}); stamp(ago(0.01)); const before = fake.ticks.length;
  trakt.reads = []; due(); await cron(); assert.deepEqual(ticks().slice(before), ['The Dark Knight']); assert.deepEqual(reads(), ['/sync/last_activities', '/sync/history']);
  // She unticks it here; Trakt moves again for something else. It is never ticked again: sent once.
  HELD[KNIGHT].UserData = {}; trakt.history.unshift({watched_at: ago(0.005), type: 'movie', movie: {title: 'Alien', ids: {imdb: 'tt0078748', tmdb: 348}}}); stamp(ago(0.005));
  due(); await cron(); assert.deepEqual(ticks().slice(before), ['The Dark Knight', 'Alien']);
  stamp(ago(0.001)); due(); await cron(); assert.deepEqual(ticks().slice(before), ['The Dark Knight', 'Alien'], 'deleted stays deleted');
  // A film the hub itself sent to Trakt as she watched it here: Trakt lists it, and it is not brought back (her server is not even
  // asked).
  // (Played by a test before this one in a whole run; put there when this piece of the suite runs without it: tests/run.sh, piece.)
  sql(`INSERT OR IGNORE INTO plays (hub, person, item, title, detail, ids, updated, position, duration) SELECT id, 'ada', '${FILM}', 'Scrobbled Movie', 'Movie', '${JSON.stringify({movie: {ids: {tmdb: 27205, imdb: 'tt1375666'}}})}', unixepoch(), 3720, 3720 FROM hubs`);
  sql(`UPDATE plays SET scrobbled_at = unixepoch() WHERE person = 'ada' AND item = '${FILM}'`); assert.ok(sql(`SELECT ids FROM plays WHERE person = 'ada' AND item = '${FILM}'`)[0].ids);
  trakt.history.unshift({watched_at: ago(0.0005), type: 'movie', movie: MOVIE.inception}); HELD[FILM].UserData = {}; stamp(ago(0.0005));
  const signIns = fake.signIns; due(); await cron(); assert.deepEqual(ticks().slice(before), ['The Dark Knight', 'Alien']); assert.equal(fake.signIns, signIns, 'her server not asked');
  // A spot Trakt holds that is older than hers is left alone; nothing is ever unticked.
  const spots = fake.positions.length, HEAT = pack('movie', 'tt0113277');
  HELD[HEAT].UserData = {PlaybackPositionTicks: 900e7, LastPlayedDate: ago(0.01)}; trakt.playback = [{type: 'movie', progress: 40, paused_at: ago(0.5), movie: MOVIE.heat}];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'playback'"); stamp(ago(0.001), ago(0.5)); due(); await cron();
  assert.equal(fake.positions.length, spots, 'an older spot does not replace hers'); assert.equal(HELD[ALIEN].UserData.Played, true);
  // She carries on with it in another Trakt app: the later spot takes the place of hers, dated when she left it there (so Continue
  // Watching, newest first, has it in the right place), and What was synced says it was updated. Nothing is ticked.
  const moved = () => fake.positions.slice(spots).map(spot => [HELD[spot.id].Name, spot.ticks, spot.at]), point = (movie, progress, paused_at) => ({type: 'movie', progress, paused_at, movie}), ticked = fake.ticks.length;
  // Every spot Trakt holds is looked at again (as when its stamp moved for another title), so only the rules decide.
  const again = async list => {trakt.playback = list; sql("UPDATE sync SET stamps = json_set(stamps, '$.p', 1), checked = 0 WHERE person = 'ada'"); await cron();};
  const LATER = ago(0.001); HELD[HEAT].UserData = {PlaybackPositionTicks: 900e7, LastPlayedDate: ago(0.1)};
  trakt.playback = [point(MOVIE.heat, 60, LATER)]; stamp(trakt.activity.movies.watched_at, LATER); due(); await cron();
  assert.deepEqual(moved(), [['Heat', 3600e7, LATER]]); assert.deepEqual(HELD[HEAT].UserData, {PlaybackPositionTicks: 3600e7, LastPlayedDate: LATER}); assert.equal(fake.ticks.length, ticked);
  const listed = (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced[0]; assert.deepEqual([listed.title, listed.detail, listed.to, listed.spot, listed.updated], ['Heat', 'Movie', 'here', true, true]);
  assert.deepEqual(sql("SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND title = 'Heat' AND play LIKE 'ir:%'"), [{play: `ir:movie/949@${LATER}`}]);
  // That spot came once: she goes back to an earlier one here, and it is not put over hers again. Nor is anything else:
  // a film her server has as watched keeps no spot (watched beats part-watched); spots she left out on her page stay out, under
  // either key a page gives one; and a spot the hub itself sent to Trakt as she paused here is not brought back as if it were new.
  HELD[HEAT].UserData = {PlaybackPositionTicks: 900e7, LastPlayedDate: ago(0.1)}; HELD[KNIGHT].UserData = {PlaybackPositionTicks: 300e7, LastPlayedDate: ago(0.1)};
  HELD[SEVEN].UserData = {PlaybackPositionTicks: 300e7, LastPlayedDate: ago(0.1)};
  const INCEPTION = pack('movie', 'tt1375666'), was = HELD[INCEPTION].UserData; HELD[INCEPTION].UserData = {PlaybackPositionTicks: 600e7, LastPlayedDate: ago(0.1)};
  for (const key of ['ip:movie/155', 'pt:movie/807']) assert.equal((await adaSite('POST', '/api/people/ada/drift', {skip: key})).status, 200);
  sql(`UPDATE plays SET scrobbled_at = unixepoch() - 30 WHERE person = 'ada' AND item = '${FILM}'`);
  const all = [point(MOVIE.heat, 60, LATER), point({title: 'Alien', ids: {imdb: 'tt0078748', tmdb: 348}}, 30, ago(0.0005)), point(MOVIE.knight, 50, ago(0.0005)), point({title: 'Se7en', ids: {imdb: 'tt0114369', tmdb: 807}}, 50, ago(0.0005)), point(MOVIE.inception, 45, ago(0.0003))];
  await again(all); assert.equal(moved().length, 1, JSON.stringify(moved()));
  assert.deepEqual(HELD[ALIEN].UserData.PlaybackPositionTicks, undefined, 'a watched film keeps no spot'); assert.equal(HELD[ALIEN].UserData.Played, true);
  assert.deepEqual([HEAT, KNIGHT, SEVEN, INCEPTION].map(id => HELD[id].UserData.PlaybackPositionTicks), [900e7, 300e7, 300e7, 600e7]);
  // The same spot on Trakt with nothing of the hub's sent near it is one she left in another app: it takes the place of hers.
  sql(`UPDATE plays SET scrobbled_at = unixepoch() - 7200 WHERE person = 'ada' AND item = '${FILM}'`); await again(all);
  assert.deepEqual(moved().slice(1), [['Inception', 2700e7, all[4].paused_at]]);
  // A spot within 1% of where hers is stays as it is, however much later (nothing to gain by writing it).
  HELD[HEAT].UserData = {PlaybackPositionTicks: 3030e7, LastPlayedDate: ago(0.1)}; await again([point(MOVIE.heat, 50, ago(0.0001))]); assert.equal(moved().length, 2);
  HELD[INCEPTION].UserData = was; HELD[KNIGHT].UserData = {}; HELD[SEVEN].UserData = {}; trakt.playback = [];
  // Trakt not answering: tried again later, quietly; only after three days does her page say so.
  trakt.refuseReads = true; due(); await cron(); trakt.refuseReads = false;
  const row = sql("SELECT failing, why, checked FROM sync WHERE person = 'ada'")[0]; assert.ok(row.failing > 0); assert.equal(row.why, 'Trakt didn’t answer just now.'); assert.ok(row.checked + 1200 > Date.now() / 1000, 'asked again when Trakt says, not before'); waited();
  due(); await cron(); assert.equal(sql("SELECT failing FROM sync WHERE person = 'ada'")[0].failing, null, 'a good look clears it');
});
test('the day’s send to Trakt counts only once a whole pass was made: not with another pass under way, nor while she is failing, when her look at Trakt comes first', async () => {
  const day = () => sql("SELECT day FROM sync WHERE person = 'ada'")[0].day, turn = async () => {sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"); await cron(Date.UTC(2026, 0, 2, 4, 30));}, kept = sql("SELECT day, failing, why FROM sync WHERE person = 'ada'")[0];
  sql("UPDATE sync SET day = '2000-01-01', failing = NULL WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'"); sql(`INSERT INTO ops (hub, kind, target, state, created, updated) SELECT id, 'carry', 'ada', 'requested', unixepoch(), unixepoch() FROM hubs`);
  await turn(); assert.equal(day(), '2000-01-01', 'another pass under way'); sql("DELETE FROM ops WHERE kind = 'carry'");
  sql("UPDATE sync SET failing = 1, why = 'x' WHERE person = 'ada'"); await turn(); assert.equal(day(), '2000-01-01'); assert.equal(sql("SELECT failing FROM sync WHERE person = 'ada'")[0].failing, null, 'her look at Trakt, and it went well');
  for (let n = 0; n < 4 && day() === '2000-01-01'; n++) await turn(); assert.equal(day(), '2026-01-02'); sql(`UPDATE sync SET day = '${kept.day}' WHERE person = 'ada'`);
});
test('her look at Trakt, and at her Trakt watchlist, comes every 20 minutes while she is about (watching, an app of hers in use, something of hers changed, Trakt moved) and every hour while she is not', async () => {
  const OLD = '2020-01-01T00:00:00.000Z', STAMPS = '{"w":1577836800,"p":1577836800,"h":0}', looks = where => trakt.reads.filter(read => read.where === where).length, LOOK = '/sync/last_activities', LIST = '/sync/watchlist/all/added/desc';
  const was = {activity: trakt.activity, watchlist: trakt.watchlist, ...sql("SELECT stamps, checked FROM sync WHERE person = 'ada'")[0], favs: sql("SELECT checked FROM favs WHERE person = 'ada'")[0]?.checked, devices: sql("SELECT id, seen FROM devices WHERE person = 'ada'"), changed: sql("SELECT changed FROM kept_people WHERE person = 'ada'")[0]?.changed ?? 0};
  const hadFavs = sql("SELECT 1 AS n FROM favs WHERE person = 'ada'").length > 0, back = 7200;
  // Nothing of hers in the last half hour: her plays, her apps' requests, her changes and what Trakt last said, all two hours back or more.
  // (Her watchlist on Trakt empty meanwhile, so a look at it writes nothing anywhere.)
  const calm = () => sql(`UPDATE devices SET seen = unixepoch() - ${back} WHERE person = 'ada'; UPDATE kept_people SET changed = 0 WHERE person = 'ada'; DELETE FROM plays WHERE person = 'ada' AND item = 'about-test'; UPDATE sync SET stamps = '${STAMPS}' WHERE person = 'ada'`);
  // Her turns: last looked at `minutes` ago (her watchlist too, its kept pages gone so a look reads it). What the run read of each.
  const turn = async minutes => {
    sql(`UPDATE sync SET checked = unixepoch() - ${minutes * 60} WHERE person = 'ada'; UPDATE favs SET checked = unixepoch() - ${minutes * 60} WHERE person = 'ada'; DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'watchlist%'`);
    const [look, list] = [looks(LOOK), looks(LIST)]; await cron(); await idle(); return [looks(LOOK) - look, looks(LIST) - list];
  };
  await idle(); waited(); sql(`DELETE FROM trakt_outbox WHERE person = 'ada'; UPDATE plays SET updated = updated - ${back} WHERE person = 'ada'`);
  trakt.activity = {movies: {watched_at: OLD, paused_at: OLD}, episodes: {watched_at: OLD, paused_at: OLD}}; trakt.watchlist = []; calm();
  if (!hadFavs) sql("INSERT INTO favs (hub, person) SELECT id, 'ada' FROM hubs");
  try {
    // Not about: 25 minutes after the last look is too soon, for both; an hour after, both are looked at.
    assert.deepEqual(await turn(25), [0, 0], 'not about: not yet'); assert.deepEqual(await turn(61), [1, 1], 'not about: an hour on');
    // About, any of four ways: looked at 25 minutes on, as before, and not 15 minutes on.
    const ways = {
      watching: "INSERT INTO plays (hub, person, item, title, detail, updated) SELECT id, 'ada', 'about-test', 'About', 'Movie', unixepoch() FROM hubs",
      'an app in use': "UPDATE devices SET seen = unixepoch() WHERE person = 'ada'",
      'something changed': "INSERT INTO kept_people (hub, person, changed) SELECT id, 'ada', unixepoch() * 1000 FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET changed = excluded.changed",
      'Trakt moved': "UPDATE sync SET stamps = json_set(stamps, '$.p', unixepoch() - 600) WHERE person = 'ada'",
    };
    for (const [way, on] of Object.entries(ways)) {
      calm(); sql(on); assert.deepEqual(await turn(15), [0, 0], `${way}: not 15 minutes on`);
      // (The look finds Trakt where it was, so after it, moved no more, she is not about: her watchlist waits its hour.)
      const got = await turn(25); assert.deepEqual(way === 'Trakt moved' ? got[0] : got, way === 'Trakt moved' ? 1 : [1, 1], `${way}: 25 minutes on`);
    }
  } finally {
    calm(); sql(`UPDATE plays SET updated = updated + ${back} WHERE person = 'ada'; UPDATE kept_people SET changed = ${was.changed} WHERE person = 'ada'; DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'watchlist%'`);
    for (const device of was.devices) sql(`UPDATE devices SET seen = ${device.seen} WHERE id = '${device.id}'`);
    trakt.activity = was.activity; trakt.watchlist = was.watchlist; sql(`UPDATE sync SET stamps = ${was.stamps === null ? 'NULL' : `'${was.stamps}'`}, checked = ${was.checked} WHERE person = 'ada'`);
    sql(hadFavs ? `UPDATE favs SET checked = ${was.favs} WHERE person = 'ada'` : "DELETE FROM favs WHERE person = 'ada'");
  }
});
test('someone whose plays still wait to reach Trakt, or whose key cannot be read, never holds up the daily look at Trakt and MDBList for the others', async () => {
  for (const id of ['yan', 'zed']) sql(`INSERT INTO people (hub, id, grp, name, data, created, jf, invite, login) SELECT id, '${id}', 'mein', '${id}', '{"rows":null,"settings":{},"can":{},"lists":true}', 9, '${id}', '${id}', '${id}' FROM hubs;
    INSERT INTO secrets (hub, owner, kind, value) SELECT hubs.id, '${id}', k.value, 'x' FROM hubs, json_each('["trakt-scrobble","mdblist"]') k; INSERT INTO sync (hub, person, matching, checked) SELECT id, '${id}', 1, 9000000000 FROM hubs`);
  sql("INSERT INTO drift (hub, person, day, work) SELECT id, 'yan', '2026-01-02', '{}' FROM hubs; INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, next) SELECT id, 'yan', 'x', 'stop', '/x', '{}', unixepoch(), 9000000000 FROM hubs");
  const day = () => sql("SELECT day FROM drift WHERE person = 'zed'")[0]?.day;
  for (let n = 0; n < 4 && !day(); n++) await cron(Date.UTC(2026, 0, 2, 4, 30 + n * 5)); assert.equal(day(), '2026-01-02');
  assert.deepEqual(sql("SELECT day, work FROM drift WHERE person = 'yan'"), [{day: '2026-01-02', work: '{}'}], 'theirs waits for the outbox');
  for (const table of ['people', 'secrets', 'sync', 'drift', 'trakt_outbox', 'foryou', 'rows_cache', 'level']) sql(`DELETE FROM ${table} WHERE ${table === 'people' ? 'id' : table === 'secrets' ? 'owner' : 'person'} IN ('yan', 'zed')`);
});
/* Bringing her places level (worker/level.ts): her row, and the runs it takes until it is done. */
const levelRow = () => sql("SELECT why, work, total, done, home, failing, fault, finished FROM level WHERE person = 'ada'")[0];
const levelled = async (most = 6) => {for (let n = 0; n < most && levelRow()?.work; n++) await cron(); return levelRow();};
// Her history brought in once a sync is turned on (level.ts), which is what counts the offer on her page; then the offer, as her
// page asks for it.
const offerOf = async () => (await adaSite('GET', '/api/people/ada/matching')).body;
const counted = async () => {const was = levelling; levelling = true; try {await levelled();} finally {levelling = was;} return offerOf();};
const LEVEL = {show: {id: pack('series', 'tt8800100'), imdb: 'tt8800100', tmdb: 88001}, film: {id: pack('movie', 'tt8800200'), imdb: 'tt8800200', tmdb: 88002}, had: {id: pack('movie', 'tt8800300'), imdb: 'tt8800300', tmdb: 88003}};
const levelShow = {title: 'Level Show', ids: {trakt: 88001, imdb: LEVEL.show.imdb, tmdb: LEVEL.show.tmdb}};
test('her places brought level as Trakt sync is turned on: what Trakt has that her server lacks is ticked there with Trakt’s dates (a whole season in one tick, the rest one at a time), what she watched here goes to Trakt in one batch, nothing twice, counted on her page; with Trakt sync off nothing of Trakt’s is read', async () => {
  levelling = true;
  try {
    const names = from => fake.ticks.slice(from).map(tick => HELD[tick.id].Type === 'Episode' ? `${HELD[tick.id].SeriesName} ${HELD[tick.id].ParentIndexNumber}x${HELD[tick.id].IndexNumber}` : HELD[tick.id].Name);
    // Her server: a show with a special, a season of three and a season of two, none watched; a film she has not watched there and
    // one she has. Trakt: the special and the first season long ago, the second season's first episode later, and both films.
    hold(LEVEL.show, 'Level Show', {0: 1, 1: 3, 2: 2}); holdFilm(LEVEL.film, 'Level Film'); holdFilm(LEVEL.had, 'Had Film'); const hadAt = ago(2); HELD[LEVEL.had.id].UserData = {Played: true, LastPlayedDate: hadAt};
    const long = ago(400), later = ago(300);
    trakt.watched = [{plays: 7, last_watched_at: later, show: levelShow, seasons: [{number: 0, episodes: [{number: 1, plays: 1, last_watched_at: long}]}, {number: 1, episodes: [1, 2, 3].map(number => ({number, plays: 2, last_watched_at: long}))}, {number: 2, episodes: [{number: 1, plays: 1, last_watched_at: later}]}]}];
    trakt.watchedMovies = [{plays: 3, last_watched_at: long, movie: filmOn(LEVEL.film)}, {plays: 1, last_watched_at: long, movie: filmOn(LEVEL.had)}];
    // And a film she finished here fifty days ago, that Trakt never heard of.
    sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', 'tt8800400')}', 'Here Film', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 50 * 86400, '', '{"movie":{"ids":{"tmdb":88004,"imdb":"tt8800400"}}}' FROM hubs`);
    sql("DELETE FROM trakt_outbox WHERE person = 'ada'; DELETE FROM level"); trakt.refuse = 0; trakt.pace = 0;
    // Turned off and on again, saying yes to what she watched before: started, and shown on her page before its first run.
    assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.equal(levelRow(), undefined, 'turning it off starts nothing');
    assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier: true})).status, 200); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
    assert.equal(levelRow().why, 'trakt'); assert.deepEqual((await adaSite('GET', '/api/state')).body.hub.people[0].level, {total: 0, done: 0, home: 0, suggest: false, failing: null, why: null});
    const from = fake.ticks.length, seasons = fake.seasonTicks.length; trakt.calls = []; trakt.reads = []; movedOnce();
    const done = await levelled(); assert.ok(movedOnce(), 'ticked on her server: her Home moved');
    assert.equal(done.work, null, JSON.stringify(done)); assert.ok(done.finished > 0); assert.equal(done.done, done.total);
    // Trakt is read whole, two reads: its films and its shows.
    assert.deepEqual(trakt.reads.map(read => read.where).filter(where => where.startsWith('/sync/watched')), ['/sync/watched/movies', '/sync/watched/shows']);
    // Her server: the first season in one tick, with Trakt's date; the special and the later episode one at a time; the film she had
    // not watched there. Not the second season's other episode (watched nowhere), and not the film her server had.
    assert.deepEqual(fake.seasonTicks.slice(seasons), [{id: seasonOf(LEVEL.show, 1), at: long}]);
    assert.deepEqual(names(from).sort(), ['Level Film', 'Level Show 0x1', 'Level Show 2x1']);
    assert.equal(fake.ticks.find(tick => tick.id === episodeOf(LEVEL.show, 2, 1)).at, later);
    assert.ok([1, 2, 3].every(e => HELD[episodeOf(LEVEL.show, 1, e)].UserData.Played)); assert.ok(!HELD[episodeOf(LEVEL.show, 2, 2)].UserData?.Played);
    assert.equal(HELD[LEVEL.had.id].UserData.LastPlayedDate, hadAt, 'left as it was');
    // Trakt: what she watched here and Trakt lacks, in one history add with its own date; nothing Trakt has.
    await heard(1); const adds = trakt.calls.filter(call => call.path === '/sync/history');
    assert.equal(adds.length, 1, JSON.stringify(trakt.calls)); assert.ok(adds[0].body.movies.some(movie => movie.ids.tmdb === 88004 && Date.parse(movie.watched_at) < Date.now() - 49 * 86400e3));
    assert.ok(!JSON.stringify(adds[0].body).includes('88002') && !JSON.stringify(adds[0].body).includes('88001') && !JSON.stringify(adds[0].body).includes('88003'));
    // Each noted where it went, by hub and person, so nothing goes twice, and listed for her under What was synced.
    assert.deepEqual(sql("SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND play LIKE 'i:show/88001:%' ORDER BY play").map(row => row.play), ['i:show/88001:0:1', 'i:show/88001:1:1', 'i:show/88001:1:2', 'i:show/88001:1:3', 'i:show/88001:2:1']);
    assert.deepEqual(sql("SELECT person, title FROM sent WHERE place = 'trakt' AND play = 'w:movie/88004'"), [{person: 'ada', title: 'Here Film'}]);
    assert.ok((await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.some(item => item.title === 'Level Show' && item.to === 'here'));
    // Done: her page shows nothing of it, and Background work says when it last ran.
    const state = (await owner('GET', '/api/state')).body.hub; assert.equal(state.people.find(person => person.id === 'ada').level, null); assert.equal(state.jobs.levelling, 0); assert.ok(state.jobs.levelAt > 0);
    // Started again: nothing twice, and one she unticked on her server since stays unticked.
    HELD[LEVEL.film.id].UserData = {}; trakt.calls = []; const signIns = fake.signIns, again = fake.ticks.length;
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await levelled(); await pause(300);
    assert.equal(fake.ticks.length, again); assert.deepEqual(trakt.calls, []); assert.equal(fake.signIns, signIns, 'her server is not even asked');
    // Trakt's list of shows too long to read in one go: her history instead, a page at a time, up to the moment it began.
    trakt.big = true; trakt.history = [...Array.from({length: 250}, (_, n) => ({watched_at: ago(100 + n / 10), type: 'movie', movie: {title: 'No ids', ids: {}}})), {watched_at: ago(250), type: 'episode', episode: {season: 2, number: 2}, show: levelShow}]; trakt.reads = []; const paged = fake.ticks.length;
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await levelled(); trakt.big = false; trakt.history = [];
    assert.deepEqual(trakt.reads.map(read => read.where).filter(where => where.startsWith('/sync/')), ['/sync/watched/movies', '/sync/watched/shows', '/sync/history', '/sync/history']);
    assert.match(trakt.reads.at(-1).query, /^end_at=.*&page=2&limit=250$/); assert.deepEqual(names(paged), ['Level Show 2x2']); assert.equal(levelRow().work, null);
    // Shows given without their seasons, as Trakt gives them now: not taken for nothing watched, but her history is read the same.
    trakt.bare = true; trakt.history = [{watched_at: ago(250), type: 'episode', episode: {season: 2, number: 2}, show: levelShow}]; trakt.reads = [];
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await levelled(); trakt.bare = false; trakt.history = [];
    assert.deepEqual(trakt.reads.map(read => read.where).filter(where => where.startsWith('/sync/')), ['/sync/watched/movies', '/sync/watched/shows', '/sync/history']);
    assert.equal(levelRow().work, null);
    // A tick her server refuses is not noted as sent, so a later pass tries it; one it did not answer waits, and the rest with it.
    const no = {id: pack('movie', 'tt8890600'), imdb: 'tt8890600', tmdb: 88906}, down = {id: pack('movie', 'tt8890700'), imdb: 'tt8890700', tmdb: 88907}, sentTo = id => sql(`SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND play = 'i:movie/${id}'`).length;
    holdFilm(no, 'Refused Film'); holdFilm(down, 'Waiting Film'); const had = trakt.watchedMovies; trakt.watchedMovies = [...had, {plays: 1, last_watched_at: long, movie: filmOn(no)}]; fake.refuseTicks.add(no.id);
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await levelled(); assert.equal(levelRow().work, null); assert.equal(sentTo(88906), 0); fake.refuseTicks.delete(no.id);
    trakt.watchedMovies = [...trakt.watchedMovies, {plays: 1, last_watched_at: long, movie: filmOn(down)}]; fake.downTicks.add(down.id);
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await levelled(4); assert.ok(levelRow().work && levelRow().failing, JSON.stringify(levelRow())); assert.equal(sentTo(88907), 0); assert.equal(sentTo(88906), 1, 'tried again, and taken');
    fake.downTicks.delete(down.id); sql("UPDATE level SET next = 0 WHERE person = 'ada'"); await levelled(); assert.equal(levelRow().work, null); assert.equal(sentTo(88907), 1); trakt.watchedMovies = had;
    for (const gone of [no, down]) delete HELD[gone.id]; sql("DELETE FROM sent WHERE person = 'ada' AND play IN ('i:movie/88906', 'i:movie/88907')");
    // With a long way to go to her server, her page suggests MDBList.
    sql("UPDATE level SET work = '{}', next = 9000000000, home = 400, total = 450 WHERE person = 'ada'");
    assert.equal((await adaSite('GET', '/api/state')).body.hub.people[0].level.suggest, true);
    // Strictly off: with Trakt sync off nothing of Trakt's is read and nothing goes there, whatever started it.
    assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); trakt.reads = []; trakt.calls = []; await levelled(); await pause(300);
    assert.deepEqual(trakt.reads, []); assert.deepEqual(trakt.calls, []); assert.equal(levelRow().work, null);
    // On again without what she watched before: a film from before then stays off Trakt.
    sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', 'tt8800500')}', 'Before Film', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 20 * 86400, '', '{"movie":{"ids":{"tmdb":88005,"imdb":"tt8800500"}}}' FROM hubs`);
    assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier: false})).status, 200); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
    assert.equal(levelRow().why, 'trakt'); await levelled(); await pause(300);
    assert.ok(!JSON.stringify(trakt.calls).includes('88005'), 'not without her say-so'); assert.equal(levelRow().work, null);
  } finally {levelling = false;}
});
test('her places brought level as MDBList sync is turned on: what Trakt has goes to her MDBList in one batch, nothing to her server, never what any page of her MDBList has; and back on her server with Trakt sync on, Trakt’s is checked there again', async () => {
  levelling = true;
  try {
    const ticks = fake.ticks.length, posted = fake.watched.length, was = lists.recent; trakt.calls = []; lists.second = {movies: [{last_watched_at: ago(500), movie: filmOn(LEVEL.had)}], shows: [], episodes: []}; lists.recent = {movies: [{last_watched_at: ago(450), movie: {title: 'Only There', ids: {imdb: 'tt8800600', tmdb: 88006}}}], shows: [], episodes: []};
    sql("DELETE FROM trakt_outbox WHERE person = 'ada'; DELETE FROM level");
    // Her key, at once: MDBList sync on, and her places brought level.
    assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); await idle();
    assert.equal(levelRow().why, 'mdblist'); movedOnce();
    const done = await levelled(); assert.equal(done.work, null, JSON.stringify(done)); assert.ok(movedOnce(), 'added to the list her server reads');
    // One batch to MDBList with what Trakt has, or her server had, and MDBList lacks (not the film it has, on its second page); nothing ticked on her
    // server, which reads MDBList.
    const sent = fake.watched.slice(posted); assert.equal(sent.length, 1, JSON.stringify(sent));
    assert.ok(sent[0].movies.some(movie => movie.ids.tmdb === 88002)); assert.ok(!sent[0].movies.some(movie => movie.ids.tmdb === 88003));
    assert.deepEqual(sent[0].shows.find(show => show.ids.tmdb === 88001).seasons.map(season => [season.number, season.episodes.map(episode => episode.number).sort()]).sort(), [[0, [1]], [1, [1, 2, 3]], [2, [1, 2]]]);
    assert.equal(fake.ticks.length, ticks);
    // What only her MDBList has, from before she turned Trakt sync on, stays off Trakt: she said no to what came before.
    await pause(300); assert.ok(!JSON.stringify(trakt.calls).includes('88006'));
    assert.equal(sql("SELECT count(*) AS n FROM sent WHERE person = 'ada' AND place = 'mdblist' AND play LIKE 'i:show/88001:%'")[0].n, 6);
    // MDBList sync off again (back on her server) with Trakt sync on: brought level again, her server against Trakt.
    assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.equal(levelRow().why, 'mdblist-off');
    await levelled(); assert.equal(levelRow().work, null); assert.equal(fake.watched.length, posted + 1, 'nothing more to MDBList');
    lists.recent = was; lists.second = null;
  } finally {levelling = false;}
});
test('the offer is what her home has that Trakt lacks: her server’s, or with MDBList sync on her MDBList’s too; it goes to Trakt only after Add them, never twice, Not now sends nothing, and with Trakt sync off nothing is offered or read', async () => {
  levelling = true;
  const was = {recent: lists.recent, movies: trakt.watchedMovies, shows: trakt.watched}, me = async () => (await adaSite('GET', '/api/state')).body.hub.people[0].matching;
  const titles = async () => (await counted()).plays.map(play => play.title), sent = () => trakt.calls.filter(call => call.path === '/sync/history').flatMap(call => [...(call.body.movies ?? []), ...(call.body.shows ?? [])]).map(item => item.ids.tmdb);
  const turn = async (on, earlier = false) => {assert.equal((await adaSite('POST', '/api/people/ada/matching', {on, earlier})).status, 200); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");};
  const lists_ = async on => {if (on) assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); else assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); await idle();};
  try {
    // Two films she finished here long before Trakt sync was turned on: Trakt has one of them. Her MDBList has a film from long
    // ago, one with no date and an episode, none of them on Trakt or her server.
    const film = (n, name) => ({title: name, ids: {imdb: `tt88400${n}0`, tmdb: 88400 + n}});
    sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', 'tt8840010')}', 'Home Film', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 50 * 86400, '', '{"movie":{"ids":{"tmdb":88401,"imdb":"tt8840010"}}}' FROM hubs;
      INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', 'tt8840020')}', 'Both Film', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 45 * 86400, '', '{"movie":{"ids":{"tmdb":88402,"imdb":"tt8840020"}}}' FROM hubs`);
    trakt.watchedMovies = [{plays: 1, last_watched_at: ago(45), movie: film(2, 'Both Film')}]; trakt.watched = [];
    lists.recent = {movies: [{last_watched_at: ago(450), movie: film(6, 'Only There')}, {movie: film(7, 'Undated There')}], shows: [], episodes: [{last_watched_at: ago(420), episode: {season: 1, number: 1, show: film(8, 'There Show')}}, {episode: {season: 1, number: 2, show: film(8, 'There Show')}}]};
    sql("DELETE FROM trakt_outbox WHERE person = 'ada'; DELETE FROM level"); trakt.calls = [];
    // Her server as home (MDBList sync off): Trakt sync off and on again without what she watched before. What she watched here
    // that Trakt lacks is offered; what Trakt has is not; her MDBList is not looked at. None of it is sent.
    await turn(false); await pause(1100); await turn(true);
    const home = await titles(); assert.ok(home.includes('Home Film'), JSON.stringify(home)); assert.ok(!home.some(name => ['Both Film', 'Only There', 'Undated There', 'There Show'].includes(name)), JSON.stringify(home));
    await pause(300); assert.ok(!sent().includes(88401), 'never without Add them');
    // Not now: kept, nothing sent, and bringing her history in again sends none of it either.
    assert.equal((await adaSite('POST', '/api/people/ada/matching/later', {})).status, 200); assert.equal((await me()).passed, true);
    sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await counted(); await pause(300); assert.ok(!sent().includes(88401)); assert.equal((await me()).passed, true);
    // Strictly off: with Trakt sync off and MDBList sync turned on, her places are brought level without Trakt: nothing of Trakt's
    // is read, nothing goes there, and nothing is offered.
    await turn(false); trakt.reads = []; trakt.calls = []; await lists_(true); assert.equal(levelRow().why, 'mdblist');
    assert.deepEqual(await counted(), {earlier: 0, plays: []}); await pause(300);
    assert.deepEqual(trakt.reads.filter(read => read.where.startsWith('/sync/')), []); assert.deepEqual(trakt.calls, []);
    // MDBList as home, then Trakt sync on: everything her MDBList has that Trakt lacks is offered (what she watched here is on her
    // MDBList now), dated or not. Still none of it is sent.
    await pause(1100); await turn(true); const both = await counted(), names = both.plays.map(play => play.title);
    assert.deepEqual(['Home Film', 'Only There', 'Undated There', 'There Show'].filter(name => !names.includes(name)), [], JSON.stringify(names)); assert.ok(!names.includes('Both Film'));
    await pause(300); assert.deepEqual(sent(), [], 'never without Add them');
    // The other way round, as most people will meet it: MDBList sync off (her server is home again: offered as before), then on
    // again with Trakt sync on. Its history is offered once more.
    await lists_(false); assert.equal(levelRow().why, 'mdblist-off'); assert.ok(!(await titles()).includes('Only There'));
    await lists_(true); assert.equal(levelRow().why, 'mdblist'); const again = await counted();
    assert.deepEqual(['Home Film', 'Only There', 'Undated There', 'There Show'].filter(name => !again.plays.some(play => play.title === name)), [], JSON.stringify(again)); assert.equal(again.earlier, both.earlier);
    await pause(300); assert.deepEqual(sent(), []);
    // Each offered with its key, so her page can untick one.
    const only = again.plays.find(play => play.title === 'Only There'); assert.equal(only.key, 'movie/88406');
    // Add them with Only There unticked: her history is brought in again with the rest, and each goes to Trakt once (the film with
    // no date a little over two weeks back; the episode with none as released, which Trakt dates by its airing). Not the film
    // Trakt has, and not the one she unticked, which is left out for good. Nothing is offered any more.
    assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: true, earlier: true, leave: [only.key]})).status, 200); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
    assert.deepEqual(await counted(), {earlier: 0, plays: []}); await heard(1);
    assert.deepEqual([88401, 88407, 88408].filter(tmdb => !sent().includes(tmdb)), [], JSON.stringify(trakt.calls)); assert.ok(!sent().includes(88402), 'not what Trakt has');
    const undated = trakt.calls.flatMap(call => call.body.movies ?? []).find(movie => movie.ids.tmdb === 88407); assert.ok(Date.parse(undated.watched_at) < Date.now() - 14 * 86400e3, undated.watched_at);
    const episodes = trakt.calls.flatMap(call => call.body.shows ?? []).filter(show => show.ids.tmdb === 88408).flatMap(show => show.seasons.flatMap(season => season.episodes));
    assert.equal(episodes.find(episode => episode.number === 2).watched_at, 'released'); assert.ok(Date.parse(episodes.find(episode => episode.number === 1).watched_at) < Date.now() - 400 * 86400e3);
    assert.ok(!sent().includes(88406), 'unticked: not sent');
    // Never offered again: sync off and on again without what she watched before, and it is not in the offer.
    await turn(false); await pause(1100); await turn(true); assert.ok(!(await counted()).plays.some(play => play.title === 'Only There')); await pause(300); assert.ok(!sent().includes(88406));
    // Nothing twice: brought in again, nothing more goes.
    trakt.calls = []; sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await counted(); await pause(300); assert.deepEqual(sent(), []);
  } finally {
    // As it was: MDBList sync off, Trakt sync on without what she watched before.
    lists.recent = was.recent; trakt.watchedMovies = was.movies; trakt.watched = was.shows;
    if (sql("SELECT json_extract(data, '$.lists') AS on_ FROM people WHERE id = 'ada'")[0].on_) await lists_(false);
    await turn(false); await pause(1100); await turn(true); sql("DELETE FROM level; DELETE FROM trakt_outbox WHERE person = 'ada'"); levelling = false;
  }
});
test('after a move to another server her watching is put back on the new one: what she finished here, and what Trakt has', async () => {
  levelling = true;
  try {
    // The new server holds nothing of hers (as a setup made again elsewhere holds nothing), and the old one's ticks were let go.
    const MEMENTO = pack('movie', 'tt0209144'), from = fake.ticks.length;
    HELD[MEMENTO].UserData = {}; HELD[LEVEL.film.id].UserData = {}; for (const e of [1, 2, 3]) HELD[episodeOf(LEVEL.show, 1, e)].UserData = {};
    sql("UPDATE OR REPLACE sent SET play = 'x:' || play, item = NULL WHERE person = 'ada' AND place = 'here' AND play NOT LIKE 'u:%' AND play NOT LIKE 'x:%'; DELETE FROM trakt_outbox WHERE person = 'ada'");
    sql(`INSERT INTO level (hub, person, why, work, at, started) SELECT id, 'ada', 'move', '{"moved":true}', 0, 0 FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET why = 'move', work = '{"moved":true}', next = 0`);
    const done = await levelled(10); assert.equal(done.work, null, JSON.stringify(done));
    const back = fake.ticks.slice(from).map(tick => HELD[tick.id].Name);
    assert.ok(back.includes('Memento'), JSON.stringify(back)); assert.ok(back.includes('Level Film')); assert.ok([1, 2, 3].every(e => HELD[episodeOf(LEVEL.show, 1, e)].UserData.Played));
  } finally {levelling = false; trakt.watched = []; trakt.watchedMovies = [];}
});
test('a play another pass sends between bringing her places level working it out and sending it is not sent again, to Trakt or to MDBList, whichever pass sent it', async () => {
  levelling = true;
  try {
    // Her MDBList sync on, with her Trakt sync on: her places are brought level with both.
    assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); await idle();
    sql("DELETE FROM trakt_outbox WHERE person = 'ada'; UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
    // Worked out on an earlier run: four films she watched here that neither Trakt nor her MDBList had then.
    const at = Math.floor(Date.now() / 1000) - 30 * DAY, film = n => `movie/8810${n}`, titles = {}, seen = {};
    for (const n of [1, 2, 3, 4, 5]) {titles[film(n)] = {tmdb: 88100 + n, name: `Plan Film ${n}`}; seen[film(n)] = [at + n, 9];}
    const work = {step: 'write', began: Math.floor(Date.now() / 1000) - 600, titles, alias: {}, seen, todo: {trakt: [1, 2, 3, 4, 5].map(film), lists: [1, 2, 3, 4, 5].map(film), here: []}};
    sql(`INSERT INTO level (hub, person, why, work, total, done, at, next, started) SELECT id, 'ada', 'mdblist', '${JSON.stringify(work)}', 10, 0, 0, 0, 0 FROM hubs WHERE true
      ON CONFLICT (hub, person) DO UPDATE SET work = excluded.work, total = 10, done = 0, next = 0`);
    // The fifth the daily look at Trakt and MDBList saw in both places (s:), and she deleted it from one since: it goes to neither.
    sql(`INSERT INTO sent (hub, person, place, play, at) SELECT h.id, 'ada', k.place, 's:movie/88105', unixepoch() FROM hubs h, (SELECT 'trakt' AS place UNION ALL SELECT 'mdblist') k`);
    // Then, before its next run, the other passes sent some of them, each under the keys it notes: the daily send of what never
    // got there the first to Trakt and the third to MDBList (w:), the look at Trakt the first to MDBList (i:), and the daily look at
    // Trakt and MDBList the second to both (by the play and its time).
    sql(`INSERT INTO sent (hub, person, place, play, at) SELECT h.id, 'ada', k.place, k.play, unixepoch() FROM hubs h, (SELECT 'trakt' AS place, 'w:movie/88101' AS play UNION ALL SELECT 'mdblist', 'i:movie/88101'
      UNION ALL SELECT 'trakt', 'movie/88102@${at + 2}' UNION ALL SELECT 'mdblist', 'movie/88102@${at + 2}' UNION ALL SELECT 'mdblist', 'w:movie/88103') k`);
    trakt.calls = []; const posted = fake.watched.length;
    const done = await levelled(); assert.equal(done.work, null, JSON.stringify(done)); assert.equal(done.done, done.total);
    // Only what is still missing goes: the third and fourth to Trakt, the fourth to MDBList.
    await heard(1);
    assert.deepEqual(trakt.calls.filter(call => call.path === '/sync/history').flatMap(call => call.body.movies ?? []).map(movie => movie.ids.tmdb).sort(), [88103, 88104]);
    assert.deepEqual(fake.watched.slice(posted).flatMap(body => body.movies ?? []).map(movie => movie.ids.tmdb), [88104]);
  } finally {levelling = false; sql("DELETE FROM sent WHERE person = 'ada' AND play LIKE '%movie/881%'; DELETE FROM trakt_outbox WHERE person = 'ada'; DELETE FROM level");}
});
test('a play another pass sent to MDBList or Trakt, which she then deleted there, is not put back by the daily look at the two; one she watched again since goes as ever', async () => {
  // MDBList sync on (the test before) and Trakt sync on, with what she watched before it agreed to, so no date holds a play back.
  sql("UPDATE sync SET earlier = 1, checked = 9000000000 WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'");
  const now = Math.floor(Date.now() / 1000), at = now - 5 * DAY, again = now - 2 * 3600, film = (tmdb, name, when = at) => ({kind: 'movie', tmdb, name, at: when});
  // Two more she deleted: one told to Trakt as it played (no pass sent it: only its play says so), an episode the same, and one a
  // daily look saw in both places before (s:). And that last one watched again since.
  sql(`INSERT INTO plays (hub, person, item, title, updated, scrobbled, scrobbled_at, ids) SELECT id, 'ada', 'live-88205', 'Live Film', ${at}, 'watched', ${at + 40}, '{"movie":{"ids":{"tmdb":88205}}}' FROM hubs;
    INSERT INTO plays (hub, person, item, title, updated, scrobbled, scrobbled_at, ids) SELECT id, 'ada', 'live-88206', 'Live Show', ${at}, 'watched', ${at + 40}, '{"show":{"ids":{"tmdb":88206}},"episode":{"season":1,"number":2}}' FROM hubs;
    INSERT INTO sent (hub, person, place, play, at) SELECT h.id, 'ada', k.place, 's:movie/88207', ${at} FROM hubs h, (SELECT 'trakt' AS place UNION ALL SELECT 'mdblist') k`);
  // Sent a day after she watched them: one to her MDBList by the daily send of what it missed (w:), one to her MDBList by the look
  // at Trakt (i:), one to Trakt by the daily send of what never got there (w:). She deleted each there since.
  sql(`INSERT INTO sent (hub, person, place, play, at) SELECT h.id, 'ada', k.place, k.play, ${at + DAY} FROM hubs h, (SELECT 'mdblist' AS place, 'w:movie/88201' AS play UNION ALL SELECT 'mdblist', 'i:movie/88202' UNION ALL SELECT 'trakt', 'w:movie/88203') k`);
  // So the day's look finds each missing where she deleted it. Beside them: the first film watched again on Trakt since it was
  // sent, and a film no pass ever sent, both missing on MDBList.
  const found = JSON.stringify({since: 0, trakt: 4, mdblist: 1, toMdblist: [film(88201, 'Sent Film'), film(88202, 'Matched Film'), film(88201, 'Sent Film', again), film(88204, 'New Film'), film(88207, 'Seen Film'), film(88207, 'Seen Film', again)], toTrakt: [film(88203, 'Carried Film'), film(88205, 'Live Film'), {kind: 'show', tmdb: 88206, name: 'Live Show', season: 1, episode: 2, at}, film(88207, 'Seen Film')]});
  sql(`INSERT INTO drift (hub, person, day, result, at) SELECT id, 'ada', '2026-06-20', '${found}', unixepoch() FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET day = excluded.day, result = excluded.result, work = NULL, fixed = NULL`);
  trakt.calls = []; const posted = fake.watched.length;
  try {
    await cron(Date.UTC(2026, 5, 20, 4, 5)); await pause(500);
    // Only the play watched again and the film never sent go to MDBList; nothing goes back to Trakt.
    assert.deepEqual(fake.watched.slice(posted).flatMap(body => body.movies ?? []).map(movie => [movie.ids.tmdb, movie.watched_at]).sort(), [[88201, new Date(again * 1000).toISOString()], [88204, new Date(at * 1000).toISOString()], [88207, new Date(again * 1000).toISOString()]]);
    assert.deepEqual(trakt.calls, [], 'nothing goes back to Trakt, told live or seen there before');
    assert.deepEqual(sql("SELECT json_array_length(result, '$.toTrakt') + json_array_length(result, '$.toMdblist') AS n FROM drift WHERE person = 'ada'"), [{n: 0}], 'taken off the list');
    // What it sent is noted by the play (for her page) and by the film alone, under the keys the other passes read.
    assert.deepEqual(sql("SELECT place, play, title FROM sent WHERE person = 'ada' AND play LIKE '%movie/88204%' ORDER BY play"),
      [{place: 'mdblist', play: 'i:movie/88204', title: null}, {place: 'mdblist', play: `movie/88204@${at}`, title: 'New Film'}, {place: 'mdblist', play: 'w:movie/88204', title: null}]);
  } finally {sql("UPDATE sync SET earlier = 0 WHERE person = 'ada'; DELETE FROM sent WHERE person = 'ada' AND play LIKE '%movie/882%'; DELETE FROM plays WHERE person = 'ada' AND item LIKE 'live-882%'; DELETE FROM drift WHERE person = 'ada'");}
});
test('the daily look compares Trakt and MDBList only as far back as it read Trakt, and what it copies is checked as far', async () => {
  sql("UPDATE sync SET earlier = 1, checked = 9000000000 WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'; DELETE FROM drift WHERE person = 'ada'");
  const was = {history: trakt.history, plays: lists.plays, recent: lists.recent}, BUSY = {title: 'Busy Film', ids: {imdb: 'tt8830100', tmdb: 88301}}, DEEP = {title: 'Deep Film', ids: {imdb: 'tt8830200', tmdb: 88302}}, NEAR = {title: 'Near Film', ids: {imdb: 'tt8830300', tmdb: 88303}};
  // A thousand plays on Trakt in her last eight days (all the look reads of it), and the deep film before them, on its eleventh
  // page. MDBList has every one, and a film from yesterday Trakt lacks.
  const times = Array.from({length: 1000}, (_, n) => ago(1 + n / 144)), deep = ago(10), near = ago(1.2);
  trakt.history = [...times.map(watched_at => ({watched_at, type: 'movie', movie: BUSY})), {watched_at: deep, type: 'movie', movie: DEEP}];
  // (MDBList's list of what was watched lately is nine pages, the film Trakt lacks on the last: a call a page, over as many runs as it takes.)
  lists.recent = {movies: [{last_watched_at: times[0], movie: BUSY}, {last_watched_at: deep, movie: DEEP}], shows: [], episodes: []}; lists.more = [...Array.from({length: 7}, () => ({movies: [], shows: [], episodes: []})), {movies: [{last_watched_at: near, movie: NEAR}], shows: [], episodes: []}];
  lists.plays = {'movie/88301': times.map(watched_at => ({watched_at})), 'movie/88302': [{watched_at: deep}], 'movie/88303': [{watched_at: near}]};
  const listed = () => {const row = sql("SELECT day, work IS NULL AS done, result FROM drift WHERE person = 'ada'")[0]; return row?.done && row.result ? JSON.parse(row.result) : null;};
  try {
    trakt.reads = []; trakt.calls = []; const day = Date.UTC(2026, 5, 20, 12, 5);
    const asked = () => trakt.reads.filter(read => read.where === '/sync/history').length + lists.reads.filter(where => where === '/mdblist/sync/watched').length; lists.reads = [];
    for (let run = 0; run < 16 && !listed(); run++) {const had = asked(); await cron(day + run * 300e3); assert.ok(asked() - had <= 6, `${asked() - had} calls in a run`);}
    assert.equal(lists.reads.filter(where => where === '/mdblist/sync/watched').length, 9);
    assert.equal(trakt.reads.filter(read => read.where === '/sync/history').length, 10, 'ten pages of her history');
    assert.deepEqual(listed().toTrakt.map(miss => miss.name), ['Near Film'], 'not the film on the page that was not read'); assert.deepEqual(listed().toMdblist, []);
    // Say an older look had listed the deep film too: Trakt is asked again as far back, and it is still not sent.
    const found = {...listed(), toTrakt: [...listed().toTrakt, {kind: 'movie', tmdb: 88302, name: 'Deep Film', at: Math.floor(Date.parse(deep) / 1000)}]};
    sql(`UPDATE drift SET result = '${JSON.stringify(found)}', fixed = NULL WHERE person = 'ada'`); await cron(day + 17 * 300e3); await heard(1);
    assert.deepEqual(trakt.calls.map(call => [call.path, call.body.movies?.map(movie => movie.ids.tmdb)]), [['/sync/history', [88303]]]); assert.deepEqual(listed().toTrakt, [], 'the next day’s look finds it again if Trakt lacks it');
  } finally {
    trakt.history = was.history; lists.plays = was.plays; lists.recent = was.recent; lists.more = []; trakt.added = trakt.added.filter(play => play.movie?.ids.tmdb !== 88303);
    sql("UPDATE sync SET earlier = 0 WHERE person = 'ada'; DELETE FROM sent WHERE person = 'ada' AND play LIKE '%movie/883%'; DELETE FROM drift WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'");
  }
});
test('the daily look at Trakt and MDBList and the daily send of what MDBList missed wait while her places are brought level, which notes when it began so that send never starts again from the beginning', async () => {
  levelling = true;
  const lookOn = () => sql("SELECT day, lists_day, lists_at FROM drift WHERE person = 'ada'")[0];
  try {
    sql("DELETE FROM drift WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'; UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
    // Brought level with her MDBList sync on (the tests before): its first run notes the moment for the daily send to MDBList.
    const began = Math.floor(Date.now() / 1000);
    sql("INSERT INTO level (hub, person, why, work, at, started) SELECT id, 'ada', 'mdblist', '{}', 0, 0 FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET work = '{}', next = 0");
    for (let n = 0; n < 6 && !lookOn()?.lists_at; n++) await cron();
    assert.ok(lookOn().lists_at >= began, JSON.stringify(lookOn())); assert.equal(lookOn().lists_day, null);
    // While it is under way (held here between runs), neither daily step looks at her: nothing of hers is read, and her day is not counted.
    sql("UPDATE level SET next = 9000000000, work = coalesce(work, '{}') WHERE person = 'ada'"); trakt.reads = []; lists.reads = [];
    const day = Date.UTC(2026, 5, 21, 4, 5);
    for (let run = 0; run < 3; run++) await cron(day + run * 60e3);
    assert.deepEqual(lookOn(), {day: '', lists_day: null, lists_at: lookOn().lists_at});
    assert.deepEqual(trakt.reads.filter(read => read.where === '/sync/history'), []); assert.deepEqual(lists.reads, []);
    // Once it has kept failing for over a day it holds them no longer: both look at her that day, the daily send from when it began.
    sql("UPDATE level SET failing = unixepoch() - 2 * 86400 WHERE person = 'ada'");
    for (let run = 3; run < 15 && lookOn().lists_day == null; run++) await cron(day + run * 60e3);
    assert.equal(lookOn().day, '2026-06-21'); assert.equal(lookOn().lists_day, '2026-06-21'); assert.ok(lookOn().lists_at >= began);
  } finally {
    levelling = false; sql("DELETE FROM level; DELETE FROM drift WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'");
    // MDBList sync off again, as the tests before these left it.
    assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); await idle(); sql('DELETE FROM level');
  }
});
test('with progress in MDBList and sync on, what the daily look finds goes across by itself, through the outbox, once', async () => {
  trakt.refuse = 0;
  // Her progress in MDBList again (the key she saved, at once), and a day's look that found a play MDBList has and Trakt lacks.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); await idle(); // (what saving the key sets going is over)
  // Pulp Fiction just now; Forrest Gump a day ago, before she connected Trakt. She agreed to send earlier plays, then took it back.
  // (Now to the second: the test before turned her sync on again moments ago, and a play from before that is held back.)
  sql("UPDATE sync SET earlier = 0 WHERE person = 'ada'");
  const day = Date.UTC(2026, 6, 1, 5), at = Math.floor(Date.now() / 1000), found = JSON.stringify({since: 0, trakt: 1, mdblist: 2, toMdblist: [], toTrakt: [{kind: 'movie', tmdb: 680, imdb: 'tt0110912', name: 'Pulp Fiction', at}, {kind: 'movie', tmdb: 13, imdb: 'tt0109830', name: 'Forrest Gump', at: at - 86400}]});
  const looked = () => sql(`INSERT INTO drift (hub, person, day, result, at) SELECT id, 'ada', '2026-07-01', '${found}', unixepoch() FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET day = excluded.day, result = excluded.result, work = NULL, fixed = NULL`);
  // Her sync turn is not due, so the run goes to the daily look.
  looked(); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'"); trakt.history = []; trakt.calls = [];
  await cron(day); await heard(1);
  assert.deepEqual(trakt.calls.map(call => [call.path, call.body.movies?.map(movie => movie.ids.tmdb)]), [['/sync/history', [680]]], 'not the one from before connecting');
  // Hers is never shown: it went across by itself, and the one held back is off the list too (so it is not tried every run).
  assert.deepEqual(sql("SELECT json_array_length(result, '$.toTrakt') AS n FROM drift WHERE person = 'ada'"), [{n: 0}]);
  // She deletes it on Trakt; the next look finds it missing again. It stays deleted.
  looked(); trakt.calls = []; await cron(day + 300e3); await pause(500); assert.deepEqual(trakt.calls, []);
  // A film finished in another Trakt app, with her progress in MDBList: added to her MDBList (her server reads it there), once.
  // One she left out on her page, from the daily look (kept by title and time), stays out.
  // (A film new to her everywhere: what was watched here before, Alien among it, went to her MDBList as MDBList sync came on.)
  const ALIEN = {title: 'Aliens', ids: {imdb: 'tt0090605', tmdb: 679}}, posted = fake.watched.length, out = ago(0.0002);
  assert.equal((await adaSite('POST', '/api/people/ada/drift', {skip: `movie/578@${Date.parse(out) / 1000}`})).status, 200);
  trakt.history = [{watched_at: ago(0.0001), type: 'movie', movie: ALIEN}, {watched_at: out, type: 'movie', movie: {title: 'Jaws', ids: {imdb: 'tt0073195', tmdb: 578}}}]; trakt.activity = {...trakt.activity, movies: {...trakt.activity.movies, watched_at: ago(0.0001)}};
  sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"); movedOnce(); await cron(); assert.ok(movedOnce(), 'in the list her server reads: her Home moved');
  assert.deepEqual(fake.watched.slice(posted).map(body => body.movies?.map(movie => movie.ids.tmdb)), [[679]]);
  trakt.activity = {...trakt.activity, movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}}; sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"); await cron();
  assert.equal(fake.watched.length, posted + 1, 'sent once');
  // Sync off, and Trakt disconnected, for what follows.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.deepEqual(sql("SELECT * FROM sync WHERE person = 'ada'"), []);
  sql("DELETE FROM drift WHERE person = 'ada'"); trakt.history = []; trakt.playback = null; lists.playback = null;
});
test('sync turned off is off both ways at once: what was waiting to be sent is dropped, a play here says nothing, Trakt is not read, her page’s passes are refused; what she watched meanwhile goes only if she ticks it', async () => {
  const GODFATHER = pack('movie', 'tt0068646'), film = {tmdb: 238, imdb: 'tt0068646'}, state = () => sql(`SELECT scrobbled FROM plays WHERE item = '${GODFATHER}'`)[0]?.scrobbled ?? null, MOON = pack('movie', 'tt1182345');
  HELD[GODFATHER] = {Id: GODFATHER, Type: 'Movie', Name: 'The Godfather', ProviderIds: {Tmdb: '238', Imdb: 'tt0068646'}, RunTimeTicks: 6000e7, UserData: {}};
  HELD[MOON] = {Id: MOON, Type: 'Movie', Name: 'Moon', ProviderIds: {Tmdb: '17431', Imdb: 'tt1182345'}, RunTimeTicks: 6000e7, UserData: {}};
  const played = async item => {
    await say('/Sessions/Playing', {ItemId: item, PositionTicks: 0}, 700); await pause(300);
    await say('/Sessions/Playing/Progress', {ItemId: item, PositionTicks: 300e7, IsPaused: false}, 400); await pause(300);
    await say('/Sessions/Playing/Stopped', {ItemId: item, PositionTicks: 5400e7}); await pause(300);
  };
  // She signs in to Trakt herself: asked, once. "Not now" is an answer: sync stays off, and her page does not ask again.
  const got = issue(), link = () => adaSite('POST', '/api/people/ada/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'adatrakt', redirect: `${BASE}/api/trakt/callback`});
  assert.equal((await link()).status, 200); assert.deepEqual([(await matchingOf()).ask, (await matchingOf()).on], [true, false]);
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.deepEqual([(await matchingOf()).ask, (await matchingOf()).on], [false, false]);
  // On. Trakt turns writes away for now, so what she watches waits in the outbox: a film finished.
  trakt.history = []; trakt.playback = []; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'playback'");
  await syncOn(); trakt.calls = []; trakt.refused = []; trakt.refuse = 1000;
  await played(GODFATHER);
  await idle(); // the tries soon after, in the background, are over
  assert.deepEqual(waiting().map(call => call.kind), ['stop'], JSON.stringify(waiting())); assert.ok(trakt.refused.length > 0); assert.equal(state(), 'watched'); assert.ok((await matchingOf()).waiting > 0);
  // A watchlist add of hers waits too (an app's heart, while sync was on).
  sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', 'heart:movie:tt0068646', 'heart', '/sync/watchlist', '{"movies":[{"ids":{"tmdb":238}}]}', unixepoch(), 1, unixepoch() + 9000, 0 FROM hubs`);
  // She turns sync off. Everything that waited for Trakt is dropped at once, not left, the watchlist add too. The film counts
  // as never sent, which it was not.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
  assert.deepEqual(waiting().map(call => call.kind), []); assert.equal(state(), null); assert.equal((await matchingOf()).on, false);
  // Trakt takes calls again, and has something new of hers from another app: the cron sends nothing and brings nothing back,
  // and does not even ask Trakt what changed.
  trakt.refuse = 0; trakt.calls = []; trakt.refused = []; trakt.reads = [];
  trakt.history = [{watched_at: ago(0.01), type: 'movie', movie: {title: 'Moon', ids: {imdb: 'tt1182345', tmdb: 17431}}}]; trakt.activity = {...trakt.activity, movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}};
  const ticks = fake.ticks.length, posted = fake.watched.length;
  await cron(); await cron(); await pause(500);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.refused, []); assert.deepEqual(trakt.reads, []); assert.equal(fake.ticks.length, ticks); assert.equal(fake.watched.length, posted); assert.ok(!HELD[MOON].UserData.Played);
  // She watches the film again, pauses, finishes, ticks it: nothing goes, nothing is kept to go, and nothing is noted as told.
  await played(GODFATHER); await say(`/Users/${jf}/PlayedItems/${GODFATHER}`, {}); await pause(800);
  sql(`UPDATE plays SET updated = updated - 3600 WHERE item = '${GODFATHER}'`); await cron(); await pause(500);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.refused, []); assert.deepEqual(waiting().map(call => call.kind), []); assert.equal(state(), null);
  sql(`UPDATE plays SET updated = unixepoch() - 60 WHERE item = '${GODFATHER}'`);
  // Her page's own passes do nothing either, and her manager cannot turn it on for her.
  assert.equal((await adaSite('POST', '/api/people/ada/matching/pass', {})).status, 409); assert.equal((await adaSite('POST', '/api/people/ada/compare/here-trakt', {})).status, 409);
  assert.equal((await owner('POST', '/api/people/ada/matching', {on: true, earlier: true})).status, 403); assert.equal((await matchingOf()).on, false);
  await pause(300); assert.deepEqual(trakt.calls, []); assert.deepEqual(trakt.reads, []);
  // Turned on again: what she watched while it was off is among her earlier plays, listed for her once her history is brought in,
  // and stays off Trakt until she ticks them. (Her server holds the film as watched: her app's tick went there.)
  assert.deepEqual(await offerOf(), {earlier: 0, plays: []}, 'nothing offered while it is off');
  trakt.history = []; await syncOn(); const asked = await counted(); assert.ok(asked.plays.some(play => play.title === 'The Godfather'), JSON.stringify(asked.plays));
  const first = (await adaSite('POST', '/api/people/ada/matching/pass', {})).body; assert.equal(first.trakt, 0, JSON.stringify(first));
  await pause(500); assert.deepEqual(trakt.calls, [], 'not without her tick');
  await syncOn(true); const second = (await adaSite('POST', '/api/people/ada/matching/pass', {})).body; assert.ok(second.trakt >= 1, JSON.stringify(second)); await heard(1);
  assert.ok(trakt.calls.some(call => call.path === '/sync/history' && call.body.movies?.some(movie => movie.ids.tmdb === film.tmdb)), JSON.stringify(trakt.calls));
  // And from here on what she plays goes as it plays, again.
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE item = '${GODFATHER}'`); trakt.calls = [];
  await say('/Sessions/Playing', {ItemId: GODFATHER, PositionTicks: 0}, 300); await pause(300); await say('/Sessions/Playing/Progress', {ItemId: GODFATHER, PositionTicks: 280e7, IsPaused: false}, 20);
  assert.deepEqual((await heard(1)).map(call => call.path), ['/scrobble/start']);
  // As she was, for what follows: sync off, Trakt disconnected, and these two films taken away again.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.deepEqual(waiting(), []);
  sql(`DELETE FROM plays WHERE item = '${GODFATHER}'; DELETE FROM sittings WHERE item = '${GODFATHER}'; DELETE FROM sent WHERE person = 'ada' AND (play LIKE '%movie/238%' OR item = '${GODFATHER}'); DELETE FROM drift WHERE person = 'ada'`);
  trakt.history = []; trakt.playback = null; trakt.calls = []; trakt.reads = [];
});
test('a save brings a few setups in step at once, and nobody waits on rows that did not change', async () => {
  const state = (await owner('GET', '/api/state')).body.hub, before = state.defaults.unreleased;
  // A change at the hub touches the hub's own setup and everyone's: read and written two at a time, never all at once, never one by one.
  fake.slow = 150; fake.most = 0;
  assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, unreleased: !before}})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); fake.slow = 0;
  assert.equal(fake.most, 2, 'two setups at a time');
  for (const [, home] of fake.homes) assert.equal(home.config.hideUnreleasedDigital, !before);
  // Nothing changed: no setup is read or written again.
  fake.most = 0; assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(fake.most, 0);

  const look = async path => {fake.catalogs = []; const rows = (await owner('GET', path)).body.rows; return {rows, asked: fake.catalogs.splice(0)};};
  const first = await look('/api/previews');
  assert.ok(first.asked.length >= 4 && first.rows['trending-movies']?.length === 2, 'the rows are asked for once');
  assert.deepEqual((await look('/api/previews')).asked, [], 'then kept');
  // The same row for two people, and for the hub: each from their own setup, never one shared answer.
  const ada = await look('/api/previews?person=ada'), ben = await look('/api/previews?person=ben');
  const [hubAt, adaAt, benAt] = [first, ada, ben].map(found => found.rows['trending-movies'][0].split('/')[3]);
  assert.equal(new Set([hubAt, adaAt, benAt]).size, 3);
  assert.equal(adaAt, playerOf('Ada')[0]); assert.equal(benAt, playerOf('Ben')[0]);
  assert.deepEqual((await look('/api/previews?person=ada')).asked, []);

  // Rows only put in another order: nothing asked again. One row turned on: only that row.
  const now = (await owner('GET', '/api/state')).body.hub, rows = now.rows;
  const put = async next => {const hub_ = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...hub_, rows: next})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});};
  await put([...rows].reverse()); assert.deepEqual((await look('/api/previews')).asked, []);
  const off = rows.find(item => item.id === 'popular-movies'); assert.equal(off?.on, false);
  await put(rows.map(item => item.id === 'popular-movies' ? {...item, on: true} : item));
  const turned = await look('/api/previews'); assert.equal(turned.asked.length, 1); assert.ok(turned.rows['popular-movies']);
  // Ada follows the hub's Home: on her own setup, only that row is asked for too.
  const hers = await look('/api/previews?person=ada'); assert.equal(hers.asked.length, 1); assert.ok(hers.rows['popular-movies']);
  // Blurring episode pictures changes no row's posters: nothing asked again. A setting that changes every row (the posters) asks for
  // every row again.
  const blur = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...blur, defaults: {...blur.defaults, spoilers: !blur.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual((await look('/api/previews')).asked, []);
  const plain = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...plain, defaults: {...plain.defaults, posters: 'plain'}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await look('/api/previews')).asked.length, turned.asked.length + first.asked.length);
  const back = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...back, rows, defaults: {...back.defaults, posters: plain.defaults.posters, unreleased: before, spoilers: blur.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});

  // Someone removed and added again under the same name is new: nothing kept for the one before comes back.
  const person = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/dee', {...person, name: 'Dee', groupId: 'mein'})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  const old = (await look('/api/previews?person=dee')).rows['trending-movies'][0], oldAt = playerOf('Dee')[0];
  assert.equal((await owner('DELETE', '/api/people/dee')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'dee'"), []);
  assert.equal((await owner('PUT', '/api/people/dee', {...person, name: 'Dee', groupId: 'mein'})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  const again = await look('/api/previews?person=dee');
  assert.notEqual(playerOf('Dee')[0], oldAt); assert.ok(again.asked.length > 0); assert.notEqual(again.rows['trending-movies'][0], old);
  assert.equal((await owner('DELETE', '/api/people/dee')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
// Under load the Pick back up test lost a pick this way (kept logs of 4 Dec): the push after an account change read the picks, a
// cron run picked and flagged within that second, and the push, done, let go of every flag up to the second it began.
test('a flag made again moves on even within its second, and a save lets go only of the flag as it was before it read the setups: one made meanwhile stays for the next run', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, flagged = () => sql('SELECT at FROM foryou_sync')[0]?.at;
  // A flag there already, a second on from the clock (as one made twice in a second is): a save flags it again, one further on.
  sql(`INSERT INTO foryou_sync (hub, at, tries) VALUES ('${hubId}', unixepoch() + 100, 0) ON CONFLICT (hub) DO UPDATE SET at = excluded.at`); const ahead = flagged();
  const state = (await owner('GET', '/api/state')).body.hub, before = state.defaults.unreleased;
  assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, unreleased: !before}})).status, 200); assert.equal(flagged(), ahead + 1);
  // A page's save, slow at AIOMetadata: the flag made again while it is under way (one on from the flag it read) is still there after.
  sql('UPDATE foryou_sync SET at = unixepoch() - 100'); const read = flagged(); fake.slow = 300;
  const going = owner('POST', '/api/sync', {}); for (let n = 0; n < 100 && !fake.busy; n++) await new Promise(done => setTimeout(done, 20));
  sql('UPDATE foryou_sync SET at = at + 1'); assert.equal((await going).body.state, 'ok'); fake.slow = 0;
  assert.equal(flagged(), read + 1, 'made meanwhile: stays');
  assert.equal((await owner('PUT', '/api/hub', {...(await owner('GET', '/api/state')).body.hub, defaults: {...state.defaults, unreleased: before}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(flagged(), undefined);
});
test('a setup another request is still making is waited for quietly; one that never finished is said once', async () => {
  const person = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/cy', {...person, name: 'Cy', groupId: 'mein'})).status, 200);
  // Another sync claimed Cy's setup a moment ago (the site syncs on opening and after each save, and two can overlap).
  sql("INSERT INTO ops (hub, kind, target, state, created, updated) SELECT id, 'create-aiom', 'cy', 'requested', unixepoch(), unixepoch() FROM hubs");
  const busy = (await owner('POST', '/api/sync', {})).body;
  assert.deepEqual(busy, {state: 'partial', message: '', more: true});
  // Claimed long ago and never finished: that is said, and nothing is made twice.
  sql("UPDATE ops SET created = created - 600 WHERE target = 'cy'"); const made = fake.made;
  assert.match((await owner('POST', '/api/sync', {})).body.message, /needs a look/); assert.equal(fake.made, made);
  sql("DELETE FROM ops WHERE target = 'cy'"); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.ok(playerOf('Cy'));
  assert.equal((await owner('DELETE', '/api/people/cy')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(playerOf('Cy'), undefined);
});
test('under the Kids limit Trending asks TMDB for rated titles, and only the folders made for children come', async () => {
  // Ben is under the Kids limit: his Trending rows are TMDB searches for rated, recent, popular titles, so they come full.
  const trending = catalogsOf('Ben').filter(item => /^tmdb\.(trending|discover\.\w+\.trending)/.test(item.id)).map(item => [item.id, item.type, item.name, item.metadata?.discover?.params?.certification]).sort((a, b) => a[1].localeCompare(b[1]));
  assert.deepEqual(trending, [['tmdb.discover.movie.trending-kids.aiohub', 'movie', 'Trending Movies', 'G|PG'], ['tmdb.discover.series.trending-kids.aiohub', 'series', 'Trending Shows', undefined]]);
  // Ada has no limit: Trakt's public Trending charts, read by AIOMetadata's own Trakt app (nobody's Trakt, no key of the hub's).
  assert.deepEqual(catalogsOf('Ada').filter(item => /trending/.test(item.id)).map(item => [item.id, item.source, item.metadata?.traktEndpoint]).sort(), [['trakt.trending.movies', 'trakt', 'trending/movies'], ['trakt.trending.shows', 'trakt', 'trending/shows']]);
  // Ben gets the rows for children too, on, right after his own rows, without anyone adding them; switching one off is his choice (kept on top
  // of his group's Home here, as it was until 2026-12-03; on a Home of his own, below).
  assert.deepEqual(collectionsOf('Ben').filter(item => /sg-(kids-channels|animation-studios)$/.test(item.id)).map(item => [item.title, item.folders.length]), [['Kids’ Channels', 9], ['Animation Studios', 8]]);
  // Each folder has its own tile: Kometa's art at a pinned commit, ours for CBBC; the art carries the name, so the title is hidden.
  const tiles = collectionsOf('Ben').filter(item => /sg-(kids-channels|animation-studios)$/.test(item.id)).flatMap(item => item.folders);
  assert.ok(tiles.every(folder => /^https:\/\/raw\.githubusercontent\.com\/(Kometa-Team\/Default-Images\/[0-9a-f]{40}|miraclx\/aiohub\/main\/public\/covers)\/.+\.jpg$/.test(folder.coverImageUrl) && folder.hideTitle));
  assert.equal(tiles.find(folder => folder.title === 'CBBC').coverImageUrl, 'https://raw.githubusercontent.com/miraclx/aiohub/main/public/covers/cbbc.jpg');
  assert.match(tiles.find(folder => folder.title === 'Nick Jr.').coverImageUrl, /\/network\/color\/Nick%20Jr\.jpg$/);
  // (Nothing for a row of shows: TMDB's search for them takes no rating, so it is never asked for one.)
  assert.equal(catalogsOf('Ben').find(item => item.id === 'tmdb.discover.series.network-166.aiohub').metadata.discover.params.certification, undefined);
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  const pick = async on => {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'); assert.equal((await owner('PUT', '/api/people/ben', {name: me.name, groupId: me.groupId, rows: me.rows, picks: {...me.picks, 'sg.kids-channels': on}, settings: me.settings, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});};
  await pick(false); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben').rows, ben.rows, 'still following');
  assert.ok(!collectionsOf('Ben').some(item => /sg-kids-channels$/.test(item.id)));
  await pick(true); assert.ok(collectionsOf('Ben').some(item => /sg-kids-channels$/.test(item.id)));
  // A Home of his own holds them like any row, their folders hidden, named and in the order chosen, each known by what fills it and
  // keeping its id; on it a row for children it does not hold is off.
  {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'), was = collectionsOf('Ben').find(item => /sg-kids-channels$/.test(item.id)).folders, {v, picks, rows, ...same} = me;
    const save = async change => {const {v} = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'); assert.equal((await owner('PUT', '/api/people/ben', {...same, ...change, v})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});};
    await save({rows: [{id: 'sg.kids-channels', title: 'Channels', kind: 'Collection · 9 folders', source: 'TMDB', origin: 'hub', on: true, tiles: [{id: 'discover.network-166', title: 'Little ones'}, {id: 'discover.network-54', hidden: true}]}], picks: null});
    const now = collectionsOf('Ben').find(item => /sg-kids-channels$/.test(item.id)); assert.equal(now.title, 'Channels'); assert.equal(now.folders.length, 8); assert.equal(now.folders[0].title, 'Little ones');
    assert.equal(now.folders[0].id, was.find(folder => folder.title === 'CBeebies').id); assert.ok(!now.folders.some(folder => folder.title === 'Disney Channel')); assert.ok(!catalogsOf('Ben').some(item => item.id === 'tmdb.discover.series.network-54.aiohub'));
    assert.ok(!collectionsOf('Ben').some(item => /sg-animation-studios$/.test(item.id))); await save({rows, picks: picks ?? null});}
  // Folders: with Ada under the Kids limit and her MDBList key reading the lists, only the children's folders come; a collection with
  // none of them (by service) does not come at all. Under Teen she keeps every folder but Adult Animation.
  const limitAda = async limit => {const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
    assert.equal((await owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, settings: {...me.settings, limit}, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status, 200);
    assert.deepEqual(await syncAll(), {state: 'ok'});
    return Object.fromEntries(collectionsOf('Ada').filter(item => !item.id.startsWith('aiohub-')).map(item => [item.title, item.folders.map(folder => folder.title)]));};
  const all = await limitAda('all');
  assert.ok(all.Genres.includes('Adult Animation') && all.Services?.length > 0, JSON.stringify(Object.keys(all)));
  const kids = await limitAda('kids');
  const services = ['Apple TV', 'Netflix', 'Disney+', 'HBO Max', 'Prime Video', 'Paramount+'];
  assert.deepEqual(kids, {Services: services, Genres: ['Animated Comedies', 'Animation', 'Family Movie Night', 'Favorite Cartoons', 'Kids', 'Lovable Monsters', 'Nature']});
  // A folder opens only the kind that is made for children: Animation its films, Kids both.
  const opens = title => collectionsOf('Ada').find(item => item.title === 'Genres').folders.find(folder => folder.title === title).sources.map(source => source.type).join(' ');
  assert.deepEqual(['Animated Comedies', 'Animation', 'Kids', 'Nature'].map(opens), ['movie', 'movie', 'movie series', 'series']);
  // A service's folder is TMDB's where-to-watch for it, rated and made for children, never the public list.
  const netflix = collectionsOf('Ada').find(item => item.title === 'Services').folders.find(folder => folder.title === 'Netflix').sources.find(source => source.type === 'series').catalogId, search = catalogsOf('Ada').find(item => item.id === netflix);
  assert.equal(netflix, 'tmdb.discover.series.service-8-us-kids.aiohub');
  assert.deepEqual(search.metadata.discover.params, {with_watch_providers: '8', watch_region: 'US', with_watch_monetization_types: 'flatrate', sort_by: 'popularity.desc', 'vote_count.gte': '10', with_genres: '16|10751|10762'});
  const teen = await limitAda('teen');
  assert.deepEqual(teen.Genres, all.Genres.filter(title => title !== 'Adult Animation')); assert.deepEqual(teen.Services, all.Services);
  assert.equal(collectionsOf('Ada').find(item => item.title === 'Services').folders.find(folder => folder.title === 'Crunchyroll').sources.find(source => source.type === 'series').catalogId, 'mdblist.99202', 'a service TMDB has no place for keeps its list');
  await limitAda('all');
  // A service the hub made (worker/services.ts): its list first, read at her rows address a page at a time, and the old ones after. Under a limit none
  // of it, and what is handed out at the address is only what is rated for it.
  const folder = () => collectionsOf('Ada').find(item => item.title === 'Services').folders.find(item => item.title === 'Netflix'), before = folder(), row = (from, n) => Array.from({length: n}, (_, at) => [from + at, `Title ${from + at}`]), now = Math.floor(Date.now() / 1000);
  const keep = (kind, value) => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', '${kind}', 0, '${JSON.stringify(value)}' FROM hubs`);
  keep('services', {next: 9999999999, made: ['netflix'], ran: now - 600, of: 7, todo: ['hbo', 'prime']}); keep('service:US:netflix', {movie: {b: {at: now, of: row(71000, 30)}, l: {at: now, of: [...row(71020, 10), ...row(72000, 10)]}}, series: {l: {at: now, of: row(73000, 25)}}});
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(before.sources.map(source => source.catalogId), ['mdblist.86628', 'mdblist.86620']); assert.deepEqual([folder().sources.map(source => source.catalogId), folder().mergeMode, before.mergeMode], [['custom.aiohub_rows.all.service_us_netflix', 'mdblist.86628', 'mdblist.86620'], undefined, 'interleaved']);
  const at = catalogsOf('Ada').find(item => item.id === 'custom.aiohub_rows.all.service_us_netflix').sourceUrl, page = async skip => (await (await fetch(skip ? at.replace('.json', `/skip=${skip}.json`) : at)).json()).metas.map(item => item.id), ids = (from, n) => row(from, n).map(([id]) => `tmdb:${id}`);
  const got = [await page(0), await page(20), await page(40), await page(60), await page(80)]; assert.deepEqual(got.map(one => one.length), [20, 20, 20, 5, 0]); assert.deepEqual(got[0].slice(0, 4), ['tmdb:71000', 'tmdb:73000', 'tmdb:71001', 'tmdb:73001']); assert.deepEqual(got.flat().filter(id => /^tmdb:7[12]/.test(id)), [...ids(71000, 30), ...ids(72000, 10)]); assert.equal(new Set(got.flat()).size, 65);
  assert.deepEqual((({servicesAt, servicesOf, servicesLeft}) => [servicesAt, servicesOf, servicesLeft])((await owner('GET', '/api/state')).body.hub.jobs), [now - 600, 7, 2]);
  await limitAda('teen'); assert.ok(!folder().sources.some(source => source.catalogId.startsWith('custom.'))); assert.deepEqual(await page(0), [], 'nothing rated yet');
  sql("DELETE FROM rows_cache WHERE kind IN ('services', 'service:US:netflix')"); await limitAda('all'); assert.deepEqual(folder(), before);
});
test('a Home kept as two rows of folders, films and shows, reaches the apps as one of both, the hub’s, a group’s and a person’s; what the hub made before goes', async () => {
  const was = sql('SELECT id, data FROM hubs')[0], ada = sql("SELECT data FROM people WHERE id = 'ada'")[0].data, q = value => `'${JSON.stringify(value).replaceAll("'", "''")}'`, set = (table, where, data) => sql(`UPDATE ${table} SET data = ${q(data)}, version = version + 1 WHERE ${where}`);
  const before = JSON.parse(readFileSync('tests/collections-before.json', 'utf8')).slice(0, 4).map(item => ({id: item.row, title: item.title, kind: 'Collection', source: `${item.folders.length} folders`, origin: 'hub', on: true, core: true, covers: item.folders}));
  const rows = JSON.parse(was.data).rows, two = [...rows.filter(row => !/-by-(service|genre)$/.test(row.id)), ...before], hidden = before.map(row => row.id === 'movies-by-service' ? {...row, on: false} : row.id === 'shows-by-service' ? {...row, title: 'Where to watch'} : row);
  assert.equal((await owner('PUT', '/api/keys/mdblist', {key: 'ada-mdblist-key'})).status, 200);
  set('hubs', '1 = 1', {...JSON.parse(was.data), rows: two}); set('people', "id = 'ada'", {...JSON.parse(ada), rows: [...hidden, ...rows.slice(0, 2)]});
  assert.equal((await owner('PUT', '/api/groups/halves', {name: 'Halves', rows: null, settings: {limit: 'teen'}, paused: false})).status, 200); sql(`UPDATE groups SET data = ${q({...JSON.parse(sql("SELECT data FROM groups WHERE id = 'halves'")[0].data), rows: before})} WHERE id = 'halves'`);
  // As these setups were left by the version before: a row of shows, the hub's, beside one someone made there themselves.
  for (const [, home] of fake.homes) home.config.collections = [{id: 'ab905154-40cc-4ba5-8d0a-8d1c01ca0a45', title: 'Shows by Service', folders: []}, {id: 'theirs', title: 'Their own', folders: []}];
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const homes = [...fake.homes.values()].map(item => item.config), made = config => (config.collections ?? []).filter(item => !item.id.startsWith('aiohub-')).map(item => [item.title, item.folders.length]);
  assert.deepEqual(made(homes.find(config => config.jellyfinUserName === 'Ada')), [['Where to watch', 9], ['Genres', 53], ['Their own', 0]]);
  const shared = homes.filter(config => !config.jellyfinUserName).map(made); assert.ok(shared.some(list => JSON.stringify(list) === JSON.stringify([['Mixed Genre Collections', 5], ['Services', 9], ['Genres', 53], ['Their own', 0]])), JSON.stringify(shared)); assert.ok(shared.some(list => JSON.stringify(list) === JSON.stringify([['Services', 9], ['Genres', 52]])), 'the group under Teen, without Adult Animation');
  // Nothing kept was rewritten for it; saved again it is kept as it is read, and reads the same.
  assert.deepEqual(JSON.parse(sql('SELECT data FROM hubs')[0].data).rows, two);
  const state = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', state)).status, 200);
  const kept = JSON.parse(sql('SELECT data FROM hubs')[0].data).rows; assert.deepEqual(kept.map(row => row.id).filter(id => /-by-/.test(id)), ['movies-by-service', 'movies-by-genre']); assert.equal(kept.find(row => row.id === 'movies-by-genre').covers.length, 53);
  const sent = JSON.stringify(homes.map(config => config.collections)); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(JSON.stringify([...fake.homes.values()].map(item => item.config.collections)), sent);
  assert.equal((await owner('DELETE', '/api/groups/halves')).status, 200); assert.equal((await owner('DELETE', '/api/keys/mdblist')).status, 200);
  set('hubs', '1 = 1', JSON.parse(was.data)); set('people', "id = 'ada'", JSON.parse(ada)); for (const [, home] of fake.homes) home.config.collections = home.config.collections?.filter(item => item.id !== 'theirs');
  assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('a group that differs from the hub has a setup of its own, used by no app, so its Home shows as someone in it starts with', async () => {
  const before = fake.homes.size;
  // A new group under the Kids limit, nobody in it yet.
  assert.equal((await owner('PUT', '/api/groups/little', {name: 'Little ones', rows: null, settings: {limit: 'kids'}, paused: false})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(fake.homes.size, before + 1);
  const [uuid, home] = [...fake.homes.entries()].find(([, item]) => item.config.ageRating === 'PG' && !item.config.jellyfinUserName);
  assert.equal(home.config.allowUnratedContent, false);
  assert.ok(home.config.catalogs.some(item => item.id === 'tmdb.discover.movie.trending-kids.aiohub'));
  assert.ok((home.config.collections ?? []).some(item => /sg-kids-channels$/.test(item.id)), 'the rows for children are on it');
  // Its Home tab's posters come from that setup, not the hub's or anyone's.
  fake.catalogs = []; const shown = (await owner('GET', '/api/previews?group=little')).body.rows, asked = fake.catalogs.splice(0);
  assert.ok(asked.length > 0 && asked.every(item => item.startsWith(`${uuid}/`)), JSON.stringify(asked));
  assert.ok(asked.some(item => item.endsWith('/tmdb.discover.movie.trending-kids.aiohub')) && Object.keys(shown).length > 0);
  // No app ever uses it: nobody's player setup points at it.
  for (const [, item] of fake.homes) if (item.config.jellyfinUserName) assert.ok(!JSON.stringify(item.config).includes(uuid));
  // Like the hub again: the setup goes. So does it when the group goes.
  const little = (await owner('GET', '/api/state')).body.hub.groups.find(item => item.id === 'little');
  assert.equal((await owner('PUT', '/api/groups/little', {name: 'Little ones', rows: null, settings: {}, paused: false, v: little.v})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(fake.homes.size, before);
  assert.equal((await owner('DELETE', '/api/groups/little')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(fake.homes.size, before);
});
/* ---------- For you ---------- */
const DEC = Date.UTC(2026, 11, 1, 5, 5), MIN = 60e3;
// Watching the picks below go on is dated from DEC, the clock their runs use, not the wall clock: how lately a title was watched
// orders its row (foryou.ts, scoreOf), so dated by the wall clock the order moved with the hour of the run (a title watched after
// DEC counts as just watched).
const decAgo = days => new Date(DEC - Math.round(days * DAY) * 1000).toISOString();
const fyOf = name => catalogsOf(name).filter(item => /\.fy-|foryou_|^flixpatrol\./.test(item.id));
const picksOf = person => JSON.parse(sql(`SELECT picks FROM foryou WHERE person = '${person}'`)[0]?.picks ?? 'null');
const settle = async time => {for (let n = 0; n < 6 && (sql('SELECT hub FROM foryou_sync').length || n === 0); n++) await cron(time + n * 5 * MIN); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), []);};
const setPerson = async (id, change) => {const me = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === id);
  const got = await owner('PUT', `/api/people/${id}`, {name: me.name, groupId: me.groupId, rows: me.rows, picks: me.picks, settings: me.settings, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v, ...change(me)}); assert.equal(got.status, 200, JSON.stringify(got.body));};
const KINDS = ['because', 'series', 'pickup', 'crew', 'genres', 'different', 'seasonal', 'top10', 'new'], only = (...kinds) => KINDS.filter(kind => !kinds.includes(kind));
// Each side's order nobody changed (FOR_YOU_ORDER and NOW_ORDER in data.ts), and which side a kind is on.
const KINDS_IN_ORDER = ['series', 'because', 'pickup', 'crew', 'genres', 'different'], NOW_IN_ORDER = ['ahead', 'seasonal', 'new', 'top10', 'remember', 'talked'];
// A person's For you rows alone (Right now's are beside them).
const ownOf = person => Object.fromEntries(Object.entries(picksOf(person) ?? {}).filter(([place]) => place.startsWith('for-you-')));
test('For you: three places through each person’s Home, on their own setups only, each switched off like a Trakt row', async () => {
  assert.ok(!('front' in (await owner('GET', '/api/state')).body.hub), 'no setting decides it: every hub runs this way');
  // Before anything is picked each place holds something popular, the same for anyone, so any sync writes the same.
  const ids = catalogsOf('Ada').map(item => item.id), at = id => ids.indexOf(id);
  assert.deepEqual(fyOf('Ada').map(item => [item.id, item.name]), [['custom.aiohub_rows.movie.foryou_popular_movie', 'Popular movies lately'], ['custom.aiohub_rows.series.foryou_popular_series', 'Popular shows lately'], ['custom.aiohub_rows.movie.foryou_acclaimed_movie', 'Well-liked movies of recent years']]);
  // After the second, fifth and eighth shared rows.
  assert.ok(at('trakt.trending.shows') < at('custom.aiohub_rows.movie.foryou_popular_movie') && at('custom.aiohub_rows.movie.foryou_popular_movie') < ids.lastIndexOf('tmdb.top_rated'), JSON.stringify(ids));
  assert.ok(at('custom.aiohub_rows.series.foryou_popular_series') < at('custom.aiohub_rows.movie.foryou_acclaimed_movie'));
  // Under the Kids limit the same, asked for rated titles; shows only made for children (AIOMetadata sends TMDB no rating for shows).
  const ben = Object.fromEntries(fyOf('Ben').map(item => [item.id, item.metadata.discover.params]));
  assert.equal(ben['tmdb.discover.movie.fy-popular-movie-kids.aiohub'].certification, 'G|PG'); assert.equal(ben['tmdb.discover.series.fy-popular-series-kids.aiohub'].with_genres, '16|10751|10762');
  // The hub fills them, less what she has seen: two of TMDB's pages of the search the Popular rows are, forty at most, asked once a day.
  const hubId = sql('SELECT id FROM hubs')[0].id, standIn = fyOf('Ada')[0].sourceUrl, page = async url => (await (await fetch(url)).json()).metas.map(item => item.id), more = skip => standIn.replace('.json', `/skip=${skip}.json`);
  fake.searches = []; assert.deepEqual(await page(standIn), films(8000, 20).map(item => `tmdb:${item.id}`));
  const daysAgo = days => new Date(Date.now() - days * 86400e3).toISOString().slice(0, 10);
  assert.deepEqual(fake.searches, [1, 2].map(page => ({sort_by: 'popularity.desc', 'vote_count.gte': '100', 'primary_release_date.gte': daysAgo(180), 'primary_release_date.lte': daysAgo(0), page: String(page)})));
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'stand-in', 'Title 8001', 'Movie', unixepoch() - 400 * 86400, 3000, 3000, '{"movie":{"ids":{"tmdb":8001}}}')`);
  fake.tmdb = []; assert.deepEqual([...await page(standIn), ...await page(more(20)), ...await page(more(40))], [...films(8000, 20), ...films(8100, 20)].filter(item => item.id !== 8001).map(item => `tmdb:${item.id}`)); assert.deepEqual(fake.tmdb, [], 'kept for the day');
  sql("DELETE FROM plays WHERE person = 'ada' AND item = 'stand-in'");
  // Nothing for the hub's own setup or a group's: only a person has anything to pick for.
  for (const [, home] of fake.homes) if (!home.config.jellyfinUserName) assert.ok(!home.config.catalogs.some(item => /\.fy-|foryou_/.test(item.id)));
  // Switched off while following the Home above: a pick, like a Trakt row; they still follow it.
  await setPerson('ada', me => ({picks: {...me.picks, 'for-you-2': false}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ada').rows, null);
  assert.deepEqual(fyOf('Ada').map(item => item.name), ['Popular movies lately', 'Well-liked movies of recent years']);
  await setPerson('ada', me => ({picks: {...me.picks, 'for-you-2': true}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  // A place saved with a Home keeps no name of its own.
  const hubNow = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...hubNow, rows: [{id: 'for-you-1', title: 'Mine now', kind: 'For you', source: 'Picked daily', origin: 'hub', on: true, core: true}, ...hubNow.rows]})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.rows[0].title, 'For you');
  assert.equal((await owner('PUT', '/api/hub', {...(await owner('GET', '/api/state')).body.hub, rows: hubNow.rows})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('once a day after five (UTC) each person is picked for, one a run, and then a run of its own brings their setups in step', async () => {
  // What Ada watched (MDBList): Inception yesterday, The Dark Knight, three episodes of Breaking Bad (enough for it to seed Because
  // you watched: foryou.ts, seeding), Fight Club; and here, Fargo a month ago.
  lists.recent = {movies: [{last_watched_at: decAgo(1), movie: MOVIE.inception}, {last_watched_at: decAgo(2), movie: MOVIE.knight}, {last_watched_at: decAgo(6), movie: MOVIE.fight}], shows: [],
    episodes: [{last_watched_at: decAgo(4), episode: {season: 1, number: 2, show: BB}}, {last_watched_at: decAgo(4.1), episode: {season: 1, number: 1, show: BB}}, {last_watched_at: decAgo(4.2), episode: {season: 1, number: 3, show: BB}}]};
  sql("DELETE FROM rows_cache WHERE kind LIKE 'mdb_history%'"); sql("DELETE FROM plays WHERE person = 'ada'"); const hubId = sql('SELECT id FROM hubs')[0].id;
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'fargo-s1e3', 'Fargo', 'Season 1 · Episode 3', ${Math.floor(DEC / 1000) - 30 * DAY}, 3000, 3000, '{"show":{"ids":{"tmdb":60622}},"episode":{"season":1,"number":3}}')`);
  const versions = () => playerOf('Ada')[1].config.configVersion;
  // Someone picked for before waits for five; someone never picked for (just added) is picked at any hour.
  await cron(DEC - 40 * MIN); assert.deepEqual(sql('SELECT person, day FROM foryou ORDER BY person'), [{person: 'ada', day: '2000-01-01'}, {person: 'ben', day: '2000-01-01'}], 'nothing before five');
  sql("DELETE FROM foryou WHERE person = 'ben'"); await cron(DEC - 35 * MIN);
  assert.deepEqual(sql('SELECT person, day FROM foryou ORDER BY person'), [{person: 'ada', day: '2000-01-01'}, {person: 'ben', day: '2026-12-01'}], 'someone new is picked before five');
  // What is kept of what Ada watched cannot be read (made so here): she is passed over, not picked for as if she had watched nothing,
  // and the next person is picked for in the same run. It is logged, without saying whose.
  sql('DELETE FROM foryou'); sql('DELETE FROM foryou_sync'); sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'mdb_history', unixepoch(), 'null') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
  const logFrom = readFileSync(process.env.AIOHUB_LOG, 'utf8').length; await cron(DEC - 30 * MIN); assert.deepEqual(sql('SELECT person FROM foryou'), [{person: 'ben'}]);
  await pause(300); assert.match(readFileSync(process.env.AIOHUB_LOG, 'utf8').slice(logFrom), /foryou page\.items is not iterable/);
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind IN ('mdb_history', 'foryou_tried')");
  sql('DELETE FROM foryou'); sql('DELETE FROM foryou_sync');
  fake.tmdb = []; await cron(DEC);
  assert.deepEqual(sql('SELECT person FROM foryou'), [{person: 'ada'}], 'one person a run');
  // Asked from nothing kept, everything she could be picked fits in the run's calls: Top 10, worked out last, was reached too.
  assert.ok(fake.tmdb.length > 0 && fake.tmdb.length + fake.flix.length <= 22 && fake.flix.length === 1, `${fake.tmdb.length} calls`);
  const v = versions(); await cron(DEC + 5 * MIN);
  assert.deepEqual(sql('SELECT person FROM foryou ORDER BY person'), [{person: 'ada'}, {person: 'ben'}]); assert.equal(versions(), v, 'nobody’s setup is written while people are still being picked');
  await settle(DEC + 10 * MIN);
  const ada = picksOf('ada'), kinds = Object.values(ada).map(pick => pick.kind);
  // Her three For you rows, and Right now: in the season, the season (nothing else is going on here).
  assert.deepEqual(Object.keys(ada), ['right-now', 'for-you-1', 'for-you-2', 'for-you-3']); assert.equal(new Set(Object.values(ada).map(pick => pick.key)).size, 4); assert.equal(ada['right-now'].key, 'seasonal:christmas');
  assert.equal(new Set(kinds).size, 4, `one of each kind: ${kinds}`); assert.ok(kinds.some(kind => ['because', 'series', 'pickup'].includes(kind)), kinds.join());
  // Each place's catalog is named by its pick, in the same write.
  assert.deepEqual(fyOf('Ada').map(item => item.name), Object.values(ada).map(pick => pick.name));
  // The manager sees the names on her Home tab.
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ada').forYou, Object.fromEntries(Object.entries(ada).map(([place, pick]) => [place, pick.name])));
  // Ben is under the Kids limit, with nothing watched: TMDB searches for films, asked for rated titles, and never a chart nothing
  // rates (the Top 10s he could have are not rated yet). The season leads.
  const ben = Object.values(picksOf('ben'));
  assert.ok(ben.every(pick => (!pick.serve || pick.kind === 'popular') && !pick.chart && (pick.kind === 'popular' || (['crew', 'genres', 'seasonal', 'new'].includes(pick.kind) && pick.type === 'movie'))), JSON.stringify(ben));
  assert.equal(ben[0].name, 'Christmas movies'); assert.ok(!catalogsOf('Ben').some(item => /foryou_/.test(item.id)), 'under a limit a stand-in is a search too');
  assert.deepEqual(fyOf('Ben')[0].metadata.discover.params, {with_keywords: '207317', sort_by: 'popularity.desc', 'vote_count.gte': '50', 'primary_release_date.lte': '__tmdb_date__:today:to', certification_country: 'US', certification: 'G|PG'});
  // The season lists everything, watched or not, whatever the setup is told to hide; a stand-in or a suggestion says nothing of it.
  assert.deepEqual([fyOf('Ben')[0].metadata.hideWatchedMdblist, fyOf('Ben')[0].metadata.hideWatchedTrakt], [false, false]);
  assert.ok(catalogsOf('Ben').slice(0).every(item => /207317|flixpatrol/.test(JSON.stringify(item)) === ('hideWatchedMdblist' in (item.metadata ?? {}))), 'no other row says so');
  // Done for the day: later runs ask nothing more and write nothing.
  const kept = sql('SELECT person, at FROM foryou ORDER BY person'), after = versions(); fake.tmdb = [];
  // (Only the ratings Ben's Top 10s wait on are looked up, by the ratings step: limit.ts, rate; and, before that, the TMDB ids of what
  // he has seen known by IMDb ids alone: seen.ts, lookMore.)
  await cron(DEC + 40 * MIN); assert.deepEqual(sql('SELECT person, at FROM foryou ORDER BY person'), kept); assert.deepEqual(fake.tmdb.filter(where => !/\/(release_dates|content_ratings)$|^find\//.test(where)), []);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(versions(), after, 'a sync from the site writes the same');
});
test('two people whose watching cannot be read never hold up the third: for the day’s pick, and after a finished watch; each is tried again an hour later', async () => {
  const was = sql("SELECT * FROM foryou"), ids = list => list.map(row => row.person).sort(), dayOf = () => Object.fromEntries(sql('SELECT person, day FROM foryou').map(row => [row.person, row.day])), tried = () => ids(sql("SELECT person FROM rows_cache WHERE kind = 'foryou_tried'"));
  // Zed joins after Ada and Ben, so is picked for after them.
  assert.equal((await owner('PUT', '/api/people/zed', {...DEE, name: 'Zed'})).status, 200); for (let n = 0; n < 4 && !picksOf('zed'); n++) await cron(DEC + (60 + n * 5) * MIN);
  assert.ok(Object.keys(picksOf('zed')).length); await settle(DEC + 90 * MIN);
  // What is kept of Ada's and Ben's cannot be read (made so here), and all three are due the next day: both are passed over in one
  // run, and the next picks for Zed.
  const next = DEC + 24 * 60 * MIN, broken = () => sql(`UPDATE foryou SET never = '{"x": 1}' WHERE person IN ('ada', 'ben'); DELETE FROM rows_cache WHERE kind = 'foryou_tried'`); broken();
  await cron(next); assert.deepEqual(tried(), ['ada', 'ben']); assert.deepEqual(dayOf(), {ada: '2026-12-01', ben: '2026-12-01', zed: '2026-12-01'});
  await cron(next + 5 * MIN); assert.deepEqual(dayOf(), {ada: '2026-12-01', ben: '2026-12-01', zed: '2026-12-02'});
  // Within the hour they are left alone; after it, tried again, and picked for once it can be read.
  sql("UPDATE foryou SET never = '[]'"); for (let n = 2; n < 4; n++) await cron(next + n * 5 * MIN); assert.equal(dayOf().ada, '2026-12-01');
  sql("UPDATE rows_cache SET at = at - 3601 WHERE kind = 'foryou_tried'"); for (let n = 4; n < 10 && (dayOf().ada !== '2026-12-02' || dayOf().ben !== '2026-12-02'); n++) await cron(next + n * 5 * MIN);
  assert.deepEqual(dayOf(), {ada: '2026-12-02', ben: '2026-12-02', zed: '2026-12-02'}); await settle(next + 60 * MIN);
  // The same after each of them finished something.
  broken(); sql('UPDATE foryou SET fresh = json_object(\'due\', unixepoch(), \'seen\', json_array(\'x\'))'); const due = () => ids(sql("SELECT person FROM foryou WHERE json_extract(fresh, '$.due') > 0"));
  await cron(next + 100 * MIN); assert.deepEqual(tried(), ['ada', 'ben']); assert.deepEqual(due(), ['ada', 'ben', 'zed']); await cron(next + 105 * MIN); assert.deepEqual(due(), ['ada', 'ben']);
  assert.equal((await owner('DELETE', '/api/people/zed')).status, 200);
  const text = value => `'${String(value).replaceAll("'", "''")}'`; sql(`DELETE FROM rows_cache WHERE kind = 'foryou_tried'; DELETE FROM foryou; ${was.map(row => `INSERT INTO foryou (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(value => typeof value === 'number' ? value : text(value)).join(', ')})`).join('; ')}`);
  assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
test('a pick the hub fills comes from its own id, less what was watched, and under a limit only what is rated for it; name and titles change in one write', async () => {
  // Only "because you watched": her three newest titles each have a row, the newest first.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('because')}}));
  await cron(DEC + 60 * MIN); await settle(DEC + 65 * MIN);
  assert.deepEqual(Object.values(picksOf('ada')).map(pick => [pick.name, pick.serve]), [['Because you watched Inception', 'foryou_because_m27205'], ['Because you watched The Dark Knight', 'foryou_because_m155'], ['Because you watched Breaking Bad', 'foryou_because_s1396']]);
  // The site is told each pick's kind, to say where it came from; the hub's background work counts who is picked for today.
  const state = (await owner('GET', '/api/state')).body.hub;
  assert.deepEqual(state.people.find(person => person.id === 'ada').forYouKinds, {'for-you-1': 'because', 'for-you-2': 'because', 'for-you-3': 'because'});
  assert.equal(state.jobs.forYouHour, 5); assert.ok(state.jobs.everyone >= 2 && state.jobs.pickedAt > 0);
  const rows = fyOf('Ada'), inception = rows.find(item => item.id === 'custom.aiohub_rows.movie.foryou_because_m27205');
  assert.equal(inception.name, 'Because you watched Inception'); assert.match(inception.sourceUrl, /\/api\/rows\/r[\w-]{20,}\/catalog\/movie\/foryou_because_m27205\.json$/);
  // Its titles: TMDB's recommendations for Inception, less Fight Club and The Dark Knight, which she watched.
  const metas = (await (await fetch(inception.sourceUrl)).json()).metas;
  assert.equal(metas[0].id, 'tmdb:157336'); assert.ok(!metas.some(item => ['tmdb:550', 'tmdb:155', 'tmdb:27205'].includes(item.id)) && metas.length === 10, JSON.stringify(metas.map(item => item.id)));
  // A kind switched off as one switch (forYouKinds) reaches her setup at the next sync, before any new pick: each Because place falls
  // back. Switched back, they return.
  const becauses = () => playerOf('Ada')[1].config.catalogs.filter(item => /foryou_because/.test(item.id)).length;
  await setPerson('ada', me => ({settings: {...me.settings, forYouKinds: {because: false}}})); await syncAll(); assert.equal(becauses(), 0);
  await setPerson('ada', me => {const {forYouKinds: _, ...settings} = me.settings; return {settings};}); await syncAll(); assert.equal(becauses(), 3);
  // More from the series: The Dark Knight's films that are out, those she has not seen first, in release order, then the one she has.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('series')}}));
  const before = playerOf('Ada')[1].config.configVersion; await cron(DEC + 90 * MIN); await settle(DEC + 95 * MIN);
  const after = playerOf('Ada')[1].config, series = after.catalogs.find(item => item.id === 'custom.aiohub_rows.movie.foryou_series_263');
  // One write took the old rows out and put the new one in, name and address together.
  assert.equal(after.configVersion, before + 1); assert.equal(series.name, 'More from The Dark Knight'); assert.ok(!after.catalogs.some(item => /foryou_because/.test(item.id)));
  assert.deepEqual((await (await fetch(series.sourceUrl)).json()).metas.map(item => item.name), ['Batman Begins', 'The Dark Knight Rises', 'The Dark Knight']); assert.equal(series.metadata.hideWatchedMdblist, false);
  // A series of more than twenty films lists them all, in release order (the earliest given last here).
  TMDB['collection/7777'] = {name: 'Long Collection', parts: films(9600, 25).map((item, n) => ({...item, release_date: `${2024 - n}-01-01`}))};
  const long = async skip => (await (await fetch(series.sourceUrl.replace(/foryou_series_263\.json$/, skip ? `foryou_series_7777/skip=${skip}.json` : 'foryou_series_7777.json'))).json()).metas.map(item => item.id);
  assert.deepEqual([...await long(), ...await long(20)], films(9600, 25).reverse().map(item => `tmdb:${item.id}`));
  // An address is read by its id alone, whatever is picked today: the old one still lists Inception's.
  assert.equal((await (await fetch(inception.sourceUrl)).json()).metas[0].id, 'tmdb:157336');
  // Under a limit only what is rated for it: Ben's own address answers empty for the same row, none of it rated yet.
  const bens = catalogsOf('Ben').find(item => item.id === 'custom.aiohub_rows.all.history');
  if (bens) assert.deepEqual((await (await fetch(bens.sourceUrl.replace('/catalog/all/history.json', '/catalog/movie/foryou_because_m27205.json'))).json()).metas, []);
});
// Watched titles (src/data.ts, watchedTitles): kept as the switch it grew from (false, true) with 'shown' beside it; a choice sent by
// its name is kept so too. Each value against what each kind of row is for, for Ada (MDBList sync on) and Ben (no account, Kids).
test('Watched titles, one choice: left out of what suggests, left out everywhere (AIOMetadata leaves out the rest, by her MDBList), or shown everywhere (what suggests lists it after the rest, and is still picked for what is new); a series to finish stays whole whatever it is', async () => {
  // (A row's address is read by its id alone, whatever is picked today: hers, from her own rows' address.)
  const own = catalogsOf('Ada').find(item => item.id === 'custom.aiohub_rows.all.history'), at = kind => own.sourceUrl.replace('/catalog/all/history.json', `/catalog/movie/${kind}.json`);
  const ids = async kind => (await (await fetch(at(kind))).json()).metas.map(item => item.id), names = async kind => (await (await fetch(at(kind))).json()).metas.map(item => item.name);
  const stored = id => (sql(`SELECT data FROM people WHERE id = '${id}'`)[0] ? JSON.parse(sql(`SELECT data FROM people WHERE id = '${id}'`)[0].data).settings.hideWatched : undefined);
  // (A save made at once after the last one can be refused as made on an older page: read again and saved again, as the page does.)
  const save = async (who, change) => {for (let n = 0; ; n++) {const me = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === who), got = await owner('PUT', `/api/people/${who}`, {name: me.name, groupId: me.groupId, rows: me.rows, picks: me.picks, settings: change(me.settings), can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v});
    if (got.status === 200) return; assert.ok(got.status === 409 && n < 4, JSON.stringify(got.body)); await new Promise(done => setTimeout(done, 200));}};
  const as = async (value, who = 'ada') => {await save(who, settings => ({...settings, hideWatched: value})); assert.deepEqual(await syncAll(), {state: 'ok'});}, unset = who => save(who, ({hideWatched: _, ...settings}) => settings);
  const flags = name => {const config = playerOf(name)[1].config; return [config.hideWatchedMdblist, config.hideWatchedTrakt];};
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').lists, true, 'her MDBList sync is on');
  const seen = ['tmdb:550', 'tmdb:155', 'tmdb:27205'], nolan = ['tmdb:27205', 'tmdb:155'];
  await as(false); const because = await ids('foryou_because_m27205'), crew = await ids('foryou_crew_525');
  assert.ok(because.length && !because.some(id => seen.includes(id)) && crew.length && !crew.some(id => nolan.includes(id)), 'what suggests leaves out what she has seen');
  for (const [value, kept, hides] of [[false, false, false], [true, true, true], ['shown', 'shown', false], ['everywhere', true, true], ['suggestions', false, false]]) {
    await as(value); assert.equal(stored('ada'), kept, `${value} is kept as ${kept}`);
    // AIOMetadata leaves out what her MDBList has as watched only with Left out everywhere; never Trakt's, which is the hub's for her.
    assert.deepEqual(flags('Ada'), [hides, false], String(value));
    assert.ok(fyOf('Ada').filter(item => /foryou_series_/.test(item.id)).every(item => item.metadata.hideWatchedMdblist === false), 'a series to finish says so itself');
    // What suggests: less what she has seen, or with Shown everywhere what she has seen after the rest, the rest as it was.
    const shown = value === 'shown', mine = await ids('foryou_because_m27205'), his = await ids('foryou_crew_525');
    assert.deepEqual(mine.slice(0, because.length), because); assert.deepEqual(his.slice(0, crew.length), crew);
    if (shown) {assert.ok(mine.length > because.length && mine.slice(because.length).every(id => seen.includes(id)), JSON.stringify(mine)); assert.deepEqual([...his.slice(crew.length)].sort(), [...nolan].sort());}
    else {assert.equal(mine.length, because.length); assert.equal(his.length, crew.length);}
    assert.deepEqual(await names('foryou_series_263'), ['Batman Begins', 'The Dark Knight Rises', 'The Dark Knight'], 'a series to finish, whatever the choice');
  }
  // As each level has it, read where the row is served (seen.ts, watchedAsk): the hub's Shown everywhere with hers unset; hers over it.
  const was = (await owner('GET', '/api/state')).body.hub.defaults.hideWatched ?? false, top = async value => {const hub = (await owner('GET', '/api/state')).body.hub; return owner('PUT', '/api/hub', {...hub, defaults: {...hub.defaults, hideWatched: value}});};
  await unset('ada'); assert.equal((await top('shown')).status, 200);
  assert.ok((await ids('foryou_because_m27205')).length > because.length, 'the hub’s, followed'); await as(false);
  assert.equal((await ids('foryou_because_m27205')).length, because.length, 'hers, over the hub’s'); assert.equal((await top(was)).status, 200);
  // Someone with no account and a content limit: nothing hides in AIOMetadata whatever the choice, as nothing there could tell.
  for (const value of [true, 'shown', false]) {await as(value, 'ben'); assert.deepEqual(flags('Ben'), [false, false], String(value));}
  // Anything else is refused, and nothing is saved.
  const ada = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal((await owner('PUT', '/api/people/ada', {name: ada.name, groupId: ada.groupId, rows: ada.rows, picks: ada.picks, settings: {...ada.settings, hideWatched: 'sometimes'}, can: ada.can, paused: ada.paused, trakt: ada.trakt, lists: ada.lists, v: ada.v})).status, 400);
  for (const who of ['ada', 'ben']) await unset(who);
  assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('a director she watched, her genre, and a show she left: rows the hub fills, less what she has seen (under a limit, searches AIOMetadata runs)', async () => {
  // Under the Kids limit she would have no director's row: none of his films is rated for children, so it is not picked.
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'kids', forYouOff: only('crew')}}));
  await cron(DEC + 96 * MIN); await settle(DEC + 98 * MIN);
  assert.deepEqual(Object.values(picksOf('ada')).map(pick => pick.kind), ['popular', 'popular', 'popular']);
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'all', forYouOff: only('crew', 'genres', 'pickup')}}));
  await cron(DEC + 100 * MIN); await settle(DEC + 105 * MIN);
  const picks = Object.values(picksOf('ada'));
  assert.deepEqual(picks.map(pick => pick.name).sort(), ['Drama movies for you', 'More from Christopher Nolan', 'Pick back up']);
  const rows = Object.fromEntries(fyOf('Ada').map(item => [item.name, item]));
  // The films he directed, out, the most popular first: never one he only produced or wrote. Less the two she watched, and at once less
  // another she finishes here. Read from what the pick asked today: nobody is asked.
  const hubId = sql('SELECT id FROM hubs')[0].id, page = async (row, skip = 0) => (await (await fetch(skip ? row.sourceUrl.replace('.json', `/skip=${skip}.json`) : row.sourceUrl)).json()).metas.map(item => item.id), nolan = rows['More from Christopher Nolan'];
  assert.equal(nolan.id, 'custom.aiohub_rows.movie.foryou_crew_525'); assert.equal(nolan.metadata, undefined);
  fake.tmdb = []; assert.deepEqual(await page(nolan), ['tmdb:157336', 'tmdb:1124', 'tmdb:77', 'tmdb:49026']); assert.deepEqual(fake.tmdb, []);
  // Her genre: the two pages of TMDB's search, the second asked the first time the row is, then both kept for the day.
  const drama = rows['Drama movies for you']; assert.equal(drama.id, 'custom.aiohub_rows.movie.foryou_genres_18');
  fake.searches = []; assert.equal((await page(drama)).length, 20); assert.deepEqual(fake.searches, [{with_genres: '18', sort_by: 'vote_average.desc', 'vote_count.gte': '500', 'primary_release_date.lte': new Date().toISOString().slice(0, 10), page: '2'}]);
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'seen-1124', 'The Prestige', 'Movie', unixepoch() - 400 * 86400, 3000, 3000, '{"movie":{"ids":{"tmdb":1124}}}'), ('${hubId}', 'ada', 'seen-8002', 'Title 8002', 'Movie', unixepoch() - 400 * 86400, 3000, 3000, '{"movie":{"ids":{"tmdb":8002}}}')`);
  fake.tmdb = []; assert.deepEqual(await page(nolan), ['tmdb:157336', 'tmdb:77', 'tmdb:49026']); assert.deepEqual([...await page(drama), ...await page(drama, 20)], [...films(8000, 20), ...films(8100, 20)].filter(item => item.id !== 8002).map(item => `tmdb:${item.id}`)); assert.deepEqual(fake.tmdb, []);
  sql("DELETE FROM plays WHERE person = 'ada' AND item LIKE 'seen-%'");
  // An address is read by its id, so one for a row of shows lists no films; an id that is none of these is not there.
  assert.deepEqual(await page({sourceUrl: drama.sourceUrl.replace('/catalog/movie/', '/catalog/series/')}), []); assert.equal((await fetch(drama.sourceUrl.replace('genres_18', 'genres_x'))).status, 404);
  // Fargo: last played a month ago, at season 1 episode 3, with five seasons out. Breaking Bad, watched this week, is not in it.
  // Its id says upnext, so AIOMetadata does not hide a show part watched from it.
  assert.equal(rows['Pick back up'].id, 'custom.aiohub_rows.series.foryou_upnext_60622'); assert.deepEqual(rows['Pick back up'].metadata, {useShowPosterForUpNext: true}, 'its id says upnext, so it asks for rating posters too');
  assert.ok(catalogsOf('Ada').filter(item => item.id.startsWith('custom.')).every(item => /upnext|up_next/.test(item.id) === (item.metadata?.useShowPosterForUpNext === true)), 'and no other catalog the hub serves does');
  assert.deepEqual((await (await fetch(rows['Pick back up'].sourceUrl)).json()).metas, [{id: 'tmdb:60622', type: 'series', name: 'Fargo'}]);
  // Watched again since it was picked, it is not one she left: it leaves the row at once, and comes back with the play gone.
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'fargo-s1e4', 'Fargo', 'Season 1 · Episode 4', unixepoch() - 60, 3000, 3000, '{"show":{"ids":{"tmdb":60622}},"episode":{"season":1,"number":4}}')`);
  assert.deepEqual(await page(rows['Pick back up']), []); sql("DELETE FROM plays WHERE person = 'ada' AND item = 'fargo-s1e4'"); assert.deepEqual(await page(rows['Pick back up']), ['tmdb:60622']);
  // A genre only shows have counts as the film genre it is nearest to: Fargo's Action & Adventure is half a title more for Action.
  const genres = ['movie/27205', 'movie/550', 'tv/60622'].map(path => [path, TMDB[path].genres]);
  TMDB['movie/27205'].genres = [{id: 18}, {id: 28}]; TMDB['movie/550'].genres = []; TMDB['tv/60622'].genres = [{id: 10759}]; sql("DELETE FROM rows_cache WHERE person = '#tmdb' AND kind LIKE 'tmdb:%'; DELETE FROM answers WHERE id NOT LIKE 'top10:%' AND id NOT LIKE 'charts:%'; UPDATE foryou SET day = '2000-01-01' WHERE person = 'ada'");
  for (let n = 0; n < 6 && !Object.values(picksOf('ada')).some(pick => pick.key === 'genres:28'); n++) await cron(DEC + (106 + n / 4) * MIN);
  assert.ok(Object.values(picksOf('ada')).some(pick => pick.key === 'genres:28' && pick.name === 'Action movies for you'), JSON.stringify(picksOf('ada')));
  for (const [path, list] of genres) TMDB[path].genres = list;
  sql("DELETE FROM rows_cache WHERE person = '#tmdb' AND kind LIKE 'tmdb:%'; DELETE FROM answers WHERE id NOT LIKE 'top10:%' AND id NOT LIKE 'charts:%'; UPDATE foryou SET day = '2000-01-01' WHERE person = 'ada'"); for (let n = 0; n < 6 && !Object.values(picksOf('ada')).some(pick => pick.key === 'genres:18'); n++) await cron(DEC + (107 + n / 4) * MIN); await settle(DEC + 108 * MIN);
});
test('Pick back up looks at every show she left, not only the first few: a show Trakt’s Up Next lists needs no lookup, and TMDB is asked about four of the others at most', async () => {
  // Six shows last watched six weeks ago and more, newest first: the first three she is caught up on (TMDB says the last episode
  // out is the one she played), the last three Trakt lists under Up Next. Fargo, from before, is the most recent of all.
  const hubId = sql('SELECT id FROM hubs')[0].id, now_ = Math.floor(DEC / 1000), left = n => ({title: `Left Show ${n}`, ids: {imdb: `tt78000${n}`, tmdb: 7800 + n}});
  for (let n = 1; n <= 6; n++) sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'left-${n}', 'Left Show ${n}', 'Season 1 · Episode 1', ${now_ - (40 + n) * DAY}, 3000, 3000, '{"show":{"ids":{"tmdb":${7800 + n}}},"episode":{"season":1,"number":1}}')`);
  // Her Trakt connected for this (Up Next is Trakt's), and disconnected again after.
  trakt.expiresIn = 7 * 86400; await connect(); const history = trakt.history; trakt.history = [];
  trakt.upNext = [4, 5, 6].map(n => ({show: left(n), progress: {aired: 10, completed: 1}})); sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'next%' OR kind LIKE 'history%')");
  const asked = fake.tmdb.length;
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('pickup')}}));
  await cron(DEC + 108 * MIN); await settle(DEC + 110 * MIN);
  const row = fyOf('Ada').find(item => item.name === 'Pick back up'); assert.ok(row, JSON.stringify(fyOf('Ada').map(item => item.name)));
  // All three of Trakt's are in it, after Fargo, most recently watched first; none of the three she is caught up on.
  assert.equal(row.id, 'custom.aiohub_rows.series.foryou_upnext_60622-7804-7805-7806');
  const lookups = fake.tmdb.slice(asked).filter(where => /^tv\/\d+$/.test(where)); assert.ok(lookups.length <= 4, lookups.join());
  assert.ok(!lookups.some(where => /^tv\/780[456]$/.test(where)), 'a show Trakt already lists is not looked up');
  // As it was for what follows.
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); trakt.history = history; trakt.upNext = null;
  sql("DELETE FROM plays WHERE person = 'ada' AND item LIKE 'left-%'; DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'next%' OR kind LIKE 'history%')");
  // Without Trakt again the row is as the test before left it: Fargo alone.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('crew', 'genres', 'pickup')}})); await cron(DEC + 112 * MIN); await settle(DEC + 114 * MIN);
  assert.equal(fyOf('Ada').find(item => item.name === 'Pick back up').id, 'custom.aiohub_rows.series.foryou_upnext_60622');
});
test('Top 10 comes from FlixPatrol through AIOMetadata, every service charted there a candidate, and a chart the hub put in is taken out again; picks move on the next day', async () => {
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('top10')}}));
  await cron(DEC + 120 * MIN); await settle(DEC + 125 * MIN);
  // Each service with a chart of films or of shows in the world's file, one place each: Netflix's two and HBO Max's films.
  assert.deepEqual(fyOf('Ada').filter(item => item.source === 'flixpatrol').map(item => [item.id, item.type, item.name, item.metadata.countrySlug]).sort((a, b) => a[0].localeCompare(b[0])),
    [['flixpatrol.hbo-max.world.movie', 'movie', 'Top 10 movies on HBO Max in the world', 'world'], ['flixpatrol.netflix.world.movie', 'movie', 'Top 10 movies on Netflix in the world', 'world'], ['flixpatrol.netflix.world.series', 'series', 'Top 10 shows on Netflix in the world', 'world']]);
  // Right now takes the first, and her For you rows, with nothing else on, Right now's next: the third holds its stand-in.
  assert.deepEqual(Object.values(picksOf('ada')).filter(pick => pick.kind === 'top10').map(pick => pick.why.who).sort(), ['HBO Max', 'Netflix', 'Netflix']); assert.equal(picksOf('ada')['for-you-3'].kind, 'popular');
  // A chart lists everything, watched or not, whatever the setup is told to hide.
  assert.ok(fyOf('Ada').filter(item => item.source === 'flixpatrol').every(item => item.metadata.hideWatchedMdblist === false && item.metadata.hideWatchedTrakt === false));
  assert.deepEqual(fake.flix, ['global'], 'the charts are read once a day per hub (the world’s are global.json)');
  // So does the season, which is picked however much of it she has seen: eleven of the twelve here.
  const hubId = sql('SELECT id FROM hubs')[0].id;
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ${XMAS.slice(1).map(item => `('${hubId}', 'ada', 'xmas-${item.id}', '${item.title}', 'Movie', unixepoch() - 600 * 86400, 3000, 3000, '{"movie":{"ids":{"tmdb":${item.id}}}}')`).join(', ')}`);
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('seasonal')}})); await cron(DEC + 130 * MIN); await settle(DEC + 135 * MIN);
  assert.equal(picksOf('ada')['right-now'].key, 'seasonal:christmas', JSON.stringify(picksOf('ada'))); sql("DELETE FROM plays WHERE person = 'ada' AND item LIKE 'xmas-%'");
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: ['top10']}}));
  await cron(DEC + 150 * MIN); await settle(DEC + 155 * MIN);
  assert.ok(!catalogsOf('Ada').some(item => item.id.startsWith('flixpatrol.')), 'gone with the pick');
  // The next day what filled a place yesterday counts for less, so the places move on.
  const today = Object.values(picksOf('ada')).map(pick => pick.key);
  await cron(DEC + 86400e3); await cron(DEC + 86400e3 + 5 * MIN); await settle(DEC + 86400e3 + 10 * MIN);
  assert.deepEqual(JSON.parse(sql("SELECT before FROM foryou WHERE person = 'ada'")[0].before).slice(0, today.length), today);
  assert.notDeepEqual(Object.values(picksOf('ada')).map(pick => pick.key), today);
  // Back to following the hub's choice (her own empty list would keep every kind on whatever the hub mutes).
  await setPerson('ada', me => {const {forYouOff: _, ...settings} = me.settings; return {settings};}); sql("DELETE FROM plays WHERE item = 'fargo-s1e3'");
});
test('a fourth place holds nothing until it has a pick; a kind muted for the whole hub is picked for nobody', async () => {
  const day3 = DEC + 2 * 86400e3, hubNow = (await owner('GET', '/api/state')).body.hub, place = n => ({id: `for-you-${n}`, title: 'For you', kind: 'For you', source: 'Picked daily', origin: 'hub', on: true, core: true});
  await cron(day3); await cron(day3 + 5 * MIN); await settle(day3 + 10 * MIN);
  assert.equal(Object.values(picksOf('ben'))[0].kind, 'seasonal');
  // The hub's Home gets a fourth place and the hub mutes the season.
  assert.equal((await owner('PUT', '/api/hub', {...hubNow, rows: [...hubNow.rows, place(1), place(2), place(3), place(4)], defaults: {...hubNow.defaults, forYouOff: ['seasonal']}})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  // (Right now held the season, muted now: nothing there either.)
  assert.equal(fyOf('Ada').length, 3, 'nothing for the new place before its pick');
  await cron(day3 + 30 * MIN); await cron(day3 + 35 * MIN); await settle(day3 + 40 * MIN);
  assert.deepEqual(Object.keys(ownOf('ada')), ['for-you-1', 'for-you-2', 'for-you-3', 'for-you-4']); assert.equal(fyOf('Ada').length, Object.keys(picksOf('ada')).length);
  assert.ok(!Object.values(picksOf('ben')).some(pick => pick.kind === 'seasonal') && !Object.values(picksOf('ada')).some(pick => pick.kind === 'seasonal'), JSON.stringify(sql('SELECT person, day, sig FROM foryou')) + JSON.stringify([picksOf('ada'), picksOf('ben')]));
  const back = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...back, rows: hubNow.rows, defaults: hubNow.defaults})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
// Runs the cron from `time` (each person's day's picking) until everyone is picked for that day, then until their setups are in step.
const pickDay = async time => {
  const day = new Date(time).toISOString().slice(0, 10);
  for (let n = 0; n < 12 && sql(`SELECT 1 FROM foryou WHERE day != '${day}'`).length; n++) await cron(time + n * 5 * MIN);
  assert.deepEqual(sql(`SELECT person FROM foryou WHERE day != '${day}'`), []); await settle(time + 60 * MIN);
};
const keysOn = person => Object.values(picksOf(person)).map(pick => pick.key);
test('a change to someone’s places or kinds of pick is picked for on the next run at any hour; the day’s own picking still starts at five', async () => {
  const day4 = DEC + 3 * 86400e3, early = day4 - 3 * 60 * MIN;
  // The hub's Home went back to three places after the last picking: before five, both are picked for again on the next runs, as of that day.
  await cron(early); await cron(early + 5 * MIN); await settle(early + 10 * MIN);
  assert.deepEqual(sql('SELECT person, day FROM foryou ORDER BY person'), [{person: 'ada', day: '2026-12-03'}, {person: 'ben', day: '2026-12-03'}]);
  assert.deepEqual(Object.keys(picksOf('ada')), ['right-now', 'for-you-1', 'for-you-2', 'for-you-3']); assert.equal(fyOf('Ada').length, 4);
  // Nothing else changed: nobody is picked for again before five.
  const kept = sql('SELECT person, at FROM foryou ORDER BY person'); await cron(early + 40 * MIN); assert.deepEqual(sql('SELECT person, at FROM foryou ORDER BY person'), kept);
  // She keeps only because-you-watched: the next run picks for her alone, and the run after brings her setup in step.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('because')}}));
  await cron(early + 45 * MIN);
  assert.ok(Object.values(picksOf('ada')).every(pick => pick.kind === 'because'), JSON.stringify(picksOf('ada')));
  assert.deepEqual(sql("SELECT person, at FROM foryou WHERE person = 'ben'"), kept.filter(row => row.person === 'ben'), 'one person a run, and only who changed');
  // (Every kind of Right now's but Before a big release is off, and nothing is coming out: no Right now row.)
  await settle(early + 50 * MIN); assert.ok(fyOf('Ada').length === 3 && fyOf('Ada').every(item => /foryou_because_/.test(item.id)), JSON.stringify(fyOf('Ada').map(item => item.id)));
  assert.deepEqual(sql('SELECT person, day FROM foryou ORDER BY person'), [{person: 'ada', day: '2026-12-03'}, {person: 'ben', day: '2026-12-03'}], 'still as of that day');
  // At five the day's own picking comes as before.
  await cron(day4); await cron(day4 + 5 * MIN); await settle(day4 + 10 * MIN);
  assert.deepEqual(sql('SELECT person, day FROM foryou ORDER BY person'), [{person: 'ada', day: '2026-12-04'}, {person: 'ben', day: '2026-12-04'}]);
});
/* What the site says of a change being picked (worker/foryou.ts, pickingOf; data.ts, Picking): `due`, and when it is ready by (unix
   seconds), PICK_MARGIN after the run that fills it. The runs a test makes stand for the next ones: run n is n five-minute runs after
   the first to come, which runOf names from a time shown. */
const RUN = 300, MARGIN = 120, runAfter = at => Math.floor(at / RUN) * RUN + RUN;
const pickingOf = async (id, who = owner) => {const t = Math.floor(Date.now() / 1000); return {...(await who('GET', '/api/state')).body.hub.people.find(item => item.id === id).picking, t};};
const runOf = ({at, t}) => (at - MARGIN - runAfter(t)) / RUN;
// Whether their last pick was made for a place (it is in what the pick depended on: foryou.ts, placesOf).
const pickedFor = (id, place) => JSON.parse(sql(`SELECT sig FROM foryou WHERE person = '${id}'`)[0]?.sig || '[]')[2]?.includes(place) ?? false;
const SECOND_NOW = {id: 'right-now-2', title: 'Right now', kind: 'Right now', source: 'What’s going on in film', origin: 'own', on: true, core: true};
test('a change to someone’s rows is picked in the very next run, ahead of the steps with work, at the time the site said; never two runs in a row, so a second change two runs later', async () => {
  const day = DEC + 3 * 86400e3 + 120 * MIN, hubRows = (await owner('GET', '/api/state')).body.hub.rows, was = {};
  for (const id of ['ada', 'ben']) was[id] = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === id).rows;
  // (Any change still waiting from before is picked first.)
  for (let n = 0; n < 6 && sql("SELECT 1 FROM rows_cache WHERE kind = 'foryou_changed'").length; n++) await cron(day - (60 - n * 5) * MIN);
  await settle(day - 30 * MIN); assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'foryou_changed'"), []);
  // "Sync my watchlist too" has someone to look at (hearts, ahead of the day's picks): a change goes ahead of it all the same.
  sql("INSERT INTO favs (hub, person) VALUES ('elsewhere', 'p1'); INSERT INTO secrets (hub, owner, kind, value) VALUES ('elsewhere', 'p1', 'trakt-scrobble', 'x'), ('elsewhere', 'p1', 'upstream-aiom', 'x')");
  const matched = () => sql("SELECT checked FROM favs WHERE hub = 'elsewhere'")[0].checked > 0 || sql("SELECT 1 FROM runs WHERE job = 'failed:hearts'").length > 0;
  try {
    // Nothing of hers waits: what a change made now would get (Add row's toast says it), on a run's time and two minutes.
    const before = await pickingOf('ada'); assert.ok(!before.due && Number.isInteger(runOf(before)) && runOf(before) >= 0, JSON.stringify(before));
    await setPerson('ada', () => ({rows: [SECOND_NOW, ...hubRows]}));
    const ada = await pickingOf('ada'), herOwn = await pickingOf('ada', adaSite);
    assert.equal(ada.due, true); assert.equal(ada.late, undefined); assert.equal(ada.at, before.now ?? before.at, 'the time the toast said'); assert.equal(herOwn.at, ada.at, 'her own page says the same');
    assert.equal(sql("SELECT person FROM rows_cache WHERE kind = 'foryou_changed'").length, 1, 'her change is noted');
    // Ben's change comes after hers: two runs later, as the run after hers is the other steps' (and two more if his Trakt is read first).
    await setPerson('ben', me => ({rows: [SECOND_NOW, ...me.rows ?? hubRows]}));
    const ben = await pickingOf('ben'), first = runOf(await pickingOf('ada')), second = runOf(ben); assert.equal(ben.due, true); assert.ok(second >= first + 2, JSON.stringify([first, second]));
    // Hers is filled in the run its time names, never before, ahead of the watchlist's look. The run after it is the other steps': the
    // change step takes no run twice in a row (runs `changed`: the last it took); the day's step, when it has that run, takes a change
    // first. His is filled by the run his time names at the latest, never in hers.
    const took = () => sql("SELECT at FROM runs WHERE job = 'changed'")[0]?.at;
    for (let n = 0; n <= second; n++) {
      sql("UPDATE favs SET checked = 0 WHERE hub = 'elsewhere'; DELETE FROM runs WHERE job = 'failed:hearts'"); await cron(day + n * 5 * MIN);
      assert.equal(pickedFor('ada', 'right-now-2'), n >= first, `run ${n}: hers`); if (n <= first) assert.equal(pickedFor('ben', 'right-now-2'), false, `run ${n}: his`);
      if (n === first) {assert.equal(matched(), false, `run ${n}: the watchlist's look waits`); assert.equal(took(), (day + n * 5 * MIN) / 1000);}
      if (n === first + 1) assert.equal(took(), (day + first * 5 * MIN) / 1000, 'the run after is not the change step’s');
    }
    assert.ok(pickedFor('ben', 'right-now-2'), 'his by the run his time names');
    assert.equal((await pickingOf('ada')).due, undefined); assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'foryou_changed'"), [], 'the notes go with the picks');
    // Then their setups are brought in step, and the rest have their runs again.
    for (let n = 1; n < 6 && !matched(); n++) await cron(day + (second + n) * 5 * MIN);
    assert.ok(matched(), 'the watchlist had its look after');
  } finally {
    sql("DELETE FROM favs WHERE hub = 'elsewhere'; DELETE FROM secrets WHERE hub = 'elsewhere'; DELETE FROM runs WHERE job = 'failed:hearts'");
    for (const id of ['ada', 'ben']) await setPerson(id, () => ({rows: was[id]}));
    await settle(day + 60 * MIN); for (let n = 0; n < 4 && sql("SELECT 1 FROM rows_cache WHERE kind = 'foryou_changed'").length; n++) await cron(day + (70 + n * 5) * MIN);
    await settle(day + 90 * MIN);
  }
});
test('a pick that throws moves the time on and says it is taking longer; setups owed still go first, and the time counts them', async () => {
  const day = DEC + 3 * 86400e3 + 240 * MIN, hubRows = (await owner('GET', '/api/state')).body.hub.rows, was = (await owner('GET', '/api/state')).body.hub.people.find(item => item.id === 'ada').rows, picks = sql("SELECT picks FROM foryou WHERE person = 'ada'")[0].picks;
  const fault = () => sql("SELECT count FROM runs WHERE job = 'failed:changed'")[0]?.count ?? 0;
  try {
    await setPerson('ada', () => ({rows: [SECOND_NOW, ...hubRows]})); sql('DELETE FROM foryou_sync');
    // What she was picked before cannot be read (made so here): her pick throws.
    sql("UPDATE foryou SET picks = 'broken' WHERE person = 'ada'"); const said = await pickingOf('ada'); assert.equal(said.late, undefined);
    // (Her Trakt read first, when due, takes a run of its own: seen.ts.)
    for (let n = 0; n < 3 && !fault(); n++) await cron(day - (3 - n) * MIN); assert.equal(fault(), 1); assert.equal(pickedFor('ada', 'right-now-2'), false);
    const once = await pickingOf('ada'); assert.equal(once.due, true); assert.equal(once.late, true, 'taking longer'); assert.ok(once.at >= said.at, 'never sooner');
    // Again: the step rests ten minutes, and the time moves past that.
    await cron(day + 5 * MIN); assert.equal(fault(), 2); const rest = sql("SELECT at FROM runs WHERE job = 'failed:changed'")[0].at + 600;
    const twice = await pickingOf('ada'); assert.equal(twice.late, true); assert.ok(twice.at > said.at && twice.at >= Math.ceil(rest / RUN) * RUN + MARGIN, JSON.stringify([said, twice, rest]));
    assert.ok(twice.at > Math.floor(Date.now() / 1000), 'never a time gone by');
    // Each try counts against her change, a throw too; after TRIES (4) its note goes and the runs are the other steps' again (the day's
    // step picks for her among the rest).
    const note = () => sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'foryou_changed'")[0]?.items; assert.equal(JSON.parse(note()).tries, 2);
    sql("UPDATE rows_cache SET items = json_set(items, '$.tries', 3) WHERE person = 'ada' AND kind = 'foryou_changed'; UPDATE runs SET at = 0 WHERE job = 'failed:changed'");
    await cron(day + 10 * MIN); assert.equal(fault(), 3); assert.equal(JSON.parse(note()).tries, 4); sql("UPDATE runs SET at = 0 WHERE job = 'failed:changed'");
    await cron(day + 15 * MIN); assert.equal(note(), undefined, 'its note gone'); assert.equal(fault(), 0, 'given back without a try');
    // Right again, its rest over: picked, and no longer failing.
    sql(`UPDATE foryou SET picks = '${picks.replaceAll("'", "''")}' WHERE person = 'ada'; UPDATE runs SET at = 0 WHERE job IN ('failed:changed', 'failed:foryou')`);
    for (let n = 4; n < 8 && !pickedFor('ada', 'right-now-2'); n++) await cron(day + n * 5 * MIN);
    assert.ok(pickedFor('ada', 'right-now-2')); assert.equal(fault(), 0); await settle(day + 30 * MIN);
    // Setups owed (a hub flagged over seven minutes ago) go first: her change waits a run for them, and her time says so.
    await setPerson('ada', () => ({rows: was})); sql('UPDATE foryou_sync SET at = at - 600');
    const owed = await pickingOf('ada'), fills = runOf(owed); assert.ok(owed.due && fills >= 1, JSON.stringify(owed));
    for (let n = 0; n <= fills; n++) {
      await cron(day + (40 + n * 5) * MIN); if (!n) assert.deepEqual(sql('SELECT hub FROM foryou_sync'), [], 'the setups went first');
      assert.equal(pickedFor('ada', 'right-now-2'), n < fills, `run ${n}: still as it was until the run its time names`);
    }
  } finally {
    sql(`UPDATE foryou SET picks = '${picks.replaceAll("'", "''")}' WHERE person = 'ada' AND picks = 'broken'; DELETE FROM runs WHERE job IN ('failed:changed', 'failed:foryou')`);
    await setPerson('ada', () => ({rows: was})); for (let n = 0; n < 4 && sql("SELECT 1 FROM rows_cache WHERE kind = 'foryou_changed'").length; n++) await cron(day + (80 + n * 5) * MIN);
    await settle(day + 100 * MIN);
  }
});
test('Background work says how many Homes are picked for, from what is due, as the picking itself goes by', async () => {
  const jobs = async () => (await owner('GET', '/api/state')).body.hub.jobs, was = sql('SELECT person, day, sig FROM foryou');
  sql("UPDATE foryou SET day = strftime('%Y-%m-%d', 'now')");
  const all = await jobs(); assert.ok(all.everyone > 1 && all.picked >= 1 && all.picked <= all.everyone, JSON.stringify(all));
  // Someone's places changed (their sig no longer matches): one more still to do.
  sql("UPDATE foryou SET sig = 'other' WHERE person = 'ada'"); assert.deepEqual([(await jobs()).picked, (await jobs()).everyone], [all.picked - 1, all.everyone]);
  for (const row of was) sql(`UPDATE foryou SET day = '${row.day}', sig = '${row.sig.replaceAll("'", "''")}' WHERE person = '${row.person}'`);
});
test('a step that throws is passed over for a while, longer each time, and the ones after it have their runs', async () => {
  // What is going on in film can no longer be read: its step throws every time it is tried, ahead of For you.
  sql("INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', 'moments', 0, 'broken' FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET items = 'broken'");
  const was = sql("SELECT day FROM foryou WHERE person = 'ada'")[0].day; sql("UPDATE foryou SET day = '2000-01-01' WHERE person = 'ada'"); sql("DELETE FROM foryou_sync");
  for (let n = 0; n < 8 && sql("SELECT day FROM foryou WHERE person = 'ada'")[0].day === '2000-01-01'; n++) await cron(Date.UTC(2026, 11, 1, 7, n * 5));
  assert.notEqual(sql("SELECT day FROM foryou WHERE person = 'ada'")[0].day, '2000-01-01', 'picked for all the same'); assert.equal(sql("SELECT count FROM runs WHERE job = 'failed:moments'")[0].count, 2);
  // Right again: tried once its rest is over, and no longer counted as failing.
  sql("DELETE FROM rows_cache WHERE kind = 'moments'; UPDATE runs SET at = 0 WHERE job = 'failed:moments'");
  for (let n = 0; n < 6 && sql("SELECT 1 FROM runs WHERE job = 'failed:moments'").length; n++) await cron(Date.UTC(2026, 11, 1, 8, n * 5));
  assert.deepEqual(sql("SELECT job FROM runs WHERE job LIKE 'failed:%'"), []); sql(`UPDATE foryou SET day = '${was}' WHERE person = 'ada'`); await syncAll();
});
test('a save no page sends (closed, or the servers not answering) is sent by the cron; one its page sent leaves nothing to send', async () => {
  const due = () => sql('SELECT hub FROM foryou_sync').length, name = () => playerOf('Ada')[1].config.blurThumbs, state = async () => (await owner('GET', '/api/state')).body.hub;
  await syncAll(); assert.equal(due(), 0);
  const was = await state(), flip = !was.defaults.spoilers; assert.equal((await owner('PUT', '/api/hub', {...was, defaults: {...was.defaults, spoilers: flip}})).status, 200); assert.equal(due(), 1); assert.notEqual(name(), flip);
  for (let n = 0; n < 4 && due(); n++) await cron(); assert.equal(due(), 0); assert.equal(name(), flip);
  const now = await state(); assert.equal((await owner('PUT', '/api/hub', {...now, defaults: {...now.defaults, spoilers: !flip}})).status, 200); assert.equal(due(), 1); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(due(), 0); assert.equal(name(), !flip);
  // AIOMetadata down as the page sends it: still to be sent, and sent by the cron once it answers.
  const later = await state(); assert.equal((await owner('PUT', '/api/hub', {...later, defaults: {...later.defaults, spoilers: flip}})).status, 200); fake.setupsDown = true; try {assert.equal((await owner('POST', '/api/sync', {})).body.state, 'partial'); assert.equal(due(), 1); await cron(); assert.equal(due(), 1);} finally {fake.setupsDown = false;}
  // (The cron's try failed too, so the hub rests ten minutes: they are let pass.)
  sql("UPDATE rows_cache SET at = 0 WHERE kind = 'resend_rest'"); for (let n = 0; n < 8 && due(); n++) await cron(Date.UTC(2026, 0, 1, 3, n * 5)); assert.equal(due(), 0); assert.equal(name(), flip);
  const end = await state(); assert.equal((await owner('PUT', '/api/hub', {...end, defaults: {...end.defaults, spoilers: was.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('older watching has its turn in because-you-watched: two titles from months ago, a different two each day, read from deeper in her Trakt history', async () => {
  const day5 = DEC + 4 * 86400e3, day6 = DEC + 5 * 86400e3, OLD = {680: 'Pulp Fiction', 13: 'Forrest Gump', 949: 'Heat'};
  // Her Trakt: four titles this week, thirty more in the weeks before (each a few times), and three films months ago, past the
  // first hundred plays Trakt gives at once.
  trakt.expiresIn = 7 * 86400; await connect();
  // (Dated from day5, the time of the first pick: 'months ago' is against that.)
  const dated = days => new Date(day5 - Math.round(days * DAY) * 1000).toISOString(), play = (days, movie) => ({watched_at: dated(days), type: 'movie', movie});
  trakt.history = [play(1, MOVIE.inception), play(2, MOVIE.knight), {watched_at: dated(4), type: 'episode', episode: {season: 1, number: 2}, show: BB}, play(6, MOVIE.fight),
    ...Array.from({length: 120}, (_, n) => play(8 + Math.floor(n / 4) * 0.5, film(200 + Math.floor(n / 4)))), play(90, MOVIE.pulp), play(100, MOVIE.gump), play(120, MOVIE.heat)];
  const olderAsked = () => fake.tmdb.map(where => /^movie\/(\d+)\/recommendations$/.exec(where)?.[1]).filter(id => OLD[id]);
  const historyReads = () => trakt.reads.filter(read => read.where === '/sync/history' && !/start_at/.test(read.query ?? '')).length;
  // From nothing kept: neither her history nor TMDB's answers.
  sql("DELETE FROM rows_cache WHERE (person = 'ada' AND kind LIKE 'history%') OR person = '#tmdb'; DELETE FROM answers"); fake.tmdb = []; trakt.reads = [];
  await pickDay(day5);
  // Her four newest titles and two of the older ones seed rows: still six asks, and one for the newest title on her watchlist (TMDB
  // 603: its one Because, after hers). Trakt was read two pages deep for them, not more.
  const first = olderAsked(), recs = fake.tmdb.filter(where => /recommendations$/.test(where));
  assert.equal(new Set(first).size, 2, JSON.stringify(fake.tmdb)); assert.deepEqual([recs.length, recs.filter(where => where === 'movie/603/recommendations').length], [7, 1], JSON.stringify(fake.tmdb));
  assert.equal(historyReads(), 2);
  const names = Object.values(picksOf('ada')).map(pick => pick.name);
  // The next day another two: the one left out yesterday is among them.
  fake.tmdb = []; await pickDay(day6);
  const second = olderAsked();
  assert.deepEqual(second, Object.keys(OLD).filter(id => !first.includes(id)), JSON.stringify(fake.tmdb));
  // An older title's row can take a place (its own recency counts as a fixed share, not nothing); the row's name is as ever.
  names.push(...Object.values(picksOf('ada')).map(pick => pick.name));
  assert.ok(names.some(name => Object.values(OLD).some(title => name === `Because you watched ${title}`)), names.join(' / '));
  // At most three of a kind in a day's pick, places and options together.
  assert.ok([...Object.values(picksOf('ada')), ...JSON.parse(sql("SELECT pool FROM foryou WHERE person = 'ada'")[0].pool).options].filter(pick => pick.kind === 'because').length <= 3);
  // Where Because you watched looked is retired: a value saved before is still taken, and changes nothing.
  const sig = sql("SELECT sig FROM foryou WHERE person = 'ada'")[0].sig;
  await setPerson('ada', me => ({settings: {...me.settings, forYouBecause: 'any'}})); await cron(day6 + 62 * MIN);
  assert.equal(sql("SELECT sig FROM foryou WHERE person = 'ada'")[0].sig, sig, 'nobody is picked for again for it');
  await setPerson('ada', me => {const {forYouBecause: _, ...settings} = me.settings; return {settings};});
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); trakt.history = [];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'history%'");
});
test('something different: a well-liked movie genre she has not been watching, a new one each day, rated under a limit, and left out when switched off', async () => {
  const day6 = DEC + 5 * 86400e3, day7 = DEC + 6 * 86400e3, watched = ['878', '28', '80', '18'];
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('different')}}));
  await cron(day6 + 70 * MIN); await settle(day6 + 75 * MIN);
  const [pick] = Object.values(picksOf('ada')), row = fyOf('Ada')[0];
  assert.equal(pick.kind, 'different'); assert.match(pick.name, /^Something different: [A-Z][\w -]+ movies$/);
  const genre = /^custom\.aiohub_rows\.movie\.foryou_different_(\d+)$/.exec(row.id)?.[1];
  assert.equal(row.name, pick.name); assert.ok(genre && !watched.includes(genre), row.id);
  assert.ok(fake.searches.some(ask => ask.with_genres === genre && ask.sort_by === 'vote_average.desc' && ask['vote_count.gte'] === '1000' && ask.page === '1'), JSON.stringify(fake.searches.slice(-5)));
  // Under the Kids limit it is still picked, as TMDB is asked for rated titles, and from a genre that suits children.
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'kids'}}));
  await cron(day6 + 80 * MIN); await settle(day6 + 85 * MIN); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(Object.values(picksOf('ada'))[0].kind, 'different'); assert.equal(fyOf('Ada')[0].metadata.discover.params.certification, 'G|PG');
  assert.ok(['16', '12', '35', '10751', '14', '10402'].includes(fyOf('Ada')[0].metadata.discover.params.with_genres), fyOf('Ada')[0].metadata.discover.params.with_genres);
  // The next day another genre.
  await pickDay(day7);
  assert.equal(Object.values(picksOf('ada'))[0].kind, 'different'); assert.notEqual(Object.values(picksOf('ada'))[0].key, pick.key);
  // Switched off, it is picked no more.
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'all', forYouOff: ['different']}}));
  await cron(day7 + 70 * MIN); await settle(day7 + 75 * MIN);
  assert.ok(!Object.values(picksOf('ada')).some(item => item.kind === 'different') && !fyOf('Ada').some(item => /fy-different|foryou_different/.test(item.id)), JSON.stringify(picksOf('ada')));
});
test('with nothing new watched the places move on through what there is, not back and forth between two sets', async () => {
  // Nothing changes from day to day (the kind that changes each day is off): the last few days' picks count for less, the latest most.
  const days = [];
  for (let n = 7; n < 11; n++) {await pickDay(DEC + n * 86400e3); days.push(keysOn('ada').sort().join());}
  for (let n = 2; n < days.length; n++) assert.notEqual(days[n], days[n - 2], days.join(' / '));
  const before = JSON.parse(sql("SELECT before FROM foryou WHERE person = 'ada'")[0].before);
  assert.ok(before.length > 3 && before.length <= 12, JSON.stringify(before));
  await setPerson('ada', me => {const {forYouOff: _, ...settings} = me.settings; return {settings};});
});
const poolOf = person => JSON.parse(sql(`SELECT pool FROM foryou WHERE person = '${person}'`)[0]?.pool ?? '{}');
const detailOf = async (who = owner) => (await who('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').forYouDetail;
const place_ = (place, body, who = adaSite, person = 'ada') => who('POST', `/api/people/${person}/foryou/${place}`, body);
test('each pick keeps what it came from, and the day’s pick keeps its other options and why the other kinds have nothing', async () => {
  const day = DEC + 11 * 86400e3; await pickDay(day);
  const picks = picksOf('ada'), pool = poolOf('ada'), on = Object.values(picks).map(pick => pick.key);
  // Her Home says when her places were picked and the hour the day's picking starts.
  const mine = (await adaSite('GET', '/api/state')).body.hub;
  assert.equal(mine.forYouHour, 5); assert.equal(mine.people[0].pickedAt, sql("SELECT at FROM foryou WHERE person = 'ada'")[0].at);
  // A pick worked out from a title says which, and when she watched it; the kind's facts otherwise. The site words them.
  for (const pick of [...Object.values(picks), ...pool.options]) {
    if (pick.kind === 'because') {assert.equal(`Because you watched ${pick.why.title}`, pick.name); assert.ok(pick.why.seen > 0 && /^[ms]\d+$/.test(pick.seed), JSON.stringify(pick));}
    else if (pick.kind === 'crew') assert.ok(pick.why.who && pick.why.title && pick.seed, JSON.stringify(pick));
    else if (['genres', 'different', 'top10', 'new'].includes(pick.kind)) assert.ok(pick.why.title, JSON.stringify(pick));
  }
  // Every other option, three of a kind at most, none of them on a place (so the site can lay them out again by another order); and
  // each kind with nothing, with why.
  assert.ok(pool.options.length >= 5 && pool.options.length <= 3 * 12, JSON.stringify(pool.options.map(pick => pick.key)));
  assert.ok(!pool.options.some(pick => on.includes(pick.key))); assert.ok(Object.values(Object.groupBy(pool.options, pick => pick.kind)).every(of => of.length <= 3));
  // Each side's places and options come in its order of the kinds: one of each kind that has something, then round again.
  for (const order of [KINDS_IN_ORDER, NOW_IN_ORDER]) {
    const kinds = [...Object.values(picks), ...pool.options].map(pick => pick.kind).filter(kind => order.includes(kind)), firsts = [...new Set(kinds)];
    assert.deepEqual(firsts, order.filter(kind => firsts.includes(kind)), kinds.join());
  }
  assert.equal(pool.none.pickup, 'none', JSON.stringify(pool.none));
  // What it knew of what she has seen, as counts alone, so an odd pick can be explained later.
  assert.deepEqual(Object.keys(pool.went), ['seen', 'whole']); assert.ok(pool.went.seen > 0 && typeof pool.went.whole === 'boolean', JSON.stringify(pool.went));
  // The site is told the names, kinds and reasons, never what fills a row.
  const detail = await detailOf(adaSite);
  assert.deepEqual(Object.keys(detail.places), Object.keys(picks)); assert.deepEqual(detail.options.map(pick => pick.key), pool.options.map(pick => pick.key)); assert.deepEqual(detail.never, []);
  assert.ok(![...Object.values(detail.places), ...detail.options].some(pick => pick.params || pick.serve || pick.chart || pick.score !== undefined));
  // Ben, under the Kids limit, with nothing watched: every kind may be picked for him, but there is too little to go on, and none
  // of the Top 10s he could have is rated yet.
  const ben = poolOf('ben').none;
  assert.equal(ben.because, 'watching'); assert.equal(ben.top10, 'none'); assert.equal(ben.genres, 'watching');
});
test('an option goes in at once and as often as wanted, without asking TMDB, and the apps follow; never one on another row; hers or her manager’s', async () => {
  const day = DEC + 11 * 86400e3, before = picksOf('ada'), {options} = await detailOf(), option = options.at(-1);
  assert.equal((await place_('for-you-2', {use: option.key}, adaSite, 'ben')).status, 403);
  assert.equal((await place_('trending-movies', {use: option.key})).status, 400); assert.equal((await place_('for-you-2', {})).status, 400);
  fake.tmdb = []; assert.equal((await place_('for-you-2', {use: option.key})).status, 200);
  const after = picksOf('ada');
  assert.equal(after['for-you-2'].key, option.key); assert.deepEqual([after['for-you-1'], after['for-you-3']], [before['for-you-1'], before['for-you-3']]); assert.deepEqual(fake.tmdb, []);
  // What it held is among the options again, and counts as lately picked; the option it took is on a row now, so no other row can have it.
  assert.ok(poolOf('ada').options.some(pick => pick.key === before['for-you-2'].key) && !poolOf('ada').options.some(pick => pick.key === option.key));
  assert.equal(JSON.parse(sql("SELECT before FROM foryou WHERE person = 'ada'")[0].before)[0], before['for-you-2'].key);
  assert.equal((await place_('for-you-3', {use: option.key}, owner)).status, 409);
  assert.ok(!(await detailOf()).options.some(pick => Object.values(picksOf('ada')).some(on => on.key === pick.key)));
  // Her apps get it as they get any pick: the hub's setups are brought in step.
  assert.equal(sql('SELECT hub FROM foryou_sync').length, 1); await settle(day + 100 * MIN);
  assert.deepEqual(fyOf('Ada').map(item => item.name), Object.values(picksOf('ada')).map(pick => pick.name));
  // As often as wanted, by her or her manager.
  assert.equal((await place_('for-you-2', {use: before['for-you-2'].key}, owner)).status, 200); assert.equal(picksOf('ada')['for-you-2'].key, before['for-you-2'].key);
  await settle(day + 110 * MIN);
});
test('a row kept stays through the daily pick until let go; a kept pick that may no longer be used there is let go', async () => {
  const day = DEC + 12 * 86400e3; await pickDay(day);
  const low = (await detailOf()).options.at(-1);
  assert.equal((await place_('for-you-3', {use: low.key})).status, 200); await settle(day + 70 * MIN);
  // Keeping changes nothing in the apps.
  assert.equal((await place_('for-you-3', {keep: true})).status, 200); assert.equal(picksOf('ada')['for-you-3'].keep, true);
  assert.equal((await detailOf(adaSite)).places['for-you-3'].keep, true); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), []);
  await pickDay(day + 86400e3);
  assert.equal(picksOf('ada')['for-you-3'].key, low.key); assert.equal(picksOf('ada')['for-you-3'].keep, true);
  assert.ok(!Object.entries(picksOf('ada')).some(([place, pick]) => place !== 'for-you-3' && pick.key === low.key));
  // Choosing another option for a kept row keeps the row kept, with the new one.
  const other = (await detailOf()).options[0];
  assert.equal((await place_('for-you-3', {use: other.key})).status, 200); assert.deepEqual([picksOf('ada')['for-you-3'].key, picksOf('ada')['for-you-3'].keep], [other.key, true]);
  assert.equal((await place_('for-you-3', {use: low.key})).status, 200); await settle(day + 86400e3 + 70 * MIN);
  // Let go, it changes at the next daily pick.
  assert.equal((await place_('for-you-3', {keep: false})).status, 200); assert.equal(picksOf('ada')['for-you-3'].keep, undefined);
  await pickDay(day + 2 * 86400e3); assert.notEqual(picksOf('ada')['for-you-3'].key, low.key);
  // Kept, then its kind switched off: it goes, as any pick of a kind switched off.
  const kept = picksOf('ada')['for-you-1'];
  assert.equal((await place_('for-you-1', {keep: true})).status, 200);
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: [kept.kind]}})); await cron(day + 2 * 86400e3 + 70 * MIN);
  assert.ok(!Object.values(picksOf('ada')).some(pick => pick.kind === kept.kind || pick.keep), JSON.stringify(picksOf('ada')));
  assert.equal(poolOf('ada').none[kept.kind], 'off');
  await setPerson('ada', me => {const {forYouOff: _, ...settings} = me.settings; return {settings};}); await settle(day + 2 * 86400e3 + 75 * MIN);
});
test('“Not from this title again”: the row changes at once, and nothing is picked from that title until it counts again', async () => {
  const day = DEC + 15 * 86400e3; await pickDay(day);
  const [place, pick] = Object.entries(picksOf('ada')).find(([, item]) => item.seed);
  // A row not worked out from a title has no title to leave out.
  const plain = Object.keys(picksOf('ada')).find(other => !picksOf('ada')[other].seed);
  if (plain) assert.equal((await place_(plain, {never: true})).status, 409);
  assert.equal((await place_(place, {never: true})).status, 200);
  const now = picksOf('ada');
  assert.notEqual(now[place]?.key, pick.key); assert.notEqual(now[place]?.seed, pick.seed);
  assert.ok(!poolOf('ada').options.some(item => item.seed === pick.seed)); assert.equal(sql('SELECT hub FROM foryou_sync').length, 1);
  assert.deepEqual((await detailOf(adaSite)).never, [{seed: pick.seed, title: pick.why.title}]);
  await settle(day + 70 * MIN);
  // The next day it seeds nothing: no row, no option.
  await pickDay(day + 86400e3);
  assert.ok(![...Object.values(picksOf('ada')), ...poolOf('ada').options].some(item => item.seed === pick.seed), JSON.stringify([picksOf('ada'), poolOf('ada').options]));
  // It counts again, from the next pick.
  assert.equal((await adaSite('POST', '/api/people/ada/foryou/never', {seed: pick.seed})).status, 200);
  assert.deepEqual((await detailOf()).never, []);
});
// A run of the cron may go to other work first (Trakt sync, the day's Trakt and MDBList look, a few steps a run): runs until
// hers is picked for again.
const atOf = () => sql("SELECT at FROM foryou WHERE person = 'ada'")[0].at;
// (A pick is told from the one before by when it was made, to the second: so not within the second the one before was made in.)
const repick = async time => {const was = atOf(); await pause(1000 - Date.now() % 1000); for (let n = 0; n < 12 && atOf() === was; n++) await cron(time + n * MIN);};
test('rows fill from the top of the order of the kinds, round again when there are more rows than kinds; the setting is checked', async () => {
  const day = DEC + 17 * 86400e3; await pickDay(day);
  // Each row from the next kind in its side's order that has something today, one of each.
  const kinds = Object.values(ownOf('ada')).map(pick => pick.kind), none = poolOf('ada').none;
  assert.deepEqual(kinds, KINDS_IN_ORDER.filter(kind => !none[kind]).slice(0, 3), JSON.stringify([kinds, none])); assert.equal(picksOf('ada')['right-now'].kind, NOW_IN_ORDER.find(kind => !none[kind]));
  // A second Right now row, added from Add row: Right now's next kind, nothing on two rows, and both in her apps.
  const hubRows = (await owner('GET', '/api/state')).body.hub.rows, second = {id: 'right-now-2', title: 'Right now', kind: 'Right now', source: 'What’s going on in film', origin: 'own', on: true, core: true};
  await setPerson('ada', () => ({rows: [second, ...hubRows]})); await repick(day + 65 * MIN);
  // (Added at the top, as Add row puts it, so it is the first of them.)
  const nows = [picksOf('ada')['right-now-2'], picksOf('ada')['right-now']];
  assert.deepEqual(nows.map(pick => pick.kind), NOW_IN_ORDER.filter(kind => !none[kind]).slice(0, 2), JSON.stringify(picksOf('ada'))); assert.equal(new Set(Object.values(picksOf('ada')).map(pick => pick.key)).size, Object.keys(picksOf('ada')).length);
  await settle(day + 66 * MIN); assert.ok(nows.every(pick => fyOf('Ada').some(item => item.name === pick.name)), JSON.stringify(fyOf('Ada').map(item => item.name)));
  await setPerson('ada', () => ({rows: null}));
  // One moved to the top of the kinds from a title of hers fills the first row; Something different above it still comes after them.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOrder: ['different', 'crew', 'series', 'pickup', 'because', 'genres', 'seasonal', 'top10']}}));
  await repick(day + 70 * MIN);
  assert.equal(picksOf('ada')['for-you-1'].kind, 'crew', JSON.stringify(picksOf('ada')));
  // Two kinds on for three rows: round again from the top, a second of the first kind (another title), before any stand-in.
  await setPerson('ada', me => {const {forYouOrder: _, ...settings} = me.settings; return {settings: {...settings, forYouOff: only('because', 'crew')}};}); await repick(day + 71 * MIN);
  const two = Object.values(ownOf('ada'));
  assert.deepEqual(two.map(pick => pick.kind), ['because', 'crew', 'because'], JSON.stringify(two)); assert.notEqual(two[0].seed, two[2].seed);
  // A row kept stays and counts as its kind's row: with crew first now, the other two are crew's, then because's second.
  assert.equal((await place_('for-you-1', {keep: true})).status, 200);
  await setPerson('ada', me => ({settings: {...me.settings, forYouOrder: ['crew', 'series', 'pickup', 'because']}})); await repick(day + 72 * MIN);
  const kept = Object.values(ownOf('ada'));
  assert.deepEqual(kept.map(pick => [pick.kind, !!pick.keep]), [['because', true], ['crew', false], ['because', false]], JSON.stringify(kept)); assert.equal(kept[0].key, two[0].key);
  assert.equal((await place_('for-you-1', {keep: false})).status, 200);
  // Checked as it is saved: known kinds only, each once; the rest of the order is made up from the default.
  await setPerson('ada', me => ({settings: {...me.settings, forYouOrder: ['top10', 'bogus', 'top10']}}));
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').settings.forYouOrder, ['top10']);
  const me = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal((await owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, picks: me.picks, settings: {...me.settings, forYouBecause: 'sometimes'}, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status, 400);
  assert.equal((await owner('PUT', '/api/people/ada', {name: me.name, groupId: me.groupId, rows: me.rows, picks: me.picks, settings: {...me.settings, forYouOrder: 'top10'}, can: me.can, paused: me.paused, trakt: me.trakt, lists: me.lists, v: me.v})).status, 400);
  // Less of a kind (from a row's sheet) saves her order with it one step down, and she is picked for again under it.
  const less = ['series', 'pickup', 'crew', 'because', 'genres', 'seasonal', 'top10', 'different'], at = atOf();
  await setPerson('ada', me => ({settings: {...me.settings, forYouOrder: less}}));
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').settings.forYouOrder, less);
  await repick(day + 75 * MIN); assert.notEqual(atOf(), at);
  await setPerson('ada', me => {const {forYouOrder: _, forYouOff: _o, ...settings} = me.settings; return {settings};}); await cron(day + 80 * MIN); await settle(day + 85 * MIN);
});
test('a finished watch picks one row again within minutes, with what was just watched: the lowest not kept, once a title, a few times a day', async () => {
  const day = DEC + 18 * 86400e3, fresh = () => JSON.parse(sql("SELECT fresh FROM foryou WHERE person = 'ada'")[0].fresh);
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('because', 'crew')}})); await pickDay(day);
  const picking = async time => {for (let n = 0; n < 12 && fresh().due; n++) await cron(time + n * MIN);};
  const before = picksOf('ada'), dueNow = async () => {for (let i = 0; i < 40 && !fresh().due; i++) await pause(150); return fresh().due;};
  // She plays The Matrix to the end on her TV (95%): noted as finished, and the next run picks her lowest row again.
  await say('/Sessions/Playing', {ItemId: MATRIX, PositionTicks: 0}, 700); await pause(400);
  await say('/Sessions/Playing/Stopped', {ItemId: MATRIX, PositionTicks: 5700e7}); assert.ok(await dueNow(), JSON.stringify(fresh()));
  fake.tmdb = []; await picking(day + 70 * MIN);
  const after = picksOf('ada');
  assert.deepEqual([after['for-you-1'], after['for-you-2']], [before['for-you-1'], before['for-you-2']], 'only one row changes');
  assert.equal(after['for-you-3'].name, 'Because you watched The Matrix', JSON.stringify(after)); assert.equal(fresh().due, 0); assert.equal(fresh().at.length, 1);
  assert.ok(fake.tmdb.length + fake.flix.length <= 22, `${fake.tmdb.length} calls`);
  // What it held counts as lately picked; her apps get it as any pick, The Matrix Reloaded first.
  assert.equal(JSON.parse(sql("SELECT before FROM foryou WHERE person = 'ada'")[0].before)[0], before['for-you-3'].key);
  assert.equal(sql('SELECT hub FROM foryou_sync').length, 1); await settle(day + 75 * MIN);
  const row = fyOf('Ada').find(item => item.id === 'custom.aiohub_rows.movie.foryou_because_m603');
  assert.equal((await (await fetch(row.sourceUrl)).json()).metas[0].name, 'The Matrix Reloaded');
  // The same title finished again counts no more.
  const was = sql("SELECT picks, fresh FROM foryou WHERE person = 'ada'")[0];
  await say('/Sessions/Playing', {ItemId: MATRIX, PositionTicks: 0}, 700); await pause(400); await say('/Sessions/Playing/Stopped', {ItemId: MATRIX, PositionTicks: 5800e7}); await pause(800);
  await cron(day + 90 * MIN); assert.deepEqual(sql("SELECT picks, fresh FROM foryou WHERE person = 'ada'")[0], was);
  // Another title, with her lowest row kept: the row above it is the one picked again.
  assert.equal((await place_('for-you-3', {keep: true})).status, 200); const held = picksOf('ada');
  await say('/Sessions/Playing', {ItemId: OTHER, PositionTicks: 0}, 700); await pause(400); await say('/Sessions/Playing/Stopped', {ItemId: OTHER, PositionTicks: 5900e7}); assert.ok(await dueNow());
  await picking(day + 95 * MIN);
  const now = picksOf('ada'); assert.deepEqual([now['for-you-1'], now['for-you-3']], [held['for-you-1'], held['for-you-3']]); assert.equal(fresh().at.length, 2);
  assert.equal(now['for-you-2'].kind, 'crew'); assert.equal(now['for-you-2'].name, 'More from Lana Wachowski');
  await settle(day + 100 * MIN);
  // A few a day at most: past that a finish is let go, and nothing changes.
  sql(`UPDATE foryou SET fresh = json_set(fresh, '$.due', ${Math.floor(Date.now() / 1000)}, '$.at', json('[${[1, 2, 3].map(n => Math.floor(Date.now() / 1000) - n * 60).join(',')}]')) WHERE person = 'ada'`);
  const capped = picksOf('ada'); await picking(day + 105 * MIN);
  assert.deepEqual(picksOf('ada'), capped); assert.equal(fresh().due, 0); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), []);
  assert.equal((await place_('for-you-3', {keep: false})).status, 200);
  // A file that runs longer than listed (6000 seconds listed) is not finished by its share of the listed length. The sitting that
  // first plays past the listed end cannot know where the end is: no finish. The next one, left at 95% of the listed length, is
  // well short of where the first got to: no finish either. One that gets to within 5% of that point is.
  const LONGER = 'a1110100-0000-eaf7-78ff-ffffff090000', keptFresh = sql("SELECT fresh FROM foryou WHERE person = 'ada'")[0].fresh, calls = trakt.calls.length;
  const sit = async to => {sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE item = '${LONGER}'`); await say('/Sessions/Playing', {ItemId: LONGER, PositionTicks: 0}, 700); await pause(400); await say('/Sessions/Playing/Stopped', {ItemId: LONGER, PositionTicks: to * 1e7}); await pause(800);};
  await sit(6500); assert.deepEqual(sql(`SELECT over FROM plays WHERE item = '${LONGER}'`), [{over: 6500}]); assert.ok(!fresh().seen?.includes(LONGER) && !fresh().due, JSON.stringify(fresh()));
  await sit(5700); assert.ok(!fresh().seen?.includes(LONGER) && !fresh().due, JSON.stringify(fresh()));
  await sit(6400); assert.ok(await dueNow()); assert.ok(fresh().seen.includes(LONGER));
  assert.deepEqual(sql(`SELECT position, reached FROM sittings WHERE item = '${LONGER}' ORDER BY started`), [{position: 6500, reached: 0}, {position: 5700, reached: 6500}, {position: 6400, reached: 6500}]);
  // Taken away again, with the finish it noted, for the tests after.
  sql(`DELETE FROM plays WHERE item = '${LONGER}'; DELETE FROM sittings WHERE item = '${LONGER}'; UPDATE foryou SET fresh = '${keptFresh.replace(/'/g, "''")}' WHERE person = 'ada'`); trakt.calls.length = calls;
  await setPerson('ada', me => {const {forYouOff: _, ...settings} = me.settings; return {settings};}); await settle(day + 110 * MIN);
});
/* Downloads as interest (worker/rows.ts, interestOf): a title's file fetched with no sitting to go with it. Dee has no account
   and has played nothing: she downloaded two films and an episode, in London. */
const DEE = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false, name: 'Dee', groupId: 'mein'};
// A film's id on her server as AIOMetadata gives it by its IMDb id (here.ts, packed), as it does for most titles.
const imdbPacked = imdb => packedId(1, Number(imdb.slice(2))).replace(/^a112/, 'a111');
test('downloads are interest, never watched: someone who only downloads gets Because you downloaded, Recommended and New for you from them, Top 10 and New to stream for her country; nothing is watched or sent', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, day = DEC + 19 * 86400e3, now_ = Math.floor(Date.now() / 1000), metas = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  const had = new Set(sql("SELECT person || '/' || kind AS k FROM rows_cache WHERE kind IN ('recs', 'ahead')").map(row => row.k));
  assert.equal((await owner('PUT', '/api/people/dee', DEE)).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Dee')[1].config), [], 'nothing to go on yet');
  TMDB['tv/7990'] = {name: 'Fresh Show', genres: [], last_episode_to_air: {season_number: 2, episode_number: 3, air_date: ago(5).slice(0, 10)}, next_episode_to_air: null};
  const down = (item, title, detail, days) => `('${hubId}', 'dee', '${item.replace(/-/g, '')}', 'tv', ${now_ - days * DAY}, ${now_ - days * DAY}, '${title}', '${detail}', 1, 'London, GB')`;
  // (Fight Club by its IMDb id: TMDB is asked once which film that is.)
  TMDB['find/tt0137523'] = {movie_results: [{id: 550}], tv_results: []};
  sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, place) VALUES ${[down(packedId(1, 27205), 'Inception', 'Movie', 1), down(imdbPacked('tt0137523'), 'Fight Club', 'Movie', 3), down(packedId(4, 7990, 2, 1), 'Fresh Show', 'Season 2 · Episode 1', 2)].join(', ')}`);
  // On Activity as downloads, as ever (the rule is one: rows.ts, downloadRule).
  assert.deepEqual((await owner('GET', '/api/activity')).body.downloads.filter(row => row.person === 'dee').map(row => row.title), ['Inception', 'Fresh Show', 'Fight Club']);
  // Recommended and New for you can be filled for her now; Recently Watched cannot: she has watched nothing.
  await setPerson('dee', () => ({picks: {'new-for-you': true}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Dee')[1].config).map(row => row[0]).sort(), ['custom.aiohub_rows.all.upnext_new', 'custom.aiohub_rows.movie.recommended', 'custom.aiohub_rows.series.recommended']);
  // For you: Because you downloaded, from the newest first; the Top 10 and New to stream for the UK, where she downloaded.
  await setPerson('dee', me => ({settings: {...me.settings, forYouOff: only('because', 'top10', 'new')}}));
  await pickDay(day);
  // Right now: New to stream before the Top 10 in its order. For you: her two downloaded films, then a Top 10 (Right now's next).
  const picks = Object.values(picksOf('dee'));
  assert.deepEqual(Object.entries(picksOf('dee')).map(([place, pick]) => [place, pick.kind]), [['right-now', 'new'], ['for-you-1', 'because'], ['for-you-2', 'because'], ['for-you-3', 'top10']], JSON.stringify(picks));
  assert.deepEqual([picks[1].name, picks[1].why.how, picks[1].seed, picks[1].serve], ['Because you downloaded Inception', 'downloaded', 'm27205', 'foryou_because_m27205']); assert.equal(picks[2].name, 'Because you downloaded Fight Club');
  assert.match(picks[3].name, /^Top 10 (movies|shows) on Netflix in the UK$/); assert.deepEqual([picks[3].chart.cc, picks[3].chart.slug], ['gb', 'united-kingdom']); assert.ok(fake.flix.includes('united-kingdom'));
  assert.deepEqual([picks[0].name, picks[0].key, picks[0].why.title], ['New to stream', 'new:gb', 'the UK']);
  assert.ok(poolOf('dee').options.some(pick => pick.kind === 'top10'), JSON.stringify(poolOf('dee').options));
  // New to stream: films out to stream or buy at home in the UK in the last month, by that day.
  assert.ok(fyOf('Dee').some(item => item.id === 'custom.aiohub_rows.movie.foryou_new_gb'));
  const fresh = fake.searches.findLast(ask => ask.region === 'GB'), {'release_date.gte': from, 'release_date.lte': to, ...rest} = fresh;
  assert.deepEqual(rest, {with_release_type: '4|5', region: 'GB', sort_by: 'popularity.desc', 'vote_count.gte': '10', page: '1'}); assert.equal(Date.parse(to) - Date.parse(from), 30 * 86400e3);
  // The row the hub fills leaves out what she downloaded (Fight Club is among Inception's), as it does what was watched.
  const because = fyOf('Dee').find(item => item.id === 'custom.aiohub_rows.movie.foryou_because_m27205'), listed = await metas(because.sourceUrl);
  assert.ok(listed.length > 4 && !listed.includes('tmdb:550') && !listed.includes('tmdb:27205'), listed.join());
  // Recommended (worked out in the day's late runs here): from what she downloaded, less it.
  const late = n => Date.UTC(2026, 11, 20, 23, n % 58), recsOf = () => sql("SELECT 1 FROM rows_cache WHERE person = 'dee' AND kind = 'recs'").length;
  for (let n = 0; n < 30 && !recsOf(); n++) await cron(late(n));
  const recs = await metas(playerOf('Dee')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.movie.recommended').sourceUrl);
  assert.ok(recs.includes('tmdb:157336') && !recs.includes('tmdb:550') && !recs.includes('tmdb:27205'), recs.join());
  // New for you follows the show she downloaded: its newest episode, out five days ago, after the one she has.
  const aheadAt = () => sql("SELECT at FROM rows_cache WHERE person = 'dee' AND kind = 'ahead'")[0]?.at ?? 0, newRow = () => playerOf('Dee')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.upnext_new').sourceUrl;
  for (let n = 0; n < 30 && !(aheadAt() > 0); n++) await cron(late(30 + n));
  assert.deepEqual(await metas(newRow()), ['tmdb:7990']);
  // Once she has that episode too, it is not new to her (nor watched).
  sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, place) VALUES ${down(packedId(4, 7990, 2, 3), 'Fresh Show', 'Season 2 · Episode 3', 0.5)}; UPDATE rows_cache SET at = 0 WHERE person = 'dee' AND kind = 'ahead'`);
  for (let n = 0; n < 30 && !(aheadAt() > 0); n++) await cron(late(n));
  assert.deepEqual(await metas(newRow()), []);
  // Nothing of it is watched: no play, nothing to send to Trakt or MDBList, no Recently Watched.
  assert.deepEqual(sql("SELECT count(*) AS n FROM plays WHERE person = 'dee'"), [{n: 0}]); assert.deepEqual(sql("SELECT count(*) AS n FROM trakt_outbox WHERE person = 'dee'"), [{n: 0}]);
  assert.ok(!rowsOf(playerOf('Dee')[1].config).some(row => row[0] === 'custom.aiohub_rows.all.history'));
  // As it was for the tests after: what the late runs worked out for the others goes, and so does she.
  for (const row of sql("SELECT person, kind FROM rows_cache WHERE kind IN ('recs', 'ahead')")) if (!had.has(`${row.person}/${row.kind}`)) sql(`DELETE FROM rows_cache WHERE person = '${row.person}' AND kind = '${row.kind}'`);
  assert.equal((await owner('DELETE', '/api/people/dee')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('a title on a watchlist seeds one “Because it is on your watchlist” for anyone with one, never one they have seen, and after every Because from what they watched or downloaded: it has a place only when none of those fills it', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, day = DEC + 21 * 86400e3, now_ = Math.floor(Date.now() / 1000), was = {recent: lists.recent, watchlist: lists.watchlist};
  const savedOf = () => [...Object.values(picksOf('gus')), ...poolOf('gus').options].filter(pick => pick.why?.how === 'saved').map(pick => [pick.name, pick.seed]);
  const places = () => Object.entries(picksOf('gus')).filter(([place]) => place.startsWith('for-you')).map(([, pick]) => pick.why?.how ?? pick.kind);
  // Gus keeps an MDBList key (the one the stand-in takes): nothing watched there; on his watchlist, newest added first, Pulp Fiction,
  // Inception and The Matrix, each with something to suggest.
  const listed = (tmdb, imdb, title, days) => ({id: tmdb, mediatype: 'movie', imdb_id: imdb, title, watchlist_at: ago(days)});
  lists.recent = {movies: [], shows: [], episodes: []}; lists.watchlist = [listed(680, 'tt0110912', 'Pulp Fiction', 1), listed(27205, 'tt1375666', 'Inception', 2), listed(603, 'tt0133093', 'The Matrix', 3)];
  try {
    assert.equal((await owner('PUT', '/api/people/gus', {...DEE, name: 'Gus', settings: {forYouOff: only('because')}})).status, 200);
    assert.equal((await owner('POST', '/api/people/gus/mdblist', {key: 'ada-mdblist-key'})).status, 200);
    // Four films downloaded, two with something to suggest, Pulp Fiction among them: it seeds as a download, and is seen, so the
    // watchlist's one Because is the next title on it, never two. Both downloaded ones come first; the watchlist's has the place they leave.
    const down = (tmdb, title) => `('${hubId}', 'gus', '${packedId(1, tmdb).replace(/-/g, '')}', 'tv', ${now_ - DAY}, ${now_ - DAY}, '${title}', 'Movie', 1, '')`;
    sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, place) VALUES ${[down(155, 'The Dark Knight'), down(680, 'Pulp Fiction'), down(272, 'Batman Begins'), down(604, 'The Matrix Reloaded')].join(', ')}`);
    await pickDay(day);
    assert.deepEqual(places(), ['downloaded', 'downloaded', 'saved'], JSON.stringify(picksOf('gus'))); assert.deepEqual(savedOf(), [['Because Inception is on your watchlist', 'm27205']]);
    // Two more with something to suggest: the watchlist's has no place, nor is it among the day's three of its kind.
    sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, place) VALUES ${[down(550, 'Fight Club'), down(13, 'Forrest Gump')].join(', ')}`);
    await pickDay(day + 86400e3);
    assert.deepEqual(places(), ['downloaded', 'downloaded', 'downloaded'], JSON.stringify(picksOf('gus'))); assert.deepEqual(savedOf(), []);
  } finally {
    assert.equal((await owner('DELETE', '/api/people/gus')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
    Object.assign(lists, was);
  }
});
test('under a content limit every kind may be picked: a Top 10 is the hub’s, from the kids chart where her country has one, and counts only titles rated for the limit; one not rated yet is looked up for a later pick', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, day = DEC + 23 * 86400e3, now_ = Math.floor(Date.now() / 1000), metas = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  // Eve, under the Kids limit, downloaded a film in London.
  assert.equal((await owner('PUT', '/api/people/eve', {...DEE, name: 'Eve', settings: {limit: 'kids', forYouOff: only('top10')}})).status, 200);
  sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, place) VALUES ('${hubId}', 'eve', '${packedId(1, 27205).replace(/-/g, '')}', 'tv', ${now_ - DAY}, ${now_ - DAY}, 'Inception', 'Movie', 1, 'London, GB')`);
  sql("DELETE FROM rows_cache WHERE person = 'eve'");
  // Nothing rated yet: no Top 10 for her today, and its titles wait to be looked up.
  await pickDay(day);
  assert.ok(!Object.values(picksOf('eve')).some(pick => pick.kind === 'top10'), JSON.stringify(picksOf('eve'))); assert.equal(poolOf('eve').none.top10, 'none');
  const want = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'eve' AND kind = 'certs'")[0]?.items ?? '{"want": []}').want;
  assert.ok(want().some(item => item.id === 'tmdb:7650'), JSON.stringify(want()));
  // The cron step looks them up, a few a run: one run in six even with someone to pick for, so a busy day never holds them up.
  const had = want().length, half = Math.ceil(day / 1800e3) * 1800e3 + 25 * MIN; sql("UPDATE foryou SET day = '2000-01-01'"); await cron(half - 5 * MIN); assert.equal(want().length, had, 'a run that picks looks none up');
  await cron(half); assert.ok(want().length < had, 'one run in six does, ahead of the picks'); assert.ok(sql("SELECT 1 FROM foryou WHERE day = '2000-01-01'").length, 'with someone still to pick for');
  for (let n = 1; n < 60 && (want().length || sql("SELECT 1 FROM foryou WHERE day = '2000-01-01'").length); n++) await cron(half + n * 5 * MIN); await settle(half + 320 * MIN);
  assert.deepEqual(want(), []);
  // The next day: Netflix's kids films in the UK, served by the hub, and only the six rated for children: watched or not, as a chart is,
  // so she has it though she has seen three of them.
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ${[7650, 7651, 7652].map(id => `('${hubId}', 'eve', 'seen-${id}', 'Title ${id}', 'Movie', ${now_ - 500 * DAY}, 3000, 3000, '{"movie":{"ids":{"tmdb":${id}}}}')`).join(', ')}`);
  await pickDay(day + 86400e3);
  const top = Object.values(picksOf('eve')).find(pick => pick.kind === 'top10');
  assert.deepEqual([top?.name, top?.serve, top?.chart], ['Top 10 kids movies on Netflix in the UK', 'foryou_top10_united-kingdom_netflix_kids-movies', undefined], JSON.stringify(picksOf('eve')));
  const row = fyOf('Eve').find(item => item.id === 'custom.aiohub_rows.movie.foryou_top10_united-kingdom_netflix_kids-movies');
  assert.deepEqual(await metas(row.sourceUrl), [7650, 7651, 7652, 7653, 7654, 7655].map(id => `tmdb:${id}`)); assert.equal(row.metadata.hideWatchedMdblist, false);
  // No chart AIOMetadata reads ever reaches a setup under a limit.
  assert.ok(!catalogsOf('Eve').some(item => item.id.startsWith('flixpatrol.')));
  assert.equal((await owner('DELETE', '/api/people/eve')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('Recommended rows without Trakt: worked out once a day from what was watched, less what was watched or is on a watchlist; under a content limit only what is rated for it, Trakt’s own included', async () => {
  const get = async url => (await (await fetch(url)).json()).metas.map(item => item.id), hubId = sql('SELECT id FROM hubs')[0].id, NIGHT = Date.UTC(2027, 1, 1, 22, 5);
  const urlOf = (name, type) => playerOf(name)[1].config.catalogs.find(item => item.id === `custom.aiohub_rows.${type}.recommended`).sourceUrl, kept = () => sql("SELECT person, json_extract(items, '$.limit') AS made FROM rows_cache WHERE kind = 'recs' ORDER BY person");
  // Cy: no accounts at all, and nothing watched yet, so no rows of his own.
  assert.equal((await owner('PUT', '/api/people/cy', {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false, name: 'Cy', groupId: 'mein'})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(rowsOf(playerOf('Cy')[1].config), []);
  // He watched two films and a show here (three episodes of it: enough for it to seed, foryou.ts, seeding): the two rows and
  // Recently Watched come to his Home, the rows empty until worked out.
  const play = (ids, title, detail, ago, item = title) => `('${hubId}', 'cy', '${item}', '${title}', '${detail}', '${JSON.stringify(ids)}', unixepoch() - ${ago}, 3000, 3000)`;
  const bb = number => play({show: {ids: {tmdb: 1396, imdb: 'tt0903747'}}, episode: {season: 1, number}}, 'Breaking Bad', `Season 1 · Episode ${number}`, 300 + number - 1, `Breaking Bad ${number}`);
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, updated, position, duration) VALUES ${[play({movie: {ids: {tmdb: 27205, imdb: 'tt1375666'}}}, 'Inception', 'Movie', 100), play({movie: {ids: {tmdb: 155, imdb: 'tt0468569'}}}, 'The Dark Knight', 'Movie', 200),
    bb(1), bb(2), bb(3)].join(', ')}`);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Cy')[1].config), [['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', true], ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', true], ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', true]]);
  assert.deepEqual(await get(urlOf('Cy', 'movie')), []);
  // Ada, with her MDBList and no Trakt: a film she watched whose recommendations hold one already on her watchlist.
  await setPerson('ada', () => ({rows: null, picks: {}}));
  TMDB['movie/4242/recommendations'] = {results: [{id: 4243, title: 'On her list', vote_average: 7}, {id: 4244, title: 'Not on it', vote_average: 7}, {id: 4245, title: 'Adult', adult: true, vote_average: 7}]};
  lists.recent = {movies: [{last_watched_at: new Date(NIGHT - DAY * 1000).toISOString(), movie: {title: 'Seed', ids: {imdb: 'tt4242000', tmdb: 4242}}}], shows: [], episodes: []}; lists.watchlist = [{id: 4243, mediatype: 'movie', imdb_id: 'tt4243000', title: 'On her list'}];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'mdb%' OR kind = 'recs')");
  // Runs before the hour it starts at leave it be (the tests' own hour: RECS_HOUR in tests/run.sh; four in the morning otherwise).
  for (let n = 0; n < 30; n++) await cron(NIGHT + n * MIN);
  assert.deepEqual(kept(), []);
  // From then, a run with nothing else to do works out one person's rows: everyone with a Recommended row on, once.
  const late = n => Date.UTC(2027, 1, 1, 23, n % 58); for (let n = 0; n < 60 && kept().length < 3; n++) await cron(late(n));
  assert.deepEqual(kept(), [{person: 'ada', made: 'all'}, {person: 'ben', made: 'kids'}, {person: 'cy', made: 'all'}]);
  // His rows: TMDB's recommendations for each title he watched, one from each in turn, never one he watched, naming none of them.
  assert.deepEqual(await get(urlOf('Cy', 'movie')), [550, 272, 157336, 7100, 1124, 7101, 77, 7102, 49026, 7103, 7000, 7104, 7001, 7105, 7002, 7106, 7003, 7107, 7004, 7005].map(id => `tmdb:${id}`));
  assert.deepEqual(await get(urlOf('Cy', 'series')), Array.from({length: 10}, (_, n) => `tmdb:${7300 + n}`));
  assert.deepEqual(await get(urlOf('Cy', 'movie').replace(/\.json$/, '/skip=20.json')), []);
  // Hers leave out what is on her watchlist, and anything TMDB marks adult. Each person's are kept under their own name.
  const hers = await get(urlOf('Ada', 'movie')); assert.ok(hers.includes('tmdb:4244'), hers.join(' ')); assert.ok(!hers.includes('tmdb:4243') && !hers.includes('tmdb:4245') && !hers.includes('tmdb:4242'));
  assert.ok(!(await get(urlOf('Cy', 'movie'))).includes('tmdb:4244'));
  // Kept a day: later runs ask TMDB nothing more. The manager's Background work says when it last ran, and for how many.
  const asked = fake.tmdb.length; for (let n = 0; n < 3; n++) await cron(late(n)); assert.equal(fake.tmdb.length, asked);
  const jobs = (await owner('GET', '/api/state')).body.hub.jobs; assert.equal(jobs.recs, 3); assert.ok(jobs.recsAt > 0 && jobs.recsDue > 0);
  // Under a content limit, at once: nothing is listed that is not known to be rated for it, so nothing until the ratings are looked up.
  await setPerson('cy', me => ({settings: {...me.settings, limit: 'kids'}}));
  assert.deepEqual(await get(urlOf('Cy', 'movie')), []); assert.deepEqual(await get(urlOf('Cy', 'series')), []);
  const made = person => kept().find(row => row.person === person)?.made, until = async (person, limit) => {for (let n = 0; n < 60 && made(person) !== limit; n++) await cron(late(n)); assert.equal(made(person), limit);};
  fake.tmdb = []; await until('cy', 'kids');
  // Each title's US rating is asked of TMDB, a film and a show in turn. Kids: G and PG films (every rating a film carries must
  // pass), TV-PG and below. One with no US rating, or one TMDB did not answer for, is left out.
  assert.ok(fake.tmdb.includes('movie/7100/release_dates') && fake.tmdb.includes('tv/7300/content_ratings'), fake.tmdb.join(' '));
  assert.deepEqual(await get(urlOf('Cy', 'movie')), ['tmdb:7100', 'tmdb:1124']); assert.deepEqual(await get(urlOf('Cy', 'series')), ['tmdb:7300']);
  // Teens: PG-13 and TV-14 too. A rating looked up once is kept for him, and not asked for again.
  await setPerson('cy', me => ({settings: {...me.settings, limit: 'teen'}}));
  assert.deepEqual(await get(urlOf('Cy', 'movie')), ['tmdb:157336', 'tmdb:7100', 'tmdb:1124']); assert.deepEqual(await get(urlOf('Cy', 'series')), ['tmdb:7300', 'tmdb:7302']);
  fake.tmdb = []; sql("DELETE FROM answers WHERE id LIKE 'filmCert:%' OR id LIKE 'showCert:%'"); await until('cy', 'teen');
  assert.ok(!fake.tmdb.includes('movie/7100/release_dates') && !fake.tmdb.includes('movie/550/release_dates'), fake.tmdb.join(' '));
  assert.deepEqual(await get(urlOf('Cy', 'movie')), ['tmdb:157336', 'tmdb:7100', 'tmdb:1124']);
  // With Trakt connected the rows are Trakt's own and what was worked out as one: one of Trakt's, then one of the hub's, in turn.
  // Under a limit the same list is listed only as far as it is rated for it (the hub's own check).
  trakt.expiresIn = 7 * 86400; await connect();
  assert.deepEqual((await get(urlOf('Ada', 'movie'))).slice(0, 3), ['tt9000001', hers[0], 'tt9000002']);
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'kids'}}));
  assert.ok(!(await get(urlOf('Ada', 'movie'))).some(id => /^tt90000/.test(id)), 'none of Trakt’s before it is rated');
  await until('ada', 'kids');
  const rated = await get(urlOf('Ada', 'movie')); assert.equal(rated[0], 'tt9000001'); assert.ok(!rated.includes('tt9000002'));
  // Both rows taken off a Home: what was kept for them goes, and is not worked out again.
  await setPerson('cy', () => ({picks: {'recommended-movies': false, 'recommended-series': false}}));
  for (let n = 0; n < 12 && made('cy'); n++) await cron(late(n)); assert.equal(made('cy'), undefined);
  await setPerson('ada', me => {const {limit: _, ...settings} = me.settings; return {settings};}); assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  assert.equal((await owner('DELETE', '/api/people/cy')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'cy'"), []);
});
/* How the two Recommended rows put their sources together (worker/mix.ts), as the functions themselves: read as they are. */
test('Recommended, as worked out: a title more of her latest titles suggest comes first, then each in turn; Trakt’s and the hub’s as one: what both suggest first, then one of each in turn, each once', {skip: !process.features.typescript}, async () => {
  const {blended, mixed} = await import('../worker/mix.ts'), t = (n, type = 'movie') => ({id: `tmdb:${n}`, type, name: `T${n}`, tmdb: n}), ids = list => list.map(item => item.id);
  // Three seeds, newest first. 30 is suggested by all three and 20 by two: they lead, 30 first; the rest keep the turn order.
  assert.deepEqual(ids(blended([[t(10), t(11), t(20), t(30)], [t(20), t(21), t(30)], [t(30), t(31)]], 60)), ['tmdb:30', 'tmdb:20', 'tmdb:10', 'tmdb:11', 'tmdb:21', 'tmdb:31']);
  // No title in two lists: the turn order, as before; at most `most`, and a title twice in one list counts once.
  assert.deepEqual(ids(blended([[t(1), t(2)], [t(3), t(4)]], 60)), ['tmdb:1', 'tmdb:3', 'tmdb:2', 'tmdb:4']); assert.deepEqual(ids(blended([[t(1), t(2), t(3)], [t(4)]], 2)), ['tmdb:1', 'tmdb:4']);
  assert.deepEqual(ids(blended([[t(1), t(1), t(2)], [t(2)]], 60)), ['tmdb:2', 'tmdb:1']);
  // Trakt names a title by its IMDb id, the hub by TMDB's: the same title when either matches. What both suggest leads, in
  // Trakt's order and under Trakt's id; then Trakt's, the hub's, in turn; the longer list's rest at the end.
  const trakt = n => ({id: `tt900000${n}`, type: 'movie', name: `F${n}`, tmdb: 9000 + n});
  assert.deepEqual(ids(mixed([trakt(1), trakt(2), trakt(3), trakt(4)], [t(9001 + 50), t(9004), t(9002), t(60), t(61), t(62)])), ['tt9000002', 'tt9000004', 'tt9000001', 'tmdb:9051', 'tt9000003', 'tmdb:60', 'tmdb:61', 'tmdb:62']);
  // Either list empty: the other as it is.
  assert.deepEqual(ids(mixed([], [t(1), t(2)])), ['tmdb:1', 'tmdb:2']); assert.deepEqual(ids(mixed([trakt(1), trakt(2)], [])), ['tt9000001', 'tt9000002']);
});
test('Recommended with Trakt: both lists as one, what both suggest first; Trakt’s leaves out what she watched (here too, a moment ago), downloaded or listed; under a limit the same order, less what does not fit', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, get = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  trakt.expiresIn = 7 * 86400; await connect(); await syncAll();
  const url = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.movie.recommended').sourceUrl;
  // Trakt recommends six films. What the day's step kept for her: four titles worked out (the third of Trakt's among them), and
  // what she watched or listed as it saw it (Trakt's second by its IMDb id, its fourth by TMDB's).
  const recommended = READS['/recommendations/movies']; READS['/recommendations/movies'] = Array.from({length: 6}, (_, n) => film(n + 1));
  const t = n => ({id: `tmdb:${n}`, type: 'movie', name: `T${n}`, tmdb: n}), keep = (limit, certs = {}) => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'recs', unixepoch(), '${JSON.stringify({limit, movie: [t(5001), t(9003), t(5002), t(5003)], series: [], certs, seen: ['tt9000002', 'movie:9004'], ran: 1})}')
    ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
  keep('all'); sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind = 'movies' OR kind LIKE 'movies.%')");
  assert.deepEqual(await get(url), ['tt9000003', 'tt9000001', 'tmdb:5001', 'tt9000005', 'tmdb:5002', 'tt9000006', 'tmdb:5003']);
  // She finishes Trakt's fifth here (her Trakt sync is off, so Trakt never hears): it leaves at once, with no call to anyone.
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, updated, position, duration) VALUES ('${hubId}', 'ada', 'Film 5 here', 'Film 5', 'Movie', '${JSON.stringify({movie: {ids: {tmdb: 9005, imdb: 'tt9000005'}}})}', unixepoch() - 60, 3000, 3000)`);
  const reads = trakt.reads.length, asked = fake.tmdb.length;
  assert.deepEqual(await get(url), ['tt9000003', 'tt9000001', 'tmdb:5001', 'tt9000006', 'tmdb:5002', 'tmdb:5003']);
  assert.equal(trakt.reads.length, reads, 'Trakt’s page was read a moment ago'); assert.equal(fake.tmdb.length, asked);
  // Under the Teens limit: the same order, less the one rated above it (Trakt's sixth) and the one not rated yet (the hub's 5003).
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'teen'}}));
  keep('teen', {m9003: 'PG', m9001: 'PG-13', m5001: 'G', m9006: 'R', m5002: 'PG'});
  assert.deepEqual(await get(url), ['tt9000003', 'tt9000001', 'tmdb:5001', 'tmdb:5002']);
  await setPerson('ada', me => {const {limit: _, ...settings} = me.settings; return {settings};});
  // A show she dropped or hid on Trakt, and a title she said not to pick from, leave both lists as they are read, with no call either.
  keep('all'); const told = sql("SELECT never FROM foryou WHERE person = 'ada'")[0]?.never ?? '[]';
  sql(`UPDATE foryou SET never = '[{"seed":"m9001","title":"F1"},{"seed":"m5002","title":"T5002"}]' WHERE person = 'ada'`);
  assert.deepEqual(await get(url), ['tt9000003', 'tt9000006', 'tmdb:5001', 'tmdb:5003']); sql(`UPDATE foryou SET never = '${told}' WHERE person = 'ada'`);
  const shows = url.replace('/movie/', '/series/'), s = n => ({id: `tmdb:${n}`, type: 'series', name: `S${n}`, tmdb: n});
  sql(`UPDATE rows_cache SET items = json_set(items, '$.series', json('${JSON.stringify([s(5101), s(5102), s(5103)])}')) WHERE person = 'ada' AND kind = 'recs'`);
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'hidden', unixepoch(), '["series:5102","tt0903747"]') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
  assert.deepEqual(await get(shows), ['tmdb:5101', 'tmdb:5103']); sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'hidden'");
  // Without Trakt the row is what was worked out, as it was, less what she has finished since.
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); keep('all');
  assert.deepEqual(await get(url), ['tmdb:5001', 'tmdb:9003', 'tmdb:5002', 'tmdb:5003']);
  sql(`UPDATE plays SET ids = '${JSON.stringify({movie: {ids: {tmdb: 5002}}})}' WHERE person = 'ada' AND item = 'Film 5 here'`); assert.deepEqual(await get(url), ['tmdb:5001', 'tmdb:9003', 'tmdb:5003']);
  READS['/recommendations/movies'] = recommended; sql("DELETE FROM plays WHERE person = 'ada' AND item = 'Film 5 here'; DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'recs'");
});
/* What a person has seen (worker/seen.ts): the one set every row that suggests something leaves out. */
test('what she has seen is one set: all Trakt has as watched, read a few pages a run ahead of her pick, everything ever finished here, by IMDb or TMDB id; a film marked unwatched since is not in it; reading it asks nobody', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, now_ = Math.floor(Date.now() / 1000), day = Date.UTC(2027, 2, 1, 5, 5);
  const address = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0], row = async () => (await (await fetch(`${address}/catalog/movie/foryou_because_m27205.json`)).json()).metas.map(item => item.id);
  const kept = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'seen'")[0]?.items ?? 'null'), due = () => sql("UPDATE foryou SET day = '2000-01-01' WHERE person = 'ada'"), picked = () => sql("SELECT day FROM foryou WHERE person = 'ada'")[0].day !== '2000-01-01';
  const was = {history: trakt.history, movies: trakt.watchedMovies, shows: trakt.watched}, watched = () => trakt.reads.filter(read => read.where.startsWith('/sync/watched'));
  const until = async (done, n = 0) => {for (; n < 12 && !done(); n++) {trakt.reads.length = 0; await cron(day + n * 5 * MIN);} assert.ok(done(), JSON.stringify(kept()).slice(0, 300));};
  try {
    trakt.expiresIn = 7 * 86400; await connect(); await syncAll();
    // Trakt has 850 films of hers as watched, the last of them one Inception's recommendations hold; none of it is in her history's
    // newest pages. A show there has the same TMDB number as another film those hold, and is not that film.
    trakt.history = []; trakt.watchedMovies = [...Array.from({length: 849}, (_, n) => ({last_watched_at: ago(900 + n), movie: {title: `Old ${n}`, ids: {tmdb: 400000 + n, imdb: `tt88${100000 + n}`}}})), {last_watched_at: ago(2000), movie: {title: 'Title 7003', ids: {tmdb: 7003, imdb: 'tt7007003'}}}];
    trakt.watched = [{last_watched_at: ago(700), show: {title: 'Same Number', ids: {trakt: 1, tmdb: 7002}}, seasons: []}];
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind = 'seen')"); sql("DELETE FROM foryou_sync");
    // Not read yet: the row reads her history first, as it always did, and leaves out what it knows.
    trakt.reads.length = 0; assert.ok((await row()).includes('tmdb:7003')); assert.ok(trakt.reads.some(read => read.where === '/sync/history')); assert.equal(watched().length, 0);
    // Her turn: eight pages in one run, and the pick waits; the rest in the next, then the pick.
    due(); await until(() => kept()?.read); assert.equal(watched().length, 8); assert.ok(!picked() && !kept().trakt, 'picked for once it is whole');
    await until(() => kept()?.trakt, 1); assert.equal(kept().trakt.length, 851); assert.ok(!kept().read); assert.ok(kept().trakt.includes('m7003tt7007003') && kept().trakt.includes('s7002'));
    await until(picked, 2); assert.equal(watched().length, 0);
    // The row leaves it out from then on, and asks Trakt nothing for it, however old what is kept of her history is.
    sql("UPDATE rows_cache SET at = 0 WHERE person = 'ada' AND kind LIKE 'history%'"); trakt.reads.length = 0; lists.reads = []; let has = await row();
    assert.ok(!has.includes('tmdb:7003') && has.includes('tmdb:7002'), has.join()); assert.deepEqual(trakt.reads, []); assert.deepEqual(lists.reads, []);
    // Once a day: the next pick reads none of it again.
    due(); await until(picked, 3); assert.equal(watched().length, 0); sql("UPDATE rows_cache SET at = at - 72001 WHERE person = 'ada' AND kind = 'seen'"); due(); await until(() => watched().length || picked(), 4); assert.equal(watched().length, 8); await until(picked, 6);
    // She marks it unwatched in an app: not seen any more, though Trakt's list still has it; nor once that is read again.
    sql(`INSERT INTO sent (hub, person, place, play, at) VALUES ('${hubId}', 'ada', 'here', 'u:movie/7003', ${now_ + 5})`); assert.ok((await row()).includes('tmdb:7003'));
    sql("UPDATE rows_cache SET at = at - 72001 WHERE person = 'ada' AND kind = 'seen'"); due(); await until(picked, 0); assert.ok(!kept().trakt.includes('m7003tt7007003') && kept().trakt.length === 850); assert.ok((await row()).includes('tmdb:7003'));
    // Watched again after that: seen.
    sql(`UPDATE sent SET at = ${now_ - 86400 * 3000} WHERE person = 'ada' AND play = 'u:movie/7003'`); sql("UPDATE rows_cache SET at = at - 72001 WHERE person = 'ada' AND kind = 'seen'"); due(); await until(picked, 0); assert.ok(!(await row()).includes('tmdb:7003'));
    // Trakt not answering: what was kept stays, the pick goes on, and it is tried again an hour later, not each run.
    sql("UPDATE rows_cache SET at = at - 72001 WHERE person = 'ada' AND kind = 'seen'"); due(); trakt.refuseReads = true; await until(picked, 0); trakt.refuseReads = false; waited(); assert.ok(kept().tried && kept().trakt.length === 851); assert.ok(!(await row()).includes('tmdb:7003'));
    // Picked for, she has no turn till tomorrow: a run with nobody to pick for reads them again once the hour is over, not before.
    // Someone whose Trakt is gone since is first in line, and holds nobody up.
    const gone = () => sql("SELECT items FROM rows_cache WHERE person = 'ben' AND kind = 'seen'")[0]?.items ?? '', hadBen = gone(), hour = seconds => sql(`UPDATE rows_cache SET items = json_set(items, '$.tried', ${now_} - ${seconds}) WHERE person = 'ada' AND kind = 'seen'`);
    sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ben', 'seen', unixepoch(), '{"tmdb":{},"tried":1}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`);
    const runs = async (done, from) => {const reads = []; for (let n = 0; n < 12 && !done(); n++) {trakt.reads.length = 0; await cron(day + (from + n) * 5 * MIN); reads.push(...watched());} assert.ok(done(), JSON.stringify([kept(), gone()]).slice(0, 300)); return reads.length;};
    hour(3000); assert.equal(await runs(() => !JSON.parse(gone()).tried, 12), 0); assert.ok(kept().tried, 'not before the hour');
    hour(3700); sql(`UPDATE rows_cache SET items = json_set(items, '$.tried', 1) WHERE person = 'ben' AND kind = 'seen'`); assert.ok(await runs(() => !kept().tried && !kept().read && !JSON.parse(gone()).tried, 24) > 8);
    assert.ok(picked() && kept().trakt.length === 851 && !kept().read, JSON.stringify(kept()).slice(0, 200));
    if (hadBen) sql(`UPDATE rows_cache SET items = '${hadBen}' WHERE person = 'ben' AND kind = 'seen'`); else sql("DELETE FROM rows_cache WHERE person = 'ben' AND kind = 'seen'");
    // Trakt disconnected: nothing of it is kept.
    assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.equal(kept(), null); assert.ok((await row()).includes('tmdb:7003'));
    // Here: a film finished long ago, behind four hundred plays since; one known only by its IMDb id, once its TMDB id is found.
    sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT '${hubId}', 'ada', 'seen-' || i, 'Many', 'Season 1 · Episode ' || i, ${now_ - 400 * DAY} + i, 3000, 3000, '{"show":{"ids":{"tmdb":880001}},"episode":{"season":1,"number":' || i || '}}' FROM n`);
    sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'seen-old', 'Title 7004', 'Movie', ${now_ - 600 * DAY}, 3000, 3000, '{"movie":{"ids":{"tmdb":7004}}}'), ('${hubId}', 'ada', '${pack('movie', 'tt7007005')}', 'Title 7005', 'Movie', ${now_ - 500 * DAY}, 3000, 3000, NULL)`);
    TMDB['find/tt7007005'] = {movie_results: [{id: 7005}], tv_results: []}; has = await row(); assert.ok(!has.includes('tmdb:7004') && has.includes('tmdb:7005'), has.join());
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'seen'"); fake.tmdb = []; due(); await until(() => kept()?.tmdb.tt7007005, 0); assert.ok(picked() && fake.tmdb.includes('find/tt7007005')); assert.ok(!(await row()).includes('tmdb:7005'));
    // Kept for her, not only among the hub's answers of the last days; more of them than a run looks up are done in the runs after.
    sql("DELETE FROM answers WHERE id LIKE 'find:%'"); assert.ok(!(await row()).includes('tmdb:7005'));
    sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration) VALUES ${Array.from({length: 12}, (_, n) => `('${hubId}', 'ada', '${pack('movie', `tt78${10000 + n}`)}', 'Found ${n}', 'Movie', ${now_ - 700 * DAY}, 3000, 3000)`).join(', ')}`);
    for (let n = 0; n < 12; n++) TMDB[`find/tt78${10000 + n}`] = {movie_results: [{id: 780000 + n}], tv_results: []};
    sql("UPDATE rows_cache SET at = at - 72001 WHERE person = 'ada' AND kind = 'seen'"); due(); await until(() => Object.keys(kept().tmdb).length >= 13, 0); assert.equal(kept().left, 0);
  } finally {
    Object.assign(trakt, {history: was.history, watchedMovies: was.movies, watched: was.shows, refuseReads: false}); waited();
    sql("DELETE FROM plays WHERE person = 'ada' AND (item LIKE 'seen-%' OR title LIKE 'Found %' OR title = 'Title 7005'); DELETE FROM sent WHERE person = 'ada' AND play = 'u:movie/7003'; DELETE FROM rows_cache WHERE person = 'ada' AND (kind = 'seen' OR kind LIKE 'history%'); DELETE FROM foryou_sync");
  }
});
/* Home freshness (worker/turn.ts): the first page of Recommended and of a Because you watched row turns four times a day. The
   tests' requests say the time with x-test-ago; without it nothing turns in the test run (turn.ts, turnTime), which is why every
   other test reads these rows in their own order. */
test('Recommended and Because you watched show a different block of their first page in each six hours, by hub, person and row; nothing is added or taken out, page two stays, ordered rows never turn, and under a limit only what fits is turned', {skip: !process.features.typescript}, async () => {
  const {hashOf, startOf, turnKey, turnTime} = await import('../worker/turn.ts'), hubId = sql('SELECT id FROM hubs')[0].id, PART = 6 * 3600, B = Math.floor(Date.now() / 1000 / PART);
  // The middle of the kth six hours from now's, as seconds ago; and a page as it is at that time.
  const agoOf = k => String(Math.floor(Date.now() / 1000) - ((B + k) * PART + PART / 2)), timeOf = k => (B + k) * PART + PART / 2;
  const ids = async (url, k) => (await (await fetch(url, {headers: k === undefined ? {} : {'x-test-ago': agoOf(k)}})).json()).metas.map(item => item.id);
  const turn = (page, start) => [...page.slice(start), ...page.slice(0, start)], startFor = (person, type, id, length, k) => startOf(length, turnKey(hubId, person, type, id), timeOf(k));
  // The time a page turns by: now on a real site, whatever a request says; in the test run only what the request says.
  const now_ = Math.floor(Date.now() / 1000);
  assert.ok(Math.abs(turnTime({}, null) - now_) <= 2); assert.ok(Math.abs(turnTime({}, '86400') - now_) <= 2, 'a real site never reads the header');
  assert.equal(turnTime({TEST_WHERE: '1'}, null), null); assert.equal(turnTime({TEST_WHERE: '1'}, 'soon'), null); assert.ok(Math.abs(turnTime({TEST_WHERE: '1'}, '0') - now_) <= 2); assert.ok(Math.abs(turnTime({TEST_WHERE: '1'}, '600') - (now_ - 600)) <= 2);
  // Blocks of seven on a full page, a third of a shorter one, none under six titles; the same row for two people leads differently
  // where their hash differs (these two literal ones do).
  assert.deepEqual([0, 1, 2].map(k => startOf(20, 'k', k * PART)).sort((a, b) => a - b), [0, 7, 14]); assert.deepEqual([0, 1, 2].map(k => startOf(12, 'k', k * PART)).sort((a, b) => a - b), [0, 4, 8]); assert.equal(startOf(5, 'k', PART), 0);
  assert.notEqual(hashOf(turnKey('hub', 'tia', 'movie', 'recommended')) % 3, hashOf(turnKey('hub', 'vic', 'movie', 'recommended')) % 3);
  // Two people with nothing connected. The second is the first pal-<n> whose Recommended Movies lead differently from Tia's in
  // this hub (its id is new each run), so the two always differ.
  const hOf = person => hashOf(turnKey(hubId, person, 'movie', 'recommended')) % 3, n = Array.from({length: 60}, (_, i) => i).find(i => hOf(`pal-${i}`) !== hOf('tia')), other = `pal-${n}`;
  const people = [['tia', 'Tia'], [other, `Pal ${n}`]];
  for (const [id, name] of people) assert.equal((await owner('PUT', `/api/people/${id}`, {...DEE, name})).status, 200);
  // Tia finished eight films here, the newest first; the other one.
  const play = (person, n) => `('${hubId}', '${person}', 'Seen ${n}', 'Seen ${n}', 'Movie', '${JSON.stringify({movie: {ids: {tmdb: 4800 + n, imdb: `tt48000${n}`}}})}', unixepoch() - ${100 * (n + 1)}, 3000, 3000)`;
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, updated, position, duration) VALUES ${[...Array.from({length: 8}, (_, n) => play('tia', n)), play(other, 0)].join(', ')}`);
  // Their Recommended, as the day's run keeps it (recs.ts): 45 films each, twenty shows for Tia and ten for the other. The other's ratings
  // say the first twelve films are for children, the rest not, and so are the UK's Netflix kids films.
  const titles = (from, count, type) => Array.from({length: count}, (_, n) => ({id: `tmdb:${from + n}`, type, name: `Rec ${from + n}`, tmdb: from + n}));
  const certs = Object.fromEntries([...Array.from({length: 45}, (_, n) => [`m${5000 + n}`, n < 12 ? 'G' : 'R']), ...Array.from({length: 10}, (_, n) => [`m${7650 + n}`, 'G'])]);
  const recs = (person, shows, rated) => `('${hubId}', '${person}', 'recs', unixepoch(), '${JSON.stringify({limit: 'all', movie: titles(5000, 45, 'movie'), series: titles(5100, shows, 'series'), certs: rated ? certs : {}})}')`;
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ${recs('tia', 20, false)}, ${recs(other, 10, true)}`);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const addressOf = name => playerOf(name)[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0], tia = addressOf('Tia'), them = addressOf(people[1][1]);
  // Recommended Movies: with no time said, the ranked order; page two, the next twenty.
  const movies = `${tia}/catalog/movie/recommended.json`, second = movies.replace(/\.json$/, '/skip=20.json'), page = await ids(movies), next = await ids(second);
  assert.deepEqual(page, titles(5000, 20).map(item => item.id)); assert.deepEqual(next, titles(5020, 20).map(item => item.id));
  // Watched titles: one she finishes after the day's run is gone at once; with Shown everywhere it stays, after the rest.
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, updated, position, duration) VALUES ('${hubId}', 'tia', 'Rec 5003', 'Rec 5003', 'Movie', '{"movie":{"ids":{"tmdb":5003}}}', unixepoch(), 3000, 3000)`);
  const every = async () => [...await ids(movies), ...await ids(second), ...await ids(movies.replace(/\.json$/, '/skip=40.json'))];
  assert.deepEqual(await every(), titles(5000, 45).map(item => item.id).filter(id => id !== 'tmdb:5003'));
  await setPerson('tia', me => ({settings: {...me.settings, hideWatched: 'shown'}})); assert.deepEqual(await every(), [...titles(5000, 45).map(item => item.id).filter(id => id !== 'tmdb:5003'), 'tmdb:5003']);
  await setPerson('tia', me => {const {hideWatched: _, ...settings} = me.settings; return {settings};}); sql("DELETE FROM plays WHERE person = 'tia' AND item = 'Rec 5003'");
  const leads = [];
  for (const k of [0, 1, 2]) {
    const got = await ids(movies, k), start = startFor('tia', 'movie', 'recommended', 20, k); leads.push(start);
    // The same six hours, the same order; its titles in their ranked order from the start, then the ones before it.
    assert.deepEqual(got, turn(page, start)); assert.deepEqual(await ids(movies, k), got);
    // Nothing comes in from page two or goes to it, and page two is as it was.
    assert.deepEqual([...got].sort(), [...page].sort()); assert.deepEqual(await ids(second, k), next);
  }
  // Over a day each of the three blocks leads once.
  assert.deepEqual([...leads].sort((a, b) => a - b), [0, 7, 14]);
  // Recommended Shows is a row of its own, by its type.
  for (const k of [0, 1, 2]) assert.deepEqual(await ids(`${tia}/catalog/series/recommended.json`, k), turn(titles(5100, 20).map(item => item.id), startFor('tia', 'series', 'recommended', 20, k)));
  // The other's Recommended Movies, the same titles: another block leads at every moment. Her ten shows go round in blocks of three.
  for (const k of [0, 1, 2]) {
    const hers = await ids(`${them}/catalog/movie/recommended.json`, k), start = startFor(other, 'movie', 'recommended', 20, k);
    assert.deepEqual(hers, turn(page, start)); assert.notEqual(start, startFor('tia', 'movie', 'recommended', 20, k)); assert.notEqual(hers[0], (await ids(movies, k))[0]);
    const shows = titles(5100, 10).map(item => item.id); assert.deepEqual(await ids(`${them}/catalog/series/recommended.json`, k), turn(shows, startFor(other, 'series', 'recommended', 10, k)));
  }
  // Because you watched: twenty of TMDB's recommendations, turned like Recommended.
  TMDB['movie/4300/recommendations'] = {results: films(4310, 20)};
  const because = `${tia}/catalog/movie/foryou_because_m4300.json`, theirs = await ids(because); assert.equal(theirs.length, 20); leads.length = 0;
  for (const k of [0, 1, 2]) {const start = startFor('tia', 'movie', 'foryou_because_m4300', 20, k); leads.push(start); assert.deepEqual(await ids(because, k), turn(theirs, start));}
  assert.deepEqual([...leads].sort((a, b) => a - b), [0, 7, 14]);
  // Rows in an order of their own never turn: Recently Watched, Pick back up, More from a series (release order), a Top 10, New
  // for you (eight shows, as the day's run keeps them for someone with no account: ahead.ts), and the Watchlist (eight titles on
  // an MDBList watchlist, with her own key).
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'tia', 'ahead', unixepoch(), '${JSON.stringify({fresh: Array.from({length: 8}, (_, n) => ({id: `tmdb:${6200 + n}`, type: 'series', name: `New ${n}`, tmdb: 6200 + n, at: now_ - 3600 * (n + 1), season: 1, episode: 2}))})}')`);
  const listed = lists.watchlist; lists.watchlist = Array.from({length: 8}, (_, n) => ({id: 6300 + n, mediatype: 'movie', imdb_id: `tt63000${n}`, title: `Saved ${n}`, watchlist_at: ago(n + 1)}));
  assert.equal((await owner('POST', '/api/people/tia/mdblist', {key: 'ada-mdblist-key'})).status, 200);
  TMDB['collection/4900'] = {name: 'Eight Films', parts: films(4900, 8).map((item, n) => ({...item, release_date: `${2010 + n}-01-01`}))};
  const ordered = [`${tia}/catalog/all/history.json`, `${tia}/catalog/series/foryou_upnext_${Array.from({length: 20}, (_, n) => 6100 + n).join('-')}.json`, `${tia}/catalog/movie/foryou_series_4900.json`, `${tia}/catalog/movie/foryou_top10_united-kingdom_netflix_movies.json`, `${tia}/catalog/all/upnext_new.json`, `${tia}/catalog/all/watchlist.json`];
  for (const url of ordered) {
    const own = await ids(url); assert.ok(own.length >= 6, `${url}: ${own.join()}`);
    for (const k of [0, 1, 2]) assert.deepEqual(await ids(url, k), own, url);
  }
  // Under the Kids limit: twelve films fit, and only they are turned (blocks of four), never one the limit left out. A Top 10 the
  // hub serves under a limit keeps its order.
  await setPerson(other, me => ({settings: {...me.settings, limit: 'kids'}}));
  const kids = `${them}/catalog/movie/recommended.json`, fit = await ids(kids); assert.deepEqual(fit, titles(5000, 12).map(item => item.id)); leads.length = 0;
  for (const k of [0, 1, 2]) {
    const got = await ids(kids, k), start = startFor(other, 'movie', 'recommended', 12, k); leads.push(start);
    assert.deepEqual(got, turn(fit, start)); assert.ok(got.every(id => certs[`m${id.slice(5)}`] === 'G'), got.join());
  }
  assert.deepEqual([...leads].sort((a, b) => a - b), [0, 4, 8]);
  const top = `${them}/catalog/movie/foryou_top10_united-kingdom_netflix_kids-movies.json`, chart = await ids(top); assert.equal(chart.length, 10);
  for (const k of [0, 1, 2]) assert.deepEqual(await ids(top, k), chart);
  for (const [id] of people) assert.equal((await owner('DELETE', `/api/people/${id}`)).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); delete TMDB['movie/4300/recommendations']; delete TMDB['collection/4900']; lists.watchlist = listed;
});
/* Favorites from the Trakt watchlist (worker/hearts.ts, and the hook in worker/front.ts). Six titles her server has, one it does not. */
const FAV = Object.fromEntries([['one', 'tt7000001', 71], ['two', 'tt7000002', 72], ['three', 'tt7000003', 73], ['four', 'tt7000004', 74], ['five', 'tt7000005', 75], ['mine', 'tt7000006', 76]].map(([name, imdb, tmdb]) => [name, {id: pack('movie', imdb), imdb, tmdb}]));
const FAV_SHOW = {id: pack('series', 'tt7000010'), imdb: 'tt7000010', tmdb: 80}, FAV_EP = pack('episode', 'tt7000010', 1, 1);
const listedFilm = (title, days) => ({type: 'movie', movie: {title: title.imdb, ids: {imdb: title.imdb, tmdb: title.tmdb}}, listed_at: ago(days)});
test('Up Next and New for you for someone with no account at all: from what he finished here and what TMDB says has come out, looked up ahead once a day; reading a row asks nobody', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, day = days => ago(days).slice(0, 10), metas = async url => (await (await fetch(url)).json()).metas;
  const urlOf = id => playerOf('Dee')[1].config.catalogs.find(item => item.id === id).sourceUrl, keptFor = () => sql("SELECT person, at FROM rows_cache WHERE kind = 'ahead' AND person = 'dee'");
  const late = n => Date.UTC(2027, 1, 3, 23, n % 58), look = async () => {for (let n = 0; n < 60 && !(keptFor()[0]?.at > 0); n++) await cron(late(n));};
  // Dee is new: no Trakt, no MDBList.
  assert.equal((await owner('PUT', '/api/people/dee', {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false, name: 'Dee', groupId: 'mein'})).status, 200);
  assert.deepEqual(sql("SELECT kind FROM secrets WHERE owner = 'dee' AND kind IN ('mdblist', 'trakt', 'trakt-scrobble')"), []);
  // What he watched here. Harbor: episode 2 finished (and episodes 1 and 3 before it, so it seeds Recommended below: foryou.ts,
  // seeding), known only by its IMDb id on his server. Caught Up: finished the newest
  // episode out. Fresh Show: opened for ten seconds. Undone: finished, then marked unwatched in an app.
  const play = (item, ids, title, detail, position, since, unwatched = 0) => `('${hubId}', 'dee', '${item}', '${title}', '${detail}', ${ids ? `'${JSON.stringify(ids)}'` : 'NULL'}, ${position}, 3000, unixepoch() - ${since}, ${unwatched})`;
  const show = (tmdb, season, number) => ({show: {ids: {tmdb}}, episode: {season, number}});
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated, unwatched) VALUES ${[play(pack('episode', 'tt8100001', 1, 2), null, 'Harbor', 'Season 1 · Episode 2', 3000, 50), play(pack('episode', 'tt8100001', 1, 1), null, 'Harbor', 'Season 1 · Episode 1', 3000, 54), play(pack('episode', 'tt8100001', 1, 3), null, 'Harbor', 'Season 1 · Episode 3', 3000, 52),
    play('dee-caught', show(8102, 1, 5), 'Caught Up', 'Season 1 · Episode 5', 3000, 60), play('dee-fresh', show(8103, 2, 1), 'Fresh Show', 'Season 2 · Episode 1', 10, 70), play('dee-undone', show(8104, 1, 1), 'Undone', 'Season 1 · Episode 1', 3000, 80, 1)].join(', ')}`);
  // With something watched here his own rows come. The two start off, and while off his setup holds neither (nothing is sent for
  // a row nobody switched on). He turns both on (and Recommended off, to keep this to the two rows).
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.ok(rowsOf(playerOf('Dee')[1].config).length > 0 && !rowsOf(playerOf('Dee')[1].config).some(([id]) => /up_next|upnext_new/.test(id)));
  await setPerson('dee', () => ({picks: {'up-next': true, 'new-for-you': true, 'recommended-movies': false, 'recommended-series': false}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Dee')[1].config), [['custom.aiohub_rows.movie.recommended', 'movie', 'Recommended Movies', false], ['custom.aiohub_rows.series.recommended', 'series', 'Recommended Shows', false],
    ['custom.aiohub_rows.series.up_next', 'series', 'Up Next', true], ['custom.aiohub_rows.all.upnext_new', 'all', 'New for you', true], ['custom.aiohub_rows.all.history', 'all', 'Recently Watched', true]]);
  const next = urlOf('custom.aiohub_rows.series.up_next'), fresh = urlOf('custom.aiohub_rows.all.upnext_new');
  // (Only the step's own lookups are counted: a show or a film by its id, or an id looked up. For you asks TMDB other things.)
  const looked = from => fake.tmdb.slice(from).filter(path => /^(find\/tt\d+|tv\/\d+|movie\/\d+)$/.test(path));
  TMDB['find/tt8100001'] = {movie_results: [], tv_results: [{id: 8101}]};
  TMDB['tv/8101'] = {name: 'Harbor', genres: [], last_episode_to_air: {season_number: 1, episode_number: 8, air_date: day(5)}};
  TMDB['tv/8102'] = {name: 'Caught Up', genres: [], last_episode_to_air: {season_number: 1, episode_number: 5, air_date: day(200)}, next_episode_to_air: {season_number: 1, episode_number: 6, air_date: day(-1)}};
  TMDB['tv/8103'] = {name: 'Fresh Show', genres: [], last_episode_to_air: {season_number: 2, episode_number: 3, air_date: day(3)}};
  TMDB['tv/8104'] = {name: 'Undone', genres: [], last_episode_to_air: {season_number: 3, episode_number: 1, air_date: day(2)}};
  // Nothing is looked up when a row is read: empty until the day's step has been.
  let asked = fake.tmdb.length; assert.deepEqual(await metas(next), []); assert.deepEqual(await metas(fresh), []); assert.deepEqual(looked(asked), []);
  // Before its hour the step leaves it be; from then, a run with nothing else to do looks his titles up, within its calls.
  for (let n = 0; n < 6; n++) await cron(Date.UTC(2027, 1, 3, 22, n)); assert.deepEqual(keptFor(), []);
  await look(); assert.equal(keptFor().length, 1); const calls = looked(asked);
  assert.ok(calls.includes('find/tt8100001') && calls.includes('tv/8101') && calls.includes('tv/8102') && calls.includes('tv/8103'), calls.join()); assert.ok(calls.length <= 16, 'within a run’s calls');
  assert.ok(!calls.includes('tv/8104'), 'a show marked unwatched is not one he watches');
  // Up Next: the show with an episode out after the one he finished. Not the one he is caught up on (its next comes tomorrow), not
  // one he only opened, not one marked unwatched.
  assert.deepEqual(await metas(next), [{id: 'tt8100001', type: 'series', name: 'Harbor'}]);
  // New for you: new episodes of the shows he plays here, newest first.
  assert.deepEqual(await metas(fresh), [{id: 'tmdb:8103', type: 'series', name: 'Fresh Show'}, {id: 'tt8100001', type: 'series', name: 'Harbor'}]);
  // Kept by hub and person, and for nobody whose Trakt is connected to the hub. Asked again, nothing more is looked up.
  assert.deepEqual(sql("SELECT DISTINCT c.person FROM rows_cache c JOIN secrets s ON s.hub = c.hub AND s.owner = c.person AND s.kind = 'trakt-scrobble' WHERE c.kind = 'ahead'"), []);
  asked = fake.tmdb.length; for (let n = 0; n < 4; n++) await cron(late(n)); assert.deepEqual(await metas(next), [{id: 'tt8100001', type: 'series', name: 'Harbor'}]); assert.deepEqual(looked(asked), []);
  // The manager's Background work has it.
  const jobs = (await owner('GET', '/api/state')).body.hub.jobs; assert.ok(jobs.aheads >= 1 && jobs.aheadAt > 0 && typeof jobs.aheadDue === 'number', JSON.stringify(jobs));
  // He finishes the episode he had opened: it is in Up Next at once, first, with nothing looked up. Then he starts the newest
  // episode: the show leaves New for you at once.
  sql("UPDATE plays SET position = 3000, updated = unixepoch() WHERE person = 'dee' AND item = 'dee-fresh'");
  assert.deepEqual((await metas(next)).map(item => item.id), ['tmdb:8103', 'tt8100001']);
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated, unwatched) VALUES ${play('dee-fresh-3', show(8103, 2, 3), 'Fresh Show', 'Season 2 · Episode 3', 200, 1)}`);
  assert.deepEqual((await metas(fresh)).map(item => item.id), ['tt8100001']); assert.deepEqual(looked(asked), []);
  // Nobody else's address has any of it.
  const adaAt = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0];
  assert.ok(!(await metas(`${adaAt}/catalog/series/up_next.json`)).some(item => /8103|8100001/.test(item.id)));

  // Recommended from the same plays: Harbor, known only by its IMDb id, has its TMDB id looked up (the look-up above is kept), so
  // TMDB's recommendations for it fill Recommended Shows. Before, a title with no TMDB id seeded nothing.
  TMDB['tv/8101/recommendations'] = {results: [{id: 8111, name: 'Like Harbor', vote_average: 8}]};
  await setPerson('dee', me => ({picks: {...me.picks, 'recommended-series': true}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  const recsFor = () => sql("SELECT items FROM rows_cache WHERE kind = 'recs' AND person = 'dee'")[0];
  for (let n = 0; n < 30 && !JSON.parse(recsFor()?.items ?? '{}').series?.length; n++) await cron(late(n + 20));
  assert.ok((await metas(urlOf('custom.aiohub_rows.series.recommended'))).some(item => item.id === 'tmdb:8111'), JSON.stringify(recsFor()));
  await setPerson('dee', me => ({picks: {...me.picks, 'recommended-series': false}})); assert.deepEqual(await syncAll(), {state: 'ok'});

  // With an MDBList key of his own (and still no Trakt): the titles on his watchlist count too. A film out to watch at home lately
  // is listed by that day (the US one), one only in cinemas is not, and a show on the list with a new episode is.
  assert.equal((await owner('POST', '/api/people/dee/mdblist', {key: 'ada-mdblist-key', keep: true})).status, 200);
  lists.watchlist = [{id: 8201, mediatype: 'movie', imdb_id: 'tt8201000', title: 'Out Now'}, {id: 8202, mediatype: 'movie', imdb_id: 'tt8202000', title: 'Cinema Only'}, {id: 8105, mediatype: 'show', imdb_id: 'tt8105000', title: 'Listed Show'}];
  const out = (type, days) => ({type, release_date: `${day(days)}T00:00:00.000Z`});
  TMDB['movie/8201'] = {title: 'Out Now', release_date: day(60), release_dates: {results: [{iso_3166_1: 'GB', release_dates: [out(4, 30)]}, {iso_3166_1: 'US', release_dates: [out(3, 60), out(4, 10)]}]}};
  TMDB['movie/8202'] = {title: 'Cinema Only', release_date: day(20), release_dates: {results: [{iso_3166_1: 'US', release_dates: [out(3, 20)]}]}};
  TMDB['tv/8105'] = {name: 'Listed Show', genres: [], last_episode_to_air: {season_number: 1, episode_number: 1, air_date: day(1)}};
  sql("UPDATE rows_cache SET at = 0 WHERE person = 'dee' AND kind = 'ahead'"); asked = fake.tmdb.length; await look();
  assert.deepEqual(looked(asked).sort(), ['movie/8201', 'movie/8202', 'tv/8105'], 'only what is new to look up: what was looked up today is kept');
  assert.deepEqual((await metas(fresh)).map(item => [item.id, item.name]), [['tt8105000', 'Listed Show'], ['tt8100001', 'Harbor'], ['tt8201000', 'Out Now']]);
  // A film that is out is not asked about again; the one still in cinemas is, the next day.
  const films = JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'dee' AND kind = 'ahead'")[0].items).films; assert.equal(films['8201'].done, 1); assert.equal(films['8202'].done, undefined);

  // His own MDBList lists as tiles in My lists, and the ones he liked in Lists I liked, with no Trakt at all: read with his own
  // key, each pictured by its best-known title, and opened by his own setup, which carries that key.
  const hubRows = (await owner('GET', '/api/state')).body.hub.rows, shelfOf = () => sql("SELECT at, items FROM rows_cache WHERE person = 'dee' AND kind = 'shelf'")[0];
  await setPerson('dee', () => ({rows: [{id: 'trakt-lists', title: 'My lists', kind: 'Collection · 1 list', source: 'MDBList · your lists', origin: 'own', on: true}, {id: 'trakt-liked-lists', title: 'Lists I liked', kind: 'Collection · 1 list', source: 'MDBList · lists you liked', origin: 'own', on: true}, ...hubRows]}));
  lists.all.length = 0; for (let n = 0; n < 12 && !(shelfOf()?.at > 0); n++) await cron();
  const BB_ART = 'https://image.tmdb.org/t/p/w780/bb-backdrop.jpg', SHELF = [{id: 'mdblist-mine.4242.movie', title: 'Award winners', first: 'movie/680', cover: ''}, {id: 'mdblist-liked.6161.series', title: 'Liked there', first: 'tv/1396', cover: BB_ART}];
  assert.deepEqual(JSON.parse(shelfOf().items), SHELF); assert.deepEqual([...new Set(lists.all.filter(call => /\/lists\//.test(call)))].sort(), ['GET /mdblist/lists/4242/items', 'GET /mdblist/lists/6161/items', 'GET /mdblist/lists/liked', 'GET /mdblist/lists/user']);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const tiles = id => collectionsOf('Dee').find(item => item.id === id)?.folders.map(folder => [folder.title, folder.shape, folder.coverImageUrl, folder.sources[0].catalogId]);
  assert.deepEqual(tiles('aiohub-trakt-lists'), [['Award winners', 'LANDSCAPE', '', 'mdblist.4242']]); assert.deepEqual(tiles('aiohub-trakt-liked-lists'), [['Liked there', 'LANDSCAPE', BB_ART, 'mdblist.6161']]);
  assert.equal(playerOf('Dee')[1].config.apiKeys.mdblist, 'ada-mdblist-key'); assert.ok(catalogsOf('Dee').some(item => item.id === 'mdblist.6161' && item.type === 'series' && item.source === 'mdblist' && !item.showInHome));
  assert.ok(!catalogsOf('Dee').some(item => /list_(mine|liked)_/.test(item.id)), 'nothing of Trakt’s');
  // His Home says they come from his MDBList, and shows the liked list's picture.
  const dee = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'dee'); assert.deepEqual(dee.shelfTiles.filter(tile => tile.image), [{id: 'mdblist-liked.6161.series', title: 'Liked there', image: BB_ART, liked: true}]);
  // MDBList not answering for the lists he liked: his own are worked out all the same, and the liked ones kept stay.
  lists.noLiked = true; sql("UPDATE rows_cache SET at = 0 WHERE person = 'dee' AND kind = 'shelf'"); for (let n = 0; n < 12 && !(shelfOf()?.at > 0); n++) await cron();
  lists.noLiked = false; assert.deepEqual(JSON.parse(shelfOf().items), SHELF);
  // His key removed: the lists go on the next run, and his setup has no tiles to open.
  assert.equal((await owner('DELETE', '/api/people/dee/mdblist/key')).status, 200); assert.equal(shelfOf().at, 0);
  for (let n = 0; n < 12 && !(shelfOf()?.at > 0); n++) await cron();
  assert.deepEqual(JSON.parse(shelfOf().items), []); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(collectionsOf('Dee').some(item => /^aiohub-trakt-/.test(item.id)), false);
  // Both rows off again: what was kept for them goes, and is not looked up again.
  lists.watchlist = []; await setPerson('dee', () => ({rows: null, picks: {'recommended-movies': false, 'recommended-series': false}}));
  for (let n = 0; n < 60 && keptFor().length; n++) await cron(late(n)); assert.deepEqual(keptFor(), []);
  assert.equal((await owner('DELETE', '/api/people/dee')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'dee'"), []);
});
test('a show seeds Because you watched and Recommended once three of its episodes are finished, or every episode of a shorter one; a film once watched; a show dropped or hidden on Trakt seeds neither Because you watched nor Pick back up', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, metas = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  // Four shows and a film, each with recommendations of its own: one episode finished of ten, two of ten, three of ten, and both
  // episodes of a show that has two.
  const SHOWS = {one: [7811, 'One Episode', 10], two: [7812, 'Two Episodes', 10], three: [7813, 'Three Episodes', 10], short: [7814, 'Two Parter', 2]}, FILM = {title: 'Once Film', ids: {imdb: 'tt7815000', tmdb: 7815}};
  const showOf = key => ({title: SHOWS[key][1], ids: {imdb: `tt${SHOWS[key][0]}000`, tmdb: SHOWS[key][0]}}), recsOf = id => films(id * 10, 6).map(item => `tmdb:${item.id}`);
  for (const [id, name, episodes] of Object.values(SHOWS)) {
    TMDB[`tv/${id}`] = {name, genres: [], last_episode_to_air: {season_number: 1, episode_number: episodes}, number_of_episodes: episodes};
    TMDB[`tv/${id}/recommendations`] = {results: films(id * 10, 6).map(({title, ...item}) => ({...item, name: title}))};
  }
  TMDB['movie/7815/recommendations'] = {results: films(78150, 6)};
  const finished = {one: 1, two: 2, three: 3, short: 2}, asked = id => fake.tmdb.some(where => new RegExp(`^(tv|movie)/${id}/recommendations$`).test(where));

  // For you, from her Trakt history: the film, the show with three episodes and the two-parter seed it; one or two of ten do not.
  // (Only how many it has is asked of TMDB, and only for a show with one or two finished.)
  const before = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').settings.forYouOff;
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('because')}}));
  trakt.expiresIn = 7 * 86400; await connect();
  // (Her watching is dated from the day each pick is made, not the clock: 'six weeks ago' is before that pick whenever this runs.)
  const [feb4, feb5, feb6] = [4, 5, 6].map(day => Date.UTC(2027, 1, day, 5, 5)), dated = (from, days) => new Date(from - Math.round(days * DAY) * 1000).toISOString();
  trakt.history = [{watched_at: dated(feb4, 0.01), type: 'movie', movie: FILM}, ...Object.entries(finished).flatMap(([key, count], n) => Array.from({length: count}, (_, e) => ({watched_at: dated(feb4, 0.02 + n * 0.01 + e * 0.001), type: 'episode', episode: {season: 1, number: e + 1}, show: showOf(key)})))];
  sql("DELETE FROM rows_cache WHERE (person = 'ada' AND kind LIKE 'history%') OR person = '#tmdb'; DELETE FROM answers"); fake.tmdb = [];
  await pickDay(feb4);
  assert.ok(asked(7815) && asked(7813) && asked(7814), JSON.stringify(fake.tmdb)); assert.ok(!asked(7811) && !asked(7812), JSON.stringify(fake.tmdb));
  assert.ok(fake.tmdb.includes('tv/7814') && !fake.tmdb.includes('tv/7813'), JSON.stringify(fake.tmdb));
  const names = [...Object.values(picksOf('ada')), ...poolOf('ada').options].map(pick => pick.name);
  assert.ok(!names.some(name => /One Episode|Two Episodes/.test(name)), names.join(' / '));
  // A third episode of the second show, finished here: its episodes from her Trakt and from here count together, and it seeds.
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration, ids) VALUES ('${hubId}', 'ada', 'seed-two-3', 'Two Episodes', 'Season 1 · Episode 3', ${Math.floor(feb5 / 1000) - 60}, 3000, 3000, '{"show":{"ids":{"tmdb":7812}},"episode":{"season":1,"number":3}}')`);
  fake.tmdb = []; await pickDay(feb5);
  assert.ok(asked(7812) && !asked(7811), JSON.stringify(fake.tmdb));
  sql("DELETE FROM plays WHERE person = 'ada' AND item = 'seed-two-3'"); sql("DELETE FROM trakt_outbox WHERE person = 'ada' AND item = 'seed-two-3'");

  // Shows she dropped or hid from her progress on Trakt seed neither Because you watched nor Pick back up, however far she got.
  // Lately: one dropped and one not, three episodes each. Six weeks ago: one hidden and one not, both on Trakt's Up Next.
  const extra = {dropped: [7816, 'Dropped Show'], kept: [7818, 'Kept Show'], hidden: [7817, 'Hidden Show'], left: [7819, 'Left Show']}, titleOf = ([id, title]) => ({title, ids: {imdb: `tt${id}000`, tmdb: id}});
  for (const [id] of Object.values(extra)) TMDB[`tv/${id}/recommendations`] = {results: films(id * 10, 6).map(({title, ...item}) => ({...item, name: title}))};
  const episodes = (key, days) => Array.from({length: 3}, (_, e) => ({watched_at: dated(feb6, days + e * 0.001), type: 'episode', episode: {season: 1, number: e + 1}, show: titleOf(extra[key])}));
  trakt.history = [...episodes('dropped', 0.001), ...episodes('kept', 0.002), ...trakt.history, ...episodes('hidden', 40), ...episodes('left', 41)];
  const hiddenWas = trakt.hidden; trakt.hidden = {progress_watched: [{type: 'show', show: titleOf(extra.hidden)}], dropped: [{type: 'show', show: titleOf(extra.dropped)}]};
  trakt.upNext = ['hidden', 'left'].map(key => ({show: titleOf(extra[key]), progress: {aired: 10, completed: 3}}));
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind LIKE 'next%' OR kind = 'hidden')");
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: only('because', 'pickup')}}));
  fake.tmdb = []; await pickDay(feb6);
  assert.ok(asked(7818) && !asked(7816), JSON.stringify(fake.tmdb));
  const day3 = [...Object.values(picksOf('ada')), ...poolOf('ada').options], pickup = day3.find(pick => pick.kind === 'pickup');
  assert.ok(pickup && /[_-]7819(-|$)/.test(pickup.serve) && !/[_-]7817(-|$)/.test(pickup.serve), JSON.stringify(day3));
  assert.ok(!day3.some(pick => /Dropped Show|Hidden Show/.test(`${pick.name} ${pick.why?.title ?? ''}`)), JSON.stringify(day3));
  trakt.hidden = hiddenWas; trakt.upNext = null;
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); trakt.history = [];
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind LIKE 'next%' OR kind = 'hidden')");
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: before}}));

  // Recommended, worked out from what Hal finished here: the same rule.
  assert.equal((await owner('PUT', '/api/people/hal', {...DEE, name: 'Hal'})).status, 200);
  const play = (item, ids, title, detail, since) => `('${hubId}', 'hal', '${item}', '${title}', '${detail}', '${JSON.stringify(ids)}', unixepoch() - ${since}, 3000, 3000)`;
  sql(`INSERT INTO plays (hub, person, item, title, detail, ids, updated, position, duration) VALUES ${[play('hal-film', {movie: {ids: FILM.ids}}, FILM.title, 'Movie', 100),
    ...Object.entries(finished).flatMap(([key, count], n) => Array.from({length: count}, (_, e) => play(`hal-${key}-${e + 1}`, {show: {ids: showOf(key).ids}, episode: {season: 1, number: e + 1}}, SHOWS[key][1], `Season 1 · Episode ${e + 1}`, 200 + n * 10 + e)))].join(', ')}`);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  const recs = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE kind = 'recs' AND person = 'hal'")[0]?.items ?? '{}');
  for (let n = 0; n < 40 && !recs().series?.length; n++) await cron(Date.UTC(2027, 1, 6, 23, n));
  const shows = recs().series.map(item => item.id), url = playerOf('Hal')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.series.recommended').sourceUrl;
  assert.ok([...recsOf(7813), ...recsOf(7814)].every(id => shows.includes(id)), shows.join(' ')); assert.ok(![...recsOf(7811), ...recsOf(7812)].some(id => shows.includes(id)), shows.join(' '));
  assert.deepEqual((await metas(url)).sort(), [...shows].sort());
  assert.deepEqual(recs().movie.map(item => item.id), recsOf(7815));
  assert.equal((await owner('DELETE', '/api/people/hal')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
});
// Her hearts on her own server, the hearts the hub or an app made there since `from`, and what reached Trakt's watchlist calls.
const hearted = () => [...(fake.favs.get(uuid) ?? [])].sort(), heartWrites = from => fake.hearts.slice(from).map(write => `${write.on ? '+' : '-'}${Object.entries(FAV).find(([, title]) => title.id === write.id)?.[0] ?? write.id}`);
const listCalls = () => trakt.calls.filter(call => call.path.startsWith('/sync/watchlist')).map(({path, body}) => ({path, body})), removes = () => trakt.calls.filter(call => call.path === '/sync/watchlist/remove').length;
const ledgerOf = () => Object.fromEntries(sql("SELECT key, state FROM hearts WHERE person = 'ada' ORDER BY key").map(row => [row.key, row.state]));
// Which of them the hub itself saw on her Trakt watchlist, and what her setup says of hearts right now: where they go, and whether
// it tells MDBList of what she does (MDBList sync on).
const seenOf = () => Object.fromEntries(sql("SELECT key, seen FROM hearts WHERE person = 'ada' ORDER BY key").map(row => [row.key, row.seen]));
const setupOf = () => {const config = playerOf('Ada')[1].config; return [config.jellyfinWatchlistServices, config.mdblistWatchTracking];};
const FAV_NEVER = {id: pack('movie', 'tt7000030'), imdb: 'tt7000030', tmdb: 99};
// Her turn comes again at once, with the Watchlist read afresh, as if twenty minutes had passed.
// A change to someone's Home made just before is picked for first, ahead of her hearts (worker/foryou.ts, pickChanged), and the setups
// it changed are saved (resend): those have their runs, then hers comes.
// (Not someone passed over, whose watching could not be read: their change waits an hour, and takes no run meanwhile.)
const changesPicked = async () => {for (let n = 0; n < 8 && sql(`SELECT 1 FROM rows_cache c WHERE c.kind = 'foryou_changed' AND NOT EXISTS (SELECT 1 FROM rows_cache t WHERE t.hub = c.hub AND t.person = c.person AND t.kind = 'foryou_tried' AND t.at > unixepoch() - 3600)
  UNION ALL SELECT 1 FROM foryou_sync WHERE tries = 0`).length; n++) await cron();};
const heartsTurn = async () => {await changesPicked(); sql("UPDATE favs SET checked = 0; DELETE FROM rows_cache WHERE kind LIKE 'watchlist%'"); await cron();};
const favorites = (who, on) => who('POST', '/api/people/ada/favorites', {on});
const heartsOf = async who => (await who('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').hearts;
let keptInLists = false;
const tap = (id, method, other = false) => raw(other ? `/UserFavoriteItems/${id}?userId=${jf}` : `/Users/${jf}/FavoriteItems/${id}`, token, {method});
test('the Watchlist switch is offered as “Sync my watchlist too” to anyone with Trakt connected and a setup of their own, off to start with; with MDBList alone it is not offered, and what she saves goes to her MDBList while MDBList sync is on and stays on her server while it is off', async () => {
  for (const title of [...Object.values(FAV), FAV_SHOW]) HELD[title.id] = {Id: title.id, Type: title === FAV_SHOW ? 'Series' : 'Movie', Name: title.imdb, ProviderIds: {Tmdb: String(title.tmdb), Imdb: title.imdb}};
  HELD[FAV_EP] = {Id: FAV_EP, Type: 'Episode', Name: 'One', SeriesId: FAV_SHOW.id, ParentIndexNumber: 1, IndexNumber: 1, ProviderIds: {}};
  // Her MDBList key is kept: offered, and off, only while her Trakt is connected to the hub (whether it is here depends on how
  // the run was split); without it nothing is offered (it is Trakt's watchlist), to her or to her manager. Her setup passes
  // what she saves on to her MDBList while MDBList sync is on, and keeps it on her server while it is off (MDBList alone has its
  // own test, further down).
  keptInLists = (await adaSite('GET', '/api/state')).body.hub.people[0].lists;
  const linked = sql("SELECT 1 AS n FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'").length > 0, offered = linked ? {on: false} : null;
  assert.equal(sql("SELECT count(*) AS n FROM secrets WHERE owner = 'ada' AND kind = 'mdblist'")[0].n, 1); assert.deepEqual(await heartsOf(adaSite), offered); assert.deepEqual(await heartsOf(owner), offered);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(setupOf(), [[keptInLists ? 'mdblist' : 'server'], keptInLists]);
  trakt.calls.length = 0; fake.hearts.length = 0; trakt.watchlist = [listedFilm(FAV.one, 1), listedFilm(FAV.two, 2)]; await connect();
  // Trakt connected too, her key kept and her MDBList sync off: offered, and off to start with (her manager sees that much,
  // never the count for the offer). Her setup keeps hearts on the server, so nothing hearted reaches MDBList.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(setupOf(), [['server'], false]); assert.deepEqual(await heartsOf(adaSite), {on: false}); assert.deepEqual(await heartsOf(owner), {on: false});
  assert.deepEqual(sql('SELECT person FROM favs'), []);
  // The key gone, and her setup brought in step: Trakt alone, hearts on the server, still offered.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist/key')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(setupOf(), [['server'], false]);
  assert.deepEqual(await heartsOf(adaSite), {on: false}); assert.deepEqual(await heartsOf(owner), {on: false});
});
test('a manager cannot turn the Watchlist switch on or off for someone who has joined', async () => {
  const got = await favorites(owner, true); assert.equal(got.status, 403); assert.equal(got.body.message, 'Ada manages their own sync.');
  assert.equal((await favorites(owner, false)).status, 403); assert.deepEqual(sql('SELECT person FROM favs'), []); assert.deepEqual(await heartsOf(adaSite), {on: false});
  // Nor answer the offer for hearts she already had.
  assert.equal((await owner('POST', '/api/people/ada/favorites/add', {})).status, 403); assert.equal((await owner('POST', '/api/people/ada/favorites/later', {})).status, 403);
});
test('with Trakt sync off and the switch off (as they start) the hook sends nothing and the cron step does nothing', async () => {
  const before = fake.hearts.length, reads = trakt.reads.length;
  assert.equal((await tap(FAV.mine.id, 'POST')).status, 200); assert.equal((await tap(FAV_SHOW.id, 'POST', true)).status, 200); assert.equal((await tap(FAV_SHOW.id, 'DELETE', true)).status, 200);
  // (Counted from here: the taps pass through to her server, which may sign in afresh when the tests before this one did not run.)
  const signIns = fake.signIns;
  await cron(); await cron(); await pause(700);
  // Her own heart is on her server and nowhere else; the hub hearted nothing, read nothing of Trakt's and signed in nowhere.
  assert.deepEqual(listCalls(), []); assert.deepEqual(heartWrites(before), ['+mine', `+${FAV_SHOW.id}`, `-${FAV_SHOW.id}`]); assert.deepEqual(hearted(), [FAV.mine.id]);
  // (Another cron step may read her Trakt meanwhile, for her For you rows: Up Next and her history. Never her watchlist.)
  assert.equal(fake.signIns, signIns); assert.deepEqual(trakt.reads.slice(reads).map(read => read.where).filter(where => where.startsWith('/sync/watchlist')), [], JSON.stringify(trakt.reads.slice(reads).map(read => read.where))); assert.deepEqual(ledgerOf(), {});
  // Her taps are noted for Activity all the same (front.ts, tapped), sync or no sync: the show's add and remove, a moment
  // apart, undo each other there.
  const flat = id => id.toLowerCase().replace(/-/g, '');
  assert.deepEqual(sql("SELECT item, off FROM watchlist_taps WHERE person = 'ada' ORDER BY rowid").map(row => `${row.off ? '-' : '+'}${row.item}`), [`+${flat(FAV.mine.id)}`, `+${flat(FAV_SHOW.id)}`, `-${flat(FAV_SHOW.id)}`]);
  assert.deepEqual((await owner('GET', '/api/activity')).body.watchlist.filter(row => row.person === 'ada').map(row => row.item), [flat(FAV.mine.id)]);
  // The offer cannot be answered either while it is off.
  assert.equal((await adaSite('POST', '/api/people/ada/favorites/add', {})).status, 409); assert.deepEqual(listCalls(), []);
});
test('switched on, her Trakt watchlist is hearted on her own server, newest first, a few a run, each once; a heart of her own is left hers; none of it is echoed to Trakt', async () => {
  // Newest first: one … five, with a title her server does not have and the one she hearted herself in between.
  const GHOST = {imdb: 'tt7999999', tmdb: 7999};
  trakt.watchlist = [listedFilm(FAV.one, 1), listedFilm(GHOST, 1.5), listedFilm(FAV.two, 2), listedFilm(FAV.mine, 2.5), listedFilm(FAV.three, 3), listedFilm(FAV.four, 4), listedFilm(FAV.five, 5)];
  assert.equal((await favorites(adaSite, true)).status, 200); assert.deepEqual(await heartsOf(adaSite), {on: true}); assert.deepEqual(await heartsOf(owner), {on: true});
  // The Background work row on the Hub page has it, by a count only.
  const jobs = (await owner('GET', '/api/state')).body.hub.jobs; assert.equal(jobs.hearting, 1); assert.equal(jobs.hearted, 0);
  // Her setup saying hearts go on to MDBList while MDBList sync is off (a key of hers kept, before its next save): nothing is
  // written, since a heart of the hub's would land in an account that is not synced.
  const from = fake.hearts.length, config = playerOf('Ada')[1].config; config.jellyfinWatchlistServices = ['mdblist'];
  await heartsTurn(); assert.deepEqual(heartWrites(from), []); config.jellyfinWatchlistServices = ['server'];
  // Four a run, newest first; the next run takes the rest by itself, and the one after has nothing to do.
  movedOnce(); await heartsTurn(); assert.deepEqual(heartWrites(from), ['+one', '+two', '+three', '+four']); assert.ok(movedOnce(), 'her Home shows the hearts');
  await cron(); assert.deepEqual(heartWrites(from), ['+one', '+two', '+three', '+four', '+five']);
  await heartsTurn(); await heartsTurn(); assert.deepEqual(heartWrites(from).length, 5);
  assert.deepEqual(hearted(), Object.values(FAV).map(title => title.id).sort());
  assert.deepEqual(ledgerOf(), {'movie:tt7000001': 'hub', 'movie:tt7000002': 'hub', 'movie:tt7000003': 'hub', 'movie:tt7000004': 'hub', 'movie:tt7000005': 'hub', 'movie:tt7000006': 'own', 'movie:tt7999999': 'miss'});
  // Each heart the hub made, and hers that it found while Trakt listed it, is noted as seen on Trakt; the title her server lacks is not.
  assert.deepEqual(seenOf(), {'movie:tt7000001': 1, 'movie:tt7000002': 1, 'movie:tt7000003': 1, 'movie:tt7000004': 1, 'movie:tt7000005': 1, 'movie:tt7000006': 1, 'movie:tt7999999': 0});
  assert.equal(sql("SELECT listed FROM hearts WHERE key = 'movie:tt7000001'")[0].listed, Math.floor(Date.parse(trakt.watchlist[0].listed_at) / 1000));
  assert.ok((await owner('GET', '/api/state')).body.hub.jobs.hearted > 0);
  // The hub's own hearts went straight to her server, never through the hook: Trakt heard of no watchlist change, and Activity
  // has no line for any of them (only the three taps her app made, in the test before).
  assert.deepEqual(listCalls(), []); assert.equal(sql("SELECT count(*) AS n FROM watchlist_taps WHERE person = 'ada'")[0].n, 3);
  // Her server takes a heart away by itself (as it may once the title is watched): not put back, run after run, until Trakt
  // lists the title anew, and then once.
  fake.favs.get(uuid).delete(FAV.two.id); await heartsTurn(); await heartsTurn(); assert.deepEqual(heartWrites(from).length, 5); assert.ok(!hearted().includes(FAV.two.id));
  trakt.watchlist = trakt.watchlist.map(entry => entry.movie.ids.imdb === FAV.two.imdb ? listedFilm(FAV.two, 0.01) : entry);
  await heartsTurn(); await heartsTurn(); assert.deepEqual(heartWrites(from).slice(5), ['+two']); assert.deepEqual(listCalls(), []);
});
test('every heart on her server gone at once (a setup made again): nothing is removed from Trakt, and nothing is hearted again in a loop', async () => {
  const from = fake.hearts.length, listed = trakt.watchlist.length;
  fake.favs.get(uuid).clear();
  for (let n = 0; n < 3; n++) await heartsTurn();
  await pause(700);
  assert.equal(removes(), 0); assert.deepEqual(listCalls(), []); assert.equal(trakt.watchlist.length, listed); assert.deepEqual(heartWrites(from), []);
  // Put back as they were, for what follows.
  for (const title of Object.values(FAV)) fake.favs.get(uuid).add(title.id);
});
test('under a content limit the hub hearts only what the limit lets through, once its rating is known, and takes no heart away for it', async () => {
  // Two titles of her Trakt watchlist the hub has yet to heart (as if new to it): one rated for children, one for adults.
  TMDB[`movie/${FAV.three.tmdb}/release_dates`] = {results: [{iso_3166_1: 'US', release_dates: [{certification: 'PG'}]}]}; TMDB[`movie/${FAV.four.tmdb}/release_dates`] = {results: [{iso_3166_1: 'US', release_dates: [{certification: 'R'}]}]};
  // (Only these two count: her For you, picked again under the limit, may be waiting on ratings of its own.)
  const from = fake.hearts.length, wanted = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'certs'")[0]?.items ?? '{"want":[]}').want.filter(item => [FAV.three.imdb, FAV.four.imdb].includes(item.id)).length;
  for (const title of [FAV.three, FAV.four]) fake.favs.get(uuid).delete(title.id);
  sql(`DELETE FROM hearts WHERE person = 'ada' AND key IN ('movie:${FAV.three.imdb}', 'movie:${FAV.four.imdb}'); DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'certs'`);
  await setPerson('ada', me => ({settings: {...me.settings, limit: 'kids'}}));
  // Neither is rated yet: nothing is hearted, and none of the hearts she has is taken away. Both are noted to be rated (with nothing
  // else to do, the ratings step looks them up in that same run: limit.ts, rate).
  const rated = () => [FAV.three, FAV.four].filter(title => JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'certs'")[0]?.items ?? '{}').certs?.[`m${title.tmdb}`]).length;
  await heartsTurn(); assert.deepEqual(heartWrites(from), []); assert.equal(wanted() + rated(), 2);
  for (let n = 0; n < 20 && wanted(); n++) await cron(); assert.equal(wanted(), 0);
  // Rated: the one for children is hearted. The other is not, however often her turn comes, and nothing is noted for it.
  await heartsTurn(); await heartsTurn(); assert.deepEqual(heartWrites(from), ['+three']); assert.ok(!hearted().includes(FAV.four.id)); assert.equal(ledgerOf()[`movie:${FAV.four.imdb}`], undefined);
  // The limit taken off: it is hearted at her next turn. Nothing was removed from Trakt at any point.
  await setPerson('ada', me => {const {limit: _, ...settings} = me.settings; return {settings};});
  await heartsTurn(); assert.deepEqual(heartWrites(from), ['+three', '+four']); assert.equal(removes(), 0); assert.deepEqual(hearted(), Object.values(FAV).map(title => title.id).sort());
  sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'certs'");
});
test('a Trakt removal is only ever sent from the hook that hears an app’s own DELETE: no other file can', async () => {
  const {readFileSync, readdirSync} = await import('node:fs'), dir = new URL('../worker/', import.meta.url);
  const naming = readdirSync(dir).filter(name => readFileSync(new URL(name, dir), 'utf8').includes('watchlist/remove'));
  assert.deepEqual(naming, ['front.ts']);
  const source = readFileSync(new URL('front.ts', dir), 'utf8'); assert.equal(source.split("'/sync/watchlist/remove'").length, 2, 'built in one place');
  assert.ok(!/from '\.\/trakt'/.test(readFileSync(new URL('hearts.ts', dir), 'utf8').replace("import {LINK, lively, traktPause} from './trakt';", '')), 'the cron step imports nothing that sends to Trakt (only who is about, and whether the hub waits for Trakt)');
  // The one other place that sends a heart to Trakt (the offer for hearts she already had, api.ts) names only the add.
  assert.equal(readdirSync(dir).filter(name => readFileSync(new URL(name, dir), 'utf8').includes("kind: 'unheart'")).join(), 'front.ts');
});
test('in step with Trakt: a title that left the watchlist loses its heart when the hub saw it there (one it made, or hers found hearted while listed), never one that was never on Trakt; a list Trakt did not give, or an empty one, is never read as everything having left', async () => {
  const from = fake.hearts.length, all = trakt.watchlist;
  // Two hearts that were never on her Trakt watchlist: one she made on her server that the hub never heard of, and one an app
  // made that the hook sent on but Trakt never listed (noted as hers, not seen there).
  HELD[FAV_NEVER.id] = {Id: FAV_NEVER.id, Type: 'Movie', Name: FAV_NEVER.imdb, ProviderIds: {Tmdb: String(FAV_NEVER.tmdb), Imdb: FAV_NEVER.imdb}};
  fake.favs.get(uuid).add(FAV_SHOW.id); fake.favs.get(uuid).add(FAV_NEVER.id);
  sql(`INSERT INTO hearts (hub, person, key, item, state, listed, at, seen) SELECT id, 'ada', 'movie:${FAV_NEVER.imdb}', '${FAV_NEVER.id}', 'own', 1, 1, 0 FROM hubs`);
  // Trakt not answering, with nothing kept; then a watchlist that reads as empty: no heart is touched.
  trakt.refuseReads = true; await heartsTurn(); trakt.refuseReads = false; waited();
  trakt.watchlist = []; await heartsTurn(); await heartsTurn();
  assert.deepEqual(heartWrites(from), []); assert.equal(hearted().length, 8);
  // One the hub hearted and the one she hearted herself (found hearted while Trakt listed it) both leave her watchlist: both
  // lose their hearts on her server. The two that were never on Trakt keep theirs, run after run.
  trakt.watchlist = all.filter(entry => ![FAV.three.imdb, FAV.mine.imdb].includes(entry.movie.ids.imdb));
  await heartsTurn(); await heartsTurn(); await heartsTurn();
  assert.deepEqual(heartWrites(from).sort(), ['-mine', '-three']); assert.ok(!hearted().includes(FAV.mine.id)); assert.ok(!hearted().includes(FAV.three.id));
  assert.ok(hearted().includes(FAV_SHOW.id)); assert.ok(hearted().includes(FAV_NEVER.id));
  assert.equal(ledgerOf()['movie:tt7000003'], 'left'); assert.equal(ledgerOf()['movie:tt7000006'], 'left'); assert.equal(ledgerOf()[`movie:${FAV_NEVER.imdb}`], 'own');
  // None of that reached Trakt.
  await pause(500); assert.deepEqual(listCalls(), []); assert.equal(removes(), 0);
  // As it was, for what follows: the two extra hearts gone again.
  fake.favs.get(uuid).delete(FAV_SHOW.id); fake.favs.get(uuid).delete(FAV_NEVER.id); sql(`DELETE FROM hearts WHERE key = 'movie:${FAV_NEVER.imdb}'`); sql('UPDATE favs SET found = NULL');
});
test('a heart made in an app adds the title to her Trakt watchlist, and one taken away in an app removes it: films and shows only, by their ids, once the server took it', async () => {
  // Trakt sync on is what passes them on (kept on through the next tests, and off again after the one with her MDBList key).
  await syncOn(); const from = fake.hearts.length;
  // Kept, so its going shows.
  await heartsTurn(); assert.ok(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind = 'watchlist'").length);
  // A film she takes the heart off (one the hub made), by one address; a show she hearts, by the other.
  assert.equal((await tap(FAV.four.id, 'DELETE')).status, 200);
  for (let n = 0; n < 50 && listCalls().length < 1; n++) await pause(100);
  assert.deepEqual(listCalls(), [{path: '/sync/watchlist/remove', body: {movies: [{ids: {tmdb: 74, imdb: 'tt7000004'}}]}}]);
  assert.equal((await tap(FAV_SHOW.id, 'POST', true)).status, 200);
  for (let n = 0; n < 50 && listCalls().length < 2; n++) await pause(100);
  assert.deepEqual(listCalls()[1], {path: '/sync/watchlist', body: {shows: [{ids: {tmdb: 80, imdb: 'tt7000010'}}]}});
  await pause(400);
  assert.equal(ledgerOf()['movie:tt7000004'], 'gone'); assert.equal(ledgerOf()['series:tt7000010'], 'own');
  // What the hook sent on is hers, and not yet seen on Trakt: only the list itself can say it got there.
  assert.equal(seenOf()['series:tt7000010'], 0); assert.equal(seenOf()['movie:tt7000004'], 0);
  assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind LIKE 'watchlist%'"), [], 'her kept Watchlist row is read again');
  assert.ok(!trakt.watchlist.some(entry => entry.movie?.ids.imdb === FAV.four.imdb)); assert.ok(trakt.watchlist.some(entry => entry.show?.ids.imdb === FAV_SHOW.imdb));
  // An episode, a title with no ids Trakt could use, and a heart her server refused (a title it does not have): nothing is sent.
  assert.equal((await tap(FAV_EP, 'POST')).status, 200); assert.equal((await tap(OTHER, 'POST')).status, 200); assert.equal((await tap(pack('movie', 'tt7999999'), 'DELETE')).status, 404);
  await pause(800); assert.equal(listCalls().length, 2);
  // The cron after: her own heart on the show stays hers, the film she un-hearted is not hearted again though Trakt lists it
  // still (as while its remove waits), and nothing more reaches Trakt.
  trakt.watchlist.push(listedFilm(FAV.four, 4));
  const writes = fake.hearts.length; await heartsTurn(); await heartsTurn(); assert.deepEqual(heartWrites(writes), []);
  assert.ok(hearted().includes(FAV_SHOW.id)); assert.ok(!hearted().includes(FAV.four.id)); await pause(400); assert.equal(listCalls().length, 2);
  // A call Trakt turns away waits in the outbox like any other, and goes through after.
  trakt.refuse = 1; assert.equal((await tap(FAV.five.id, 'DELETE')).status, 200);
  for (let n = 0; n < 100 && listCalls().length < 3; n++) await pause(100);
  assert.deepEqual(listCalls()[2], {path: '/sync/watchlist/remove', body: {movies: [{ids: {tmdb: 75, imdb: 'tt7000005'}}]}}); await pause(500); assert.deepEqual(waiting(), []);
  assert.ok(from < fake.hearts.length);
});
test('a heart an app made and the hook sent on is kept in step once Trakt lists it: leaving the watchlist then takes the heart away on her server, and nothing is removed from Trakt for it', async () => {
  // The show she hearted in an app is on her Trakt watchlist now (the hook's add): the next look sees it there.
  await heartsTurn(); assert.equal(ledgerOf()['series:tt7000010'], 'own'); assert.equal(seenOf()['series:tt7000010'], 1);
  // She takes it off her watchlist on Trakt itself: its heart goes on her server, by the hub, straight there.
  const writes = fake.hearts.length, sent = listCalls().length, gone = removes();
  trakt.watchlist = trakt.watchlist.filter(entry => entry.show?.ids.imdb !== FAV_SHOW.imdb);
  await heartsTurn(); await heartsTurn(); await pause(500);
  assert.deepEqual(heartWrites(writes), [`-${FAV_SHOW.id}`]); assert.ok(!hearted().includes(FAV_SHOW.id)); assert.equal(ledgerOf()['series:tt7000010'], 'left');
  assert.equal(listCalls().length, sent, 'Trakt heard nothing'); assert.equal(removes(), gone);
});
test('hearts she already had that her Trakt watchlist lacks are counted by the cron and offered once: added only when she asks, a few dozen at most, and never offered again after Not now', async () => {
  // Three hearts of her own that were never on Trakt, made on her server directly (the hook never heard of them).
  const EXTRA = Object.fromEntries([['a', 'tt7000021', 91], ['b', 'tt7000022', 92], ['c', 'tt7000023', 93]].map(([name, imdb, tmdb]) => [name, {id: pack('movie', imdb), imdb, tmdb}]));
  for (const title of Object.values(EXTRA)) {HELD[title.id] = {Id: title.id, Type: 'Movie', Name: title.imdb, ProviderIds: {Tmdb: String(title.tmdb), Imdb: title.imdb}}; fake.favs.get(uuid).add(title.id);}
  fake.favs.get(uuid).delete(OTHER); fake.favs.get(uuid).delete(FAV_EP);
  const had = hearted(), sent = listCalls().length, reads = fake.favReads, foundOf = () => JSON.parse(sql("SELECT found FROM favs WHERE person = 'ada'")[0].found ?? 'null');
  // Not counted when the page loads, and not on every run: only once the count is due (a few times a day).
  assert.deepEqual(await heartsOf(adaSite), {on: true}); await heartsTurn(); assert.equal(fake.favReads, reads); assert.deepEqual(await heartsOf(adaSite), {on: true});
  sql('UPDATE favs SET found_at = 0'); await heartsTurn(); assert.equal(fake.favReads, reads + 1);
  // What is on the watchlist, what the hub hearted or took away, and what she un-hearted are not among them: only the three.
  assert.deepEqual(foundOf().list.map(heart => heart.key).sort(), ['movie:tt7000021', 'movie:tt7000022', 'movie:tt7000023']); assert.equal(foundOf().more, false);
  assert.deepEqual(await heartsOf(adaSite), {on: true, extra: 3, more: false}); assert.deepEqual(await heartsOf(owner), {on: true}, 'the count is hers alone');
  // Counting wrote nothing anywhere: no heart moved, and Trakt heard nothing.
  assert.deepEqual(hearted(), had); await pause(400); assert.equal(listCalls().length, sent);
  // A server that ignores the filter and lists every title adds nothing: only what it says is hearted counts.
  fake.unfiltered = true; sql('UPDATE favs SET found_at = 0'); await heartsTurn(); fake.unfiltered = false; assert.equal(foundOf().list.length, 3);
  // The count is hours old by the time she answers: a heart she took off in an app since (the hook noted it) is no part of the
  // offer any more. Add them sends the other two and leaves that one off Trakt.
  assert.equal((await tap(EXTRA.c.id, 'DELETE')).status, 200); for (let n = 0; n < 50 && listCalls().length < sent + 1; n++) await pause(100); await pause(300);
  assert.equal(ledgerOf()['movie:tt7000023'], 'gone'); const early = await adaSite('POST', '/api/people/ada/favorites/add', {}); assert.deepEqual(early.body, {added: 2, more: false});
  for (let n = 0; n < 50 && listCalls().length < sent + 2; n++) await pause(100); await pause(300);
  assert.deepEqual(listCalls().at(-1), {path: '/sync/watchlist', body: {movies: [{ids: {tmdb: 91, imdb: 'tt7000021'}}, {ids: {tmdb: 92, imdb: 'tt7000022'}}]}}); assert.equal(ledgerOf()['movie:tt7000023'], 'gone');
  // Back as it was for what follows (that add and her un-heart undone here and on the stand-in), and counted again.
  sql("DELETE FROM hearts WHERE key LIKE '%:tt700002_'"); fake.favs.get(uuid).add(EXTRA.c.id); trakt.watchlist = trakt.watchlist.filter(entry => !/^tt700002/.test((entry.movie ?? entry.show).ids.imdb)); trakt.calls.splice(-2);
  sql('UPDATE favs SET found_at = 0'); await heartsTurn(); assert.equal(foundOf().list.length, 3);
  // Not now: kept for those three, which are never offered again, however often they are counted. Nothing is sent.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/favorites/later', {})).body, {added: 0}); assert.deepEqual(await heartsOf(adaSite), {on: true});
  for (const key of ['movie:tt7000021', 'movie:tt7000022', 'movie:tt7000023']) assert.equal(ledgerOf()[key], 'pass');
  sql('UPDATE favs SET found_at = 0'); await heartsTurn(); assert.equal(foundOf(), null); assert.deepEqual(await heartsOf(adaSite), {on: true}); await pause(300); assert.equal(listCalls().length, sent);
  // Passed on, they stay out of step on purpose: never taken away for not being on Trakt.
  await heartsTurn(); assert.deepEqual(hearted(), had);
  // A new set later (two more hearts): offered again, and Add them sends one watchlist add for both, through the outbox, noted
  // as hers. Only ever an add.
  const MORE = Object.fromEntries([['d', 'tt7000024', 94], ['e', 'tt7000025', 95]].map(([name, imdb, tmdb]) => [name, {id: pack(name === 'e' ? 'series' : 'movie', imdb), imdb, tmdb}]));
  for (const [name, title] of Object.entries(MORE)) {HELD[title.id] = {Id: title.id, Type: name === 'e' ? 'Series' : 'Movie', Name: title.imdb, ProviderIds: {Tmdb: String(title.tmdb), Imdb: title.imdb}}; fake.favs.get(uuid).add(title.id);}
  sql('UPDATE favs SET found_at = 0'); await heartsTurn(); assert.deepEqual(await heartsOf(adaSite), {on: true, extra: 2, more: false}); assert.equal(listCalls().length, sent, 'never by itself');
  const writes = fake.hearts.length, added = await adaSite('POST', '/api/people/ada/favorites/add', {}); assert.deepEqual(added.body, {added: 2, more: false});
  for (let n = 0; n < 50 && listCalls().length < sent + 1; n++) await pause(100);
  assert.deepEqual(listCalls().slice(sent), [{path: '/sync/watchlist', body: {movies: [{ids: {tmdb: 94, imdb: 'tt7000024'}}], shows: [{ids: {tmdb: 95, imdb: 'tt7000025'}}]}}]);
  assert.equal(ledgerOf()['movie:tt7000024'], 'own'); assert.equal(ledgerOf()['series:tt7000025'], 'own'); assert.deepEqual(await heartsOf(adaSite), {on: true});
  // Asked again, there is nothing left to add; and once Trakt lists them the next look counts them seen there, writing no heart.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/favorites/add', {})).body, {added: 0}); await pause(300); assert.equal(listCalls().length, sent + 1);
  await heartsTurn(); assert.equal(seenOf()['movie:tt7000024'], 1); assert.equal(seenOf()['series:tt7000025'], 1); assert.deepEqual(heartWrites(writes), []);
  // Capped: with more hearts than the offer holds, it holds fifty and says there are more; Add them sends those fifty in one call.
  const MANY = Array.from({length: 55}, (_, n) => ({id: pack('movie', `tt71${String(n).padStart(5, '0')}`), imdb: `tt71${String(n).padStart(5, '0')}`, tmdb: 7100000 + n}));
  for (const title of MANY) {HELD[title.id] = {Id: title.id, Type: 'Movie', Name: title.imdb, ProviderIds: {Tmdb: String(title.tmdb), Imdb: title.imdb}}; fake.favs.get(uuid).add(title.id);}
  sql('UPDATE favs SET found_at = 0'); await heartsTurn(); assert.deepEqual(await heartsOf(adaSite), {on: true, extra: 50, more: true});
  const capped = await adaSite('POST', '/api/people/ada/favorites/add', {}); assert.deepEqual(capped.body, {added: 50, more: true});
  for (let n = 0; n < 50 && listCalls().length < sent + 2; n++) await pause(100);
  assert.equal(listCalls().at(-1).path, '/sync/watchlist'); assert.equal(listCalls().at(-1).body.movies.length, 50); assert.equal(removes(), 2, 'only the two her own app asked for, earlier');
  // Those gone again, with their notes, for what follows.
  for (const title of [...MANY, ...Object.values(EXTRA), ...Object.values(MORE)]) {fake.favs.get(uuid).delete(title.id); delete HELD[title.id];}
  sql("DELETE FROM hearts WHERE key LIKE 'movie:tt71_____' OR key LIKE '%:tt700002_'"); sql('UPDATE favs SET found = NULL'); trakt.watchlist = trakt.watchlist.filter(entry => !/^tt(71|700002)/.test((entry.movie ?? entry.show).ids.imdb));
});
test('with her own MDBList key too, Trakt still leads: MDBList sync on, her setup passes hearts on to MDBList itself and the cron step runs as before; MDBList sync off, hearts stay on her server; the hub never calls MDBList for a heart, and removes nothing from Trakt outside the hook', async () => {
  const mdbHearts = () => lists.all.filter(call => /watchlist/.test(call) && !call.startsWith('GET ')), turns = async n => {for (let i = 0; i < n; i++) await heartsTurn();};
  // Her key saved, with MDBList sync on: the switch stays as she set it, the ledger stays, and her setup now sends hearts on to
  // MDBList by itself (['mdblist'] with tracking on).
  const ledger = ledgerOf(), gone = removes();
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(setupOf(), [['mdblist'], true]); assert.deepEqual(await heartsOf(adaSite), {on: true}); assert.deepEqual(ledgerOf(), ledger); assert.deepEqual(await heartsOf(owner), {on: true});
  lists.all.length = 0;
  // The cron step runs for ['mdblist']: a title newly on her Trakt watchlist is hearted on her server, and one that left it
  // (the hub's own heart) loses its heart there. Her server does the rest for MDBList; the hub asks nothing of MDBList.
  const from = fake.hearts.length; trakt.watchlist = [listedFilm(FAV.four, 0), ...trakt.watchlist.filter(entry => entry.movie?.ids.imdb !== FAV.one.imdb && entry.movie?.ids.imdb !== FAV.four.imdb)];
  await turns(3); assert.deepEqual(heartWrites(from).sort(), ['+four', '-one']); assert.equal(ledgerOf()['movie:tt7000001'], 'left'); assert.equal(ledgerOf()['movie:tt7000004'], 'hub');
  await pause(400); assert.equal(removes(), gone, 'no Trakt removal from the cron'); assert.deepEqual(mdbHearts(), []);
  // The hook, the same: an app's heart adds to Trakt and an app's un-heart removes from Trakt, the only removal there is.
  const sent = listCalls().length;
  assert.equal((await tap(FAV.one.id, 'POST')).status, 200); for (let n = 0; n < 50 && listCalls().length < sent + 1; n++) await pause(100);
  assert.deepEqual(listCalls().at(-1), {path: '/sync/watchlist', body: {movies: [{ids: {tmdb: 71, imdb: 'tt7000001'}}]}});
  assert.equal((await tap(FAV.one.id, 'DELETE')).status, 200); for (let n = 0; n < 50 && listCalls().length < sent + 2; n++) await pause(100);
  assert.deepEqual(listCalls().at(-1), {path: '/sync/watchlist/remove', body: {movies: [{ids: {tmdb: 71, imdb: 'tt7000001'}}]}}); await pause(400);
  assert.equal(removes(), gone + 1); assert.deepEqual(mdbHearts(), [], 'the hub itself never writes a heart to MDBList');
  // A title taken off her MDBList watchlist changes nothing on Trakt and is not put back: the hub does not read MDBList for
  // hearts at all, and its looks at Trakt find nothing to do.
  const writes = fake.hearts.length; lists.watchlist = []; await turns(2); await pause(300); assert.deepEqual(heartWrites(writes), []); assert.equal(removes(), gone + 1);
  // Her setup saying anything else right now (hearts to MDBList with tracking off, as between a change and its save): nothing
  // is written by the hub until it is saved.
  const config = playerOf('Ada')[1].config; config.mdblistWatchTracking = false;
  // Listed again in a later second than her own app's un-heart above: Trakt's times are whole seconds, and a listing counts as new
  // only when it is later than what the ledger has (hearts.ts).
  await pause(1100);
  trakt.watchlist = [listedFilm(FAV.one, 0), ...trakt.watchlist]; await turns(2); assert.deepEqual(heartWrites(writes), []); config.mdblistWatchTracking = true;
  // The other way round (hearts kept on the server while her setup tells MDBList of what she does: a setup from before the
  // switch was turned on, not saved yet, about to read her saves from MDBList instead): nothing is written either.
  config.jellyfinWatchlistServices = ['server']; await turns(2); assert.deepEqual(heartWrites(writes), [], 'not into a setup about to change'); config.jellyfinWatchlistServices = ['mdblist'];
  const relisted = trakt.watchlist[0].listed_at;
  await turns(2); assert.deepEqual(heartWrites(writes), ['+one'], JSON.stringify({relisted: Date.parse(relisted) / 1000, ledger: sql("SELECT key, state, listed, at, seen FROM hearts WHERE key = 'movie:tt7000001'"), outbox: sql("SELECT kind, tries, next - unixepoch() AS due FROM trakt_outbox WHERE person = 'ada'"),
    waits: sql("SELECT at - unixepoch() AS left FROM runs WHERE job = 'trakt-pause'"), favs: sql("SELECT checked, good FROM favs WHERE person = 'ada'"), refuse: trakt.refuse, pace: trakt.pace}));
  // MDBList sync off, her key kept: her setup keeps hearts on the server (['server'], nothing passed on), and the hub goes on as
  // with Trakt alone: its own writes go to her server and nowhere else.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(setupOf(), [['server'], false]); assert.deepEqual(await heartsOf(adaSite), {on: true});
  const off = fake.hearts.length; lists.all.length = 0; trakt.watchlist = trakt.watchlist.filter(entry => entry.movie?.ids.imdb !== FAV.one.imdb);
  await turns(2); assert.deepEqual(heartWrites(off), ['-one']); await pause(300); assert.deepEqual(mdbHearts(), []); assert.equal(removes(), gone + 1);
  // Switched off and on with the key kept: no heart moves, nothing is removed from Trakt.
  assert.equal((await favorites(adaSite, false)).status, 200); await cron(); await pause(300); assert.equal(removes(), gone + 1); assert.equal((await favorites(adaSite, true)).status, 200);
  // The key gone again, as it was: Trakt alone, with Trakt sync off again.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist/key')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(setupOf(), [['server'], false]);
  for (let n = 0; n < 50 && waiting().length; n++) await pause(100);
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.deepEqual(waiting(), []);
});
/* Shows to tick whole: each with a Season title per season and its episodes, as her server would list them. */
const LONG = {id: pack('series', 'tt7300000'), imdb: 'tt7300000', tmdb: 7300}, HUGE = {id: pack('series', 'tt7400000'), imdb: 'tt7400000', tmdb: 7400}, BURST = {id: pack('series', 'tt7600000'), imdb: 'tt7600000', tmdb: 7600};
const seasonOf = (show, n) => `season-${show.imdb}-${n}`, episodeOf = (show, s, e) => pack('episode', show.imdb, s, e);
const hold = (show, name, seasons) => {
  HELD[show.id] = {Id: show.id, Type: 'Series', Name: name, ProviderIds: {Tmdb: String(show.tmdb), Imdb: show.imdb}};
  for (const [s, count] of Object.entries(seasons)) {
    HELD[seasonOf(show, s)] = {Id: seasonOf(show, s), Type: 'Season', Name: `Season ${s}`, SeriesId: show.id, SeriesName: name, IndexNumber: Number(s)};
    for (let e = 1; e <= count; e++) HELD[episodeOf(show, Number(s), e)] = {Id: episodeOf(show, Number(s), e), Type: 'Episode', Name: `Episode ${e}`, SeriesId: show.id, SeasonId: seasonOf(show, s), SeriesName: name, ParentIndexNumber: Number(s), IndexNumber: e, RunTimeTicks: 3000e7, ProviderIds: {}};
  }
};
const tick = (id, method = 'POST') => raw(`/Users/${jf}/PlayedItems/${id}`, token, {method, ...(method === 'POST' ? {body: '{}'} : {})});
const playsOf = title => sql(`SELECT item, detail, position, duration, playing, ids, scrobbled FROM plays WHERE person = 'ada' AND title = '${title}'`);
const landed = async (title, n) => {for (let i = 0; i < 60 && playsOf(title).length < n; i++) await pause(100); await pause(400); return playsOf(title);};
const marksOf = title => sql(`SELECT count(*) AS n FROM sittings WHERE person = 'ada' AND parts = 'marked' AND item IN (SELECT item FROM plays WHERE person = 'ada' AND title = '${title}')`)[0].n;
const historyCalls = () => trakt.calls.filter(call => call.path === '/sync/history');
// A removal of one play alone, by its history id, and nothing named beside it.
const onePlay = body => !!body && Object.keys(body).join() === 'ids' && body.ids.length === 1 && Number.isInteger(body.ids[0]);
test('a tick on a whole season or show is each of its episodes ticked, never one play of the season or show, however many; a tick taken away with her Trakt sync off stops counting here and is sent nowhere; and while her Trakt sync is off what she finished here joins Recently Watched', async () => {
  hold(LONG, 'Long Show', {1: 20, 2: 3}); hold(HUGE, 'Huge Show', {1: 61});
  // Her Trakt is connected and its sync is off (never turned on for this connection).
  assert.equal((await matchingOf()).on, false); trakt.calls.length = 0;
  // Season 1 ticked whole in an app, as one request for the season: twenty plays, one an episode, each at its end and a line of
  // its own on Activity, and none for the season itself.
  assert.equal((await tick(seasonOf(LONG, 1))).status, 200);
  const first = await landed('Long Show', 20), numbered = (season, count) => Array.from({length: count}, (_, n) => `Season ${season} · Episode ${n + 1}`).sort();
  assert.deepEqual(first.map(row => row.detail).sort(), numbered(1, 20)); assert.deepEqual(first.map(row => row.item).sort(), Array.from({length: 20}, (_, n) => episodeOf(LONG, 1, n + 1)).sort());
  assert.ok(first.every(row => row.position === 3000 && row.duration === 3000 && row.playing === 0 && row.ids === null && row.scrobbled === null), JSON.stringify(first[0]));
  assert.deepEqual(sql(`SELECT item FROM plays WHERE person = 'ada' AND item IN ('${seasonOf(LONG, 1)}', '${LONG.id}')`), [], 'never a play of the season or the show'); assert.equal(marksOf('Long Show'), 20);
  // The whole show ticked: what is finished here already stays as it was, and season 2's three episodes join.
  assert.equal((await tick(LONG.id)).status, 200); const all = await landed('Long Show', 23);
  assert.deepEqual(all.map(row => row.detail).sort(), [...numbered(1, 20), ...numbered(2, 3)].sort()); assert.equal(marksOf('Long Show'), 23);
  // A season of sixty-one the same, and the show after it adds nothing. For a season her server lists no episodes for, nothing is noted.
  HELD['season-none'] = {Id: 'season-none', Type: 'Season', Name: 'Season 9', SeriesId: 'nothing-here', SeriesName: 'Gone Show', IndexNumber: 9};
  for (const id of [seasonOf(HUGE, 1), HUGE.id, 'season-none']) assert.equal((await tick(id)).status, 200);
  assert.equal((await landed('Huge Show', 61)).length, 61); await pause(1200); assert.equal(playsOf('Huge Show').length, 61); assert.equal(marksOf('Huge Show'), 61); assert.deepEqual(playsOf('Gone Show'), []);
  assert.deepEqual(sql(`SELECT item FROM plays WHERE person = 'ada' AND item IN ('${seasonOf(HUGE, 1)}', '${HUGE.id}', 'season-none')`), []);
  // The season's tick taken away in the app, with her Trakt sync off: her server hears, the hub's own record of those twenty no
  // longer counts them as watched (the plays stay, for Activity), and nothing is sent to Trakt or kept to send.
  const gone = () => sql(`SELECT count(*) AS n FROM plays WHERE person = 'ada' AND title = 'Long Show' AND unwatched > 0`)[0].n;
  assert.equal((await tick(seasonOf(LONG, 1), 'DELETE')).status, 200); for (let n = 0; n < 40 && gone() < 20; n++) await pause(100); await pause(400);
  assert.equal(playsOf('Long Show').length, 23); assert.equal(gone(), 20); assert.deepEqual(fake.unticks.slice(-1), [seasonOf(LONG, 1)]);
  assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []); assert.deepEqual(trakt.removals, []);
  // A season of more than sixty episodes un-marked, with her sync still off: each of its sixty-one is noted as un-marked here,
  // and nothing is sent to Trakt or kept to send, now or by the runs after.
  const hugeNoted = () => sql("SELECT count(*) AS n FROM sent WHERE person = 'ada' AND place = 'here' AND play LIKE 'u:show/7400:%'")[0].n;
  assert.equal((await tick(seasonOf(HUGE, 1), 'DELETE')).status, 200); for (let n = 0; n < 40 && hugeNoted() < 61; n++) await pause(100); await pause(600);
  assert.equal(hugeNoted(), 61); assert.deepEqual(waiting(), []); await cron(); await cron();
  assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []); assert.deepEqual(trakt.removals, []);
  sql("DELETE FROM sent WHERE person = 'ada' AND play LIKE 'u:show/7400:%'; DELETE FROM sittings WHERE person = 'ada' AND item IN (SELECT item FROM plays WHERE person = 'ada' AND title = 'Huge Show'); DELETE FROM plays WHERE person = 'ada' AND title = 'Huge Show'");
  // Ticked again whole, they are watched again, as they were for what follows.
  assert.equal((await tick(seasonOf(LONG, 1))).status, 200); for (let n = 0; n < 40 && gone() > 0; n++) await pause(100); await pause(400);
  assert.equal(gone(), 0); assert.equal(playsOf('Long Show').length, 23); assert.ok(playsOf('Long Show').every(row => row.position === 3000));
  // With sync off none of it reached Trakt or waits to.
  assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []);
  // Recently Watched: Trakt's history and what she finished or ticked here as one list (her MDBList's too, when it has any), newest
  // first, each title once. One only begun here is not in it.
  const watched = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl, fresh = () => sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'history%'");
  const row = async () => {const out = []; for (let skip = 0; skip < 200; skip += 20) {const page = (await (await fetch(skip ? watched.replace(/\.json$/, `/skip=${skip}.json`) : watched)).json()).metas; out.push(...page); if (page.length < 20) break;} return out;};
  const SEEN = pack('movie', 'tt7500001'), HALF = pack('movie', 'tt7500002');
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', '${SEEN}', 'Seen Through', 'Movie', 5800, 6000, 'Test · Phone', 0, unixepoch() - 600, '' FROM hubs;
    INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', '${HALF}', 'Half Seen', 'Movie', 900, 6000, 'Test · Phone', 0, unixepoch() - 30, '' FROM hubs`);
  const longOnTrakt = {title: 'Long Show', ids: {imdb: LONG.imdb, tmdb: LONG.tmdb}};
  trakt.history = [{watched_at: ago(2), type: 'movie', movie: MOVIE.heat}, {watched_at: ago(5), type: 'episode', episode: {season: 1, number: 1}, show: longOnTrakt}, {watched_at: ago(6), type: 'movie', movie: MOVIE.gump}]; fresh();
  const off = await row(), names = off.map(meta => meta.name);
  assert.equal(names[0], 'Long Show', 'ticked here just now, though Trakt has it from five days ago'); assert.equal(names.filter(name => name === 'Long Show').length, 1, 'a title in both shows once');
  assert.ok(names.includes('Seen Through')); assert.ok(!names.includes('Half Seen')); assert.ok(names.indexOf('Seen Through') < names.indexOf('Heat')); assert.ok(names.indexOf('Heat') < names.indexOf('Forrest Gump'));
  assert.equal(new Set(off.map(meta => meta.id)).size, off.length); assert.deepEqual(off.find(meta => meta.name === 'Long Show'), {id: LONG.imdb, type: 'series', name: 'Long Show'});
  // With her Trakt sync on it is the same list by the same rule: Trakt then has what she watches here too, and a title in both
  // shows once. With nothing of hers but Trakt, it is Trakt's history as it comes.
  await syncOn(); fresh();
  assert.deepEqual(await row(), off);
  fresh(); await traktAlone(async () => assert.deepEqual(await row(), [{id: 'tt0113277', type: 'movie', name: 'Heat'}, {id: LONG.imdb, type: 'series', name: 'Long Show'}, {id: 'tt0109830', type: 'movie', name: 'Forrest Gump'}])); fresh();
  sql(`DELETE FROM plays WHERE person = 'ada' AND item IN ('${SEEN}', '${HALF}')`);
});
test('with Trakt sync on: a season ticked whole is one history add for its episodes, a burst of twenty single ticks is twenty plays and a few history adds that carry all twenty, a second apart, and an episode un-ticked afterwards leaves her Trakt history and is not ticked again by sync', async () => {
  hold(BURST, 'Burst Show', {1: 20, 2: 4});
  assert.equal((await matchingOf()).on, true); trakt.calls.length = 0; trakt.history = [];
  // Season 2, one request: four plays here, and one add to her Trakt history naming all four under the show, dated now.
  assert.equal((await tick(seasonOf(BURST, 2))).status, 200);
  const season = await landed('Burst Show', 4); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300);
  assert.equal(season.length, 4); assert.equal(historyCalls().length, 1); const [show] = historyCalls()[0].body.shows;
  assert.deepEqual(show.ids, {tmdb: 7600, imdb: 'tt7600000'}); assert.deepEqual(show.seasons.map(item => [item.number, item.episodes.map(episode => episode.number)]), [[2, [1, 2, 3, 4]]]);
  assert.ok(show.seasons[0].episodes.every(episode => Math.abs(Date.parse(episode.watched_at) - Date.now()) < 60_000)); assert.equal(historyCalls()[0].body.movies, undefined);
  // Each episode keeps what Trakt knows it by and that Trakt was told, as a single tick does.
  const kept = playsOf('Burst Show'); assert.ok(kept.every(row => row.scrobbled === 'watched' && row.position === 3000)); assert.deepEqual(kept.map(row => JSON.parse(row.ids).episode.number).sort(), [1, 2, 3, 4]);
  assert.deepEqual(JSON.parse(kept[0].ids).show, {ids: {tmdb: 7600, imdb: 'tt7600000'}});
  // Ticked again whole: nothing new here, and nothing more to Trakt.
  assert.equal((await tick(seasonOf(BURST, 2))).status, 200); await pause(1200); assert.equal(historyCalls().length, 1); assert.equal(playsOf('Burst Show').length, 4);
  // She takes the tick off one of them in the app, then off the whole season: her server hears each, and each is one removal
  // from her Trakt history, the season's naming its four episodes under the show (never the show or the season alone).
  const removed = () => trakt.calls.filter(call => call.path === '/sync/history/remove').map(call => call.body), had = trakt.removals.length;
  assert.equal((await tick(episodeOf(BURST, 2, 1), 'DELETE')).status, 200); for (let n = 0; n < 50 && removed().length < 1; n++) await pause(100);
  assert.equal((await tick(seasonOf(BURST, 2), 'DELETE')).status, 200); for (let n = 0; n < 50 && removed().length < 2; n++) await pause(100); await pause(400);
  // The one episode was a tick made here and nothing else: only the play that tick added goes, by its history id (the test further down).
  assert.ok(onePlay(removed()[0]), JSON.stringify(removed()[0]));
  assert.deepEqual(removed()[1], {shows: [{ids: {tmdb: 7600, imdb: 'tt7600000'}, seasons: [{number: 2, episodes: [{number: 1}, {number: 2}, {number: 3}, {number: 4}]}]}]});
  assert.equal(trakt.calls.length, 3, 'the add and the two removals'); assert.equal(trakt.removals.length, had + 2); assert.deepEqual(waiting(), []);
  assert.ok(playsOf('Burst Show').every(row => row.scrobbled === null)); assert.equal(sql(`SELECT count(*) AS n FROM plays WHERE person = 'ada' AND title = 'Burst Show' AND unwatched > 0`)[0].n, 4);
  // Say Trakt still listed all four, from days ago (plays the hub never sent, so nothing but the un-mark holds them back), and
  // her whole two weeks are looked at afresh: her next turns of sync do not tick them back.
  const onTrakt = {title: 'Burst Show', ids: {imdb: BURST.imdb, tmdb: BURST.tmdb}}, at = ago(2), ticks = fake.ticks.length;
  trakt.history = [1, 2, 3, 4].map(number => ({watched_at: at, type: 'episode', episode: {season: 2, number}, show: onTrakt}));
  trakt.activity = {movies: trakt.activity.movies, episodes: {watched_at: new Date().toISOString(), paused_at: trakt.activity.episodes.paused_at}};
  for (const id of [1, 2, 3, 4].map(number => episodeOf(BURST, 2, number))) HELD[id].UserData = {};
  sql("UPDATE sync SET checked = 0, stamps = NULL WHERE person = 'ada'"); await cron(); sql("UPDATE sync SET checked = 0, stamps = NULL WHERE person = 'ada'"); await cron();
  assert.deepEqual(fake.ticks.slice(ticks).filter(tick => HELD[tick.id]?.SeriesId === BURST.id), [], 'not ticked again'); sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'");
  // Twenty episodes ticked one by one at once, as an app marking "up to here" might: each request is its own, and Trakt takes one
  // write a second (turning away any sooner, as it does). The first goes as it comes; the rest wait behind it (trakt.ts, deliver) and
  // go together a few calls in all (flush), a second apart, so none is turned away, until all twenty are there, each once.
  trakt.calls.length = 0; trakt.pace = 1000; trakt.refused.length = 0;
  const burst = await Promise.all(Array.from({length: 20}, (_, n) => tick(episodeOf(BURST, 1, n + 1)))); assert.ok(burst.every(answer => answer.status === 200));
  for (let n = 0; n < 80 && playsOf('Burst Show').length < 24; n++) await pause(250);
  // (Each round once what the requests carry on with is over: what one of them is sending is not made due again under it.)
  const episodesSent = () => historyCalls().flatMap(call => call.body.shows.flatMap(item => item.seasons.flatMap(part => part.episodes.map(episode => `${part.number}:${episode.number}`))));
  for (let round = 0; round < 12 && (waiting().length || episodesSent().length < 20); round++) {await pause(1500); await idle(); resumed(); await cron();}
  const twenty = playsOf('Burst Show').filter(row => row.detail.startsWith('Season 1 ·'));
  assert.deepEqual(twenty.map(row => row.detail).sort(), Array.from({length: 20}, (_, n) => `Season 1 · Episode ${n + 1}`).sort()); assert.ok(twenty.every(row => row.position === row.duration && row.duration > 0 && row.playing === 0 && row.scrobbled === 'watched'), JSON.stringify(twenty.find(row => row.scrobbled !== 'watched')));
  // (The four of season 2 were un-ticked above: a tick taken back leaves no line on Activity, so only these twenty are there.)
  assert.equal(marksOf('Burst Show'), 20);
  assert.deepEqual(episodesSent().sort(), Array.from({length: 20}, (_, n) => `1:${n + 1}`).sort(), 'each episode once'); assert.ok(historyCalls().length <= 4, String(historyCalls().length));
  assert.deepEqual(trakt.refused, [], 'none turned away'); assert.deepEqual(waiting(), []);
  // A write slow to reach Trakt, and her next tick made just after it was answered: that one still reaches Trakt a second or more
  // after the first did there, so it is taken too (trakt.ts, write: her next second counts from the answer).
  const PACED = {id: pack('series', 'tt7620000'), imdb: 'tt7620000', tmdb: 7620}; hold(PACED, 'Paced Show', {1: 2}); trakt.calls.length = 0; trakt.hold = 150;
  assert.equal((await tick(episodeOf(PACED, 1, 1))).status, 200); for (let n = 0; n < 100 && historyCalls().length < 1; n++) await pause(20); await pause(100);
  assert.equal((await tick(episodeOf(PACED, 1, 2))).status, 200); for (let n = 0; n < 100 && historyCalls().length + trakt.refused.length < 2; n++) await pause(50); await idle();
  assert.deepEqual(trakt.refused.map(call => call.path), [], 'the write after a slow one is not turned away'); assert.equal(historyCalls().length, 2);
  trakt.pace = 0; trakt.calls.length = 0; trakt.history = [];
});
/* ---------- marked unwatched in an app ---------- */
const UNW = {id: pack('movie', 'tt7710001'), imdb: 'tt7710001', tmdb: 7711}, CTRL = {id: pack('movie', 'tt7710002'), imdb: 'tt7710002', tmdb: 7712}, NOPLAY = {id: pack('movie', 'tt7710003'), imdb: 'tt7710003', tmdb: 7713};
const KEPT = {id: pack('movie', 'tt7710004'), imdb: 'tt7710004', tmdb: 7714}, OFF = {id: pack('movie', 'tt7710005'), imdb: 'tt7710005', tmdb: 7715}, PAIR = {id: pack('series', 'tt7720000'), imdb: 'tt7720000', tmdb: 7720};
const holdFilm = (film, name) => {HELD[film.id] = {Id: film.id, Type: 'Movie', Name: name, ProviderIds: {Tmdb: String(film.tmdb), Imdb: film.imdb}, RunTimeTicks: 6000e7, UserData: {}};};
const removalsOf = () => trakt.calls.filter(call => call.path === '/sync/history/remove').map(call => call.body);
const removedTo = async count => {for (let n = 0; n < 60 && removalsOf().length < count; n++) await pause(100); await pause(400); return removalsOf();};
const playOf = item => sql(`SELECT unwatched, scrobbled, position, duration FROM plays WHERE person = 'ada' AND item = '${item}'`)[0];
const unmarksOf = () => sql("SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND play LIKE 'u:%' ORDER BY play").map(row => row.play);
const filmOn = film => ({title: HELD[film.id].Name, ids: {imdb: film.imdb, tmdb: film.tmdb}});
// Every removal the tests' own app un-marks should have made, with Trakt sync on: nothing else ever makes one.
let removalsMade = 0;
test('marked unwatched in an app with Trakt sync on: one removal from her Trakt history, by the film’s ids or the episode’s show, season and number, delivered at once and listed as removed; her own record stops counting it', async () => {
  holdFilm(UNW, 'Unwatch Me'); holdFilm(CTRL, 'Control Film'); holdFilm(NOPLAY, 'Never Played Here');
  assert.equal((await matchingOf()).on, true); trakt.calls.length = 0; trakt.history = []; removalsMade = trakt.removals.length;
  // Ticked in an app: one add to her history, and Trakt counts as told.
  assert.equal((await tick(UNW.id)).status, 200); await landed('Unwatch Me', 1); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300);
  assert.equal(historyCalls().length, 1); assert.equal(playOf(UNW.id).scrobbled, 'watched'); assert.equal(playOf(UNW.id).unwatched, 0);
  // Un-marked in the app: her server takes it, and one removal goes. It was only a tick made here, so it is that one play, by its history id.
  assert.equal((await tick(UNW.id, 'DELETE')).status, 200);
  assert.ok(onePlay((await removedTo(1))[0])); assert.equal(removalsOf().length, 1); assert.deepEqual(waiting(), []);
  assert.equal(HELD[UNW.id].UserData.Played, false); assert.ok(playOf(UNW.id).unwatched > 0); assert.equal(playOf(UNW.id).scrobbled, null);
  // An episode ticked here: the same, found under its show's ids with its season and number.
  assert.equal((await tick(episodeOf(BURST, 1, 5), 'DELETE')).status, 200);
  assert.ok(onePlay((await removedTo(2))[1])); assert.ok(!trakt.added.some(play => play.type === 'episode' && play.show.ids.tmdb === 7600 && play.episode.season === 1 && play.episode.number === 5), 'the episode’s tick is off her history');
  // By the other address apps use, for a film never played through the hub: still hers to un-watch on Trakt.
  assert.equal((await raw(`/UserPlayedItems/${NOPLAY.id}?userId=${jf}`, token, {method: 'DELETE'})).status, 200);
  assert.deepEqual((await removedTo(3))[2], {movies: [{ids: {tmdb: 7713, imdb: 'tt7710003'}}]}); assert.equal(trakt.calls.length, 4, 'one add, three removals, nothing else');
  assert.deepEqual(waiting(), []); removalsMade += 3; assert.equal(trakt.removals.length, removalsMade);
  // Each is noted as un-marked, by hub and person, and listed for her alone in plain words.
  assert.deepEqual(unmarksOf().filter(key => /771|7600:1:5/.test(key)), ['u:movie/7711', 'u:movie/7713', 'u:show/7600:1:5']);
  assert.deepEqual(sql("SELECT DISTINCT s.person, h.code FROM sent s JOIN hubs h ON h.id = s.hub WHERE s.play LIKE 'u:%' OR s.play LIKE 'r:%'"), [{person: 'ada', code: hub.code}]);
  const listed = (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.filter(item => item.removed);
  assert.deepEqual(listed.map(item => [item.title, item.detail, item.to, item.spot]).sort(), [['Burst Show', 'Season 1 · Episode 5', 'trakt', false], ['Never Played Here', 'Movie', 'trakt', false], ['Unwatch Me', 'Movie', 'trakt', false],
    ['Burst Show', 'Season 2', 'trakt', false], ['Burst Show', 'Season 2 · Episode 1', 'trakt', false]].sort());
  assert.equal((await owner('GET', '/api/people/ada/matching/synced')).status, 403);
});
test('an un-mark sticks: Trakt’s older history never ticks the title here again, from the cron’s look, her page’s pass, bringing her places level or the daily look at Trakt and MDBList; a title beside it is ticked as ever', async () => {
  const due = () => sql("UPDATE sync SET checked = 0, stamps = NULL WHERE person = 'ada'"), names = from => fake.ticks.slice(from).map(tick => HELD[tick.id].Type === 'Episode' ? `${HELD[tick.id].SeriesName} ${HELD[tick.id].ParentIndexNumber}x${HELD[tick.id].IndexNumber}` : HELD[tick.id].Name);
  // Her progress kept here for this (her own server is what Trakt's plays are ticked on), as it is put back at the end.
  const wasLists = (await adaSite('GET', '/api/state')).body.hub.people[0].lists;
  if (wasLists) {assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});}
  // Say her removals never reached Trakt: it still lists the film and the episode, watched three days ago (plays the hub never
  // sent, so nothing but the un-mark holds them back), beside a film she really did watch elsewhere then.
  const old = ago(3), show = {title: 'Burst Show', ids: {trakt: 7600, imdb: BURST.imdb, tmdb: BURST.tmdb}};
  const still = [{watched_at: old, type: 'movie', movie: filmOn(UNW)}, {watched_at: old, type: 'movie', movie: filmOn(CTRL)}, {watched_at: old, type: 'episode', episode: {season: 1, number: 5}, show}];
  const clear = () => {HELD[UNW.id].UserData = {}; HELD[episodeOf(BURST, 1, 5)].UserData = {};};
  trakt.history = still; clear(); trakt.calls.length = 0; trakt.activity = {movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}, episodes: {...trakt.activity.episodes, watched_at: new Date().toISOString()}};
  // The cron's look, over her whole two weeks.
  let from = fake.ticks.length; due(); await cron(); due(); await cron();
  assert.deepEqual(names(from), ['Control Film']); assert.ok(HELD[CTRL.id].UserData.Played); assert.ok(!HELD[UNW.id].UserData.Played); assert.ok(!HELD[episodeOf(BURST, 1, 5)].UserData.Played);
  // Her own page's pass, which looks at the same two weeks (the film beside it un-ticked on her server, to show the pass ticks).
  HELD[CTRL.id].UserData = {}; sql("DELETE FROM sent WHERE person = 'ada' AND play = 'i:movie/7712'"); from = fake.ticks.length;
  const passed = await adaSite('POST', '/api/people/ada/matching/pass', {}); assert.equal(passed.status, 200, JSON.stringify(passed.body));
  assert.deepEqual(names(from), ['Control Film']); assert.ok(!HELD[UNW.id].UserData.Played);
  // The film beside it, un-marked in the app in its turn: what the ledger held of it as ticked here is let go, and only the
  // un-mark's date holds its older plays back. So a play of it on Trakt from after the un-mark is ticked here like anything new,
  // while the one from three days ago still is not.
  assert.deepEqual(sql("SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND play LIKE '%movie/7712'"), [{play: 'i:movie/7712'}]);
  assert.equal((await tick(CTRL.id, 'DELETE')).status, 200); assert.deepEqual(await removedTo(1), [{movies: [{ids: {tmdb: 7712, imdb: 'tt7710002'}}]}]); removalsMade += 1;
  assert.deepEqual(sql("SELECT play FROM sent WHERE person = 'ada' AND place = 'here' AND play LIKE '%movie/7712' ORDER BY play").map(row => row.play), ['u:movie/7712', 'x:i:movie/7712']);
  clear(); from = fake.ticks.length; due(); await cron(); assert.deepEqual(names(from), [], 'its play from three days ago stays out'); assert.ok(!HELD[CTRL.id].UserData.Played);
  // (Watched a second or more after the un-mark, and stamped to the second as Trakt stamps it: the hub reads Trakt up to the second
  // it is in, so a play stamped later within that second would not be read until the next.)
  await pause(1500); trakt.history = [{watched_at: new Date(Math.floor(Date.now() / 1000) * 1000).toISOString(), type: 'movie', movie: filmOn(CTRL)}, ...still];
  trakt.activity = {...trakt.activity, movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}}; due(); await cron();
  assert.deepEqual(names(from), ['Control Film'], 'watched again on Trakt, it comes back'); assert.ok(HELD[CTRL.id].UserData.Played); assert.ok(!HELD[UNW.id].UserData.Played);
  // Her places brought level (level.ts): what Trakt has that her server lacks is ticked there. The episode she un-marked is not;
  // another show's is. (Nothing she watched here goes to Trakt meanwhile: she has not agreed to what came before.)
  hold(PAIR, 'Pair Show', {1: 2});
  trakt.watched = [{plays: 1, last_watched_at: old, show, seasons: [{number: 1, episodes: [{number: 5, plays: 1, last_watched_at: old}]}]},
    {plays: 1, last_watched_at: old, show: {title: 'Pair Show', ids: {trakt: 7720, imdb: PAIR.imdb, tmdb: PAIR.tmdb}}, seasons: [{number: 1, episodes: [{number: 2, plays: 1, last_watched_at: old}]}]}];
  trakt.history = []; from = fake.ticks.length; levelling = true;
  sql(`UPDATE sync SET earlier = 0, checked = 9000000000 WHERE person = 'ada'; DELETE FROM trakt_outbox WHERE person = 'ada'; INSERT INTO level (hub, person, why, work, at, started) SELECT id, 'ada', 'trakt', '{}', 0, 0 FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET work = '{}', next = 0`);
  const levelFrom = Math.floor(Date.now() / 1000);
  try {for (let n = 0; n < 4 && levelRow().work; n++) await cron();} finally {levelling = false;}
  // (What it sent to Trakt meanwhile is no part of this test: her sync was turned on here by the tests, not her page, so plays
  // from while it was off count as new. Let go, so the tests after see her Trakt as before.)
  sql(`DELETE FROM sent WHERE person = 'ada' AND place = 'trakt' AND play LIKE 'w:%' AND at >= ${levelFrom}; DELETE FROM trakt_outbox WHERE person = 'ada' AND item = 'level'`);
  assert.equal(levelRow().work, null); assert.deepEqual(names(from), ['Pair Show 1x2']); assert.ok(!HELD[episodeOf(BURST, 1, 5)].UserData.Played);
  trakt.watched = [];
  // The daily look at Trakt and MDBList, with her MDBList sync on: say it found the film on one side only, each way round, from
  // before she un-marked it. Neither side gets it back from the other; the film beside it goes across as ever.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'});
  const day = Date.UTC(2026, 7, 1, 5), at = Math.floor(Date.now() / 1000) - 3 * 86400, miss = (film, name) => ({kind: 'movie', tmdb: film.tmdb, imdb: film.imdb, name, at});
  const found = JSON.stringify({since: 0, trakt: 2, mdblist: 2, toMdblist: [miss(UNW, 'Unwatch Me'), miss(OFF, 'Off Film')], toTrakt: [miss(UNW, 'Unwatch Me'), miss(KEPT, 'Kept Film')]});
  sql(`UPDATE sync SET earlier = 1 WHERE person = 'ada'; INSERT INTO drift (hub, person, day, result, at) SELECT id, 'ada', '2026-08-01', '${found}', unixepoch() FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET day = excluded.day, result = excluded.result, work = NULL, fixed = NULL`);
  trakt.calls.length = 0; const posted = fake.watched.length; await cron(day); await heard(1);
  assert.deepEqual(trakt.calls.map(call => [call.path, call.body.movies?.map(movie => movie.ids.tmdb)]), [['/sync/history', [7714]]], 'only the film beside it goes to Trakt');
  assert.deepEqual(fake.watched.slice(posted).flatMap(body => (body.movies ?? []).map(movie => movie.ids.tmdb)).filter(tmdb => tmdb === 7711 || tmdb === 7715), [7715], 'and only the film beside it to MDBList');
  assert.deepEqual(sql("SELECT json_array_length(result, '$.toTrakt') + json_array_length(result, '$.toMdblist') AS n FROM drift WHERE person = 'ada'"), [{n: 0}], 'taken off the list, not tried every run');
  // As it was: MDBList sync as she had it, the day's look forgotten, earlier plays not agreed to.
  if (!wasLists) assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'});
  sql("DELETE FROM drift WHERE person = 'ada'; UPDATE sync SET earlier = 0, checked = 9000000000 WHERE person = 'ada'"); for (let n = 0; n < 5 && waiting().length; n++) {await pause(1500); resumed(); await cron();}
  // None of those passes took anything off Trakt.
  assert.equal(trakt.removals.length, removalsMade); trakt.calls.length = 0;
});
test('a show of 150 episodes un-marked: every episode is noted at once, its removals go to Trakt sixty episodes a call over the runs that follow, each once, and nothing is brought back or added again', async () => {
  const VAST = {id: pack('series', 'tt7740000'), imdb: 'tt7740000', tmdb: 7740}, BESIDE = {id: pack('movie', 'tt7740001'), imdb: 'tt7740001', tmdb: 7741};
  hold(VAST, 'Vast Show', {1: 50, 2: 50, 3: 50}); holdFilm(BESIDE, 'Beside Vast');
  assert.equal((await matchingOf()).on, true); trakt.calls.length = 0; trakt.history = [];
  const noted = () => unmarksOf().filter(key => key.startsWith('u:show/7740:')).length, named = bodies => bodies.flatMap(body => body.shows.flatMap(show => show.seasons.flatMap(season => season.episodes.map(episode => `${season.number}:${episode.number}`))));
  // The whole show marked unwatched in an app, as one request. All 150 are noted as un-marked straight away, before any run.
  assert.equal((await tick(VAST.id, 'DELETE')).status, 200); for (let n = 0; n < 60 && noted() < 150; n++) await pause(100);
  assert.equal(noted(), 150, 'every episode is noted at once');
  // Two removals go out there and then; the third waits in the outbox, and Background work counts it as waiting.
  await removedTo(2); await pause(800); assert.equal(removalsOf().length, 2); assert.deepEqual(waiting(), [{kind: 'unwatch', path: '/sync/history/remove'}]);
  assert.equal((await owner('GET', '/api/state')).body.hub.jobs.waiting, 1);
  // Say Trakt still lists three of the episodes whose removal is waiting, watched three days ago, beside a film she watched
  // elsewhere then. The next runs send the last removal and look at her Trakt: the film is ticked here, the episodes are not.
  const old = ago(3), show = {title: 'Vast Show', ids: {trakt: 7740, imdb: VAST.imdb, tmdb: VAST.tmdb}}, from = fake.ticks.length;
  trakt.history = [{watched_at: old, type: 'movie', movie: filmOn(BESIDE)}, ...[30, 40, 50].map(number => ({watched_at: old, type: 'episode', episode: {season: 3, number}, show}))];
  trakt.activity = {movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}, episodes: {...trakt.activity.episodes, watched_at: new Date().toISOString()}};
  for (let n = 0; n < 2; n++) {sql("UPDATE sync SET checked = 0, stamps = NULL WHERE person = 'ada'"); await cron();}
  const all = await removedTo(3); assert.deepEqual(waiting(), []);
  assert.deepEqual(fake.ticks.slice(from).map(made => HELD[made.id].Name), ['Beside Vast'], 'no episode is ticked back from Trakt’s older history');
  assert.ok([30, 40, 50].every(number => !HELD[episodeOf(VAST, 3, number)].UserData?.Played));
  // Three removals in all: at most sixty episodes each, every one under the show, and each of the 150 named exactly once.
  assert.equal(all.length, 3); assert.ok(all.every(body => !body.movies && !body.ids && body.shows.length === 1 && body.shows[0].ids.tmdb === 7740 && named([body]).length <= 60), JSON.stringify(all.map(body => named([body]).length)));
  assert.equal(named(all).length, 150); assert.equal(new Set(named(all)).size, 150);
  assert.deepEqual([1, 2, 3].map(season => named(all).filter(key => key.startsWith(`${season}:`)).length), [50, 50, 50]);
  // Later runs send none of them again, and nothing was added to her Trakt history.
  await cron(); await cron(); await pause(400); assert.equal(removalsOf().length, 3); assert.deepEqual(historyCalls(), []); assert.equal(noted(), 150);
  removalsMade += 3; assert.equal(trakt.removals.length, removalsMade);
  trakt.history = []; sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'"); trakt.calls.length = 0;
});
test('a tick taken back is found among the plays of its moment past the first page Trakt gives; with more of them than are read, it is asked again rather than taken for gone', async () => {
  const CROWD = {id: pack('movie', 'tt7760000'), imdb: 'tt7760000', tmdb: 7760}; holdFilm(CROWD, 'In A Crowd'); trakt.calls.length = 0; const before = trakt.added, made = trakt.removals.length;
  assert.equal((await matchingOf()).on, true); assert.equal((await tick(CROWD.id)).status, 200); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(400);
  const mine = trakt.added.find(play => play.movie?.ids.tmdb === CROWD.tmdb); assert.ok(mine);
  // Newer plays within the same minute and a half, as ticks elsewhere make: a hundred and fifty, so hers is on the second page.
  const crowd = count => Array.from({length: count}, (_, n) => ({id: 900000 + n, watched_at: new Date(Date.parse(mine.watched_at) + 40000).toISOString(), action: 'watch', type: 'movie', movie: {ids: {imdb: `tt${7770000 + n}`, tmdb: 777000 + n}}}));
  trakt.added = [...before.filter(play => play !== mine), mine, ...crowd(150)]; trakt.reads = [];
  assert.equal((await tick(CROWD.id, 'DELETE')).status, 200); for (let n = 0; n < 60 && trakt.removals.length < made + 1; n++) await pause(100); await pause(300);
  assert.deepEqual(trakt.reads.filter(read => read.where === '/sync/history/movies').map(read => /page=(\d)/.exec(read.query)[1]), ['1', '2']); assert.deepEqual(trakt.removals.at(-1), {ids: [mine.id]}); assert.ok(!trakt.added.includes(mine));
  // Four hundred and more: four pages are read, hers not among them. Nothing is removed and it waits, to be asked again.
  trakt.calls.length = 0; assert.equal((await tick(CROWD.id)).status, 200); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(400);
  const again = trakt.added.find(play => play.movie?.ids.tmdb === CROWD.tmdb); trakt.added = [again, ...crowd(450).map(play => ({...play, watched_at: new Date(Date.parse(again.watched_at) + 40000).toISOString()}))]; const removed = trakt.removals.length;
  assert.equal((await tick(CROWD.id, 'DELETE')).status, 200); await pause(1500); assert.equal(trakt.removals.length, removed); assert.deepEqual(waiting().map(row => row.kind), ['untick']);
  trakt.added = [again]; sql("UPDATE trakt_outbox SET next = 0 WHERE person = 'ada'"); await cron(); for (let n = 0; n < 60 && trakt.removals.length < removed + 1; n++) await pause(100); await pause(300);
  assert.deepEqual(trakt.removals.at(-1), {ids: [again.id]}); assert.deepEqual(waiting(), []);
  removalsMade += trakt.removals.length - made; trakt.added = before.filter(play => play.movie?.ids.tmdb !== CROWD.tmdb); trakt.calls.length = 0; trakt.reads = [];
  sql("DELETE FROM sittings WHERE person = 'ada' AND item IN (SELECT item FROM plays WHERE person = 'ada' AND title = 'In A Crowd'); DELETE FROM plays WHERE person = 'ada' AND title = 'In A Crowd'");
});
test('a season of seventy episodes ticked: each is noted, and all of them reach Trakt in one history add', async () => {
  const MANY = {id: pack('series', 'tt7750000'), imdb: 'tt7750000', tmdb: 7750}; hold(MANY, 'Many Show', {1: 70}); assert.equal((await matchingOf()).on, true); trakt.calls.length = 0;
  assert.equal((await tick(seasonOf(MANY, 1))).status, 200); const plays = await landed('Many Show', 70); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(400);
  assert.equal(plays.length, 70); assert.ok(playsOf('Many Show').every(row => row.scrobbled === 'watched')); assert.deepEqual(waiting(), []);
  assert.deepEqual(historyCalls().map(call => call.body.shows.flatMap(show => show.seasons.flatMap(season => season.episodes.map(episode => episode.number)))), [Array.from({length: 70}, (_, n) => n + 1)]);
  sql("DELETE FROM sittings WHERE person = 'ada' AND item IN (SELECT item FROM plays WHERE person = 'ada' AND title = 'Many Show'); DELETE FROM plays WHERE person = 'ada' AND title = 'Many Show'");
  trakt.added = trakt.added.filter(play => play.show?.ids.tmdb !== MANY.tmdb); trakt.calls.length = 0;
});
test('watched again after an un-mark, it syncs as anything new: a tick straight after is one add to Trakt, a season ticked again is one add for its episodes, and a play of it is started and stopped on Trakt as any play is', async () => {
  trakt.calls.length = 0; trakt.history = [];
  // The film, ticked again minutes after it was un-marked: sent (Trakt no longer counts as told), and watched here again.
  assert.equal((await tick(UNW.id)).status, 200); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(400);
  assert.deepEqual(historyCalls().map(call => call.body.movies.map(movie => movie.ids)), [[{tmdb: 7711, imdb: 'tt7710001'}]]); assert.equal(playOf(UNW.id).unwatched, 0); assert.equal(playOf(UNW.id).scrobbled, 'watched');
  // Season 2 of the show, un-marked whole earlier: ticked whole again, one add naming its four episodes.
  assert.equal((await tick(seasonOf(BURST, 2))).status, 200); for (let n = 0; n < 50 && historyCalls().length < 2; n++) await pause(100); await pause(400);
  assert.deepEqual(historyCalls()[1].body.shows[0].seasons.map(item => [item.number, item.episodes.map(episode => episode.number)]), [[2, [1, 2, 3, 4]]]);
  assert.equal(sql(`SELECT count(*) AS n FROM plays WHERE person = 'ada' AND title = 'Burst Show' AND detail LIKE 'Season 2 ·%' AND unwatched = 0 AND scrobbled = 'watched'`)[0].n, 4);
  // And round again: un-marked is one more removal, ticked is one more add, in that order.
  assert.equal((await tick(UNW.id, 'DELETE')).status, 200); assert.equal((await removedTo(1)).length, 1); removalsMade += 1; assert.ok(playOf(UNW.id).unwatched > 0);
  assert.equal((await tick(UNW.id)).status, 200); for (let n = 0; n < 50 && historyCalls().length < 3; n++) await pause(100); await pause(400);
  assert.deepEqual(trakt.calls.map(call => call.path), ['/sync/history', '/sync/history', '/sync/history/remove', '/sync/history']);
  assert.equal(playOf(UNW.id).unwatched, 0); assert.equal(playOf(UNW.id).scrobbled, 'watched'); assert.equal(trakt.removals.length, removalsMade); assert.deepEqual(waiting(), []);
  // Un-marked again, then played through an hour later (the ticks above are sittings of their own by then): Trakt hears the
  // start as it begins and the stop at the end, which it counts as a watch, and it is watched here again.
  assert.equal((await tick(UNW.id, 'DELETE')).status, 200); assert.equal((await removedTo(2)).length, 2); removalsMade += 1; assert.ok(playOf(UNW.id).unwatched > 0);
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE person = 'ada' AND item = '${UNW.id}'; UPDATE plays SET updated = updated - 7200 WHERE person = 'ada' AND item = '${UNW.id}'`); trakt.calls.length = 0;
  await say('/Sessions/Playing', {ItemId: UNW.id, PositionTicks: 0}, 700); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: UNW.id, PositionTicks: 300e7, IsPaused: false}, 400); await heard(1);
  await say('/Sessions/Playing/Stopped', {ItemId: UNW.id, PositionTicks: 5700e7}); const film = {movie: {ids: {tmdb: 7711, imdb: 'tt7710001'}}};
  assert.deepEqual(await heard(2), [{path: '/scrobble/start', body: {...film, progress: 0}}, {path: '/scrobble/stop', body: {...film, progress: 95}}]);
  assert.equal(playOf(UNW.id).unwatched, 0); assert.equal(playOf(UNW.id).scrobbled, 'watched'); assert.equal(trakt.removals.length, removalsMade); assert.deepEqual(waiting(), []);
});
test('a season or a show un-marked is each of its episodes in one removal, never the show or the season alone; a season her server lists nothing for sends nothing; a burst of single un-marks is a removal each, sent one at a time, a second apart', async () => {
  const WHOLE = {id: pack('series', 'tt7730000'), imdb: 'tt7730000', tmdb: 7730}; hold(WHOLE, 'Whole Show', {1: 20, 2: 3}); trakt.calls.length = 0;
  const unwatched = () => sql(`SELECT count(*) AS n FROM plays WHERE person = 'ada' AND title = 'Whole Show' AND unwatched > 0`)[0].n;
  // A show ticked whole in an app (twenty-three episodes, one add). Then its season 1 un-marked: one removal naming all twenty
  // under the show.
  assert.equal((await tick(WHOLE.id)).status, 200); await landed('Whole Show', 23); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300); trakt.calls.length = 0;
  assert.equal((await tick(seasonOf(WHOLE, 1), 'DELETE')).status, 200);
  const [season] = await removedTo(1); assert.equal(removalsOf().length, 1); assert.equal(season.movies, undefined); assert.equal(season.shows.length, 1);
  assert.deepEqual(season.shows[0].ids, {tmdb: 7730, imdb: 'tt7730000'}); assert.deepEqual(season.shows[0].seasons.map(item => [item.number, item.episodes.map(episode => episode.number)]), [[1, Array.from({length: 20}, (_, n) => n + 1)]]);
  assert.equal(unwatched(), 20); assert.equal(unmarksOf().filter(key => key.startsWith('u:show/7730:1:')).length, 20);
  // The whole show: both seasons' episodes, each named.
  assert.equal((await tick(WHOLE.id, 'DELETE')).status, 200);
  const whole = (await removedTo(2))[1]; assert.deepEqual(whole.shows[0].seasons.map(item => [item.number, item.episodes.length]), [[1, 20], [2, 3]]); assert.ok(whole.shows[0].seasons.every(item => item.episodes.length > 0));
  removalsMade += 2; assert.equal(trakt.removals.length, removalsMade); assert.equal(unwatched(), 23);
  // A season her server lists no episodes for: nothing is sent, kept or noted. (More than sixty episodes: the test after next.)
  const marks = unmarksOf().length;
  assert.equal((await tick('season-none', 'DELETE')).status, 200);
  await pause(1500); assert.equal(removalsOf().length, 2); assert.deepEqual(waiting(), []); assert.equal(unmarksOf().length, marks); assert.equal(trakt.removals.length, removalsMade);
  // Ten episodes un-marked one by one at once, as an app marking a season unwatched might: Trakt takes one write a second (turning
  // away any sooner), so the first goes as it comes and the rest wait behind it (trakt.ts, deliver) and go one at a time, a second
  // apart, until all ten are gone, each once.
  trakt.calls.length = 0; trakt.pace = 1000; trakt.refused.length = 0;
  const burst = await Promise.all(Array.from({length: 10}, (_, n) => tick(episodeOf(BURST, 1, n + 6), 'DELETE'))); assert.ok(burst.every(answer => answer.status === 200));
  for (let round = 0; round < 12 && (waiting().length || removalsOf().length < 10); round++) {await pause(1500); await idle(); resumed(); await cron();}
  // Each was a tick made here, so each removal is that tick's own play, by its history id: ten removals, each episode's play once.
  assert.ok(removalsOf().every(onePlay), JSON.stringify(removalsOf())); assert.equal(new Set(removalsOf().map(body => body.ids[0])).size, 10, 'ten removals, each play once');
  assert.deepEqual(trakt.added.filter(play => play.type === 'episode' && play.show.ids.tmdb === 7600 && play.episode.season === 1 && play.episode.number >= 6 && play.episode.number <= 15), []);
  assert.deepEqual(trakt.refused, [], 'none turned away'); assert.deepEqual(waiting(), []);
  removalsMade += 10; assert.equal(trakt.removals.length, removalsMade); trakt.pace = 0; trakt.calls.length = 0;
});
test('undoing a tick made here takes only that tick’s play off Trakt: a play Trakt had from before stays, a tick it cannot find removes nothing and says so, and a title really played here still loses every play', async () => {
  const TWICE = {id: pack('movie', 'tt7710021'), imdb: 'tt7710021', tmdb: 7721}; holdFilm(TWICE, 'Seen Before');
  assert.equal((await matchingOf()).on, true); trakt.calls.length = 0; removalsMade = trakt.removals.length;
  // Trakt has a play of it from three weeks ago, made elsewhere. Her server does not show it watched, so she ticks it in an app:
  // Trakt now has two plays.
  const older = {id: ++trakt.playId, watched_at: ago(21), action: 'watch', type: 'movie', movie: {ids: {imdb: TWICE.imdb, tmdb: TWICE.tmdb}}}; trakt.added.push(older);
  const theirs = () => trakt.added.filter(play => play.type === 'movie' && play.movie.ids.tmdb === TWICE.tmdb), ticked = async count => {for (let n = 0; n < 50 && historyCalls().length < count; n++) await pause(100); await pause(300);};
  const listed = async () => (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.filter(item => item.title === 'Seen Before').map(item => [item.detail, item.to, !!item.removed, !!item.missed]);
  assert.equal((await tick(TWICE.id)).status, 200); await landed('Seen Before', 1); await ticked(1); assert.equal(theirs().length, 2);
  // She takes the tick back: the hub reads her film history around the moment it sent the tick, and removes that one play by its
  // history id. The older play stays.
  trakt.reads = []; assert.equal((await tick(TWICE.id, 'DELETE')).status, 200);
  const [gone] = await removedTo(1); assert.ok(onePlay(gone), JSON.stringify(gone)); assert.notEqual(gone.ids[0], older.id); removalsMade += 1;
  assert.deepEqual(theirs(), [older], 'exactly one play removed, and it is the tick’s'); assert.equal(trakt.removals.length, removalsMade); assert.deepEqual(waiting(), []);
  const reads = trakt.reads.filter(read => read.where.startsWith('/sync/history')); assert.equal(reads.length, 1); assert.equal(reads[0].where, '/sync/history/movies'); assert.match(reads[0].query, /start_at=.+&end_at=.+&page=1&limit=100/);
  assert.deepEqual(await listed(), [['Movie', 'trakt', true, false]]);
  // Here it is unwatched, and noted as un-marked, so the older play Trakt still has is never ticked back by sync.
  assert.ok(playOf(TWICE.id).unwatched > 0); assert.ok(unmarksOf().includes('u:movie/7721'));
  // Ticked again, and the play gone from Trakt meanwhile (deleted there): taking the tick back finds nothing to remove, sends
  // nothing rather than every play of the film, and her page says so.
  trakt.calls.length = 0; assert.equal((await tick(TWICE.id)).status, 200); await ticked(1); assert.equal(theirs().length, 2);
  trakt.added = trakt.added.filter(play => play === older || play.movie?.ids.tmdb !== TWICE.tmdb);
  assert.equal((await tick(TWICE.id, 'DELETE')).status, 200); for (let n = 0; n < 40 && !playOf(TWICE.id).unwatched; n++) await pause(100); await pause(1200);
  assert.deepEqual(removalsOf(), []); assert.deepEqual(theirs(), [older]); assert.equal(trakt.removals.length, removalsMade); assert.deepEqual(waiting(), []);
  assert.deepEqual((await listed()).filter(item => item[3]), [['Movie', 'trakt', false, true]]);
  // Trakt not answering when the play is looked for, twice, and then answering: the undo waits in the outbox and is tried again
  // like any other write. Exactly the tick's play is removed, the older play stays, and her page never says Trakt didn't answer.
  const unasked = async () => (await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.filter(item => item.title === 'Seen Before' && item.unasked).length;
  const historyReads = () => trakt.reads.filter(read => read.where === '/sync/history/movies').length;
  trakt.calls.length = 0; assert.equal((await tick(TWICE.id)).status, 200); await ticked(1); assert.equal(theirs().length, 2); const made = theirs().find(play => play !== older);
  trakt.reads = []; trakt.failReads = 2; assert.equal((await tick(TWICE.id, 'DELETE')).status, 200);
  for (let n = 0; n < 40 && !waiting().length; n++) await pause(100);
  assert.deepEqual(waiting(), [{kind: 'untick', path: '/sync/history/remove'}], 'kept to try again'); assert.deepEqual(removalsOf(), []); assert.equal(await unasked(), 0, 'nothing is said while it waits');
  for (let n = 0; n < 200 && removalsOf().length < 1; n++) await pause(100); await pause(500);
  assert.deepEqual(removalsOf(), [{ids: [made.id]}], 'one removal, of the tick’s own play'); removalsMade += 1; assert.equal(trakt.removals.length, removalsMade);
  assert.deepEqual(theirs(), [older], 'exactly one play removed, the older play kept'); assert.equal(historyReads(), 3, 'two reads that failed, and the one that answered'); assert.equal(trakt.failReads, 0);
  assert.deepEqual(waiting(), []); assert.equal(await unasked(), 0); assert.equal((await listed()).filter(item => item[2]).length, 2, 'listed as removed, like the first');
  // Trakt never answering: nothing is removed and nothing is said until the outbox lets the call go a week on. Then her page
  // says so, once.
  trakt.calls.length = 0; assert.equal((await tick(TWICE.id)).status, 200); await ticked(1); assert.equal(theirs().length, 2); trakt.failReads = 1000;
  assert.equal((await tick(TWICE.id, 'DELETE')).status, 200); for (let n = 0; n < 40 && !waiting().length; n++) await pause(100); await idle(); // (its tries soon after are over)
  assert.deepEqual(waiting(), [{kind: 'untick', path: '/sync/history/remove'}]); assert.equal(await unasked(), 0);
  sql(`UPDATE trakt_outbox SET made = made - ${8 * 86400}, next = 0 WHERE person = 'ada' AND kind = 'untick'`); await cron(); await pause(300); trakt.failReads = 0;
  assert.deepEqual(waiting(), []); await cron(); assert.deepEqual(removalsOf(), []); assert.equal(theirs().length, 2); assert.equal(trakt.removals.length, removalsMade);
  assert.equal((await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.filter(item => item.title === 'Seen Before' && item.unasked && !item.removed && !item.missed).length, 1, 'said once');
  // Really played here, then un-marked: every play of the film leaves Trakt, as before, by the film's ids.
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE person = 'ada' AND item = '${TWICE.id}'; UPDATE plays SET updated = updated - 7200 WHERE person = 'ada' AND item = '${TWICE.id}'`); trakt.calls.length = 0;
  await say('/Sessions/Playing', {ItemId: TWICE.id, PositionTicks: 0}, 700); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: TWICE.id, PositionTicks: 300e7, IsPaused: false}, 400); await heard(1);
  await say('/Sessions/Playing/Stopped', {ItemId: TWICE.id, PositionTicks: 5700e7}); await heard(2); assert.equal(playOf(TWICE.id).scrobbled, 'watched');
  HELD[TWICE.id].UserData = {Played: true}; trakt.reads = []; assert.equal((await tick(TWICE.id, 'DELETE')).status, 200);
  assert.deepEqual((await removedTo(1))[0], {movies: [{ids: {tmdb: 7721, imdb: 'tt7710021'}}]}); removalsMade += 1; assert.deepEqual(theirs(), [], 'the older play too');
  assert.deepEqual(trakt.reads.filter(read => read.where.startsWith('/sync/history/')), [], 'nothing is looked for: it was a play, not a tick'); assert.equal(trakt.removals.length, removalsMade);
});
test('Activity shows what happened, and an undo leaves no trace of what it undid: a tick taken back is gone from it; a title really played keeps its play, with one quiet line that it was marked unwatched; watched again, it shows as any play', async () => {
  const TICKED = {id: pack('movie', 'tt7710022'), imdb: 'tt7710022', tmdb: 7722}, PLAYED = {id: pack('movie', 'tt7710023'), imdb: 'tt7710023', tmdb: 7723}; holdFilm(TICKED, 'Only Ticked'); holdFilm(PLAYED, 'Played Then Undone');
  const shown = async title => (await adaSite('GET', '/api/activity')).body.sittings.filter(row => row.title === title), kept = item => sql(`SELECT parts, undone FROM sittings WHERE person = 'ada' AND item = '${item}' ORDER BY started`);
  const undone = async item => {assert.equal((await tick(item, 'DELETE')).status, 200); for (let n = 0; n < 40 && !playOf(item).unwatched; n++) await pause(100); await pause(500);};
  trakt.calls.length = 0; removalsMade = trakt.removals.length;
  // Ticked in an app, never played: one line on Activity. Taken back: no line, and nothing left of it.
  assert.equal((await tick(TICKED.id)).status, 200); await landed('Only Ticked', 1); assert.deepEqual((await shown('Only Ticked')).map(row => row.parts), ['marked']);
  for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300);
  await undone(TICKED.id); assert.deepEqual(await shown('Only Ticked'), []); assert.deepEqual(kept(TICKED.id), []);
  assert.equal((await removedTo(1)).length, 1); removalsMade += 1;
  // Played through, then marked unwatched: the play stays as it was, and one line of its own says it was marked unwatched, with
  // the device and when.
  await say('/Sessions/Playing', {ItemId: PLAYED.id, PositionTicks: 0}, 700); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: PLAYED.id, PositionTicks: 300e7, IsPaused: false}, 400); await pause(300);
  await say('/Sessions/Playing/Stopped', {ItemId: PLAYED.id, PositionTicks: 5700e7}); await landed('Played Then Undone', 1);
  const [play] = await shown('Played Then Undone'); assert.ok(play && !play.undone && play.position === 5700, JSON.stringify(play));
  // Ticked too, during the same sitting, as apps do after a stop: the tick is part of the play's own line.
  assert.equal((await tick(PLAYED.id)).status, 200); await pause(700); assert.match(kept(PLAYED.id)[0].parts, /marked$/);
  HELD[PLAYED.id].UserData = {Played: true}; await undone(PLAYED.id);
  const after = await shown('Played Then Undone'); assert.equal(after.length, 2, JSON.stringify(after));
  const line = after.find(row => row.undone), still = after.find(row => !row.undone);
  assert.deepEqual([line.undone, line.parts, line.position, line.device, line.playing], [1, '', 0, play.device, 0]); assert.ok(line.updated >= play.updated);
  assert.deepEqual([still.started, still.device], [play.started, play.device]); assert.ok(!/marked/.test(still.parts) && /^\d+-\d+/.test(still.parts), 'the tick it undid is gone from the play’s line, and what was played stays');
  assert.equal((await removedTo(2)).length, 2); removalsMade += 1;
  // The page words it quietly, as a tick is worded.
  const page = (await import('node:fs')).readFileSync(new URL('../src/activity.tsx', import.meta.url), 'utf8'); assert.ok(page.includes('· marked unwatched`') && page.includes(' · marked as watched'));
  // Watched again an hour later: a play of its own as any other, never carried on from the line, and the title counts as watched again.
  sql(`UPDATE sittings SET started = started - 7200, updated = updated - 7200 WHERE person = 'ada' AND item = '${PLAYED.id}'; UPDATE plays SET updated = updated - 7200 WHERE person = 'ada' AND item = '${PLAYED.id}'`);
  await say('/Sessions/Playing', {ItemId: PLAYED.id, PositionTicks: 0}, 700); await pause(600);
  await say('/Sessions/Playing/Progress', {ItemId: PLAYED.id, PositionTicks: 300e7, IsPaused: false}, 400); await pause(300);
  await say('/Sessions/Playing/Stopped', {ItemId: PLAYED.id, PositionTicks: 5700e7}); await pause(900);
  assert.deepEqual(kept(PLAYED.id).map(row => row.undone), [0, 1, 0]); assert.equal(playOf(PLAYED.id).unwatched, 0);
  const again = (await shown('Played Then Undone')).sort((a, b) => b.started - a.started)[0]; assert.ok(!again.undone && again.position === 5700 && /^\d+-\d+/.test(again.parts), JSON.stringify(again));
  assert.equal(trakt.removals.length, removalsMade); for (let n = 0; n < 30 && waiting().length; n++) await pause(200);
  // The tick taken back left no line among the app's either. One watched elsewhere (never played or ticked here) and marked
  // unwatched in an app: a line of its own, as a drop or a clear is.
  const ELSEWHERE = {id: pack('movie', 'tt7710024'), imdb: 'tt7710024', tmdb: 7724}; holdFilm(ELSEWHERE, 'Watched Elsewhere'); HELD[ELSEWHERE.id].UserData = {Played: true};
  const unwatches = async () => (await owner('GET', '/api/activity')).body.watchlist.filter(row => row.person === 'ada' && row.what === 'unwatch').map(row => row.title);
  assert.equal((await tick(ELSEWHERE.id, 'DELETE')).status, 200); for (let n = 0; n < 40 && !(await unwatches()).includes('Watched Elsewhere'); n++) await pause(100); await pause(500);
  assert.equal((await unwatches())[0], 'Watched Elsewhere'); assert.ok(!(await unwatches()).includes('Only Ticked') && !(await unwatches()).includes('Played Then Undone')); assert.deepEqual(await shown('Watched Elsewhere'), []);
  for (let n = 0; n < 30 && waiting().length; n++) await pause(200); removalsMade = trakt.removals.length;
});
test('marking something unwatched never makes a For you row forget what she watched elsewhere: her kept history is marked to be read again, not deleted, and with none kept it is read before a row is served', async () => {
  const OTHER = {id: pack('movie', 'tt7710024'), imdb: 'tt7710024', tmdb: 7724}; holdFilm(OTHER, 'Something Else');
  const address = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0], ids = async url => (await (await fetch(url)).json()).metas.map(item => item.id);
  const row = `${address}/catalog/movie/foryou_because_m27205.json`, watched = `${address}/catalog/all/history.json`, keptHistory = () => sql("SELECT kind, at FROM rows_cache WHERE person = 'ada' AND kind = 'history' AND items != '[]'");
  // (Nor all Trakt has as watched, worker/seen.ts: what follows is how a row does until that is read.)
  const forget = () => sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind = 'seen')"), before = trakt.history;
  removalsMade = trakt.removals.length;
  // A film Inception's recommendations hold, which she has not watched anywhere: the row lists it.
  trakt.history = []; forget(); assert.ok((await ids(row)).includes('tmdb:7003'));
  // She watched it on Trakt, not here: once her history is read, the row leaves it out.
  trakt.history = [{watched_at: ago(5), type: 'movie', movie: {title: 'Title 7003', ids: {imdb: 'tt7007003', tmdb: 7003}}}]; forget();
  assert.ok((await ids(watched)).includes('tt7007003')); assert.equal(keptHistory().length, 1); assert.ok(!(await ids(row)).includes('tmdb:7003'));
  // She ticks another film and takes the tick back (a removal goes to Trakt): what is kept of her history stays, due to be
  // read again, and the row still leaves the film out.
  trakt.calls.length = 0; assert.equal((await tick(OTHER.id)).status, 200); await landed('Something Else', 1); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300);
  assert.equal((await tick(OTHER.id, 'DELETE')).status, 200); assert.equal((await removedTo(1)).length, 1); removalsMade += 1;
  assert.deepEqual(keptHistory(), [{kind: 'history', at: 0}]);
  // Whoever asks next reads it again, by the one rule for what she watched: the For you row here, which still leaves the film out.
  trakt.reads = []; assert.ok(!(await ids(row)).includes('tmdb:7003'), 'still left out'); assert.ok(trakt.reads.some(read => read.where === '/sync/history')); assert.ok(keptHistory()[0].at > 0);
  // And Recently Watched, asked for within minutes, does not ask Trakt again.
  trakt.reads = []; await ids(watched); assert.ok(!trakt.reads.some(read => read.where === '/sync/history'));
  // None kept at all (cleared with another account's): the row reads her history first rather than list what she watched.
  forget(); trakt.reads = []; assert.ok(!(await ids(row)).includes('tmdb:7003')); assert.ok(trakt.reads.some(read => read.where === '/sync/history'));
  trakt.history = before; forget();
  // And with her Trakt connected and nothing else of hers (no MDBList key, Trakt sync on), Up Next and New for you stay Trakt's
  // own: both switched on, the day's look never comes to her and keeps nothing for her, and Up Next is read from her Trakt.
  const was = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), both = ['up-next', 'new-for-you'];
  await setPerson('ada', me => me.rows ? {rows: me.rows.map(item => both.includes(item.id) ? {...item, on: true} : item)} : {picks: {...me.picks, 'up-next': true, 'new-for-you': true}}); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.deepEqual(rowsOf(playerOf('Ada')[1].config).filter(([id]) => /up_next|upnext_new/.test(id)).map(item => item[3]), [true, true]);
  await traktAlone(async () => {
    assert.equal(sql("SELECT matching FROM sync WHERE person = 'ada'")[0]?.matching, 1);
    const asked = fake.tmdb.length; for (let n = 0; n < 10; n++) await cron(Date.UTC(2027, 1, 6, 23, n));
    // (A show or a film looked up by its id is the day's look's own; an IMDb id looked up may be For you's, seeding her picks.)
    assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind = 'ahead'"), []); assert.deepEqual(fake.tmdb.slice(asked).filter(path => /^(tv\/\d+|movie\/\d+)$/.test(path)), []);
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'next'"); trakt.reads = []; waited();
    const theirs = (trakt.upNext ?? [{show: BB}]).map(entry => entry.show.ids.imdb); assert.deepEqual(await ids(`${address}/catalog/series/up_next.json`), theirs); assert.ok(trakt.reads.some(read => read.where === '/sync/progress/up_next'));
  });
  await setPerson('ada', () => ({rows: was.rows, picks: was.picks})); assert.deepEqual(await syncAll(), {state: 'ok'});
});
/* What an app does beside watching and ticking, passed on to Trakt with Trakt sync on (front.ts): a show dropped or un-dropped,
   a tick or an un-tick sent as UserData, something cleared from Continue Watching, "Up to Here Watched", a heart with Trakt sync
   alone, and the older way of reporting a play. */
const DROPPED = {id: pack('series', 'tt7810000'), imdb: 'tt7810000', tmdb: 7810}, ON_TRAKT = {id: pack('series', 'tt7810002'), imdb: 'tt7810002', tmdb: 7812}, DROP_FILM = {id: pack('movie', 'tt7810001'), imdb: 'tt7810001', tmdb: 7811};
const rate = (id, method, likes, ago = 0) => raw(`/Users/${jf}/Items/${id}/Rating${likes == null ? '' : `?Likes=${likes}`}`, token, {method, headers: ago ? {'x-test-ago': String(ago)} : {}});
const dropCalls = () => trakt.calls.filter(call => call.path.startsWith('/users/hidden/dropped')).map(({path, body}) => ({path, body}));
const appLines = async what => (await owner('GET', '/api/activity')).body.watchlist.filter(row => row.person === 'ada' && row.what === what).map(row => [row.title, row.detail, row.off]);
const until = async (check, tries = 60) => {for (let n = 0; n < tries && !check(); n++) await pause(100); await pause(300);};
test('a show dropped in an app goes on her Trakt dropped list by the show’s ids (from an episode too), an un-drop takes it off, a film dropped sends nothing, a Like on a show dropped only on Trakt changes nothing there; Activity says dropped and un-dropped; with Trakt sync off nothing goes', async () => {
  hold(DROPPED, 'Drop Show', {1: 3}); hold(ON_TRAKT, 'Dropped On Trakt', {1: 1}); holdFilm(DROP_FILM, 'Drop Film');
  assert.equal((await matchingOf()).on, true); trakt.calls.length = 0; trakt.hidden.dropped = [{hidden_at: ago(3), type: 'show', show: {title: 'Dropped On Trakt', ids: {imdb: ON_TRAKT.imdb, tmdb: ON_TRAKT.tmdb}}}];
  sql("UPDATE rows_cache SET at = 1 WHERE person = 'ada' AND kind = 'hidden'");
  // Dropped from one of its episodes (as Strand does it, Likes=false), an hour ago: the show goes on her dropped list.
  assert.equal((await rate(episodeOf(DROPPED, 1, 2), 'POST', false, 3600)).status, 200); await until(() => dropCalls().length >= 1);
  assert.deepEqual(dropCalls(), [{path: '/users/hidden/dropped', body: {shows: [{ids: {imdb: DROPPED.imdb, tmdb: DROPPED.tmdb}}]}}]);
  assert.ok(trakt.hidden.dropped.some(entry => entry.show.ids.imdb === DROPPED.imdb)); assert.deepEqual(sql("SELECT key, state FROM drops WHERE person = 'ada'"), [{key: `series:${DROPPED.imdb}`, state: 'own'}]);
  assert.equal(sql("SELECT at FROM rows_cache WHERE person = 'ada' AND kind = 'hidden'")[0]?.at ?? 0, 0, 'her hidden shows are read afresh');
  // A film dropped: nothing anywhere, as her server does nothing with it. A show dropped on Trakt's own site and then Liked in
  // an app: not taken off her dropped list there (the hub never dropped it).
  assert.equal((await rate(DROP_FILM.id, 'POST', false)).status, 200); assert.equal((await rate(ON_TRAKT.id, 'POST', true)).status, 200);
  await pause(800); assert.equal(dropCalls().length, 1); assert.ok(trakt.hidden.dropped.some(entry => entry.show.ids.imdb === ON_TRAKT.imdb));
  // Un-dropped by taking the rating away (DELETE Rating, on the show itself): off her dropped list.
  assert.equal((await rate(DROPPED.id, 'DELETE')).status, 200); await until(() => dropCalls().length >= 2);
  assert.deepEqual(dropCalls()[1], {path: '/users/hidden/dropped/remove', body: {shows: [{ids: {imdb: DROPPED.imdb, tmdb: DROPPED.tmdb}}]}});
  assert.ok(!trakt.hidden.dropped.some(entry => entry.show.ids.imdb === DROPPED.imdb)); assert.equal(sql("SELECT state FROM drops WHERE person = 'ada'")[0].state, 'gone');
  // Un-dropped again (Likes=true): it is not dropped through the hub any more, so nothing goes.
  assert.equal((await rate(DROPPED.id, 'POST', true)).status, 200); await pause(700); assert.equal(dropCalls().length, 2);
  // Activity: dropped, then un-dropped, each a line of its own naming the show; nothing for the film, for the show only Liked,
  // or for the second un-drop.
  assert.deepEqual(await appLines('drop'), [['Drop Show', 'Show', 1], ['Drop Show', 'Show', 0]]);
  // With Trakt sync off: still on Activity, and nothing goes to Trakt.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
  assert.equal((await rate(DROPPED.id, 'POST', false, 1200)).status, 200); await pause(800); assert.equal(dropCalls().length, 2); assert.deepEqual(waiting(), []);
  assert.equal((await appLines('drop')).length, 3); await pause(1100); await syncOn();
  // The drop made while sync was off never reached Trakt, so its un-drop sends nothing either.
  assert.equal((await rate(DROPPED.id, 'DELETE')).status, 200); await pause(700); assert.equal(dropCalls().length, 2);
});
test('a show dropped on Trakt’s own site is dropped in her apps too, through her own server, once: not one from before the first look, not one the hub dropped there for her app', async () => {
  assert.equal((await matchingOf()).on, true);
  const SITE = {id: pack('series', 'tt7830000'), imdb: 'tt7830000', tmdb: 7830}, APP = {id: pack('series', 'tt7830001'), imdb: 'tt7830001', tmdb: 7831}; hold(SITE, 'Site Dropped', {1: 2}); hold(APP, 'App Dropped', {1: 2});
  const due = () => sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"), marks = () => JSON.parse(sql("SELECT marks FROM sync WHERE person = 'ada'")[0].marks ?? 'null');
  const stamp = when => {trakt.activity = {...trakt.activity, shows: {dropped_at: when, hidden_at: '2020-01-01T00:00:00.000Z'}};}, soon = seconds => new Date(Date.now() + seconds * 1000).toISOString();
  const hiddenWas = trakt.hidden.dropped.length; assert.deepEqual(waiting(), []);
  // The first look only notes where it starts: the show already dropped on Trakt (the test before) is left as it is.
  stamp(ago(2)); sql("UPDATE sync SET marks = NULL WHERE person = 'ada'"); fake.rated = []; trakt.calls.length = 0;
  due(); await cron(); assert.ok(marks()?.t > 0, JSON.stringify(marks())); assert.deepEqual(fake.rated, []);
  // Then one dropped on Trakt's own site, and one the hub itself dropped there for her app (noted then).
  // (On the second page of those Trakt gives.)
  trakt.hidden.dropped.push(...Array.from({length: 250}, (_, n) => ({hidden_at: ago(30), type: 'show', show: {title: `Old ${n}`, ids: {tmdb: 971000 + n}}})));
  trakt.hidden.dropped.push({hidden_at: soon(2), type: 'show', show: {title: 'Site Dropped', ids: {imdb: SITE.imdb, tmdb: SITE.tmdb}}}, {hidden_at: soon(2), type: 'show', show: {title: 'App Dropped', ids: {imdb: APP.imdb, tmdb: APP.tmdb}}});
  sql(`INSERT INTO drops (hub, person, key, item, state, at) SELECT id, 'ada', 'series:${APP.imdb}', '', 'own', unixepoch() + 2 FROM hubs WHERE true`);
  stamp(soon(2)); due(); await cron();
  assert.deepEqual(fake.rated.map(({id, likes}) => [id, likes]), [[SITE.id, 'false']]);
  // Noted as Trakt's, so MDBList's copy of it is not taken for a change made there, and listed for her; nothing went to Trakt.
  assert.deepEqual(sql(`SELECT state FROM drops WHERE person = 'ada' AND key = 'series:${SITE.imdb}'`), [{state: 'trakt'}]);
  assert.ok((await adaSite('GET', '/api/people/ada/matching/synced')).body.synced.some(item => item.title === 'Site Dropped' && item.detail === 'Dropped on Trakt' && item.to === 'here'));
  assert.deepEqual(trakt.calls.filter(call => call.path.startsWith('/users/hidden')), []);
  // Trakt moves again for something else: nothing is dropped twice.
  stamp(soon(4)); due(); await cron(); assert.equal(fake.rated.length, 1);
  trakt.hidden.dropped.length = hiddenWas; sql(`DELETE FROM drops WHERE person = 'ada' AND key IN ('series:${SITE.imdb}', 'series:${APP.imdb}'); DELETE FROM sent WHERE person = 'ada' AND play LIKE 'td:%'; UPDATE sync SET checked = 9000000000 WHERE person = 'ada'`);
  const {shows: _, ...rest} = trakt.activity; trakt.activity = rest;
});
const DATA_FILM = {id: pack('movie', 'tt7820000'), imdb: 'tt7820000', tmdb: 7820}, REFUSED = {id: pack('movie', 'tt7820001'), imdb: 'tt7820001', tmdb: 7821};
const userData = (id, body, other = false) => raw(other ? `/UserItems/${id}/UserData?userId=${jf}` : `/Users/${jf}/Items/${id}/UserData`, token, {method: 'POST', body: JSON.stringify(body)});
test('UserData from an app: Played true is a tick on her Trakt history, Played false takes it off, and a position of 0 takes the title’s paused spot off Trakt (clearing it from Continue Watching), each once her server took it; anything else is nothing; a tick her server refuses sends nothing', async () => {
  holdFilm(DATA_FILM, 'Data Film'); holdFilm(REFUSED, 'Refused Film'); trakt.calls.length = 0; removalsMade = trakt.removals.length;
  const historyOf = () => historyCalls().map(call => call.body.movies?.[0]?.ids.tmdb ?? call.body.shows?.[0]?.ids.tmdb);
  // Played true, by Odin's address: one add to her history, and a tick on Activity like any tick.
  assert.equal((await userData(DATA_FILM.id, {Played: true}, true)).status, 200); await landed('Data Film', 1); await until(() => historyCalls().length >= 1);
  assert.deepEqual(historyOf(), [DATA_FILM.tmdb]); assert.equal(marksOf('Data Film'), 1);
  // Played false: the play that tick added leaves her history, alone, and the tick leaves Activity.
  assert.equal((await userData(DATA_FILM.id, {Played: false, PlaybackPositionTicks: 0})).status, 200); assert.ok(onePlay((await removedTo(1))[0])); removalsMade += 1;
  assert.ok(playOf(DATA_FILM.id).unwatched > 0); assert.equal(marksOf('Data Film'), 0);
  // A position of 0 alone: cleared from Continue Watching. Her paused spot of that film goes from Trakt, by its id; another
  // film's, and an episode's, stay. Then an episode's: only that episode's.
  trakt.playback = [{id: 901, type: 'movie', progress: 40, paused_at: ago(1), movie: {title: 'Data Film', ids: {tmdb: DATA_FILM.tmdb, imdb: DATA_FILM.imdb}}}, {id: 902, type: 'movie', progress: 30, paused_at: ago(1), movie: {title: 'Other', ids: {tmdb: 1, imdb: 'tt0000001'}}},
    {id: 903, type: 'episode', progress: 20, paused_at: ago(1), show: {title: 'Burst Show', ids: {tmdb: BURST.tmdb, imdb: BURST.imdb}}, episode: {season: 1, number: 5}}, {id: 904, type: 'episode', progress: 20, paused_at: ago(1), show: {title: 'Burst Show', ids: {tmdb: BURST.tmdb, imdb: BURST.imdb}}, episode: {season: 1, number: 6}}];
  const cleared = () => trakt.calls.filter(call => call.path.startsWith('DELETE ')).map(call => call.path);
  assert.equal((await userData(DATA_FILM.id, {PlaybackPositionTicks: 0})).status, 200); await until(() => cleared().length >= 1);
  assert.deepEqual(cleared(), ['DELETE /sync/playback/901']); assert.deepEqual(trakt.playback.map(spot => spot.id), [902, 903, 904]);
  assert.equal((await userData(episodeOf(BURST, 1, 5), {PlaybackPositionTicks: 0}, true)).status, 200); await until(() => cleared().length >= 2);
  assert.deepEqual(cleared(), ['DELETE /sync/playback/901', 'DELETE /sync/playback/903']); assert.deepEqual(trakt.playback.map(spot => spot.id), [902, 904]);
  assert.deepEqual((await appLines('clear')).map(line => line.slice(0, 2)).sort(), [['Burst Show', 'Season 1 · Episode 5'], ['Data Film', 'Movie']]);
  // A spot already gone: nothing more is sent. A position other than 0, or a rating alone: nothing at all.
  const calls = trakt.calls.length;
  assert.equal((await userData(DATA_FILM.id, {PlaybackPositionTicks: 0})).status, 200); assert.equal((await userData(DATA_FILM.id, {PlaybackPositionTicks: 1200e7})).status, 200); assert.equal((await userData(DATA_FILM.id, {Rating: 7})).status, 200);
  await pause(900); assert.equal(trakt.calls.length, calls); assert.deepEqual(waiting(), []);
  // A tick her server turns away: nothing goes to Trakt, and nothing is noted here (PlayedItems and UserData alike).
  fake.refuseTicks.add(REFUSED.id);
  assert.equal((await tick(REFUSED.id)).status, 400); assert.equal((await userData(pack('movie', 'tt7829999'), {Played: true})).status, 400);
  await pause(900); assert.equal(trakt.calls.length, calls); assert.deepEqual(playsOf('Refused Film'), []); fake.refuseTicks.delete(REFUSED.id);
  // Her server took it: then, and only then, the add goes.
  assert.equal((await tick(REFUSED.id)).status, 200); await until(() => historyCalls().length >= 2); assert.deepEqual(historyOf(), [DATA_FILM.tmdb, REFUSED.tmdb]);
  trakt.playback = null; assert.equal(trakt.removals.length, removalsMade);
});
const UP_TO = {id: pack('series', 'tt7830000'), imdb: 'tt7830000', tmdb: 7830};
test('“Up to Here Watched” on an episode ticks it and every one before it, specials left out, as one history add; and the older PlayingItems reports are heard as the Sessions ones are', async () => {
  hold(UP_TO, 'Up To Show', {0: 1, 1: 3, 2: 3}); trakt.calls.length = 0;
  assert.equal((await raw(`/AIOStreams/PlayedUpTo/${episodeOf(UP_TO, 2, 1)}`, token, {method: 'POST'})).status, 200);
  await until(() => historyCalls().length >= 1);
  const sent = historyCalls()[0].body.shows[0];
  assert.deepEqual(sent.ids, {tmdb: UP_TO.tmdb, imdb: UP_TO.imdb}); assert.deepEqual(sent.seasons.map(season => [season.number, season.episodes.map(episode => episode.number)]), [[1, [1, 2, 3]], [2, [1]]]);
  assert.deepEqual((await landed('Up To Show', 4)).map(play => play.detail).sort(), ['Season 1 · Episode 1', 'Season 1 · Episode 2', 'Season 1 · Episode 3', 'Season 2 · Episode 1']);
  // The older reports: a start, by /PlayingItems with the position in the query, its progress, and a stop by
  // /Users/{id}/PlayingItems, which goes on to her server as /PlayingItems (the only form it answers). Played from 5500 s to the
  // credits at 5700 s, so the stop counts.
  const OLD = {id: pack('movie', 'tt7830001'), imdb: 'tt7830001', tmdb: 7831}; holdFilm(OLD, 'Old Report Film'); trakt.calls.length = 0;
  assert.equal((await raw(`/PlayingItems/${OLD.id}?PositionTicks=55000000000`, token, {method: 'POST', headers: {'x-test-ago': '200'}})).status, 200); await until(() => trakt.calls.length >= 1);
  assert.deepEqual(trakt.calls.map(call => call.path), ['/scrobble/start']); assert.deepEqual(trakt.calls[0].body.movie.ids, {tmdb: OLD.tmdb, imdb: OLD.imdb});
  assert.equal((await raw(`/PlayingItems/${OLD.id}/Progress?PositionTicks=56000000000&IsPaused=false`, token, {method: 'POST', headers: {'x-test-ago': '100'}})).status, 200); await pause(500);
  const stopped = await raw(`/Users/${jf}/PlayingItems/${OLD.id}?PositionTicks=57000000000`, token, {method: 'DELETE'});
  assert.equal(stopped.status, 200); assert.match(JSON.parse(stopped.text).Seen, /^\/PlayingItems\//);
  await until(() => trakt.calls.length >= 2); assert.equal(trakt.calls[1].path, '/scrobble/stop'); assert.equal(playsOf('Old Report Film')[0].playing, 0);
});
// Strand sent no report for a whole play after its start came back 502 from her server (4 Dec), so Activity kept a start that went quiet.
test('a playback report her server cannot take (5xx, no answer, or too late) is answered 204 as Jellyfin does and sent once more two seconds later, once; the play is on Activity and goes on being noted; a refusal (401) still reaches the app, never sent again', async () => {
  const FILM_ = {id: pack('movie', 'tt7830002'), imdb: 'tt7830002', tmdb: 7832}; holdFilm(FILM_, 'Held Report Film');
  const sent = at => fake.reported.filter(path => path === at).length, settled = async (at, n) => {await until(() => sent(at) >= n); await pause(2500); assert.equal(sent(at), n, at);};
  fake.reported = [];
  try {
    // A start that came back 502: the app is told it went, the play is on Activity from its start, and the start is sent once more, once.
    fake.reportDown = {'/Sessions/Playing': 502};
    assert.equal((await say('/Sessions/Playing', {ItemId: FILM_.id, PositionTicks: 0}, 300)).status, 204);
    await until(() => playsOf('Held Report Film').length > 0); assert.deepEqual(playsOf('Held Report Film').map(play => [play.position, play.playing]), [[0, 1]]);
    await settled('/Sessions/Playing', 2);
    // Its progress goes on being noted, and on to her server.
    fake.reportDown = {};
    assert.equal((await say('/Sessions/Playing/Progress', {ItemId: FILM_.id, PositionTicks: 240e7, IsPaused: false}, 60)).status, 204);
    await until(() => playsOf('Held Report Film')[0].position === 240); assert.equal(playsOf('Held Report Film')[0].position, 240); assert.equal(sent('/Sessions/Playing/Progress'), 1);
    // No answer at all: the same, tried once more. An answer that comes too late: 204 at once, and as that late one was taken, not sent again.
    fake.reportDown = {'/Sessions/Playing/Progress': 'cut'};
    assert.equal((await say('/Sessions/Playing/Progress', {ItemId: FILM_.id, PositionTicks: 270e7, IsPaused: false}, 30)).status, 204); await settled('/Sessions/Playing/Progress', 3);
    fake.reportDown = {'/Sessions/Playing/Progress': {late: 1500}};
    const late = await raw('/Sessions/Playing/Progress', token, {method: 'POST', body: JSON.stringify({ItemId: FILM_.id, PositionTicks: 300e7, IsPaused: false}), headers: {'x-test-wait': '300'}});
    assert.equal(late.status, 204); await settled('/Sessions/Playing/Progress', 4);
    // Refused (signed out there): the app hears it, and it is not sent again behind.
    fake.reportDown = {'/Sessions/Playing/Stopped': 401};
    assert.equal((await say('/Sessions/Playing/Stopped', {ItemId: FILM_.id, PositionTicks: 300e7})).status, 401); await settled('/Sessions/Playing/Stopped', 1);
  } finally {fake.reportDown = undefined;}
  assert.equal((await say('/Sessions/Playing/Stopped', {ItemId: FILM_.id, PositionTicks: 300e7})).status, 204);
});
test('a heart in an app reaches her Trakt watchlist with Trakt sync alone, the in-apps switch off; a heart on a season or an episode is nothing anywhere, Activity included; someone who had the old Watchlist switch on keeps the Trakt watchlist in their apps', async () => {
  const film = {id: pack('movie', 'tt7840000'), imdb: 'tt7840000', tmdb: 7840}; holdFilm(film, 'Heart Film');
  assert.equal((await favorites(adaSite, false)).status, 200); assert.deepEqual(sql("SELECT person FROM favs WHERE person = 'ada'"), []);
  const sent = listCalls().length, taps = () => sql("SELECT item FROM watchlist_taps WHERE person = 'ada'").length, before = taps();
  assert.equal((await tap(film.id, 'POST')).status, 200); await until(() => listCalls().length > sent);
  assert.deepEqual(listCalls().slice(sent), [{path: '/sync/watchlist', body: {movies: [{ids: {tmdb: film.tmdb, imdb: film.imdb}}]}}]);
  // A season and an episode: their server keeps no watchlist of those, so nothing goes, and Activity has no line.
  assert.equal((await tap(seasonOf(BURST, 1), 'POST')).status, 200); assert.equal((await tap(episodeOf(BURST, 1, 2), 'POST', true)).status, 200);
  await pause(900); assert.equal(listCalls().length, sent + 1); assert.equal(taps(), before + 1);
  // The old Watchlist switch's row, as someone who had it on has it: the same row is the in-apps option, on.
  sql("INSERT INTO favs (hub, person) SELECT id, 'ada' FROM hubs"); assert.deepEqual(await heartsOf(adaSite), {on: true});
  assert.equal((await tap(film.id, 'DELETE')).status, 200); await until(() => listCalls().length > sent + 1);
  assert.equal(listCalls().at(-1).path, '/sync/watchlist/remove');
});
/* Trakt's limits on writes (its Rate Limits guide: AUTHED_API_POST_LIMIT, one POST, PUT or DELETE a second for a person; a 429
   with Retry-After saying how many seconds to wait). Films of her own for these, each on her server. */
const waitFilm = (n, name) => {const film = {id: pack('movie', `tt78500${String(n).padStart(2, '0')}`), imdb: `tt78500${String(n).padStart(2, '0')}`, tmdb: 78500 + n}; holdFilm(film, name); return film;};
const movieOf = film => ({ids: {tmdb: film.tmdb, imdb: film.imdb}});
// Trakt asks for a wait of `seconds` on the next write; the film's heart is that write, and is turned away once.
// When the heart was made.
const heldBy = async (seconds, film) => {
  await idle(); trakt.calls = []; trakt.refused = []; trakt.times = []; trakt.refuse = 1; trakt.retryAfter = seconds;
  const made = Date.now(); assert.equal((await tap(film.id, 'POST')).status, 200); await until(() => trakt.refused.length > 0); return made;
};
test('Trakt asks for a wait of two seconds on a heart: the same request sends it again once the wait is over, with no cron run, and her page says nothing of a wait', async () => {
  const film = waitFilm(1, 'Short Wait'), made = await heldBy(2, film);
  // Kept while it waits, a wait over within seconds (two, and a second), which her page does not say.
  await until(() => sql("SELECT at - since AS long FROM runs WHERE job = 'trakt-pause'").length > 0, 20);
  assert.deepEqual(sql("SELECT at - since AS long FROM runs WHERE job = 'trakt-pause'"), [{long: 3}]); assert.equal((await matchingOf()).until, undefined);
  await until(() => listCalls().length > 0, 80);
  assert.deepEqual(trakt.refused.map(call => call.path), ['/sync/watchlist']); assert.deepEqual(listCalls(), [{path: '/sync/watchlist', body: {movies: [movieOf(film)]}}]);
  // Not before the wait was over, and within seconds of it (no test here runs the cron).
  assert.ok(trakt.times[0] - made >= 2000 && trakt.times[0] - made < 8000, String(trakt.times[0] - made)); await idle(); assert.deepEqual(waiting(), []); assert.equal(ledgerOf()[`movie:${film.imdb}`], 'own');
  trakt.retryAfter = 0;
});
test('Trakt asks for a wait of two minutes on a heart: it stays waiting, her page says until when, and it goes at the next cron run', async () => {
  const film = waitFilm(2, 'Long Wait'), time = Math.floor(Date.now() / 1000);
  await heldBy(120, film); await idle();
  assert.deepEqual(waiting(), [{kind: 'heart', path: '/sync/watchlist'}]); assert.deepEqual(listCalls(), []); assert.ok((await matchingOf()).until > time + 100);
  trakt.retryAfter = 0; resumed(); await cron(); await until(() => listCalls().length > 0);
  assert.deepEqual(listCalls(), [{path: '/sync/watchlist', body: {movies: [movieOf(film)]}}]); assert.deepEqual(waiting(), []);
});
test('hearts waiting for one person go to Trakt as one call, in the order they came; another person’s go in a call of their own, as them', async () => {
  const [a, b, c] = [3, 4, 5].map(n => waitFilm(n, `Waiting ${n}`)), hubId = sql('SELECT id FROM hubs')[0].id;
  await heldBy(120, a);
  // Made while Trakt said to wait: kept untried, behind the first.
  assert.equal((await tap(b.id, 'POST', true)).status, 200); assert.equal((await tap(c.id, 'POST')).status, 200); await idle();
  assert.deepEqual(waiting().map(row => row.kind), ['heart', 'heart', 'heart']); assert.deepEqual(listCalls(), []);
  // Ben, connected to Trakt as himself with his sync on, has two of his own waiting.
  const got = issue(); assert.equal((await owner('POST', '/api/people/ben/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'bentrakt', redirect: `${BASE}/api/trakt/callback`})).status, 200);
  sql(`INSERT INTO sync (hub, person, matching, checked) VALUES ('${hubId}', 'ben', 1, 9000000000) ON CONFLICT (hub, person) DO UPDATE SET matching = 1, checked = 9000000000`);
  // (Not on her server: his watchlist is the stand-in's one list, and hers is hearted from it.)
  const bens = [6, 7].map(n => ({imdb: `tt78500${String(n).padStart(2, '0')}`, tmdb: 78500 + n}));
  sql(bens.map(film => `INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) VALUES ('${hubId}', 'ben', 'heart:movie:${film.imdb}', 'heart', '/sync/watchlist', '${JSON.stringify({movies: [movieOf(film)]})}', unixepoch(), 0, 0, 0)`).join('; '));
  trakt.retryAfter = 0; resumed(); await cron(); await until(() => listCalls().length > 1);
  const calls = trakt.calls.filter(call => call.path === '/sync/watchlist');
  assert.equal(calls.length, 2, 'one call each');
  assert.deepEqual(calls.map(call => call.body), [{movies: [a, b, c].map(movieOf)}, {movies: bens.map(movieOf)}]);
  assert.equal(calls[1].auth, got.access_token, 'his as him'); assert.notEqual(calls[0].auth, got.access_token);
  assert.deepEqual(sql('SELECT person FROM trakt_outbox'), []);
  for (const film of [a, b, c]) assert.equal(ledgerOf()[`movie:${film.imdb}`], 'own');
  if (trakt.watchlist) trakt.watchlist = trakt.watchlist.filter(entry => !bens.some(film => film.imdb === entry.movie?.ids.imdb));
  assert.equal((await owner('DELETE', '/api/people/ben/scrobble')).status, 200); assert.deepEqual(sql("SELECT person FROM sync WHERE person = 'ben'"), []);
  sql("DELETE FROM secrets WHERE owner = 'ben' AND kind = 'trakt-was'");
});
test('a heart then its removal, waiting together, keep their order and their outcome; a title Trakt does not know, in a call that carried several, is done with as if sent alone', async () => {
  const [kept, both, lost] = [8, 9, 10].map(n => waitFilm(n, `Order ${n}`)), was = trakt.watchlist; trakt.watchlist = [...(was ?? [])];
  await heldBy(120, kept);
  assert.equal((await tap(both.id, 'POST')).status, 200); await idle(); assert.equal((await tap(both.id, 'DELETE')).status, 200); await idle();
  assert.equal((await tap(lost.id, 'POST')).status, 200); await idle();
  assert.deepEqual(waiting().map(row => row.kind), ['heart', 'heart', 'unheart', 'heart']);
  trakt.unknown.add(lost.imdb); trakt.retryAfter = 0; resumed(); await cron(); await until(() => listCalls().length > 2);
  // The two adds before the removal as one; the removal; the add after it alone (a removal is never put with adds, nor moved).
  assert.deepEqual(listCalls(), [{path: '/sync/watchlist', body: {movies: [movieOf(kept), movieOf(both)]}}, {path: '/sync/watchlist/remove', body: {movies: [movieOf(both)]}}, {path: '/sync/watchlist', body: {movies: [movieOf(lost)]}}]);
  const listed = imdb => trakt.watchlist.some(entry => entry.movie?.ids.imdb === imdb);
  assert.ok(listed(kept.imdb)); assert.ok(!listed(both.imdb), 'added, then removed'); assert.equal(ledgerOf()[`movie:${both.imdb}`], 'gone');
  // Three adds waiting, one of a title Trakt does not know: one call; Trakt lists it as not found; each is done, none tried again.
  const [one, two] = [11, 12].map(n => waitFilm(n, `Batch ${n}`)), unknown = waitFilm(13, 'Unknown To Trakt'); trakt.unknown.add(unknown.imdb);
  await heldBy(120, one); assert.equal((await tap(unknown.id, 'POST')).status, 200); assert.equal((await tap(two.id, 'POST')).status, 200); await idle();
  assert.equal(waiting().length, 3); trakt.retryAfter = 0; resumed(); await cron(); await until(() => listCalls().length > 0);
  assert.deepEqual(listCalls(), [{path: '/sync/watchlist', body: {movies: [one, unknown, two].map(movieOf)}}]);
  assert.ok(listed(one.imdb) && listed(two.imdb) && !listed(unknown.imdb)); assert.deepEqual(waiting(), []);
  // As one sent alone leaves it: the ledger says what was sent, and the cron after sends nothing more.
  for (const film of [one, two, unknown]) assert.equal(ledgerOf()[`movie:${film.imdb}`], 'own');
  await cron(); await pause(500); assert.equal(listCalls().length, 1);
  trakt.unknown.clear(); trakt.watchlist = was;
});
test('Trakt’s one write a second: a burst of hearts and a run’s calls of different kinds go at least a second apart, and none is turned away', async () => {
  // (c and d are only ever in the outbox here, never on her server.)
  const hubId = sql('SELECT id FROM hubs')[0].id, [a, b] = [14, 15].map(n => waitFilm(n, `Paced ${n}`)), [c, d] = [16, 17].map(n => ({imdb: `tt78500${n}`, tmdb: 78500 + n})), gaps = () => trakt.times.slice(1).map((at, n) => at - trakt.times[n]);
  // As Trakt does: a write within a second of the last one is turned away.
  await idle(); await pause(1200); trakt.calls = []; trakt.refused = []; trakt.times = []; trakt.pace = 1000;
  // Two hearts at once, by two requests: nothing is waiting, so each is sent as it comes, a second apart.
  await Promise.all([tap(a.id, 'POST'), tap(b.id, 'POST', true)]); await until(() => listCalls().length > 1, 60);
  assert.equal(listCalls().length, 2); assert.deepEqual(trakt.refused, []); assert.ok(gaps()[0] >= 1000, JSON.stringify(gaps()));
  // Two calls of different kinds waiting, sent by one cron run.
  await idle(); await pause(1200); trakt.calls = []; trakt.times = [];
  sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) VALUES ('${hubId}', 'ada', 'heart:movie:${c.imdb}', 'heart', '/sync/watchlist', '${JSON.stringify({movies: [movieOf(c)]})}', unixepoch(), 0, 0, 0),
    ('${hubId}', 'ada', 'heart:movie:${d.imdb}', 'unheart', '/sync/watchlist/remove', '${JSON.stringify({movies: [movieOf(d)]})}', unixepoch(), 0, 0, 0)`);
  await cron(); await until(() => listCalls().length > 1, 60);
  assert.deepEqual(listCalls().map(call => call.path), ['/sync/watchlist', '/sync/watchlist/remove']); assert.deepEqual(trakt.refused, []);
  assert.ok(gaps()[0] >= 1000, JSON.stringify(gaps())); assert.deepEqual(waiting(), []);
  if (trakt.watchlist) trakt.watchlist = trakt.watchlist.filter(entry => entry.movie?.ids.imdb !== c.imdb);
  trakt.pace = 0;
});
test('a 429 for one person holds every call to Trakt, everyone’s, reads and writes, until the wait it asked for is over; then what waited goes, in order', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, got = issue(), [a, b] = [18, 19].map(n => waitFilm(n, `Held ${n}`)), his = {imdb: 'tt7850030', tmdb: 78530}, checked = sql("SELECT checked FROM sync WHERE person = 'ada'")[0].checked;
  await idle(); resumed(); sql('DELETE FROM trakt_outbox');
  assert.equal((await owner('POST', '/api/people/ben/scrobble/link', {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'bentrakt', redirect: `${BASE}/api/trakt/callback`})).status, 200);
  sql(`INSERT INTO sync (hub, person, matching, checked) VALUES ('${hubId}', 'ben', 1, 9000000000) ON CONFLICT (hub, person) DO UPDATE SET matching = 1, checked = 9000000000`);
  try {
    // Ben's heart waits to go. Trakt turns it away and asks for twelve seconds: longer than a cron run sits out (trakt.ts, SHORT).
    sql(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) VALUES ('${hubId}', 'ben', 'heart:movie:${his.imdb}', 'heart', '/sync/watchlist', '${JSON.stringify({movies: [movieOf(his)]})}', unixepoch(), 0, 0, 0)`);
    trakt.calls = []; trakt.refused = []; trakt.when = []; trakt.refuse = 1; trakt.retryAfter = 12;
    await cron(); await until(() => trakt.refused.length > 0); const refusedAt = trakt.when.at(-1);
    assert.deepEqual(trakt.refused.map(call => call.body), [{movies: [movieOf(his)]}]); trakt.refuse = 0;
    // Kept once for the whole site, as long as Trakt said and a second.
    const kept = sql("SELECT at FROM runs WHERE job = 'trakt-pause'")[0].at; assert.ok(kept * 1000 - refusedAt > 12_000 && kept * 1000 - refusedAt < 15_000, String(kept * 1000 - refusedAt));
    // Ada, meanwhile, saves one film and then another in her app: neither is tried, though Trakt would take them. Both are kept, in order.
    assert.equal((await tap(a.id, 'POST')).status, 200); assert.equal((await tap(b.id, 'POST')).status, 200);
    assert.deepEqual(sql('SELECT person, kind, tries FROM trakt_outbox ORDER BY id'), [{person: 'ben', kind: 'heart', tries: 1}, {person: 'ada', kind: 'heart', tries: 0}, {person: 'ada', kind: 'heart', tries: 0}]);
    // Her turn at the cron's look at Trakt comes meanwhile: it lets the turn pass.
    sql("UPDATE sync SET checked = 0 WHERE person = 'ada'"); await cron();
    // Nothing at all reached Trakt before the wait was over, from anyone, read or write; then hers went, in the order she made them
    // (soon after her app's request, as one call), and his with the next run.
    await until(() => listCalls().length >= 1, 300); await cron(); await until(() => trakt.calls.some(call => call.auth === got.access_token), 100);
    assert.ok(trakt.when.every(at => at === refusedAt || at - refusedAt >= 11_500), JSON.stringify(trakt.when.map(at => at - refusedAt)));
    const mine = trakt.calls.filter(call => call.auth === got.access_token), hers = trakt.calls.filter(call => call.auth !== got.access_token && call.path === '/sync/watchlist');
    assert.deepEqual(hers.map(call => call.body), [{movies: [movieOf(a), movieOf(b)]}]); assert.deepEqual(mine.map(call => call.body), [{movies: [movieOf(his)]}]);
    await idle(); assert.deepEqual(waiting(), []);
  } finally {
    trakt.refuse = 0; trakt.retryAfter = 0; resumed(); sql(`UPDATE sync SET checked = ${checked} WHERE person = 'ada'`);
    if (trakt.watchlist) trakt.watchlist = trakt.watchlist.filter(entry => ![a, b, his].some(film => film.imdb === entry.movie?.ids.imdb));
    assert.equal((await owner('DELETE', '/api/people/ben/scrobble')).status, 200); sql("DELETE FROM secrets WHERE owner = 'ben' AND kind = 'trakt-was'");
  }
});
test('strictly off: with her Trakt sync off an un-mark queues nothing, and one still waiting when sync is turned off is dropped, not sent when it comes back on; her own record follows either way, and Recently Watched and the earlier plays offered (once it is on again) drop the title', async () => {
  holdFilm(OFF, 'Off Film'); holdFilm(KEPT, 'Kept Film'); trakt.calls.length = 0; trakt.history = [];
  // A film ticked with sync on, whose removal Trakt keeps turning away: it waits in the outbox.
  assert.equal((await tick(KEPT.id)).status, 200); await landed('Kept Film', 1); for (let n = 0; n < 50 && historyCalls().length < 1; n++) await pause(100); await pause(300);
  trakt.refuse = 50; assert.equal((await tick(KEPT.id, 'DELETE')).status, 200); for (let n = 0; n < 50 && !waiting().length; n++) await pause(100);
  assert.deepEqual(waiting(), [{kind: 'untick', path: '/sync/history/remove'}]);
  // She turns sync off: it is dropped, as a play waiting would be.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.deepEqual(waiting(), []); trakt.refuse = 0;
  // With sync off: a film ticked and then un-marked in the app. Nothing reaches Trakt or waits to, by either cron run after.
  trakt.calls.length = 0; assert.equal((await tick(OFF.id)).status, 200); await landed('Off Film', 1);
  const watched = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl, fresh = () => sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'history%'");
  const row = async () => {const out = []; for (let skip = 0; skip < 200; skip += 20) {const page = (await (await fetch(skip ? watched.replace(/\.json$/, `/skip=${skip}.json`) : watched)).json()).metas; out.push(...page); if (page.length < 20) break;} return out.map(meta => meta.name);};
  // Before: it is in Recently Watched (Trakt's history and what she finished here, while sync is off). Nothing is offered for Trakt
  // while sync is off (nothing of hers is compared with it).
  await idle(); fresh(); assert.ok((await row()).includes('Off Film')); assert.deepEqual(await offerOf(), {earlier: 0, plays: []});
  assert.equal((await tick(OFF.id, 'DELETE')).status, 200); for (let n = 0; n < 40 && !playOf(OFF.id).unwatched; n++) await pause(100); await pause(400);
  assert.ok(playOf(OFF.id).unwatched > 0); assert.ok(unmarksOf().includes('u:movie/7715'));
  fresh(); assert.ok(!(await row()).includes('Off Film'), 'Recently Watched drops it'); assert.ok(!(await row()).includes('Kept Film'));
  await cron(); await cron(); await pause(600); assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []); assert.equal(trakt.removals.length, removalsMade);
  // Sync on again: neither removal is sent late, by the switch, her page's pass or the cron. And Trakt, which still lists both
  // films (it never heard), does not tick either back here.
  const old = ago(1); trakt.history = [{watched_at: old, type: 'movie', movie: filmOn(OFF)}, {watched_at: old, type: 'movie', movie: filmOn(KEPT)}]; HELD[OFF.id].UserData = {}; HELD[KEPT.id].UserData = {};
  trakt.activity = {...trakt.activity, movies: {...trakt.activity.movies, watched_at: new Date().toISOString()}}; const ticks = fake.ticks.length;
  await pause(1100); await syncOn();
  // Her history brought in as it turns on: neither is among the earlier plays offered.
  const offer = (await counted()).plays.map(play => play.title); assert.ok(!offer.includes('Off Film') && !offer.includes('Kept Film'), JSON.stringify(offer));
  const passed = await adaSite('POST', '/api/people/ada/matching/pass', {}); assert.equal(passed.status, 200, JSON.stringify(passed.body)); sql("UPDATE sync SET checked = 0, stamps = NULL WHERE person = 'ada'"); await cron(); await cron(); await pause(600);
  assert.deepEqual(removalsOf(), []); assert.equal(trakt.removals.length, removalsMade); assert.deepEqual(waiting(), []);
  assert.deepEqual(fake.ticks.slice(ticks).filter(tick => [OFF.id, KEPT.id].includes(tick.id)), [], 'neither is ticked again');
  sql("UPDATE sync SET checked = 9000000000 WHERE person = 'ada'"); trakt.history = []; trakt.calls.length = 0; trakt.refused.length = 0;
});
test('what she watched is one list: her Trakt, her MDBList and what she finished here in date order, a title in two of them once; MDBList is still read with Trakt connected; and a row that leaves watched titles out lists nothing while an account of hers has never answered', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, address = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0];
  const metas = async url => (await (await fetch(url)).json()).metas, watched = `${address}/catalog/all/history.json`, row = `${address}/catalog/movie/foryou_because_m27205.json`;
  const forget = kinds => sql(`DELETE FROM rows_cache WHERE person = 'ada' AND (${kinds.map(kind => `kind LIKE '${kind}%'`).join(' OR ')})`), before = trakt.history;
  assert.ok(sql("SELECT 1 AS linked FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'").length, 'her Trakt is connected');
  await traktAlone(async () => {
    // One title from each: Alpha on Trakt yesterday, Beta on MDBList two days ago, Gamma finished here three days ago. Shared is on
    // Trakt from five days ago and on MDBList (by its TMDB id alone) from two and a half: once, as Trakt names it, where its
    // latest watch puts it. A film only begun here is not in it.
    const title = (name, n) => ({title: name, ids: {imdb: `tt86000${n}`, tmdb: 8600 + n}}), now_ = Math.floor(Date.now() / 1000);
    trakt.history = [{watched_at: ago(1), type: 'movie', movie: title('Alpha', 1)}, {watched_at: ago(5), type: 'movie', movie: title('Shared', 4)}];
    lists.recent = {movies: [{last_watched_at: ago(2), movie: title('Beta', 2)}, {last_watched_at: ago(2.5), movie: {title: 'Shared there', ids: {imdb: null, tmdb: 8604}}}], shows: [], episodes: []};
    sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated) VALUES ('${hubId}', 'ada', 'gamma', 'Gamma', 'Movie', '${JSON.stringify({movie: title('Gamma', 3)})}', 6000, 6000, ${now_ - 3 * DAY}),
      ('${hubId}', 'ada', 'begun', 'Begun', 'Movie', '${JSON.stringify({movie: title('Begun', 5)})}', 600, 6000, ${now_ - 60})`);
    forget(['history', 'mdb_history']); trakt.reads = []; lists.reads = [];
    const one = [{id: 'tt860001', type: 'movie', name: 'Alpha'}, {id: 'tt860002', type: 'movie', name: 'Beta'}, {id: 'tt860004', type: 'movie', name: 'Shared'}, {id: 'tt860003', type: 'movie', name: 'Gamma'}];
    assert.deepEqual(await metas(watched), one);
    assert.equal(trakt.reads.filter(read => read.where === '/sync/history').length, 1); assert.deepEqual(lists.reads, ['/mdblist/sync/watched']);
    // Asked again within minutes, nobody is asked again.
    assert.deepEqual(await metas(watched), one); assert.equal(trakt.reads.filter(read => read.where === '/sync/history').length, 1); assert.equal(lists.reads.length, 1);
    // Her MDBList is not frozen by her Trakt: a film she watches there since is in the row once what was kept is minutes old.
    lists.recent = {...lists.recent, movies: [{last_watched_at: ago(0.5), movie: title('Delta', 6)}, ...lists.recent.movies]};
    sql("UPDATE rows_cache SET at = at - 3600 WHERE person = 'ada' AND kind = 'mdb_history'");
    assert.deepEqual((await metas(watched)).map(item => item.name), ['Delta', 'Alpha', 'Beta', 'Shared', 'Gamma']); assert.equal(lists.reads.length, 2);
    // Every page of what MDBList has counts: the newest is on its second. One that took two calls to read is kept twice as long.
    lists.second = {movies: [{last_watched_at: ago(0.2), movie: title('Epsilon', 7)}], shows: [], episodes: []}; forget(['mdb_history']);
    assert.deepEqual((await metas(watched)).map(item => item.name), ['Epsilon', 'Delta', 'Alpha', 'Beta', 'Shared', 'Gamma']); assert.equal(lists.reads.length, 4);
    const until = sql("SELECT at - unixepoch() AS ahead FROM rows_cache WHERE person = 'ada' AND kind = 'mdb_history'")[0].ahead; assert.ok(until > 280 && until <= 300, String(until));
    // A list of ten pages, never read whole: four a look, each carrying on where the last left off, and what there is of it shown
    // meanwhile. It is kept as hers only once it is whole; read again, the one kept stands in until the new one is whole.
    lists.second = null; lists.more = Array.from({length: 9}, (_, n) => ({movies: [{last_watched_at: ago(20 + n), movie: title(`Page ${n + 2}`, 20 + n)}], shows: [], episodes: []})); forget(['mdb_']); lists.reads = [];
    const names = async () => (await metas(watched)).map(item => item.name), keptOf = () => sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind IN ('mdb_history', 'mdb_part')").map(row => row.kind).join(), pagesOf = list => list.filter(name => /^Page /.test(name)).length;
    assert.equal(pagesOf(await names()), 3); assert.equal(lists.reads.length, 4); assert.equal(keptOf(), 'mdb_part');
    assert.equal(pagesOf(await names()), 7); assert.equal(lists.reads.length, 8); assert.equal(keptOf(), 'mdb_part');
    assert.equal(pagesOf(await names()), 9); assert.equal(lists.reads.length, 10); assert.equal(keptOf(), 'mdb_history'); assert.equal(pagesOf(await names()), 9); assert.equal(lists.reads.length, 10, 'kept as long as ten pages are worth');
    lists.more = lists.more.map((page, n) => n === 8 ? {...page, movies: [{last_watched_at: ago(0.1), movie: title('Newest', 40)}]} : page); const passed = () => sql("UPDATE rows_cache SET at = at - 7200 WHERE person = 'ada' AND kind = 'mdb_history'");
    passed(); assert.equal(pagesOf(await names()), 9); assert.equal(lists.reads.length, 14); passed(); assert.ok(!(await names()).includes('Newest')); passed(); assert.equal((await names())[0], 'Newest'); assert.equal(lists.reads.length, 20);
    lists.more = []; forget(['mdb_']);
    // A For you row leaves out what she watched anywhere: Inception's recommendations hold 7003 and 7004. One she watched on
    // MDBList, the other here.
    lists.recent = {...lists.recent, movies: [...lists.recent.movies, {last_watched_at: ago(9), movie: {title: 'Title 7003', ids: {imdb: 'tt7007003', tmdb: 7003}}}]};
    sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated) VALUES ('${hubId}', 'ada', 'seen-7004', 'Title 7004', 'Movie', '{"movie":{"ids":{"tmdb":7004}}}', 6000, 6000, ${now_ - 10 * DAY})`);
    forget(['mdb_history']); const left = (await metas(row)).map(item => item.id);
    assert.ok(left.length > 0 && !left.includes('tmdb:7003') && !left.includes('tmdb:7004'), left.join());
    // Nothing kept of her Trakt history, and Trakt not answering: what she watched there is not known, so the row lists nothing
    // rather than titles she may have watched; nothing is kept as if her history were empty. Recently Watched still shows the rest.
    forget(['history', 'seen']); trakt.refuseReads = true;
    assert.deepEqual(await metas(row), []); assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind LIKE 'history%'"), []);
    waited(); assert.deepEqual((await metas(watched)).map(item => item.name).slice(0, 3), ['Delta', 'Beta', 'Shared there']);
    trakt.refuseReads = false; waited(); assert.ok((await metas(row)).length > 0);
    // The same for her MDBList: never read and not answering, nothing is listed; once it answers the row is back.
    forget(['mdb_history']); lists.refuse = true; assert.deepEqual(await metas(row), []); assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind = 'mdb_history'"), []);
    lists.refuse = false; const back = (await metas(row)).map(item => item.id); assert.ok(back.length > 0 && !back.includes('tmdb:7003'), back.join());
    // One she read before stays as it was while it does not answer: the row still lists, less what was known.
    sql("UPDATE rows_cache SET at = at - 3600 WHERE person = 'ada' AND (kind = 'mdb_history' OR kind = 'history')"); lists.refuse = true; trakt.refuseReads = true;
    assert.deepEqual((await metas(row)).map(item => item.id), back); lists.refuse = false; trakt.refuseReads = false; waited();
  }, true);
  trakt.history = before; forget(['history', 'mdb_history']);
});
test('Up Next and New for you take in what Trakt does not know of: without Trakt a show only her MDBList has, and with Trakt a show finished only here (Trakt sync off) after Trakt’s own; never one Trakt was told of or has', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, day = days => ago(days).slice(0, 10), metas = async url => (await (await fetch(url)).json()).metas.map(item => item.id), now_ = Math.floor(Date.now() / 1000);
  const at = name => playerOf(name)[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0], next = name => `${at(name)}/catalog/series/up_next.json`, fresh = name => `${at(name)}/catalog/all/upnext_new.json`;
  const kept = id => sql(`SELECT at, items FROM rows_cache WHERE kind = 'ahead' AND person = '${id}'`)[0], late = n => Date.UTC(2027, 1, 6, 23, n % 58);
  const look = async id => {sql(`UPDATE rows_cache SET at = 0 WHERE person = '${id}' AND kind = 'ahead'`); for (let n = 0; n < 60 && !(kept(id)?.at > 0); n++) await cron(late(n)); assert.ok(kept(id)?.at > 0, `looked up for ${id}`);};
  const looked = from => fake.tmdb.slice(from).filter(path => /^tv\/\d+$/.test(path)), aired = (name, last, days) => ({name, genres: [], last_episode_to_air: {season_number: 1, episode_number: last, air_date: day(days)}});
  const show = (name, n) => ({title: name, ids: {imdb: `tt87000${n}`, tmdb: 8700 + n}}), was = lists.recent, history = trakt.history;
  // Eve is new: no Trakt, an MDBList key of her own, and nothing watched here. A show she watches only there, two episodes in with six out: in Up Next after the
  // day's look, and in New for you by its newest episode. One she is caught up on there is in neither.
  assert.equal((await owner('PUT', '/api/people/eve', {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false, name: 'Eve', groupId: 'mein'})).status, 200);
  assert.equal((await owner('POST', '/api/people/eve/mdblist', {key: 'ada-mdblist-key', keep: true})).status, 200);
  await setPerson('eve', () => ({rows: null, picks: {'up-next': true, 'new-for-you': true, 'recommended-movies': false, 'recommended-series': false}})); assert.deepEqual(await syncAll(), {state: 'ok'});
  lists.recent = {movies: [], shows: [], episodes: [{last_watched_at: ago(3), episode: {season: 1, number: 2, show: show('Only There', 1)}}, {last_watched_at: ago(6), episode: {season: 1, number: 1, show: show('Only There', 1)}}, {last_watched_at: ago(4), episode: {season: 1, number: 6, show: show('Caught Up There', 2)}}]};
  TMDB['tv/8701'] = aired('Only There', 6, 2); TMDB['tv/8702'] = aired('Caught Up There', 6, 2);
  sql("DELETE FROM rows_cache WHERE person = 'eve' AND kind = 'mdb_history'"); let asked = fake.tmdb.length; await look('eve');
  assert.ok(looked(asked).includes('tv/8701') && looked(asked).includes('tv/8702'), looked(asked).join());
  const eveNext = await metas(next('Eve')), eveNew = await metas(fresh('Eve'));
  assert.ok(eveNext.includes('tt870001') && !eveNext.includes('tt870002'), eveNext.join()); assert.ok(eveNew.includes('tt870001') && !eveNew.includes('tt870002'), eveNew.join());
  // Reading the row looks nothing up. Once her MDBList has her as far as the newest episode, it leaves when that is next read.
  asked = fake.tmdb.length; assert.ok((await metas(next('Eve'))).includes('tt870001')); assert.deepEqual(looked(asked), []);
  lists.recent = {...lists.recent, episodes: [{last_watched_at: ago(0.1), episode: {season: 1, number: 6, show: show('Only There', 1)}}, ...lists.recent.episodes]};
  sql("UPDATE rows_cache SET at = at - 3600 WHERE person = 'eve' AND kind = 'mdb_history'"); assert.ok(!(await metas(next('Eve'))).includes('tt870001'));
  lists.recent = {movies: [], shows: [], episodes: []};
  assert.equal((await owner('DELETE', '/api/people/eve')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});

  // Ada has her Trakt connected, with her Trakt sync off. Three shows she finished an episode of here: one Trakt never heard of,
  // one Trakt was told of as it played, one Trakt has in her history from elsewhere. Only the first is added, after Trakt's own.
  const mine = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), both = ['up-next', 'new-for-you'];
  await setPerson('ada', me => me.rows ? {rows: me.rows.map(item => both.includes(item.id) ? {...item, on: true} : item)} : {picks: {...me.picks, 'up-next': true, 'new-for-you': true}}); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200);
  await traktAlone(async () => {
    const play = (n, name, told) => `('${hubId}', 'ada', 'only-${n}', '${name}', 'Season 1 · Episode 1', '${JSON.stringify({show: {ids: {tmdb: 8700 + n}}, episode: {season: 1, number: 1}})}', 3000, 3000, ${now_ - n * 3600}, ${told ? "'watched'" : 'NULL'})`;
    sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated, scrobbled) VALUES ${[play(3, 'Only Here', false), play(4, 'Told Live', true), play(5, 'On Trakt Too', false)].join(', ')}`);
    for (const [n, name] of [[3, 'Only Here'], [4, 'Told Live'], [5, 'On Trakt Too']]) TMDB[`tv/${8700 + n}`] = aired(name, 5, 3);
    trakt.history = [{watched_at: ago(2), type: 'episode', episode: {season: 1, number: 4}, show: show('On Trakt Too', 5)}];
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind IN ('next', 'new'))"); waited(); asked = fake.tmdb.length;
    for (let n = 0; n < 60 && !(kept('ada')?.at > 0); n++) await cron(late(n));
    assert.ok(kept('ada')?.at > 0, 'the day’s look comes to her while her Trakt sync is off'); assert.ok(looked(asked).includes('tv/8703') && !looked(asked).includes('tv/8704') && !looked(asked).includes('tv/8705'), `only the show Trakt does not know of is looked up: ${looked(asked).join()}`);
    const theirs = (trakt.upNext ?? [{show: BB}]).map(entry => entry.show.ids.imdb);
    assert.deepEqual(await metas(next('Ada')), [...theirs, 'tmdb:8703']);
    const adaNew = await metas(fresh('Ada')); assert.ok(adaNew.includes('tmdb:8703') && !adaNew.includes('tmdb:8704') && !adaNew.includes('tmdb:8705'), adaNew.join());
    // Once Trakt lists the show itself it is there once, where Trakt puts it.
    trakt.upNext = [{show: show('Only Here', 3)}, {show: BB}]; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'next'");
    assert.deepEqual(await metas(next('Ada')), ['tt870003', 'tt0903747']); trakt.upNext = null; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'next'");
    // Marked unwatched here, it leaves at once.
    sql("UPDATE plays SET unwatched = unixepoch() WHERE person = 'ada' AND item = 'only-3'"); assert.deepEqual(await metas(next('Ada')), theirs);
  });
  await syncOn(); trakt.history = history; lists.recent = was; sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'history%' OR kind IN ('next', 'new'))");
  await setPerson('ada', () => ({rows: mine.rows, picks: mine.picks})); assert.deepEqual(await syncAll(), {state: 'ok'});
});
// Fair order (worker/util.ts, oldestFirst): each cron step that works one person a run takes whoever it served longest ago, whatever
// their hub, not the first in hub and creation order.
test('the one-person-a-run steps serve whoever waited longest, whatever their hub: Up Next for someone in a second hub waiting three days, then someone here waiting two, then another there waiting a day and a half; and with more to do than runs nobody is passed over for good', async () => {
  // The order itself, over a day with more to do than runs: sixteen people in two hubs, each due a day (twelve runs) after their
  // last turn, one served a run. Oldest first serves everyone, each within sixteen runs; hub order (the first due) never reaches
  // the last four, the whole second hub.
  const {oldestFirst} = await import('../worker/util.ts'), everyone = Array.from({length: 16}, (_, n) => ({hub: n < 12 ? 'a' : 'b', n}));
  const runDay = pick => {const last = new Map(), gaps = new Map(); for (let run = 1; run <= 400; run++) {
    const due = everyone.filter(one => !last.has(one.n) || run - last.get(one.n) >= 12), [next] = pick(due, last); if (!next) continue;
    if (last.has(next.n)) gaps.set(next.n, Math.max(gaps.get(next.n) ?? 0, run - last.get(next.n))); last.set(next.n, run);
  } return {served: last.size, longest: Math.max(...gaps.values())};};
  assert.deepEqual(runDay((due, last) => oldestFirst(due, one => last.get(one.n) ?? 0)), {served: 16, longest: 16});
  assert.equal(runDay(due => due).served, 12, 'in hub order the second hub is never served');
  // Through the cron: Pia and Quin in a second hub (its id sorts after this one's), Fay last in this hub, each with only Up Next on.
  // Their Up Next was last looked up three days ago (Pia), two (Fay) and a day and a half (Quin). Pia goes first, then Fay, then
  // Quin, though hub order would put Fay first. (Others here may be served between them: only their order is looked at.)
  const hubId = sql('SELECT id FROM hubs')[0].id, there = '~fair', now_ = Math.floor(Date.now() / 1000), H = 3600;
  assert.ok(hubId < there, 'the second hub comes after in hub order');
  const only = () => `'${JSON.stringify({rows: [{id: 'up-next', title: 'Up Next', kind: 'Series', source: 'Trakt', origin: 'own', on: true}], settings: {}, can: {}, trakt: false, lists: false})}'`;
  const ahead = (hub, person, hours) => `INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hub}', '${person}', 'ahead', ${now_ - hours * H}, '{"ran":0,"ids":{},"shows":{},"films":{},"fresh":[],"gone":{}}') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at`;
  const gone = `DELETE FROM rows_cache WHERE hub = '${there}' OR person = 'fay'; DELETE FROM foryou WHERE hub = '${there}' OR person = 'fay'; DELETE FROM foryou_sync WHERE hub = '${there}'; DELETE FROM secrets WHERE hub = '${there}';
    DELETE FROM people WHERE hub = '${there}' OR id = 'fay'; DELETE FROM groups WHERE hub = '${there}'; DELETE FROM hubs WHERE id = '${there}'`;
  sql(`INSERT INTO hubs (id, code, owner, data, created) SELECT '${there}', 'fair-code', 'fair-owner', data, 0 FROM hubs WHERE id = '${hubId}';
    INSERT INTO groups (hub, id, name, data, created) VALUES ('${there}', 'all', 'All', '{"rows":null,"settings":{}}', 0);
    INSERT INTO people (hub, id, grp, name, data, jf, invite, login, created) VALUES ('${there}', 'pia', 'all', 'Pia', ${only('h')}, 'jf-pia', 'invite-pia', 'pia', 1), ('${there}', 'quin', 'all', 'Quin', ${only('h')}, 'jf-quin', 'invite-quin', 'quin', 2),
      ('${hubId}', 'fay', 'mein', 'Fay', ${only('h')}, 'jf-fay', 'invite-fay', 'fay', 99999999999);
    ${ahead(there, 'pia', 72)}; ${ahead(hubId, 'fay', 48)}; ${ahead(there, 'quin', 36)}`);
  try {
    const at = () => Object.fromEntries(sql(`SELECT person, at FROM rows_cache WHERE kind = 'ahead' AND person IN ('pia', 'fay', 'quin')`).map(row => [row.person, row.at])), was = at(), order = [];
    assert.deepEqual(Object.keys(was).sort(), ['fay', 'pia', 'quin']);
    for (let n = 0; n < 90 && order.length < 3; n++) {
      await cron(Date.UTC(2027, 2, 3, 23, n % 58)); const now = at();
      // Served: looked up again (kept, and newer), never let go.
      for (const person of ['pia', 'fay', 'quin']) {assert.ok(now[person], `${person}’s row stays`); if (now[person] > was[person] && !order.includes(person)) order.push(person);}
    }
    assert.deepEqual(order, ['pia', 'fay', 'quin']);
  } finally {await idle(); sql(gone);}
});
// Background work's "needed 212 of 288 runs" (worker/index.ts, util.ts USED): every run counted for its UTC day, as used when some
// step had work (it took the run, or threw), in one row a day; the days a week old go.
test('each cron run is counted for its day, used only when some step had work: a run every step sat out is not, one whose step threw is; a day older than a week goes', async () => {
  const STEPS = ['resend', 'changed', 'match', 'hearts', 'drift', 'rate', 'moments', 'foryou', 'leftovers', 'nightly', 'level', 'services', 'titles', 'lists', 'kept', 'history'];
  const day = Date.UTC(2027, 4, 10, 3), used = () => sql("SELECT count, since FROM runs WHERE job = 'used:2027-05-10'")[0];
  // Every step resting after six faults in a row (index.ts, RESTS): the run has nothing to do.
  const rest = except => sql(`DELETE FROM runs WHERE job LIKE 'failed:%'; INSERT INTO runs (job, at, count) VALUES ${STEPS.filter(name => name !== except).map(name => `('failed:${name}', unixepoch(), 6)`).join(', ')}`);
  sql("DELETE FROM runs WHERE job LIKE 'used:%'; INSERT INTO runs (job, at, count, since) VALUES ('used:2027-05-02', 0, 200, 288), ('used:2027-05-03', 0, 210, 288)");
  try {
    rest(''); await cron(day); await idle(); assert.deepEqual(used(), {count: 0, since: 1}, 'a run nothing needed');
    await cron(day + 5 * 60_000); await idle(); assert.deepEqual(used(), {count: 0, since: 2});
    // Only the first step may run, and it throws (what it reads is gone): the run is used.
    rest('resend'); sql('ALTER TABLE foryou_sync RENAME TO foryou_sync_away');
    try {await cron(day + 10 * 60_000); await idle();} finally {sql('ALTER TABLE foryou_sync_away RENAME TO foryou_sync');}
    assert.deepEqual(used(), {count: 1, since: 3}, 'a run whose step threw');
    // Kept a week: the 2nd's row went with the run of the 10th, the 3rd's stays.
    assert.deepEqual(sql("SELECT job FROM runs WHERE job LIKE 'used:%' ORDER BY job").map(row => row.job), ['used:2027-05-03', 'used:2027-05-10']);
  } finally {sql("DELETE FROM runs WHERE job LIKE 'failed:%' OR job LIKE 'used:%'");}
});
test('a content limit on every row the hub makes: Kids and Teens leave out what is rated above them and what has no rating, in the Watchlist, Recently Watched, Up Next, New for you and one of her Trakt lists; no limit changes nothing; a changed limit counts at the next read; ratings are looked up a few a run, never as a row is read', async () => {
  const address = playerOf('Ada')[1].config.catalogs.find(item => item.id === 'custom.aiohub_rows.all.history').sourceUrl.split('/catalog/')[0], ids = async path => (await (await fetch(`${address}/catalog/${path}.json`)).json()).metas.map(item => item.id);
  const forget = () => sql("DELETE FROM rows_cache WHERE person = 'ada' AND (kind LIKE 'watchlist%' OR kind LIKE 'history%' OR kind LIKE 'list_%' OR kind IN ('next', 'new', 'certs'))"), wanted = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'certs'")[0]?.items ?? '{"want":[]}').want.length;
  // Four films and four shows: one rated for children, one for teens, one for adults, and one with no US rating at all.
  const film = (name, n) => ({title: name, ids: {imdb: `tt93000${n}`, tmdb: 9300 + n}}), show = (name, n) => ({title: name, ids: {imdb: `tt93100${n}`, tmdb: 9310 + n}});
  const FILMS = [film('For all', 1), film('Adult', 2), film('Unrated', 3), film('Teen', 4)], SHOWS = [show('For all', 1), show('Adult', 2), show('Unrated', 3), show('Teen', 4)];
  const us = rating => ({results: [{iso_3166_1: 'US', release_dates: [{certification: rating}]}]}), tv = rating => ({results: [{iso_3166_1: 'US', rating}]});
  Object.assign(TMDB, {'movie/9301/release_dates': us('G'), 'movie/9302/release_dates': us('R'), 'movie/9303/release_dates': {results: [{iso_3166_1: 'GB', release_dates: [{certification: 'U'}]}]}, 'movie/9304/release_dates': us('PG-13'),
    'tv/9311/content_ratings': tv('TV-PG'), 'tv/9312/content_ratings': tv('TV-MA'), 'tv/9313/content_ratings': {results: []}, 'tv/9314/content_ratings': tv('TV-14'),
    // A film her list knows only by its IMDb id: TMDB is asked which film that is, then for its rating.
    'find/tt9300009': {movie_results: [{id: 9309}], tv_results: []}, 'movie/9309/release_dates': us('PG')});
  const f = FILMS.map(item => item.ids.imdb), t = SHOWS.map(item => item.ids.imdb), before = {watchlist: trakt.watchlist, history: trakt.history, upNext: trakt.upNext, calendar: trakt.calendar, list: READS['/users/me/lists/501/items']};
  // Thirty more films on her watchlist, none of them rated: more than one run looks up.
  const MORE = Array.from({length: 30}, (_, n) => ({title: `More ${n}`, ids: {imdb: `tt94000${10 + n}`, tmdb: 9400 + n}})); for (const item of MORE) TMDB[`movie/${item.ids.tmdb}/release_dates`] = {results: []};
  const settle = async () => {for (let n = 0; n < 40 && wanted(); n++) await cron(); assert.equal(wanted(), 0, 'every wanted rating was looked up');};
  await traktAlone(async () => {
    trakt.watchlist = [...FILMS, ...MORE].map((movie, n) => ({type: 'movie', movie, listed_at: ago(1 + n)})); trakt.history = FILMS.map((movie, n) => ({watched_at: ago(1 + n), type: 'movie', movie}));
    trakt.upNext = SHOWS.map(item => ({show: item})); trakt.calendar = {shows: SHOWS.map((item, n) => ({first_aired: ago(2 + n), episode: {season: 1, number: 3}, show: item})), dvd: []};
    READS['/users/me/lists/501/items'] = [...FILMS.map(movie => ({type: 'movie', movie})), {type: 'movie', movie: {title: 'Only an IMDb id', ids: {imdb: 'tt9300009'}}}];
    forget(); waited();
    // The rows, and what each holds with no limit: everything, as before. Nothing is looked up or noted for her.
    const ROWS = {'all/watchlist': [...f, ...MORE.map(item => item.ids.imdb)].slice(0, 20), 'all/history': f, 'series/up_next': t, 'all/upnext_new': t, 'all/list_mine_501': [...f, 'tt9300009']};
    const all = async () => Object.fromEntries(await Promise.all(Object.keys(ROWS).map(async path => [path, await ids(path)])));
    let asked = fake.tmdb.length; assert.deepEqual(await all(), ROWS); assert.equal(wanted(), 0); assert.equal(fake.tmdb.length, asked);
    // Kids, set by her manager: at the very next read nothing is listed that is not known to be rated for children, so nothing
    // yet. Reading asks TMDB nothing: the titles are noted, rows read together each adding its own.
    await setPerson('ada', me => ({settings: {...me.settings, limit: 'kids'}}));
    assert.deepEqual(await all(), Object.fromEntries(Object.keys(ROWS).map(path => [path, []]))); assert.equal(fake.tmdb.length, asked); assert.equal(wanted(), 4 + 30 + 4 + 1);
    // A run with nothing else to do looks some up: twenty calls at most, the rest on the next runs.
    for (let n = 0; n < 10 && fake.tmdb.length === asked; n++) await cron();
    const first = fake.tmdb.length - asked; assert.ok(first > 0 && first <= 20, `one run asked TMDB ${first} times`);
    await settle(); assert.ok(fake.tmdb.includes('movie/9301/release_dates') && fake.tmdb.includes('tv/9312/content_ratings') && fake.tmdb.includes('find/tt9300009') && fake.tmdb.includes('movie/9309/release_dates'), fake.tmdb.slice(asked).join(' '));
    // Kids: G and PG films, TV-PG and below. Rated R or TV-MA, PG-13 or TV-14, or with no US rating: left out of every row.
    const KIDS = {'all/watchlist': [f[0]], 'all/history': [f[0]], 'series/up_next': [t[0]], 'all/upnext_new': [t[0]], 'all/list_mine_501': [f[0], 'tt9300009']};
    asked = fake.tmdb.length; assert.deepEqual(await all(), KIDS); assert.equal(fake.tmdb.length, asked); assert.equal(wanted(), 0);
    // The Background work row says when ratings were last looked up, and that none wait.
    const jobs = (await owner('GET', '/api/state')).body.hub.jobs; assert.ok(jobs.ratedAt > 0); assert.equal(jobs.rating, 0);
    // Teens, a moment later: PG-13 and TV-14 are back at once, with no run in between and nothing asked of TMDB. One with no
    // rating stays out, as in the Recommended rows.
    await setPerson('ada', me => ({settings: {...me.settings, limit: 'teen'}}));
    assert.deepEqual(await all(), {'all/watchlist': [f[0], f[3]], 'all/history': [f[0], f[3]], 'series/up_next': [t[0], t[3]], 'all/upnext_new': [t[0], t[3]], 'all/list_mine_501': [f[0], f[3], 'tt9300009']}); assert.equal(fake.tmdb.length, asked);
    // A long list under a limit is read further, so a page is not short because its start was left out: after the two that fit
    // come a hundred and thirty films known to have no rating (the list's second page on Trakt), and then one more that fits.
    const LONG = Array.from({length: 130}, (_, n) => ({title: `Long ${n}`, ids: {imdb: `tt95${String(n).padStart(5, '0')}`, tmdb: 9500 + n}}));
    sql(`UPDATE rows_cache SET items = json_set(items, '$.certs', json_patch(json_extract(items, '$.certs'), json('${JSON.stringify({...Object.fromEntries(LONG.map(item => [`m${item.ids.tmdb}`, ''])), m9305: 'PG'})}'))) WHERE person = 'ada' AND kind = 'certs'`);
    trakt.watchlist = [FILMS[0], FILMS[3], ...LONG, film('Also for all', 5)].map((movie, n) => ({type: 'movie', movie, listed_at: ago(1 + n)}));
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'watchlist%'"); trakt.reads = [];
    assert.deepEqual(await ids('all/watchlist'), [f[0], f[3], 'tt930005']); assert.deepEqual(trakt.reads.filter(read => read.where === '/sync/watchlist/all/added/desc').map(read => new URLSearchParams(read.query).get('page')), ['1', '2']);
    assert.equal(fake.tmdb.length, asked); assert.equal(wanted(), 0);
    // While titles still wait for a rating nothing further is read: a hundred and fifty unrated films nobody has looked up
    // are read one page deep, and only that page waits, its start first.
    trakt.watchlist = Array.from({length: 150}, (_, n) => ({type: 'movie', movie: {title: `New ${n}`, ids: {imdb: `tt97${String(n).padStart(5, '0')}`, tmdb: 9700 + n}}, listed_at: ago(1 + n)}));
    sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind LIKE 'watchlist%'"); trakt.reads = [];
    assert.deepEqual(await ids('all/watchlist'), []); assert.deepEqual(trakt.reads.filter(read => read.where === '/sync/watchlist/all/added/desc').map(read => new URLSearchParams(read.query).get('page')), ['1']);
    assert.equal(wanted(), 100); assert.equal(fake.tmdb.length, asked); sql("UPDATE rows_cache SET items = json_set(items, '$.want', json('[]')) WHERE person = 'ada' AND kind = 'certs'");
    // What she watched and what is on her lists is as it was: only the rows changed. Her kept lists are whole.
    assert.equal(JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'watchlist'")[0].items).length, 100);
    // The limit taken off again: every row whole at the next read.
    await setPerson('ada', me => {const {limit: _, ...settings} = me.settings; return {settings};});
    assert.deepEqual(await ids('all/history'), f); assert.deepEqual(await ids('series/up_next'), t); assert.deepEqual(await ids('all/list_mine_501'), [...f, 'tt9300009']);
    // Ratings are kept for her alone, under her hub: nobody else's row reads them.
    assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'certs' AND items LIKE '%m9301%'").map(row => row.person), ['ada']);
  }, false);
  Object.assign(trakt, {watchlist: before.watchlist, history: before.history, upNext: before.upNext, calendar: before.calendar}); READS['/users/me/lists/501/items'] = before.list; forget(); waited();
});
test('a play is only ever taken off Trakt from the hook that hears an app’s own un-mark: no other file can', async () => {
  const {readFileSync, readdirSync} = await import('node:fs'), dir = new URL('../worker/', import.meta.url), files = readdirSync(dir), text = name => readFileSync(new URL(name, dir), 'utf8');
  assert.deepEqual(files.filter(name => text(name).includes('history/remove')), ['front.ts']);
  const source = text('front.ts'); assert.equal(source.split("'/sync/history/remove'").length, 2, 'built in one place'); assert.equal(source.split('unmarked(env, ').length, 2, 'called from one place');
  assert.equal(files.filter(name => text(name).includes("kind: 'unwatch'")).join(), 'front.ts'); assert.equal(files.filter(name => text(name).includes("kind: 'untick'")).join(), 'front.ts');
  // A tick taken back is found on Trakt and removed as the outbox delivers it (trakt.ts), to the path the hook gave it and no other.
  assert.ok(!text('trakt.ts').includes('/remove'));
  // That one place is the answer to a DELETE an app sent (or its UserData saying Played false), once her own server took it.
  assert.match(source, /const stated = live && upstream\.ok && request\.method === 'POST' \? USERDATA\.exec\(path\) : null, says_ = stated \? userData\(body\) : null;\n\s*const unticked = live && upstream\.ok && request\.method === 'DELETE' \? PLAYED\.exec\(path\) : says_ === 'unplayed' \? stated : null;\n\s*if \(live && unticked\) ctx\.waitUntil\(logged\('unmarked', unmarked\(env, hub, live, unticked\[1\], whenOf\(request, env\), whereOf\(request, env\)\)/);
  // Nothing the hub does on a person's server un-marks anything, so nothing of its own could set this off.
  assert.ok(!/PlayedItems[^`'"]*[`'"],\s*\{method: 'DELETE'/.test(text('here.ts'))); assert.equal(files.filter(name => name !== 'front.ts' && /playeditems/i.test(text(name))).join(), 'here.ts');
});
test('lists that come in pages are read in one place each: no other file asks MDBList or Trakt for a page of one itself', async () => {
  const {readFileSync, readdirSync} = await import('node:fs'), dir = new URL('../worker/', import.meta.url), files = readdirSync(dir).filter(name => name.endsWith('.ts')), having = part => files.filter(name => part.test(readFileSync(new URL(name, dir), 'utf8')));
  // MDBList's (mdblist.ts): what they watched, their watchlist, the lists they liked, the shows they dropped.
  for (const part of [/\/sync\/watched\?/, /\/watchlist\/items\?/, /\/lists\/liked\?/, /\/sync\/dropped\?/]) assert.deepEqual(having(part), ['mdblist.ts'], String(part));
  // Trakt's (trakt.ts, readPages): the one place a page number is put in an address, and no history, liked list or hidden list is asked for with a limit of its own.
  assert.deepEqual(having(/\bpage=\$\{/), ['trakt.ts']); assert.deepEqual(having(/\/json\?limit=/), ['mdblist.ts']);
  assert.deepEqual(having(/(\/sync\/(history|watchlist|playback)|\/users\/(likes|hidden|me)\/)[^`'"\n]*[?&]limit=/).filter(name => name !== 'mdblist.ts'), ['shelf.ts']);
  // Trakt's Up Next is the one list read as its first page: the row is those fifty (rows.ts), and who reads it only adds to what they know.
  assert.deepEqual(having(/[?&]page=\d+&limit=/), ['rows.ts']); assert.equal(readFileSync(new URL('rows.ts', dir), 'utf8').match(/[?&]page=\d+&limit=/g).length, 1);
  // (shelf.ts: the best-known title of a list's first hundred, for its picture, and nothing that counts what a list holds.)
  const shelf = readFileSync(new URL('shelf.ts', dir), 'utf8'); assert.equal(shelf.match(/[?&]limit=/g).length, 3); assert.equal(shelf.match(/items\?limit=100&extended=full/g).length, 2); assert.equal(shelf.match(/items\?limit=1&sort=imdbvotes/g).length, 1);
});
test('work done after an answer says what went wrong, and no log line carries an address or an id as it came', async () => {
  const {readFileSync, readdirSync} = await import('node:fs'), dir = new URL('../worker/', import.meta.url), files = readdirSync(dir).filter(name => name.endsWith('.ts')), having = part => files.filter(name => part.test(readFileSync(new URL(name, dir), 'utf8')));
  assert.deepEqual(having(/waitUntil\([^\n]*\.catch\(\(\) => (\{\}|undefined)\)/), []); assert.deepEqual(having(/console\.error\([^\n]*\(error as Error\)\.message/), []);
  // Everything the front door and the site leave running is wrapped (util.ts, logged), but for work with a catch of its own.
  for (const name of ['front.ts', 'api.ts']) for (const line of readFileSync(new URL(name, dir), 'utf8').split('\n').filter(line => line.includes('ctx.waitUntil('))) assert.match(line, /waitUntil\(logged\(|waitUntil\(facts\.catch|waitUntil\(told\)/, line.slice(0, 120));
});
test('earlier plays are offered once, with sync on: Not now is kept for the plays from before this turning on, and a later turning on offers its own', async () => {
  const me = async () => (await adaSite('GET', '/api/state')).body.hub.people[0].matching, earlier = async () => (await counted()).earlier;
  // The switch drives what it always did: off, then on, with nothing else asked.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.deepEqual([(await me()).on, (await me()).earlier, (await me()).passed], [false, false, false]);
  assert.deepEqual(sql("SELECT matching, earlier FROM sync WHERE person = 'ada'"), [{matching: 0, earlier: 0}]);
  // What she ticked here while sync was off (the whole show, further up) is from before this turning on.
  await pause(1100); await syncOn(); assert.deepEqual(sql("SELECT matching, earlier FROM sync WHERE person = 'ada'"), [{matching: 1, earlier: 0}]);
  // (How many depends on what the tests before this one ticked, so on how the run was split: some are offered.)
  const count = await earlier(); assert.ok(count > 0, String(count));
  // Not now: hers alone to say, and nothing is sent for it.
  trakt.calls.length = 0;
  assert.equal((await owner('POST', '/api/people/ada/matching/later', {})).status, 403);
  assert.equal((await adaSite('POST', '/api/people/ada/matching/later', {})).status, 200); assert.equal((await me()).passed, true); assert.equal((await me()).earlier, false);
  await pause(400); assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []);
  // Still kept after a look at the page, and while sync stays on, and her history brought in again sends none of them.
  assert.equal((await me()).passed, true);
  sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await counted(); await pause(400); assert.deepEqual(trakt.calls, []); assert.deepEqual(waiting(), []); assert.equal((await me()).passed, true);
  // Off and on again later: a new turning on, so its earlier plays are offered once more.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); await pause(1100); await syncOn();
  assert.equal((await me()).passed, false); assert.ok(await earlier() > 0);
  // Sync off again for what follows, with nothing left waiting.
  assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); assert.deepEqual(waiting(), []);
});
test('turned off, nothing more is sent and no heart moves; disconnecting Trakt turns it off and clears the ledger without touching hearts or Trakt', async () => {
  // With her own MDBList key and MDBList sync on, so every path here runs while her setup passes hearts on to MDBList.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(setupOf(), [['mdblist'], true]);
  const calls = () => listCalls().length, sent = calls(), had = hearted(), listed = trakt.watchlist.length, gone = removes();
  // Off: an app's DELETE and POST pass through to her server and go no further; the cron leaves her alone.
  assert.equal((await favorites(adaSite, false)).status, 200); assert.deepEqual(await heartsOf(adaSite), {on: false});
  assert.equal((await tap(FAV.two.id, 'DELETE')).status, 200); assert.equal((await tap(FAV.two.id, 'POST')).status, 200);
  const writes = fake.hearts.length; await cron(); await cron(); await pause(700);
  assert.equal(calls(), sent); assert.deepEqual(heartWrites(writes), []); assert.deepEqual(hearted(), had); assert.equal(trakt.watchlist.length, listed);
  assert.ok(Object.keys(ledgerOf()).length > 5, 'the ledger stays for when it is turned on again');
  // On again: the hub finds the hearts as its ledger left them. Then Trakt is disconnected: the switch and the ledger go.
  assert.equal((await favorites(adaSite, true)).status, 200); await heartsTurn();
  const before = fake.hearts.length; assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  assert.deepEqual(sql('SELECT person FROM favs'), []); assert.deepEqual(sql('SELECT key FROM hearts'), []);
  await cron(); assert.equal((await tap(FAV.two.id, 'DELETE')).status, 200); assert.equal((await tap(FAV.two.id, 'POST')).status, 200); await pause(700);
  assert.equal(calls(), sent); assert.equal(removes(), gone, 'none but the ones her own app asked for, earlier'); assert.equal(trakt.watchlist.length, listed);
  assert.equal(trakt.removals.length, removalsMade, 'and no play was taken off her Trakt history by the switch going off, the disconnect or the cron');
  assert.deepEqual(heartWrites(before), ['-two', '+two'], 'only her own app’s'); assert.deepEqual(hearted(), had);
  // The switch went off with Trakt, and without Trakt it is not offered at all (the next test).
  assert.equal(await heartsOf(adaSite), null);
  // As it was before these tests: her MDBList key kept, Trakt not connected.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key', ...(keptInLists ? {} : {keep: true})})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'}); trakt.watchlist = null;
});
test('with MDBList alone there is no watchlist switch: her setup passes what she saves on to her MDBList whenever MDBList sync is on, and keeps it on her server while it is off; someone who had the old switch on changes nothing; the hub itself sends nothing anywhere', async () => {
  const syncOn = async () => {assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'});};
  const syncOff = async () => {assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});};
  const sent = listCalls().length, reads = trakt.reads.length;
  // MDBList sync on: ['mdblist'], with nothing else to turn, and nothing offered.
  await syncOn(); assert.deepEqual(sql('SELECT person FROM favs'), []); assert.equal(await heartsOf(adaSite), null); assert.equal(await heartsOf(owner), null); assert.deepEqual(setupOf(), [['mdblist'], true]);
  const refused = await favorites(adaSite, true); assert.equal(refused.status, 409); assert.equal(refused.body.message, 'Connect Trakt first.');
  // The Watchlist switch from before, left on (a row in favs): her setup is the same, and the cron step and the hook leave her
  // alone. The Background work row counts nobody.
  sql("INSERT INTO favs (hub, person) SELECT id, 'ada' FROM hubs"); sql('DELETE FROM foryou_sync');
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(setupOf(), [['mdblist'], true]); assert.equal(await heartsOf(adaSite), null);
  assert.equal((await owner('GET', '/api/state')).body.hub.jobs.hearting, 0);
  const writes = fake.hearts.length; assert.equal((await tap(FAV.two.id, 'DELETE')).status, 200); assert.equal((await tap(FAV.two.id, 'POST')).status, 200); await heartsTurn(); await pause(500);
  assert.deepEqual(heartWrites(writes), ['-two', '+two'], 'only her own app’s'); assert.equal(listCalls().length, sent); assert.deepEqual(ledgerOf(), {});
  assert.deepEqual(trakt.reads.slice(reads).map(read => read.where).filter(where => where.startsWith('/sync/watchlist')), []);
  // MDBList sync off: ['server']. On again: ['mdblist'] again.
  await syncOff(); assert.deepEqual(setupOf(), [['server'], false]); await syncOn(); assert.deepEqual(setupOf(), [['mdblist'], true]);
  // Her key removed: the old switch goes with it, and her setup keeps saves on her server.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist/key')).status, 200);
  assert.deepEqual(sql('SELECT person FROM favs'), []); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(setupOf(), [['server'], false]); assert.equal(await heartsOf(adaSite), null);
  assert.equal(listCalls().length, sent, 'Trakt heard nothing through any of it');
  // As it was: her MDBList key kept, Trakt not connected.
  assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key', ...(keptInLists ? {} : {keep: true})})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('one rule for whose accounts and sync they are: once she has joined her manager connects, disconnects and sets nothing of hers, by any route, and still sees how each stands; for someone who has not joined the manager connects accounts and sets MDBList sync and the Trakt watchlist in their apps, and Trakt sync stays theirs alone', async () => {
  const people = async () => (await owner('GET', '/api/state')).body.hub.people, one = async id => (await people()).find(person => person.id === id);
  const refused = async (path, method = 'POST', body = {}, what = 'sync') => {const got = await owner(method, `/api/people/ada/${path}`, body); assert.equal(got.status, 403, `${method} ${path}`); assert.equal(got.body.message, `Ada manages their own ${what}.`, `${method} ${path}`);};
  const kept = () => sql("SELECT kind FROM secrets WHERE owner = 'ada' AND kind IN ('trakt', 'trakt-scrobble', 'mdblist') ORDER BY kind"), login = () => {const got = issue(); return {access: got.access_token, refresh: got.refresh_token, lasts: got.expires_in, created: got.created_at, username: 'adatrakt', redirect: `${BASE}/api/trakt/callback`};};
  assert.equal((await one('ada')).joined, true); assert.equal((await one('ben')).joined, false);
  // Ada has joined: her accounts are hers alone. Her manager can neither connect nor disconnect her Trakt (the older way, a
  // Token ID, is no route at all now), nor save or remove her MDBList key, whatever is or is not connected, and nothing kept for her changes.
  assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200);
  for (const round of ['with her Trakt connected', 'with none']) {
    if (round === 'with her Trakt connected') await connect(); else assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
    const before = kept(), calls = trakt.calls.length, revoked = trakt.revoked.length;
    await refused('scrobble/link', 'POST', login(), 'accounts'); await refused('scrobble', 'DELETE', {}, 'accounts');
    for (const method of ['POST', 'DELETE']) assert.equal((await owner(method, '/api/people/ada/trakt', method === 'POST' ? {tokenId: 'aiom-trakt-token-id-1'} : undefined)).status, 404);
    await refused('mdblist', 'POST', {key: 'ada-mdblist-key', keep: true}, 'accounts'); await refused('mdblist', 'POST', {key: 'ada-mdblist-key'}, 'accounts'); await refused('mdblist', 'POST', {reuse: true, moving: true}, 'accounts');
    await refused('mdblist/key', 'DELETE', {}, 'accounts');
    assert.deepEqual(kept(), before, round); assert.equal(trakt.calls.length, calls); assert.equal(trakt.revoked.length, revoked, 'nothing was revoked on Trakt');
  }
  // She still shows to her manager as she stands: whether each account is connected, and as whom.
  assert.equal((await one('ada')).history, null); assert.equal((await one('ada')).listsName, 'adalists'); assert.equal((await one('ada')).lists, false);
  // Nor any of her sync switches.
  await refused('compare/here-mdblist', 'POST', {switch: true});
  await refused('favorites', 'POST', {on: true}); assert.deepEqual(sql('SELECT person FROM favs'), []);
  // Trakt sync was never a manager's, joined or not.
  const trakt_ = await owner('POST', '/api/people/ada/matching', {on: true}); assert.equal(trakt_.status, 403); assert.equal(trakt_.body.message, 'Only they can do this, from their own page');
  // With her MDBList sync and her Trakt watchlist in her apps on (Trakt connected for it): the manager turns neither off, by the
  // switch's routes or by removing her key.
  await connect(); assert.deepEqual((await adaSite('POST', '/api/people/ada/mdblist', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.equal((await favorites(adaSite, true)).status, 200);
  await refused('mdblist', 'DELETE'); await refused('mdblist/key', 'DELETE', {}, 'accounts'); await refused('moving', 'POST', {to: 'here'}); await refused('moving', 'POST', {to: null}); await refused('compare/mdblist-here', 'POST', {switch: true});
  await refused('favorites', 'POST', {on: false});
  // Shown to the manager as they stand, and nothing changed.
  const ada = await one('ada'); assert.equal(ada.lists, true); assert.equal(ada.moving, null); assert.deepEqual(ada.hearts, {on: true}); assert.deepEqual(sql('SELECT person FROM favs'), [{person: 'ada'}]);
  assert.equal((await favorites(adaSite, false)).status, 200); assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  // Ben has not joined: the manager connects and disconnects his accounts with him (Trakt both ways, and his MDBList key below),
  // which only reads; his Trakt sync still waits for him.
  assert.equal((await owner('POST', '/api/people/ben/scrobble/link', login())).status, 200); assert.equal((await one('ben')).history.username, 'adatrakt'); assert.equal((await one('ben')).matching.on, false);
  assert.equal((await owner('DELETE', '/api/people/ben/scrobble')).status, 200); assert.equal((await one('ben')).history, null);
  assert.equal((await owner('POST', '/api/people/ben/trakt', {tokenId: 'aiom-trakt-token-id-1'})).status, 404); assert.equal((await owner('DELETE', '/api/people/ben/trakt')).status, 404);
  assert.deepEqual(sql("SELECT kind FROM secrets WHERE owner = 'ben' AND kind IN ('trakt', 'trakt-scrobble')"), []); assert.deepEqual(await syncAll(), {state: 'ok'});
  // The manager sets MDBList sync for him, and his saves follow it to his MDBList; with his Trakt connected, the Trakt watchlist in
  // his apps too, which leaves his setup as it is. Nobody else can.
  const ben = (path, method = 'POST', body = {}) => owner(method, `/api/people/ben/${path}`, body), bensSetup = () => {const config = playerOf('Ben')[1].config; return [config.jellyfinWatchlistServices, config.mdblistWatchTracking];};
  assert.deepEqual((await ben('mdblist', 'POST', {key: 'ada-mdblist-key'})).body, {username: 'adalists'}); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal((await one('ben')).lists, true); assert.equal((await one('ben')).hearts, null); assert.deepEqual(bensSetup(), [['mdblist'], true]);
  assert.equal((await ben('scrobble/link', 'POST', login())).status, 200); assert.deepEqual((await one('ben')).hearts, {on: false});
  assert.equal((await ben('favorites', 'POST', {on: true})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual((await one('ben')).hearts, {on: true}); assert.deepEqual(bensSetup(), [['mdblist'], true]);
  assert.equal((await adaSite('POST', '/api/people/ben/favorites', {on: false})).status, 403); assert.deepEqual(sql('SELECT person FROM favs'), [{person: 'ben'}]);
  // The offer under the switch is never a manager's to answer, and Trakt sync is never a manager's to turn.
  assert.equal((await ben('favorites/add')).status, 403); assert.equal((await ben('matching', 'POST', {on: true})).status, 403);
  assert.equal((await ben('favorites', 'POST', {on: false})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(bensSetup(), [['mdblist'], true]);
  assert.equal((await ben('scrobble', 'DELETE')).status, 200); assert.equal((await one('ben')).hearts, null);
  assert.equal((await ben('mdblist', 'DELETE')).status, 200); assert.equal((await one('ben')).lists, false);
  // As it was: Ben without a key, Ada's kept.
  assert.equal((await ben('mdblist/key', 'DELETE')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(bensSetup(), [['server'], false]);
  if (!keptInLists) assert.equal((await adaSite('DELETE', '/api/people/ada/mdblist')).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal((await one('ada')).lists, keptInLists); assert.deepEqual(sql('SELECT person FROM favs'), []);
});
test('the offer of earlier plays is what Trakt lacks: only what she finished, never what Trakt already has or was told of under the same account, and nothing while Trakt does not answer', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, now_ = Math.floor(Date.now() / 1000), was = {watched: trakt.watched, movies: trakt.watchedMovies};
  const watchedReads = () => trakt.reads.filter(read => read.where.startsWith('/sync/watched')).map(read => read.where), titles = async () => (await counted()).plays.map(item => item.title);
  // (Her Trakt is connected for this, and left as it was after.)
  const linked = sql("SELECT 1 AS n FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'").length > 0; if (!linked) await connect();
  await traktAlone(async () => {
    // (What the hub ticked on her server for the tests before is set aside too, so only these plays are hers.)
    sql("UPDATE sent SET person = 'ada#away' WHERE person = 'ada' AND place = 'here' AND play LIKE 'i:%'");
    try {
      // Four things here from before sync is turned on: a film she finished that Trakt has from elsewhere, an episode she finished
      // that Trakt has too, a film she only began, and a film she finished that Trakt has never heard of.
      const play = (item, title, detail, ids, position, days, scrobbled = 'NULL') => `('${hubId}', 'ada', '${item}', '${title}', '${detail}', '${JSON.stringify(ids)}', ${position}, 3720, ${now_ - days * DAY}, ${scrobbled})`;
      sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated, scrobbled) VALUES ${[play('had-film', 'Had Film', 'Movie', {movie: {ids: {tmdb: 8801, imdb: 'tt8800001'}}}, 3720, 10),
        play('had-ep', 'Had Show', 'Season 2 · Episode 3', {show: {ids: {tmdb: 8802}}, episode: {season: 2, number: 3}}, 3720, 9), play('begun', 'Only Begun', 'Movie', {movie: {ids: {tmdb: 8803}}}, 124, 8),
        play('lacking', 'Lacking Film', 'Movie', {movie: {ids: {tmdb: 8804}}}, 3720, 7)].join(', ')}`);
      trakt.watchedMovies = [{plays: 1, last_watched_at: ago(9.5), movie: {title: 'Had Film', ids: {imdb: 'tt8800001', tmdb: 8801}}}];
      trakt.watched = [{plays: 2, last_watched_at: ago(3), show: {title: 'Had Show', ids: {trakt: 8802, tmdb: 8802}}, seasons: [{number: 2, episodes: [{number: 3, plays: 1, last_watched_at: ago(8.9)}, {number: 4, plays: 1, last_watched_at: ago(3)}]}]}];
      assert.equal((await adaSite('POST', '/api/people/ada/matching', {on: false})).status, 200); await pause(1100); await syncOn(); trakt.reads = []; trakt.calls = [];
      // Only the one Trakt lacks, said in the singular by her page. Trakt was read once as her history was brought in, whole.
      const first = await counted(); assert.deepEqual(first.plays.map(item => item.title), ['Lacking Film']); assert.equal(first.earlier, 1);
      assert.deepEqual(watchedReads(), ['/sync/watched/movies', '/sync/watched/shows']);
      // Kept: her page opening again does not ask Trakt again.
      assert.deepEqual((await offerOf()).plays.map(item => item.title), ['Lacking Film']); assert.equal(watchedReads().length, 2);
      // Trakt not answering: no offer, rather than one that was not checked; it is counted once Trakt is back.
      sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'earlier'; UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); trakt.refuseReads = true;
      assert.deepEqual(await counted(), {earlier: 0, plays: []}); assert.deepEqual(sql("SELECT kind FROM rows_cache WHERE person = 'ada' AND kind = 'earlier'"), []);
      trakt.refuseReads = false; waited(); sql("UPDATE level SET next = 0 WHERE person = 'ada'"); assert.equal((await counted()).earlier, 1);
      // An episode Trakt was told of as it played, under this connection. She disconnects and connects the same Trakt account again
      // and turns sync on: it still counts as told, and is not offered. Under another account it would be: Trakt there never heard.
      sql(`INSERT INTO plays (hub, person, item, title, detail, ids, position, duration, updated, scrobbled) VALUES ('${hubId}', 'ada', 'told-ep', 'Told Show', 'Season 1 · Episode 1', '${JSON.stringify({show: {ids: {tmdb: 8805}}, episode: {season: 1, number: 1}})}', 3720, 3720, unixepoch(), 'watched')`);
      const again = async (...who) => {assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); await pause(1100); await connect(...who); await pause(1100); await syncOn(); return titles();};
      assert.deepEqual(await again(), ['Lacking Film']); assert.deepEqual(await again('AdaTrakt'), ['Lacking Film'], 'the same account, however it is written');
      // Trakt's own name for the account (its slug) is kept from the first sign-in that gives one, and from then it is what counts:
      // the same slug under a changed username is still her account.
      assert.deepEqual(await again('adatrakt', 'ada-trakt'), ['Lacking Film']); assert.deepEqual(await again('ada-renamed', 'ada-trakt'), ['Lacking Film'], 'the same slug');
      // A login renewed (it had an hour left), then one Trakt no longer renews and she signs in again, under a changed username: the
      // same account by its slug throughout, so the moment it was first connected stays.
      const lapse = async () => {trakt.expiresIn = 3600; await connect('ada-renamed', 'ada-trakt'); trakt.expiresIn = 7 * 86400;};
      await lapse(); await counted(); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').history.again, false);
      await connect('ada-again', 'ada-trakt'); await pause(1100); await syncOn(); assert.deepEqual(await titles(), ['Lacking Film'], 'renewed, its slug stays');
      await lapse(); await syncOn(); trakt.refresh = 'taken back'; sql("UPDATE level SET work = '{}', next = 0 WHERE person = 'ada'"); await counted();
      assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').history.again, true);
      await connect('ada-once-more', 'ada-trakt'); await pause(1100); await syncOn(); assert.deepEqual(await titles(), ['Lacking Film'], 'lapsed, its slug and since when stay');
      assert.deepEqual(await again('adatrakt', 'ada-trakt'), ['Lacking Film']);
      assert.deepEqual(await again('adatrakt', 'another-slug'), ['Told Show', 'Lacking Film'], 'the same username under another slug is another account');
      await again('adatrakt'); sql("UPDATE plays SET updated = unixepoch() WHERE person = 'ada' AND item = 'told-ep'"); assert.deepEqual(await again(), ['Lacking Film']);
      assert.deepEqual(await again('someone-else'), ['Told Show', 'Lacking Film']);
      assert.deepEqual(await again(), ['Told Show', 'Lacking Film'], 'and her own account after another starts afresh');
      await pause(300); assert.ok(!trakt.calls.some(call => call.path === '/sync/history'), 'none of it was sent');
    } finally {sql("DELETE FROM level WHERE person = 'ada'; UPDATE OR REPLACE sent SET person = 'ada' WHERE person = 'ada#away'");}
  });
  trakt.watched = was.watched; trakt.watchedMovies = was.movies; sql("DELETE FROM rows_cache WHERE person = 'ada' AND kind = 'earlier'");
  if (!linked) {assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});}
});
test('Home changes reach the apps without a page open: a hub flagged for it is seen to by the next run even with someone never picked for, and connecting Trakt sends her setup at once', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, flagged = () => sql('SELECT hub, tries FROM foryou_sync'), jobs = async () => (await owner('GET', '/api/state')).body.hub.jobs;
  // A change saved with nobody on the site to send it (her Recently Watched switched, as the site saves it, with no sync after),
  // the hub flagged for it, and Ben never picked for, so the hub has someone due. Flagged for as long as a run takes to come
  // round twice (a little over one is waited, for a day's picks to go in one go), it is seen to by the next run, first, whoever is
  // still to be picked for; Background work says since when meanwhile.
  const linked = sql("SELECT 1 AS n FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'").length > 0; if (!linked) {await connect(); assert.deepEqual(await syncAll(), {state: 'ok'});}
  const mine = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), watchedOn = () => rowsOf(playerOf('Ada')[1].config).find(([id]) => id === 'custom.aiohub_rows.all.history')?.[3];
  await setPerson('ada', () => ({rows: null, picks: {}})); assert.deepEqual(await syncAll(), {state: 'ok'}); const was = watchedOn();
  await setPerson('ada', () => ({rows: null, picks: {'recently-watched': !was}})); assert.equal(watchedOn(), was, 'saving alone sends nothing');
  sql(`DELETE FROM foryou WHERE person = 'ben'; DELETE FROM foryou_sync; INSERT INTO foryou_sync (hub, at, tries) VALUES ('${hubId}', unixepoch() - 600, 0)`);
  const waiting = await jobs(); assert.equal(waiting.syncing, 1); assert.ok(waiting.syncingSince > 0 && waiting.syncingSince <= Math.floor(Date.now() / 1000) - 599, JSON.stringify(waiting.syncingSince));
  await cron(); for (let n = 0; n < 2 && watchedOn() === was; n++) await cron(); assert.equal(watchedOn(), !was, 'her setup was saved again by the next run (or the one after, where there is more to save than one run may)');
  for (let n = 0; n < 8 && flagged().length; n++) await cron(); assert.deepEqual(flagged(), []); assert.equal((await jobs()).syncing, 0);
  // Her Trakt disconnected with no page open and no cron run: her setup loses Up Next by itself (off on her Home, it is in her
  // setup only while Trakt fills it). Connected again the same way, it is back, and nothing is left for the cron.
  const listed = () => rowsOf(playerOf('Ada')[1].config).some(([id]) => id === 'custom.aiohub_rows.series.up_next'), settled = async want => {for (let n = 0; n < 80 && listed() !== want; n++) await pause(100); return listed();};
  await setPerson('ada', () => ({rows: null, picks: {}})); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(listed(), true);
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.equal(await settled(false), false, 'Up Next left her setup without a page or a cron run');
  await connect(); assert.equal(await settled(true), true, 'and came back the same way'); for (let n = 0; n < 60 && flagged().length; n++) await pause(100); assert.deepEqual(flagged(), [], 'nothing left for the cron');
  if (linked) await syncOn(); else assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  await setPerson('ada', () => ({rows: mine.rows, picks: mine.picks})); assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('a hub whose setups cannot be saved rests, longer each time it fails, whatever flags it meanwhile; a save that works ends the rest', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, tries = () => sql('SELECT tries FROM foryou_sync')[0]?.tries, rest = () => sql("SELECT at, json_extract(items, '$.n') AS n FROM rows_cache WHERE person = '#sync' AND kind = 'resend_rest'")[0];
  const flag = () => sql(`INSERT INTO foryou_sync (hub, at, tries) VALUES ('${hubId}', unixepoch() - 600, 0) ON CONFLICT (hub) DO UPDATE SET at = excluded.at, tries = 0`), run = async () => {await cron(); await idle();}, clock = () => Math.floor(Date.now() / 1000);
  // Something for the save to send: her Recently Watched switched, as the site saves it, with no sync after.
  const mine = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), was = rowsOf(playerOf('Ada')[1].config).find(([id]) => id === 'custom.aiohub_rows.all.history')?.[3];
  await setPerson('ada', () => ({rows: null, picks: {'recently-watched': !was}})); await idle(); sql('DELETE FROM foryou_sync'); flag(); fake.setupsDown = true;
  try {
    // AIOMetadata down: the first try fails, and the hub rests ten minutes; the runs meanwhile leave it (until 4 Dec 2026 each took it).
    await run(); const first = rest(); assert.equal(tries(), 1); assert.equal(first?.n, 1); assert.ok(first.at - clock() > 500, JSON.stringify(first));
    for (let n = 0; n < 3; n++) await run(); assert.deepEqual(rest(), first, 'no run tried it while it rests'); assert.ok(tries() !== undefined);
    // Flagged again (a pick changed): `tries` starts over, the rest does not.
    flag(); await run(); assert.deepEqual(rest(), first, 'a new flag does not end the rest');
    // Its rest over, it is tried again, fails again, and rests longer.
    sql("UPDATE rows_cache SET at = 0 WHERE kind = 'resend_rest'"); await run(); assert.equal(rest()?.n, 2); assert.ok(rest().at - clock() > 1700, JSON.stringify(rest()));
  } finally {fake.setupsDown = false;}
  // Back, and saved from the site: the rest is over at once.
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(tries(), undefined); assert.equal(rest(), undefined, 'a save from the site ends the rest');
  await setPerson('ada', () => ({rows: mine.rows, picks: mine.picks})); assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
test('setups catch up by themselves after an update: a hub last synced under an earlier version is resent by the cron once, with no setting changed, never in two runs running, and not again', async () => {
  // (Asked once more when the connection it went out on was closed while a `sql` ran, as for `cron`, above.)
  const jobs = async () => {for (let n = 0; ; n++) try {return (await owner('GET', '/api/state')).body.hub.jobs;} catch (error) {if (n) throw error;}};
  const noted = () => sql("SELECT at, items FROM rows_cache WHERE person = '#sync' AND kind = 'setups'")[0];
  const stale = {id: 'custom', definitions: {custom: {name: 'from before', description: 'the update'}}}, caughtUp = () => sql("SELECT count FROM runs WHERE job = 'setups'")[0]?.count ?? 0;
  const state = () => JSON.stringify({flagged: sql('SELECT hub, tries FROM foryou_sync'), runs: sql("SELECT at, count FROM runs WHERE job = 'setups'"), noted: noted()});
  // One run with nothing else for it to resend: a hub flagged for a real Home change (by this run's own later steps, for one) is
  // resent for that, ahead of any catch-up, and would hide what is looked at here. `paced`: a catch-up was made a moment ago;
  // otherwise the last one is forgotten (one is made every other run at most, and the tests' runs come seconds apart).
  const run = async (paced = false) => {
    sql(`DELETE FROM foryou_sync; ${paced ? "INSERT INTO runs (job, at, count) VALUES ('setups', unixepoch(), 0) ON CONFLICT (job) DO UPDATE SET at = excluded.at" : "UPDATE runs SET at = 0 WHERE job = 'setups'"}`); await cron();
  };
  // (What the test before left for the hub to send by itself, a few seconds after an account change, is let finish first.)
  await idle();
  // In step: a sync that finished noted the version it ran under. Nothing waits, and a run leaves the setups alone.
  assert.deepEqual(await syncAll(), {state: 'ok'}); const version = noted().at; assert.ok(Number.isInteger(version) && version >= 1, state()); assert.equal((await jobs()).updating, false);
  const label = JSON.stringify(players().formatter), stored = () => JSON.stringify(sql('SELECT h.data, (SELECT group_concat(p.data) FROM people p) AS people, (SELECT group_concat(g.data) FROM groups g) AS groups FROM hubs h'));
  const settings = stored(), before = caughtUp(); players().formatter = structuredClone(stale); await run(); assert.deepEqual(players().formatter, stale, `a hub in step is not resent: ${state()}`); assert.equal(caughtUp(), before, state());
  // The same hub as an update finds it: last synced under the version before, its setup holding what that version sent.
  sql(`UPDATE rows_cache SET at = ${version - 1} WHERE person = '#sync' AND kind = 'setups'`); assert.equal((await jobs()).updating, true, 'Background work counts it as waiting');
  // A catch-up was made a moment ago (say): this run leaves it, so the work after it in a run is never held up twice running.
  await run(true); assert.deepEqual(players().formatter, stale, `not in two runs running: ${state()}`); assert.equal(noted().at, version - 1, state()); assert.equal(caughtUp(), before, state());
  // The next one resends it (over a couple of runs where there is more to save than one may): the setup is as this version
  // writes it, the version is noted, nothing waits, and nobody's stored settings changed. It was the catch-up that did it.
  for (let n = 0; n < 6 && noted().at !== version; n++) await run();
  assert.equal(JSON.stringify(players().formatter), label, `the setup was saved again by the cron: ${state()}`); assert.equal(noted().at, version, state()); assert.ok(caughtUp() > before, state());
  assert.equal((await jobs()).updating, false); assert.equal(stored(), settings);
  // Once: a later run leaves it alone.
  const made = caughtUp(); players().formatter = structuredClone(stale); await run(); assert.deepEqual(players().formatter, stale, `not resent again: ${state()}`); assert.equal(caughtUp(), made, state());
  await jobs(); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(JSON.stringify(players().formatter), label);
});
// The address a hub calls when Home changes (worker/notice.ts). Hosts under .example exist nowhere, and the test run sends every
// call to the stand-in above instead, so nothing real is ever called.
const TOKEN = 'tok-7Yq2-keep-me-out-of-sight', ADDRESS = `https://hooks.one.example/in/${TOKEN}?k=${TOKEN}`;
const noticeOf = async () => (await owner('GET', '/api/state')).body.hub.jobs.notice, noticeRow = () => sql('SELECT host, called, result, wanted, retry FROM notices')[0];
// The time between calls is five minutes: a test lets it pass by moving the last call back.
const windowOver = () => sql('UPDATE notices SET called = called - 300');
const called = async (count, why) => {for (let n = 0; n < 60 && notice.calls.length < count; n++) await pause(100); await pause(300); assert.equal(notice.calls.length, count, why);};
test('the address to call when Home changes: the manager sets, replaces and removes it; it is kept in the vault and sent back to the manager’s own session only; an address that is not public https is refused; nobody else can read or set it', async () => {
  const said = [], put = async (who, address) => {const got = await who('PUT', '/api/notice', {address}); said.push(JSON.stringify(got.body)); return got;};
  assert.equal(await noticeOf(), null); assert.deepEqual(sql('SELECT hub FROM notices'), []);
  // Refused, each for its own reason, and nothing is kept: not https, a username or password in it, this site's own host, a
  // number however it is written, a name inside a private network, no address at all, too long.
  const refused = {
    [`http://hooks.one.example/in/${TOKEN}`]: /must start with https/, [`ftp://hooks.one.example/in/${TOKEN}`]: /must start with https/,
    [`https://someone:${TOKEN}@hooks.one.example/in`]: /username or password/, [`https://${TOKEN}@hooks.one.example/in`]: /username or password/,
    [`https://127.0.0.1/in/${TOKEN}`]: /this site’s own address/, [`https://127.0.0.1:${PORT}/in/${TOKEN}`]: /this site’s own address/,
    [`https://localhost/in/${TOKEN}`]: /public website name/, [`https://10.0.0.5/in/${TOKEN}`]: /public website name/, [`https://192.168.1.4/in/${TOKEN}`]: /public website name/, [`https://172.16.0.9/in/${TOKEN}`]: /public website name/,
    [`https://169.254.169.254/in/${TOKEN}`]: /public website name/, [`https://127.0.0.2/in/${TOKEN}`]: /public website name/, [`https://[::1]/in/${TOKEN}`]: /public website name/, [`https://[fd00::1]/in/${TOKEN}`]: /public website name/, [`https://[fe80::1]/in/${TOKEN}`]: /public website name/,
    [`https://2130706434/in/${TOKEN}`]: /public website name/, [`https://0x7f.2/in/${TOKEN}`]: /public website name/, [`https://8.8.8.8/in/${TOKEN}`]: /public website name/,
    [`https://printer.local/in/${TOKEN}`]: /public website name/, [`https://nas.lan/in/${TOKEN}`]: /public website name/, [`https://box.internal/in/${TOKEN}`]: /public website name/, [`https://thing.localhost/in/${TOKEN}`]: /public website name/, [`https://intranet/in/${TOKEN}`]: /public website name/, [`https://hooks.one.example./in/${TOKEN}`]: /public website name/,
    [`hooks.one.example/in/${TOKEN}`]: /not a web address/, [`${TOKEN}`]: /not a web address/, ['   ']: /Paste the address/, [`https://hooks.one.example/in/${TOKEN}${'a'.repeat(300)}`]: /too long/,
  };
  for (const [address, why] of Object.entries(refused)) {const got = await put(owner, address); assert.equal(got.status, 400, address.replaceAll(TOKEN, '…')); assert.match(got.body.message, why, address.replaceAll(TOKEN, '…'));}
  assert.equal((await owner('PUT', '/api/notice', {address: 7})).status, 400); assert.equal((await owner('PUT', '/api/notice', {})).status, 400);
  assert.deepEqual(sql('SELECT hub FROM notices'), []); assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:notice'"), []);
  // Someone who is not the manager can neither set nor remove it, signed in or not.
  assert.equal((await put(adaSite, ADDRESS)).status, 403); assert.equal((await adaSite('DELETE', '/api/notice')).status, 403); assert.equal((await put(client(), ADDRESS)).status, 401);
  assert.deepEqual(sql('SELECT hub FROM notices'), []);
  // Set: the answer is empty, the vault holds it sealed, and the manager's own page gets the address back, with its host name.
  const set = await put(owner, `  ${ADDRESS} `); assert.equal(set.status, 200); assert.deepEqual(set.body, {});
  assert.deepEqual(await noticeOf(), {address: ADDRESS, host: 'hooks.one.example', at: 0, result: null, waiting: false, again: false});
  const kept = sql("SELECT hub, owner, value FROM secrets WHERE kind = 'key:notice'"); assert.equal(kept.length, 1); assert.equal(kept[0].owner, '#hub'); assert.equal(kept[0].hub, sql('SELECT id FROM hubs')[0].id); assert.match(kept[0].value, /^v1\./);
  assert.ok(!JSON.stringify(sql('SELECT * FROM notices')).includes(TOKEN) && !kept[0].value.includes(TOKEN), 'in the database only sealed');
  // Only there: once in the manager's page, in no other answer, to nobody else, signed in or not.
  const theirs = JSON.stringify((await owner('GET', '/api/state')).body); assert.equal(theirs.split(ADDRESS).length, 2, 'once, in the manager’s own page'); assert.ok(!theirs.replace(ADDRESS, '').includes(TOKEN));
  const pages = async () => [await adaSite('GET', '/api/state'), await owner('POST', '/api/sync', {}), await adaSite('POST', '/api/sync', {}), await client()('GET', '/api/state'), await owner('GET', '/api/activity')].map(got => JSON.stringify(got.body));
  for (const text of [...await pages(), ...said]) {assert.ok(!text.includes(TOKEN), 'the address is in no other answer'); assert.ok(!text.includes('/in/'));}
  // Her own page says nothing of it at all, not even that one is set.
  const hers = JSON.stringify((await adaSite('GET', '/api/state')).body); assert.ok(!hers.includes('hooks.one.example') && !hers.includes('notice'));
  // Replaced: the new host shows, and one address is kept. Removed: nothing is left of it.
  assert.equal((await put(owner, `https://other.two.example:8443/x/${TOKEN}`)).status, 200); assert.equal((await noticeOf()).host, 'other.two.example'); assert.equal((await noticeOf()).address, `https://other.two.example:8443/x/${TOKEN}`); assert.equal(sql("SELECT value FROM secrets WHERE kind = 'key:notice'").length, 1);
  assert.notEqual(sql("SELECT value FROM secrets WHERE kind = 'key:notice'")[0].value, kept[0].value);
  const gone = await owner('DELETE', '/api/notice'); assert.equal(gone.status, 200); assert.deepEqual(gone.body, {}); assert.equal(await noticeOf(), null);
  assert.deepEqual(sql('SELECT hub FROM notices'), []); assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:notice'"), []);
});
test('the page people can open: the manager sets, replaces and removes it under the same rules as the address; everyone signed in to the hub gets it and nobody else; a person never gets the address; neither removes the other', async () => {
  const PAGE = 'https://pages.three.example/set-up?from=hub', pageOf = async who => (await who('GET', '/api/state')).body.hub?.setupPage, put = (who, address) => who('PUT', '/api/notice/page', {address});
  assert.equal(await pageOf(owner), ''); assert.equal(await pageOf(adaSite), '');
  for (const [address, why] of [['http://pages.three.example/set-up', /must start with https/], ['https://someone:word@pages.three.example/', /username or password/], ['https://127.0.0.1/set-up', /this site’s own address/], ['https://10.0.0.5/set-up', /public website name/], ['https://box.internal/set-up', /public website name/], ['pages.three.example', /not a web address/], ['   ', /Paste the address/], [`https://pages.three.example/${'a'.repeat(300)}`, /too long/]]) {
    const got = await put(owner, address); assert.equal(got.status, 400, address); assert.match(got.body.message, why, address);
  }
  assert.equal((await owner('PUT', '/api/notice/page', {address: 7})).status, 400); assert.equal((await owner('PUT', '/api/notice/page', {})).status, 400);
  assert.equal((await put(adaSite, PAGE)).status, 403); assert.equal((await adaSite('DELETE', '/api/notice/page')).status, 403); assert.equal((await put(client(), PAGE)).status, 401);
  assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:notice-page'"), []);
  // Set, with the address set too: sealed in the vault, the hub's own. The manager gets both; she gets the page and not the address.
  assert.equal((await owner('PUT', '/api/notice', {address: ADDRESS})).status, 200);
  const set = await put(owner, `  ${PAGE} `); assert.equal(set.status, 200); assert.deepEqual(set.body, {});
  const kept = sql("SELECT hub, owner, value FROM secrets WHERE kind = 'key:notice-page'"); assert.equal(kept.length, 1); assert.equal(kept[0].owner, '#hub'); assert.equal(kept[0].hub, sql('SELECT id FROM hubs')[0].id); assert.match(kept[0].value, /^v1\./); assert.ok(!kept[0].value.includes('pages.three'));
  assert.equal(await pageOf(owner), PAGE); assert.equal((await noticeOf()).address, ADDRESS);
  const hers = JSON.stringify((await adaSite('GET', '/api/state')).body); assert.equal(await pageOf(adaSite), PAGE); assert.ok(!hers.includes(TOKEN) && !hers.includes('hooks.one.example') && !hers.includes('"notice"'), 'the page only, never the address');
  // Nobody not signed in to this hub.
  const out = await client()('GET', '/api/state'); assert.ok(!JSON.stringify(out.body).includes('pages.three'));
  for (const path of ['/api/open', `/api/open/${sql('SELECT code FROM hubs')[0].code}`]) assert.ok(!JSON.stringify((await client()('GET', path)).body).includes('pages.three'), path);
  // Replaced: one kept. The address removed: the page stays. The page removed: the address stays.
  assert.equal((await put(owner, PAGE + '2')).status, 200); assert.equal(await pageOf(adaSite), PAGE + '2'); assert.equal(sql("SELECT kind FROM secrets WHERE kind = 'key:notice-page'").length, 1);
  assert.equal((await owner('DELETE', '/api/notice')).status, 200); assert.equal(await noticeOf(), null); assert.equal(await pageOf(owner), PAGE + '2');
  assert.equal((await owner('PUT', '/api/notice', {address: ADDRESS})).status, 200);
  const gone = await owner('DELETE', '/api/notice/page'); assert.equal(gone.status, 200); assert.deepEqual(gone.body, {}); assert.equal(await pageOf(owner), ''); assert.equal(await pageOf(adaSite), ''); assert.equal((await noticeOf()).address, ADDRESS);
  assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:notice-page'"), []);
  assert.equal((await owner('DELETE', '/api/notice')).status, 200); assert.deepEqual(sql('SELECT hub FROM notices'), []);
});
test('it is called once after a resend that changed a setup, from a page, from the hub by itself after an account change, and from the cron; never after one that changed nothing; a burst inside five minutes is one call when they are up; a failed call is tried once more', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, flagFor = () => sql(`DELETE FROM foryou_sync; INSERT INTO foryou_sync (hub, at, tries) VALUES ('${hubId}', unixepoch() - 600, 0)`);
  const linked = sql("SELECT 1 AS n FROM secrets WHERE owner = 'ada' AND kind = 'trakt-scrobble'").length > 0; if (!linked) {await connect(); assert.deepEqual(await syncAll(), {state: 'ok'});}
  const mine = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), watchedOn = () => rowsOf(playerOf('Ada')[1].config).find(([id]) => id === 'custom.aiohub_rows.all.history')?.[3];
  await setPerson('ada', () => ({rows: null, picks: {}})); assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
  // One Home change, saved as the site saves it (nothing is sent until someone resends): her Recently Watched switched over.
  const change = async () => {const was = watchedOn(); await setPerson('ada', () => ({rows: null, picks: {'recently-watched': !was}})); return was;};
  // (The cron first does whatever it still has to: picks for anyone not picked for yet, and the resend after them. From here a
  // cron run changes no Home by itself.)
  const picked = () => JSON.stringify(sql('SELECT person, at FROM foryou ORDER BY person')) + sql('SELECT hub FROM foryou_sync').length;
  for (let n = 0, quiet = 0, was = picked(); n < 16 && quiet < 2; n++) {await cron(); const now = picked(); quiet = now === was ? quiet + 1 : 0; was = now;}
  notice.calls.length = 0; notice.status = 204;
  assert.equal((await owner('PUT', '/api/notice', {address: ADDRESS})).status, 200);
  // Nothing changed: a page's resend, the cron's and a plain cron run call nothing, and nothing is left waiting.
  assert.deepEqual(await syncAll(), {state: 'ok'}); flagFor(); await cron(); for (let n = 0; n < 8 && sql('SELECT hub FROM foryou_sync').length; n++) await cron(); assert.deepEqual(sql('SELECT hub FROM foryou_sync'), []);
  await called(0, 'a resend that wrote nothing calls nothing'); assert.deepEqual(await noticeOf(), {address: ADDRESS, host: 'hooks.one.example', at: 0, result: null, waiting: false, again: false});
  // From a page: one call, after the page had its answer (which says nothing of it). An empty POST to the address as it was typed,
  // its query left off by the stand-in's path only; nothing of the hub or anyone in it, no cookie, no sign-in, a plain user agent.
  let was = await change(); const before = Math.floor(Date.now() / 1000); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(watchedOn(), !was);
  await called(1, 'one call after a page’s resend that changed her setup');
  const [first] = notice.calls; assert.equal(first.method, 'POST'); assert.equal(first.path, `/notice/in/${TOKEN}`); assert.equal(first.body, ''); assert.equal(first.headers['content-length'] ?? '0', '0');
  assert.deepEqual(Object.keys(first.headers).filter(name => /cookie|authorization|origin|referer|content-type|^x-/.test(name)), []); assert.equal(first.headers['user-agent'], 'Mozilla/5.0 (compatible)');
  // (Cloudflare itself adds `cf-worker`, the domain the site runs on, to every request a Worker makes; the local run does too.
  // The hub cannot leave it off, and PRIVACY.md says so. Nothing else goes that the hub did not choose.)
  assert.deepEqual(Object.keys(first.headers).filter(name => !['host', 'content-length', 'user-agent', 'cf-worker', 'accept-encoding', 'connection'].includes(name)), []);
  const {'cf-worker': _, ...chosen} = first.headers, sent = JSON.stringify(chosen).toLowerCase(); for (const word of [hub.code, hubId, 'ada', 'aiohub', String(PORT)]) assert.ok(!sent.includes(String(word).toLowerCase()), `nothing of the hub goes with it (${word}): ${sent}`);
  let shown = await noticeOf(); assert.equal(shown.result, 'ok'); assert.ok(shown.at >= before); assert.equal(shown.waiting, false);
  // A burst inside the five minutes: three more changes, each resent, call nothing; the mark waits, and so does the cron while
  // the time is not up. Once it is, the cron makes the one call, and no more after it.
  for (let n = 0; n < 3; n++) {await change(); assert.deepEqual(await syncAll(), {state: 'ok'});}
  await cron(); await called(1, 'nothing more inside five minutes'); shown = await noticeOf(); assert.equal(shown.waiting, true); assert.equal(shown.again, false);
  windowOver(); await cron(); await called(2, 'the burst is one call, made by the cron once the five minutes are up');
  await cron(); windowOver(); await cron(); await called(2, 'and only one'); assert.equal((await noticeOf()).waiting, false);
  // From the cron's own resend (a change with no page left open to send it): one call, in the same run.
  windowOver(); was = await change(); flagFor(); await cron(); for (let n = 0; n < 2 && watchedOn() === was; n++) await cron(); assert.equal(watchedOn(), !was);
  await called(3, 'one call after the cron’s resend'); for (let n = 0; n < 8 && sql('SELECT hub FROM foryou_sync').length; n++) await cron(); windowOver(); await cron(); await called(3, 'and no second one for it');
  // From the hub by itself a few seconds after an account change (her Trakt disconnected, no page and no cron run): one call.
  const listed = () => rowsOf(playerOf('Ada')[1].config).some(([id]) => id === 'custom.aiohub_rows.series.up_next'), settled = async want => {for (let n = 0; n < 80 && listed() !== want; n++) await pause(100); return listed();};
  await setPerson('ada', () => ({rows: null, picks: {}})); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(listed(), true);
  await pause(600); windowOver(); const sofar = notice.calls.length;
  assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200); assert.equal(await settled(false), false); await called(sofar + 1, 'one call after the hub’s own resend');
  // Connected again inside the five minutes: her setup changes back at once, the call waits for the cron.
  await connect(); assert.equal(await settled(true), true); for (let n = 0; n < 60 && sql('SELECT hub FROM foryou_sync').length; n++) await pause(100);
  await called(sofar + 1, 'inside five minutes: marked, not called'); assert.equal((await noticeOf()).waiting, true);
  windowOver(); await cron(); await called(sofar + 2, 'made by the cron');
  // A call that fails is recorded by its kind only and tried once more at the next turn, then left alone until the next change.
  notice.status = 404; windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await called(sofar + 3, 'the call that is refused');
  shown = await noticeOf(); assert.equal(shown.result, '4xx'); assert.equal(shown.waiting, true); assert.equal(shown.again, true);
  await cron(); await called(sofar + 3, 'the second try waits its five minutes'); windowOver(); await cron(); await called(sofar + 4, 'one second try');
  shown = await noticeOf(); assert.equal(shown.result, '4xx'); assert.equal(shown.waiting, false); windowOver(); await cron(); windowOver(); await cron(); await called(sofar + 4, 'and no third');
  // Sent elsewhere (302): not followed, one request. Hung up on: no answer. Answered again: sent.
  notice.status = 302; windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await called(sofar + 5, 'a redirect is not followed'); assert.equal((await noticeOf()).result, '3xx'); assert.ok(!notice.calls.some(call => call.path.includes('followed')));
  notice.status = 0; windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await called(sofar + 6, 'hung up on'); assert.equal((await noticeOf()).result, 'none');
  notice.status = 500; windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await called(sofar + 7, 'an error there'); assert.equal((await noticeOf()).result, '5xx');
  notice.status = 204; windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await called(sofar + 8, 'answered again'); shown = await noticeOf(); assert.equal(shown.result, 'ok'); assert.equal(shown.waiting, false); assert.equal(shown.again, false);
  // Every call was the same empty POST to the same path, one at a time.
  assert.deepEqual([...new Set(notice.calls.map(call => `${call.method} ${call.path} ${call.body.length}`))], [`POST /notice/in/${TOKEN} 0`]);
  // The address is in nothing the site answers but the manager's own page, and in no line the Worker logged (the test run's log,
  // where there is one).
  assert.equal((await noticeOf()).address, ADDRESS);
  for (const got of [await adaSite('GET', '/api/state'), await owner('POST', '/api/sync', {})]) assert.ok(!JSON.stringify(got.body).includes(TOKEN));
  const at = process.env.AIOHUB_LOG ?? '', log = existsSync(at) ? readFileSync(at, 'utf8') : ''; assert.ok(!log.includes(TOKEN), 'not in the log'); assert.ok(!log.includes('hooks.one.example'), 'nor its host');
  // Removed: a change resent calls nothing. Her Home and her sync go back as they were.
  assert.equal((await owner('DELETE', '/api/notice')).status, 200); windowOver(); await change(); assert.deepEqual(await syncAll(), {state: 'ok'}); await cron(); await called(sofar + 8, 'removed, nothing is called');
  if (linked) await syncOn(); else assert.equal((await adaSite('DELETE', '/api/people/ada/scrobble')).status, 200);
  await setPerson('ada', () => ({rows: mine.rows, picks: mine.picks})); assert.deepEqual(await syncAll(), {state: 'ok'}); for (let n = 0; n < 60 && sql('SELECT hub FROM foryou_sync').length; n++) await pause(100); sql('DELETE FROM foryou_sync');
});
test('Right now: what is going on in film, from public data, once a day; on a Home only while something is; someone in the news only once asked for, someone remembered unless switched off', async () => {
  // What is coming out and who is remembered or talked about, alone: the season, New to stream and the Top 10, Right now's other
  // kinds, are left out here (the hub's Home would show them otherwise, by the day the test runs).
  const pristine = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...pristine, defaults: {...pristine.defaults, forYouOff: ['seasonal', 'new', 'top10', 'remember']}})).status, 200);
  const keep = fake.tmdb.length; fake.wiki = []; fake.died = {Q11: inDays(-2), Q16: inDays(-4)}; fake.talk = {Q11: [9000, 2000000, 500000], Q12: [9000, 900000, 300000], Q16: [900000]};
  const kept = () => {const row = sql("SELECT items FROM rows_cache WHERE kind = 'moments'")[0]; return row ? JSON.parse(row.items) : {};};
  // Nothing by itself here (MOMENTS is off in the local run): a hub's first look is asked for.
  assert.deepEqual(kept(), {}); sql(`INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', 'moments', 0, '{"next":0}' FROM hubs`);
  for (let n = 0; n < 20 && !kept().films; n++) await cron();
  assert.deepEqual(kept().films.map(({kind, name, serve, why}) => [kind, name, serve, why.more]), [['ahead', 'Before Sand: Part Three', 'foryou_before_upnext_5100_5001', 2]]);
  for (let n = 0; n < 20 && !kept().people; n++) await cron();
  // The one who died (both dates agree) and the one read about far more than usual. Not the steady one, nor one nobody reads about, nor
  // one whose two dates differ, nor a director.
  assert.deepEqual(kept().people.map(({kind, name}) => [kind, name]), [['remember', 'Remembering Remembered Actor'], ['talked', 'Talked Actor, in the news']]);
  assert.ok(kept().next > Date.now() / 1000 && kept().next < Date.now() / 1000 + 100000 && kept().half === 'films'); assert.ok(!fake.tmdb.slice(keep).includes('person/15'));
  const asked = fake.wiki.length; await cron(); await cron(); assert.equal(fake.wiki.length, asked, 'once a day');
  // She has watched both the earlier films. They are in the row all the same.
  for (const n of [5003, 5004]) sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', `tt880${n}`)}', 'Sand ${n}', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 400 * 86400, '', '{"movie":{"ids":{"tmdb":${n},"imdb":"tt880${n}"}}}' FROM hubs`);
  // The hub's Home shows it before anyone is picked for, and so does a group's, with its posters: from what is kept, nothing asked.
  const home = async group => {const {now, barred} = (await owner('GET', `/api/previews${group ? `?group=${group}` : ''}`)).body; return [now && now.name, now?.posters, barred];}, SAND = ['https://image.tmdb.org/t/p/w342/sand.jpg', 'https://image.tmdb.org/t/p/w342/sand2.jpg'];
  {const tmdb = fake.tmdb.length, wiki = fake.wiki.length; assert.deepEqual(await home(), ['Before Sand: Part Three', SAND, undefined]); assert.deepEqual(await home('mein'), ['Before Sand: Part Three', SAND, undefined]); assert.equal(fake.tmdb.length, tmdb); assert.equal(fake.wiki.length, wiki);}
  // What 7462cc6 kept of the same film series, as its code wrote it (its 20 titles at most, with no pictures and no votes, and no
  // version: worker/foryou.ts, RECIPE): asked for again, once, so the row is never blank for the day it is kept; when asking fails the
  // row is still named from it, and the try is noted, so a page left open doesn't ask at every look.
  // It is where that version kept it (rows_cache, '#tmdb'), read second, so the hub updated asks nothing more for it that day.
  {const asks = () => fake.tmdb.filter(path => path.startsWith('collection/5100')).length, had = sql("SELECT at, recipe, body FROM answers WHERE id = 'series:collection/5100'")[0], version = () => sql("SELECT recipe FROM answers WHERE id = 'series:collection/5100'")[0]?.recipe ?? 0;
    const set = (at, items) => sql(`DELETE FROM answers WHERE id = 'series:collection/5100'; INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#tmdb', 'tmdb:collection/5100', ${at}, '${items.replaceAll("'", "''")}' FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
    const OLD = JSON.stringify({n: 'Sand Collection', parts: [{id: 5003, t: 'Sand', v: 8, d: '2021-09-15'}, {id: 5004, t: 'Sand: Part Two', v: 8.2, d: '2024-02-27'}, {id: 5001, t: 'Sand: Part Three', v: 0, d: '2099-12-18'}]});
    assert.match(had.body, /"p":/); assert.ok(version() > 0, 'what is kept says the version that kept it'); assert.deepEqual(JSON.parse(had.body).n, 'Sand Collection');
    set('unixepoch() - 7200', OLD); let n = asks(); assert.deepEqual(await home(), ['Before Sand: Part Three', SAND, undefined]); assert.equal(asks(), n + 1); assert.deepEqual(await home(), ['Before Sand: Part Three', SAND, undefined]); assert.equal(asks(), n + 1); assert.ok(version() > 0);
    set('unixepoch()', OLD); n = asks(); assert.deepEqual(await home(), ['Before Sand: Part Three', [], undefined]); assert.equal(asks(), n, 'not within the hour');
    // TMDB down.
    const film = TMDB['collection/5100']; delete TMDB['collection/5100']; set('unixepoch() - 7200', OLD); n = asks();
    assert.deepEqual(await home(), ['Before Sand: Part Three', [], undefined]); assert.equal(asks(), n + 1); assert.deepEqual(await home(), ['Before Sand: Part Three', [], undefined]); assert.equal(asks(), n + 1, 'noted'); assert.equal(version(), 0);
    TMDB['collection/5100'] = film;
    // A step with calls of its own (the day's pick) asks for it again however young it is, and what it lists then has its pictures.
    set('unixepoch()', OLD); sql("UPDATE foryou SET day = '' WHERE person = 'ada'"); n = asks(); for (let k = 0; k < 10 && !version(); k++) {await cron(Date.UTC(2026, 0, 1, 6)); await idle();}
    assert.equal(asks(), n + 1); assert.deepEqual(await home(), ['Before Sand: Part Three', SAND, undefined]); sql("DELETE FROM rows_cache WHERE kind = 'tmdb:collection/5100'");}
  // Under a group's content limit only what fits, by the ratings kept for its people: none known, so nothing does; then one film of it.
  assert.equal((await owner('PUT', '/api/groups/nowteen', {name: 'Now teen', rows: null, settings: {limit: 'teen'}, paused: false})).status, 200); assert.deepEqual(await home('nowteen'), [null, undefined, true]);
  // Everything going on, in the order its rows take it, for its other Right now rows and its kinds of pick.
  assert.deepEqual((await owner('GET', '/api/previews')).body.going.map(item => [item.kind, item.name]), [['ahead', 'Before Sand: Part Three']]);
  sql(`INSERT INTO people (hub, id, grp, name, data, created, jf, invite) SELECT id, 'nowy', 'nowteen', 'Nowy', '{"rows":null,"settings":{},"can":{}}', 1, 'nowy', 'nowy' FROM hubs; INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, 'nowy', 'certs', 0, '{"certs":{"m5003":"PG-13","m5004":"R"}}' FROM hubs`);
  assert.deepEqual(await home('nowteen'), ['Before Sand: Part Three', SAND.slice(0, 1), undefined]); sql("DELETE FROM people WHERE id = 'nowy'; DELETE FROM rows_cache WHERE person = 'nowy'"); assert.equal((await owner('DELETE', '/api/groups/nowteen')).status, 200);
  // A person's own page says their own.
  assert.equal('now' in (await owner('GET', '/api/previews?person=ada')).body, false);
  // On Ada's Home as soon as she is picked for: the film's series alone, whatever else is going on, until her manager asks for the others.
  // (What is going on in her apps, Right now's row first: a For you row with nothing of her own takes what Right now has next.)
  const now = () => fyOf('Ada').filter(item => /^(Before|Remembering)|in the news$/.test(item.name)).map(item => item.name).sort((a, b) => Number(b === picksOf('ada')['right-now']?.name) - Number(a === picksOf('ada')['right-now']?.name));
  sql("UPDATE foryou SET day = '' WHERE person = 'ada'");
  const settle = async wanted => {for (let n = 0; n < 30 && !(await idle(), wanted()); n++) await cron(Date.UTC(2026, 0, 1, 6)); };
  await settle(() => now().length); assert.deepEqual(now(), ['Before Sand: Part Three']);
  const before = (await (await fetch(fyOf('Ada').find(item => item.name === 'Before Sand: Part Three').sourceUrl)).json()).metas.map(item => item.id); assert.deepEqual(before, ['tmdb:5003', 'tmdb:5004']);
  // Its id says upnext, so AIOMetadata hides nothing watched from it either, and it still has rating posters.
  assert.match(fyOf('Ada').find(item => item.name === 'Before Sand: Part Three').sourceUrl, /foryou_before_upnext_5100_5001\.json$/); assert.equal(fyOf('Ada').find(item => item.name === 'Before Sand: Part Three').metadata.useShowPosterForUpNext, true);
  const mine = JSON.parse(sql("SELECT picks FROM foryou WHERE person = 'ada'")[0].picks); assert.equal(mine['right-now'].kind, 'ahead'); assert.ok(Object.entries(mine).every(([place, pick]) => (place === 'right-now') === ['ahead', 'remember', 'talked'].includes(pick.kind)), JSON.stringify(mine));
  const hubNow = (await owner('GET', '/api/state')).body.hub;
  // Someone remembered is on unless switched off (here it was): switched on again. forYouOn keeps only the kinds off until asked for.
  assert.equal((await owner('PUT', '/api/hub', {...hubNow, defaults: {...hubNow.defaults, forYouOff: ['seasonal', 'new', 'top10'], forYouOn: ['remember', 'nonsense', 'genres']}})).status, 200);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.defaults.forYouOn ?? [], []);
  // Someone remembered comes first, wherever an event's turn is: Right now's row. The big release goes on in her For you row that had
  // nothing of her own (it held a stand-in).
  await settle(() => now().includes('Remembering Remembered Actor')); assert.deepEqual(now(), ['Remembering Remembered Actor', 'Before Sand: Part Three']);
  const lent = Object.entries(picksOf('ada')).find(([place, pick]) => place.startsWith('for-you-') && pick.key === 'ahead:5100')?.[0]; assert.ok(lent, JSON.stringify(picksOf('ada')));
  assert.equal((await home())[0], 'Remembering Remembered Actor', 'the hub’s Home by the same rule');
  // Switched off: gone from the apps at the next sync, before anything is picked again; switched on again, back.
  const asking = async on => assert.equal((await owner('PUT', '/api/hub', {...(await owner('GET', '/api/state')).body.hub, defaults: {...hubNow.defaults, forYouOff: ['seasonal', 'new', 'top10', ...(on.includes('remember') ? [] : ['remember'])]}})).status, 200);
  await asking([]); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(now(), ['Before Sand: Part Three']); await asking(['remember']); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(now(), ['Remembering Remembered Actor', 'Before Sand: Part Three']);
  // The films they are among the first four billed in, the best rated first, never one as themselves.
  const row = fyOf('Ada').find(item => item.name === 'Remembering Remembered Actor'); assert.match(row.sourceUrl, /\/foryou_person_best_upnext_11\.json$/);
  const listed = (await (await fetch(row.sourceUrl)).json()).metas.map(item => item.id); assert.deepEqual(listed.slice(0, 2), ['tmdb:61109', 'tmdb:61108'], JSON.stringify(listed)); assert.equal(listed.length, 11); assert.equal(listed[10], 'tmdb:61191', 'a better rated film they had a small part in comes after those they had a bigger one in');
  // Another of the day's options goes in from the sheet, only into this row; it is never kept.
  const ask = (place, body) => owner('POST', `/api/people/ada/foryou/${place}`, body);
  // A Right now row takes only what is going on; it is never kept.
  // (An option of For you's, as a day with something more of hers to go on would have.)
  const theirs = {kind: 'because', key: 'because:m5003', name: 'Because you watched Sand', type: 'movie', serve: 'foryou_because_m5003', why: {title: 'Sand'}, seed: 'm5003'};
  sql(`UPDATE foryou SET pool = json_insert(pool, '$.options[#]', json('${JSON.stringify(theirs)}')) WHERE person = 'ada'`);
  assert.equal((await ask('right-now', {use: theirs.key})).status, 409); assert.equal((await ask('right-now', {keep: true})).status, 409);
  // Nothing on two rows: while her For you row has the release, Right now cannot; once it has one of her own, it can.
  assert.equal((await ask('right-now', {use: 'ahead:5100'})).status, 409); assert.equal((await ask(lent, {use: theirs.key})).status, 200); assert.equal((await ask('right-now', {use: 'ahead:5100'})).status, 200);
  await settle(() => now()[0] === 'Before Sand: Part Three'); assert.equal(picksOf('ada')['right-now'].key, 'ahead:5100');
  // Someone in the news who dies: remembered at once (nobody's readers are counted for it), and in the news no more. With the two dates
  // not agreeing they are only no longer in the news.
  // (The next day's look: TMDB's answers of a day before are asked for again.)
  const told = TMDB['person/12'], look = async () => {sql("UPDATE rows_cache SET items = json_set(items, '$.half', 'people', '$.next', 0) WHERE kind = 'moments'; UPDATE answers SET at = at - 86400 WHERE id LIKE 'person:%' OR id LIKE 'popular:%'"); for (let n = 0; n < 20 && kept().half === 'people'; n++) await cron(); return kept().people.map(item => item.name);};
  const people = JSON.stringify(kept().people); delete fake.talk.Q12; fake.wiki = [];
  assert.deepEqual(await look(), ['Remembering Remembered Actor', 'Talked Actor, in the news'], 'still in the news, looked at again');
  TMDB['person/12'] = {...told, deathday: inDays(-1)}; fake.died.Q12 = inDays(-3); assert.deepEqual(await look(), ['Remembering Remembered Actor']);
  sql(`UPDATE rows_cache SET items = json_set(items, '$.people', json('${people.replaceAll("'", "''")}')) WHERE kind = 'moments'`); fake.died.Q12 = inDays(-1); fake.wiki = [];
  assert.deepEqual(await look(), ['Remembering Talked Actor', 'Remembering Remembered Actor']); assert.ok(!fake.wiki.includes('Q12')); TMDB['person/12'] = told;
  // Over: the row holds nothing, and is gone from the apps.
  sql("UPDATE rows_cache SET items = json_set(items, '$.films', json('[]'), '$.people', json('[]'), '$.next', 9999999999) WHERE kind = 'moments'"); sql("UPDATE foryou SET day = '' WHERE person = 'ada'");
  await settle(() => !now().length); assert.deepEqual(now(), []); assert.deepEqual(await home(), [null, undefined, undefined]);
  assert.equal((await owner('PUT', '/api/hub', {...(await owner('GET', '/api/state')).body.hub, defaults: pristine.defaults})).status, 200); sql("DELETE FROM rows_cache WHERE kind = 'moments'");
  // New to stream and the Top 10 go by where each person watches: the hub's Home names them as kinds, never a country's chart.
  assert.deepEqual((await owner('GET', '/api/previews')).body.going.filter(item => item.each).map(item => [item.kind, item.name]), [['new', 'New to stream'], ['top10', 'Top 10']]); sql("DELETE FROM plays WHERE title IN ('Sand 5003', 'Sand 5004')");
  assert.deepEqual(await syncAll(), {state: 'ok'});
});
test('the Services folders are worked out in the hub’s own runs, after everything that is someone’s', async () => {
  const round = () => {const row = sql("SELECT items FROM rows_cache WHERE kind = 'services'")[0]; return row && JSON.parse(row.items);}, flix = fake.flix.length, tmdb = fake.tmdb.length;
  TMDB['trending/movie/week'] = {page: 1, total_pages: 1, results: films(7900, 20)};
  // Nothing by itself here (SERVICES is off in the local run); asked for, a run takes it.
  assert.equal(round(), undefined); sql("INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', 'services', 0, '{\"next\":0}' FROM hubs");
  for (let n = 0; n < 30 && !round().ran; n++) {await cron(); await idle();}
  assert.ok(round().ran > Date.now() / 1000 - 120 && round().of > 0, JSON.stringify(round())); assert.ok(fake.flix.slice(flix).includes('united-states') && fake.tmdb.slice(tmdb).includes('trending/movie/week')); assert.ok(sql("SELECT kind FROM rows_cache WHERE person = '#hub' AND kind LIKE 'service:US:%'").length > 0);
  // The services' MDBList lists are missing here, so they are tried again, an hour apart, a few times: on the week's trending films as
  // read at the round's start, and only what did not answer or was too old is asked again (here the trending shows, and the Top 10
  // files, which say no date). Until 4 Dec 2026 each try read it all again: one list missing took the trending pages four times a day.
  const asked = what => fake.tmdb.slice(tmdb).filter(path => path === what).length;
  for (let n = 0; n < 30 && !round().tries; n++) {await cron(); await idle();}
  const files = fake.flix.length, trendFilms = asked('trending/movie/week'), trendShows = asked('trending/tv/week'); assert.equal(round().tries, 1, JSON.stringify(round())); assert.ok(files > flix && trendFilms === 1 && trendShows === 1, JSON.stringify([files, trendFilms, trendShows]));
  for (let n = 0; n < 30 && round().tries; n++) {sql("UPDATE rows_cache SET items = json_set(items, '$.next', 0) WHERE kind = 'services'"); await cron(); await idle();}
  assert.equal(round().tries, 0, JSON.stringify(round())); assert.deepEqual([asked('trending/movie/week'), asked('trending/tv/week')], [trendFilms, trendShows + 3], 'each try again asked for what was missing alone'); assert.ok(fake.flix.length - files <= 2 * 3);
  delete TMDB['trending/movie/week'];
  fake.flix.length = flix; fake.tmdb.length = tmdb; sql("DELETE FROM rows_cache WHERE kind = 'services' OR kind LIKE 'service:%'"); assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
test('an answer of TMDB’s is kept in one shape under its key: a ready-made row learnt first, then a pick and a row of the same film series', async () => {
  const series = {name: 'Wizard Collection', parts: [671, 672, 673].map((id, n) => ({id, title: `Wizard ${n + 1}`, release_date: `200${n + 1}-11-16`, vote_average: 8, vote_count: 9000, poster_path: `/w${n}.jpg`}))};
  TMDB['collection/1241'] = series; TMDB['movie/671'] = {belongs_to_collection: {id: 1241, name: 'Wizard Collection'}, genres: [], credits: {crew: []}}; TMDB['movie/671/recommendations'] = {results: films(7950, 10)};
  const kept = () => sql("SELECT body FROM answers WHERE id = 'series:collection/1241'")[0]?.body, learnt = () => JSON.parse(sql("SELECT items FROM rows_cache WHERE kind = 'titles'")[0]?.items ?? '{}').rows?.['m:671'];
  sql("DELETE FROM rows_cache WHERE kind = 'titles'; DELETE FROM answers WHERE id IN ('series:collection/1241', 'film:movie/671?append_to_response=credits')"); for (let n = 0; n < 30 && !learnt(); n++) {await cron(); await idle();}
  assert.equal(learnt(), 'sg.wizarding-world'); assert.deepEqual(JSON.parse(kept()).parts.map(part => part.id), [671, 672, 673]);
  // Served from what was kept, without asking.
  const at = catalogsOf('Ada').map(item => item.sourceUrl ?? '').find(url => url.includes('/api/rows/')).split('/catalog/')[0], serve = async () => {const got = await fetch(`${at}/catalog/movie/foryou_series_1241.json`); return [got.status, got.status === 200 ? (await got.json()).metas.map(item => item.id) : null];};
  sql("UPDATE answers SET at = unixepoch() WHERE id = 'series:collection/1241'"); const row = await serve(); assert.equal(row[0], 200); assert.ok(row[1].includes('tmdb:672'), JSON.stringify(row));
  // Picked for by someone whose newest film is one of it: her candidates are hers, with more of the series among them.
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, ids) SELECT id, 'ada', '${pack('movie', 'tt0241527')}', 'Wizard 1', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch(), '', '{"movie":{"ids":{"tmdb":671,"imdb":"tt0241527"}}}' FROM hubs; UPDATE foryou SET day = '', sig = '' WHERE person = 'ada'`);
  const pool = () => {const row = sql("SELECT picks, pool FROM foryou WHERE person = 'ada'")[0]; return `${row.picks} ${row.pool}`;};
  for (let n = 0; n < 30 && !pool().includes('series:1241'); n++) {await cron(Date.UTC(2026, 0, 1, 6)); await idle();} assert.ok(pool().includes('series:1241'), pool().slice(0, 600));
  // What the hub kept in the other shape until today, with TMDB down: as none at all, and the row is empty, never an error.
  delete TMDB['collection/1241']; sql(`DELETE FROM answers WHERE id = 'series:collection/1241'; INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#tmdb', 'tmdb:collection/1241', unixepoch(), '["m:671","m:672"]' || char(10) FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`); assert.deepEqual((await serve())[0], 200);
  TMDB['collection/1241'] = series; assert.ok((await serve())[1].includes('tmdb:672'), 'asked for again as soon as it answers'); assert.deepEqual(JSON.parse(kept()).n, 'Wizard Collection');
  for (const path of ['collection/1241', 'movie/671', 'movie/671/recommendations']) delete TMDB[path]; sql("DELETE FROM plays WHERE title = 'Wizard 1'; DELETE FROM rows_cache WHERE kind = 'tmdb:collection/1241'; UPDATE foryou SET day = '', sig = '' WHERE person = 'ada'"); assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
test('each shape TMDB’s answers are kept in has one name, said in one place, and one caller', async () => {
  const read = name => readFileSync(new URL(`../worker/${name}`, import.meta.url), 'utf8'), all = ['foryou', 'limit', 'ahead', 'moments', 'services', 'suggest', 'recs', 'seen', 'rows', 'native', 'api'].map(name => read(`${name}.ts`)).join('\n'), table = /const SHAPES[^]*?\n};/.exec(read('foryou.ts'))[0];
  // Said where it is asked for, or where what it asks is built ([shape, what], which the waves that read it ahead take too: one key a shape).
  const names = [...table.matchAll(/(\w+): \{of: /g)].map(match => match[1]).filter(name => name !== 'Record'), by = name => [...all.matchAll(new RegExp(`(?:tmdb(?:<\\w+>)?|cached|paged)\\(ask, '${name}'|(?:=>|\\?|:) \\['${name}', `, 'g'))].length;
  assert.ok(names.length > 15);
  // (A FlixPatrol file's is the start of what it is kept as; popular and new on a service are one shape, asked for side by side.)
  for (const name of names.filter(name => !['top10', 'charts'].includes(name))) assert.equal(by(name), name === 'leg' ? 2 : 1, name);
  assert.deepEqual([...all.matchAll(/(?:\btmdb(?:<\w+>)?|\bcached|\bpaged)\(ask, (?!'(\w+)'|shape|kind\.split|\.\.\.[A-Z_]+_OF\()[^)]{0,40}/g)].map(match => match[0]), [], 'every answer kept says its shape');
});
/* ---------- TMDB's answers, kept by key (worker/source.ts) ---------- */
const tally = async () => (await fetch(`${BASE}/api/__test/tally`)).json();
test('TMDB’s answers are kept by key, with no date in it; down, the last good one stands in at any age within its keep', async () => {
  const at = catalogsOf('Ada').map(item => item.sourceUrl ?? '').find(url => url.includes('/api/rows/')).split('/catalog/')[0], serve = async id => {const got = await fetch(`${at}/catalog/movie/${id}.json`); return got.status === 200 ? (await got.json()).metas.map(item => item.id) : got.status;};
  // A search is kept under how far its dates are from today, so tomorrow it is the same answer, there when TMDB is not: what Right now
  // looks up of films coming (three weeks back, two ahead), as any other.
  sql("DELETE FROM rows_cache WHERE kind = 'moments'; INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', 'moments', 0, '{\"next\":0}' FROM hubs");
  for (let n = 0; n < 20 && !sql("SELECT 1 AS n FROM rows_cache WHERE kind = 'moments' AND json_extract(items, '$.films') IS NOT NULL").length; n++) await cron();
  const ids = sql('SELECT id FROM answers').map(row => row.id); assert.ok(ids.length > 10, ids.length); assert.deepEqual(ids.filter(id => /\d{4}-\d\d-\d\d/.test(id)), []);
  assert.ok(ids.some(id => /^coming:discover\/movie\?.*=today-21&.*=today\+14$/.test(id)), ids.filter(id => id.startsWith('coming:')).join(' '));
  // The hub's Home has no calls of its own: what Right now's row is listed from, twenty days old, stands in, and TMDB is asked nothing.
  sql('UPDATE answers SET at = unixepoch() - 20 * 86400 WHERE id = \'series:collection/5100\''); let asked = fake.tmdb.length;
  assert.equal((await owner('GET', '/api/previews')).body.now?.name, 'Before Sand: Part Three'); assert.equal(fake.tmdb.length, asked, 'nothing asked past its calls'); sql("DELETE FROM rows_cache WHERE kind = 'moments'");
  // What she has seen, by a TMDB id the hub found for an IMDb id (seen.ts reads those answers by key, now and as kept before): a series
  // lists what she has seen of it last.
  const hubId = sql('SELECT id FROM hubs')[0].id, first = async () => (await serve('foryou_series_5100'))[0], FIND = 'find/tt7705003?external_source=imdb_id';
  assert.equal(await first(), 'tmdb:5003');
  sql(`INSERT INTO plays (hub, person, item, title, detail, updated, position, duration) VALUES ('${hubId}', 'ada', '${pack('movie', 'tt7705003')}', 'Sand as named here', 'Movie', unixepoch(), 3000, 3000)`);
  try {
    sql(`INSERT INTO answers (hub, id, recipe, at, body) VALUES ('${hubId}', 'find:${FIND}', 2, unixepoch(), '{"m":5003,"s":0}')`); assert.equal(await first(), 'tmdb:5004', 'by what is kept now');
    sql(`DELETE FROM answers WHERE id = 'find:${FIND}'; INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', '#tmdb', 'tmdb:${FIND}', unixepoch(), '{"m":5003,"s":0}' || char(10) || char(10))`); assert.equal(await first(), 'tmdb:5004', 'by what was kept before');
    sql(`DELETE FROM rows_cache WHERE kind = 'tmdb:${FIND}'`); assert.equal(await first(), 'tmdb:5003', 'not known: not left out');
  } finally {sql(`DELETE FROM plays WHERE person = 'ada' AND title = 'Sand as named here'; DELETE FROM rows_cache WHERE kind = 'tmdb:${FIND}'`);}
  // A film series kept twenty days ago (good for two weeks, kept for a month): TMDB asked again, not answering, so it stands in.
  assert.ok((await serve('foryou_series_5100')).includes('tmdb:5003')); assert.equal(sql("SELECT count(*) AS n FROM answers WHERE id = 'series:collection/5100'")[0].n, 1);
  fake.tmdbDown = true; asked = fake.tmdb.length;
  try {
    sql('UPDATE answers SET at = unixepoch() - 20 * 86400 WHERE id = \'series:collection/5100\''); assert.ok((await serve('foryou_series_5100')).includes('tmdb:5003')); assert.deepEqual(fake.tmdb.slice(asked), ['collection/5100'], 'asked once');
    // Past its keep: none.
    sql('UPDATE answers SET at = unixepoch() - 40 * 86400 WHERE id = \'series:collection/5100\''); assert.deepEqual(await serve('foryou_series_5100'), []);
  } finally {fake.tmdbDown = false;}
  assert.ok((await serve('foryou_series_5100')).includes('tmdb:5003')); assert.ok(sql("SELECT at FROM answers WHERE id = 'series:collection/5100'")[0].at > Date.now() / 1000 - 60, 'made again once TMDB answers');
  assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
test('a pick reads only the answers it wants, by key: a hub with two thousand kept reads a few dozen rows, in a few queries', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, picked = () => sql("SELECT day FROM foryou WHERE person = 'ada'")[0]?.day ?? '';
  // Two thousand answers nobody here wants now, finds among them (seen.ts reads finds by key too); kept today.
  sql(`INSERT INTO answers (hub, id, recipe, at, body) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000) SELECT '${hubId}', CASE i % 2 WHEN 0 THEN 'find:find/tt' || (8800000 + i) || '?external_source=imdb_id' ELSE 'recommended:movie/' || (880000 + i) || '/recommendations?page=1' END, 2, unixepoch(), CASE i % 2 WHEN 0 THEN '{"m":1,"s":0}' ELSE '[]' END FROM n WHERE true ON CONFLICT DO NOTHING`);
  try {
    sql("UPDATE foryou SET day = '', sig = '' WHERE person = 'ada'"); const was = picked(); let most = {queries: 0, rows: 0};
    for (let n = 0; n < 30 && picked() === was; n++) {const before = await tally(); await cron(Date.UTC(2026, 0, 1, 6)); await idle(); const after = await tally(); if (after.rows - before.rows > most.rows) most = {queries: after.queries - before.queries, rows: after.rows - before.rows};}
    assert.ok(picked() !== was, `picked for: ${JSON.stringify([sql("SELECT day, sig, at FROM foryou WHERE person = 'ada'"), sql("SELECT job, at, count FROM runs WHERE job LIKE 'failed:%'"), sql("SELECT person, at FROM rows_cache WHERE kind = 'foryou_tried'"), sql('SELECT hub, tries FROM foryou_sync')])}`); assert.ok(most.rows > 0 && most.rows < 100, JSON.stringify(most)); assert.ok(most.queries <= 8, JSON.stringify(most));
  } finally {sql("DELETE FROM answers WHERE id LIKE 'find:find/tt88%' OR id LIKE 'recommended:movie/88%'");}
  assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync');
});
/* ---------- kept copies (worker/kept.ts) ---------- */
// A Home's answers as a setup gives them, through the stand-in (fake.home): a list of films under each library (its count says more follow), told apart by setup and
// by `fake.edition`, with the setup's id and address where AIOMetadata puts them.
const LIB = 'b2aa0000-0000-4000-8000-000000000001', LIB2 = 'b2aa0000-0000-4000-8000-000000000002';
const viewOf = (type, catalog) => {const hash = createHash('md5').update(`view|${type}|${catalog}`).digest(); hash[0] = 0xb2; return hash.toString('hex');};
const homeItem = (uuid, name, extra = {}) => ({Name: name, ServerId: uuid, Id: 'a1110100-0000-0000-0100-ffffff010000', Type: 'Movie', Etag: `${uuid.replace(/-/g, '')}-1`, UserData: {Key: uuid, Played: !!fake.ticked}, ...(fake.mark ? {Overview: 'a {{aiohub:person}} b'} : {}), Poster: `${UP}/jellyfin/${uuid}/Items/x/Images/Primary`, ...extra});
// Pages past Home (`fake.pastHome`): Continue Watching, Next Up, a title (with a version whose address and subtitles are secrets, and
// `fake.overview` characters of overview), its seasons and episodes, told apart by setup and `fake.edition`. With `fake.empty` the lists
// have nothing in them, as AIOMetadata 4.2.3 answers when it cannot read the title.
const PAGE = 'a1110100-0000-0000-0100-ffffff0a0000', PAGE_SHOW = 'a1210200-0000-0000-0100-ffffff0b0000', PAGE_EP = 'a1410200-0000-0000-0100-ffffff0c0000';
const pageOf = (low, ask, uuid, name) => {
  const listOf = (...items) => fake.empty ? {Items: [], TotalRecordCount: 0, StartIndex: 0} : {Items: items, TotalRecordCount: items.length, StartIndex: 0};
  const episode = what => ({Name: `${name} ${what}`, ServerId: uuid, Id: PAGE_EP, Type: 'Episode', SeriesId: PAGE_SHOW, RunTimeTicks: 3000e7, UserData: {PlaybackPositionTicks: 100e7, PlayedPercentage: 10 / 3, Played: false, Key: uuid}});
  const title = {Name: `${name} title`, ServerId: uuid, Id: PAGE, Type: fake.pageType ?? 'Movie', RunTimeTicks: 6000e7, Overview: 'o'.repeat(fake.overview ?? 10), UserData: {PlaybackPositionTicks: 0, Played: false, Key: uuid}, MediaSources: [{Id: 'v1', Path: `https://debrid.test/${uuid}/film.mkv`, MediaStreams: [{Type: 'Subtitle', DeliveryUrl: 'https://subs.test/one.srt'}]}]};
  if (/^(\/users\/[^/]+\/items|\/useritems)\/resume$/.test(low)) return listOf(episode('resume'));
  if (low === '/shows/nextup') return listOf(episode('next up'));
  if (/^\/shows\/[^/]+\/seasons$/.test(low)) return listOf({Name: `${name} season`, ServerId: uuid, Id: 'a1310200-0000-0000-0100-ffffff0b0100', Type: 'Season', SeriesId: PAGE_SHOW, UserData: {UnplayedItemCount: 1, Key: uuid}});
  if (/^\/shows\/[^/]+\/episodes$/.test(low)) return listOf(episode('episodes'));
  if (/^(\/users\/[^/]+)?\/items\/[0-9a-f-]{32,36}$/.test(low)) return title;
  if (/^(\/users\/[^/]+)?\/items$/.test(low) && ask.get('Ids')) return listOf(title);
  return undefined;
};
const homeOf = (rest, uuid, headers) => {
  (fake.homeClients ??= []).push(headers.authorization); if (fake.body && /items/i.test(rest.split('?')[0])) return fake.body;
  const [path, query] = rest.split('?'), ask = new URLSearchParams(query ?? ''), low = path.toLowerCase(), mine = fake.homes.get(uuid)?.config.jellyfinUserName ?? uuid, client = /Client="([^"]*)"/.exec(headers.authorization ?? '')?.[1], name = `${mine} ${fake.edition}`;
  const page = fake.pastHome ? pageOf(low, ask, uuid, name) : undefined; if (page !== undefined) return page;
  if (low === '/userviews' || /^\/users\/[^/]+\/views$/.test(low)) return {Items: Array.from({length: fake.views ?? 3}, (_, n) => n + (fake.noLibrary ? 5 : 0)).map(n => ({Name: `Library ${n} ${fake.edition}`, ServerId: uuid, Id: `b2aa0000-0000-4000-8000-00000000000${n}`, Type: 'CollectionFolder'})), TotalRecordCount: fake.views ?? 3};
  if (/\/items\/latest$/.test(low)) return fake.empty ? [] : [homeItem(uuid, `${name} latest`)];
  if (low === '/shows/upcoming') return {Items: [homeItem(uuid, `${name} upcoming`, {Type: 'Episode'})], TotalRecordCount: 1};
  if (/^(\/users\/[^/]+)?\/items$/.test(low)) return fake.empty ? {Items: [], TotalRecordCount: 0, StartIndex: 0} : {Items: Array.from({length: fake.many ?? 1}, (_, n) => homeItem(uuid, `${name} ${ask.get('ParentId') ?? 'all'} ${ask.get('StartIndex') ?? 0} ${client} ${n}`, {...(fake.type ? {Type: fake.type} : {}), ...(fake.secret ? {Path: `http://x/?t=aiom-token-${uuid}`} : {})})), TotalRecordCount: (Number(ask.get('StartIndex')) || 0) + (fake.many ?? 1) + 50, StartIndex: 0};
  return undefined;
};
const homeApp = (who, as = {}) => {const {client = 'Strand', device = 'Mac', deviceId = 'd1'} = as; return async (path, init = {}) => {
  const began = Date.now(), answer = await fetch(`${as.base ?? BASE}${at()}${path}`, {...init, headers: {'content-type': 'application/json', authorization: `MediaBrowser Client="${client}", Device="${device}", DeviceId="${deviceId}", Token="${who}"`, ...init.headers}, redirect: 'manual'}), text = await answer.text();
  return {status: answer.status, text, ms: Date.now() - began, how: answer.headers.get('x-hub-kept'), name: /"Name":"([^"]*)"/.exec(text)?.[1]};
};};
const keptRows = (who = 'ada') => sql(`SELECT id, ask, app, own, at, body FROM kept WHERE person = '${who}' ORDER BY ask`);
// As if this long had passed since the copies were made (and their last change).
const later = ms => sql(`UPDATE kept SET at = at - ${ms}, doubt = CASE doubt WHEN 0 THEN 0 ELSE doubt - ${ms} END; UPDATE kept_people SET moved = max(0, moved - ${ms}), void = max(0, void - ${ms}), made = max(0, made - ${ms})`);
const minute = 60_000, afresh = async () => {await idle(); sql('DELETE FROM kept; DELETE FROM kept_people'); Object.assign(fake, {home: homeOf, homeAsked: [], homeWait: 0, homeDown: null, edition: 1, views: 3, many: 1, empty: false, body: null, postWait: 0, homeClients: [], noLibrary: false, type: null, secret: false, ticked: false, pastHome: false, overview: 10, pageType: null});};
const signInAs = async (name, device = 'kept-copies') => JSON.parse((await raw('/Users/AuthenticateByName', '', {method: 'POST', headers: app('', device), body: JSON.stringify({Username: name, Pw: (await owner('GET', `/api/people/${name.toLowerCase()}/signin`)).body.password})})).text);
let adaKept, benKept;
test('a Home is there when the app opens: asked for once, then answered from its kept copy and asked for again behind', async () => {
  await afresh(); adaKept = await signInAs('Ada'); benKept = await signInAs('Ben');
  const me = adaKept.User.Id, [mine] = playerOf('Ada'), ada = homeApp(adaKept.AccessToken);
  const asks = ['/UserViews', `/Users/${me}/Items?ParentId=${LIB}&Limit=20&Fields=Overview`, `/Users/${me}/Items?Recursive=true&IncludeItemTypes=Movie,Series,Video,MusicVideo&Limit=50`, `/Users/${me}/Items/Latest?ParentId=${LIB}`, '/Shows/Upcoming?Limit=20'];
  const first = []; for (const ask of asks) {const got = await ada(ask); assert.deepEqual([got.status, got.how], [200, 'fresh'], ask); first.push(got.text);}
  await idle(); assert.equal(keptRows().length, asks.length); assert.equal(fake.homeAsked.length, asks.length);
  // Nothing of the setup or of a sign-in in what is kept, and nothing of the hub's own address: marks stand for them.
  for (const row of keptRows()) for (const secret of [mine, mine.replace(/-/g, ''), `aiom-token-${mine}`, adaKept.AccessToken, UP, BASE, at(), me]) assert.ok(!row.body.includes(secret) && !row.ask.includes(secret), `${row.ask} holds ${secret}`);
  // The server takes three seconds: each is there at once, to the byte, and nothing is asked while it is minutes old.
  fake.homeWait = 3000; fake.edition = 2; const times = [];
  for (const [n, ask] of asks.entries()) {const got = await ada(ask); assert.equal(got.text, first[n], ask); assert.match(got.how, /^kept \d+$/); times.push(got.ms);}
  assert.ok(Math.max(...times) < 1000, `answered at once: ${times.join(' ')} ms`); assert.equal(fake.homeAsked.length, asks.length);
  // Over five minutes old: at once all the same, asked for behind once however many ask, and the next has it.
  later(6 * minute); const both = await Promise.all([ada(asks[1]), ada(asks[1]), ada(asks[1])]);
  for (const got of both) {assert.equal(got.text, first[1]); assert.ok(got.ms < 1000, `${got.ms} ms`); assert.ok(Number(got.how.split(' ')[1]) >= 360, got.how);}
  await idle(); assert.equal(fake.homeAsked.length, asks.length + 1, 'asked once'); const next = await ada(asks[1]); assert.match(next.how, /^kept/); assert.ok(next.name.startsWith('Ada 2'), next.name);
  // The hub's address is today's, whichever it was read under.
  const moved = await homeApp(adaKept.AccessToken, {base: BASE.replace('127.0.0.1', 'localhost')})(asks[1]); assert.match(moved.how, /^kept/); assert.ok(moved.text.includes(BASE.replace('127.0.0.1', 'localhost') + at()) && !moved.text.includes(BASE), moved.text.slice(0, 400));
  // A 200-title answer, for the record: what it costs as it is asked for, and from its copy.
  fake.homeWait = 0; fake.many = 200; const big = `/Users/${me}/Items?ParentId=${LIB2}&Limit=200`, asked = (await ada(big)).ms; await idle(); const copies = []; for (let n = 0; n < 5; n++) {const got = await ada(big); assert.match(got.how, /^kept/); copies.push(got.ms);}
  console.log(`200 titles: ${asked} ms asked, ${copies.join(' ')} ms from its copy; five rows with a server of 3 s: ${times.join(' ')} ms`);
});
test('a kept copy is one person’s, one request’s and one app’s, in one hub', async () => {
  await afresh(); const ada = homeApp(adaKept.AccessToken), ben = homeApp(benKept.AccessToken), list = (more = '', as = ada) => as(`/Items?ParentId=${LIB}&Limit=20${more}`);
  assert.ok((await list()).name.startsWith('Ada')); await idle(); const bens = await list('', ben); assert.equal(bens.how, 'fresh'); assert.ok(bens.name.startsWith('Ben')); await idle();
  assert.ok((await list()).name.startsWith('Ada')); assert.ok((await list('', ben)).name.startsWith('Ben')); assert.deepEqual([keptRows('ada').length, keptRows('ben').length], [1, 1]);
  // Another page, another library, another shape, another app, an Apple TV: each its own.
  for (const path of [`/Items?ParentId=${LIB}&Limit=20&StartIndex=20`, `/Items?ParentId=${LIB2}&Limit=20`, `/Items?ParentId=${LIB}&Limit=20&Fields=Overview`]) assert.equal((await ada(path)).how, 'fresh', path);
  for (const as of [{client: 'Pelagica'}, {device: 'Apple TV'}]) {const got = await list('', homeApp(adaKept.AccessToken, as)); assert.equal(got.how, 'fresh'); assert.ok(got.name.includes(as.client ?? 'Strand'));}
  // The same request from another of her devices, its names in another order or with a small first letter, a key, a user id without dashes, a cache-buster.
  for (const path of [`/Items?limit=20&parentId=${LIB}&startIndex=0`, `/Items?Limit=20&ParentId=${LIB}&api_key=${adaKept.AccessToken}&_=${Date.now()}&DeviceId=d9`, `/Users/${adaKept.User.Id.replace(/-/g, '').toUpperCase()}/Items?Limit=20&ParentId=${LIB}&userId=${adaKept.User.Id}`]) assert.match((await homeApp(adaKept.AccessToken, {deviceId: 'd9', device: 'Phone'})(path)).how, /^kept/, path);
  // Asked for in someone else's name: passed on as it was, and not kept.
  assert.equal((await ada(`/Users/${benKept.User.Id}/Items?ParentId=${LIB}&Limit=20`)).how, null); assert.equal((await ada(`/Items?ParentId=${LIB}&Limit=20&userId=${benKept.User.Id}`)).how, null);
  // Another hub's copy of the same request of a person of the same id is nobody's here.
  const [row] = sql(`SELECT * FROM kept WHERE person = 'ada' AND ask = '/Items?Limit=20&ParentId=${LIB}' AND app = 'strand'`); await idle();
  sql(`UPDATE kept SET hub = 'another', body = replace(body, 'Ada', 'Other') WHERE person = 'ada'`); const own = await list(); assert.deepEqual([own.how, own.name.startsWith('Ada')], ['fresh', true]); assert.ok(row); sql("DELETE FROM kept WHERE hub = 'another'");
});
test('never from a copy: searches, anything filtered by watched or favourite, what is unknown, or anything while paused or past the day’s limit; and pages past Home (Continue Watching, Next Up, titles, seasons and episodes) never while the server answers', async () => {
  await afresh(); const ada = homeApp(adaKept.AccessToken), me = adaKept.User.Id;
  const never = [`/Users/${me}/Items?searchTerm=dune&Recursive=true`, `/Items?ParentId=${LIB}&Filters=IsUnplayed`, `/Items?ParentId=${LIB}&IsPlayed=false`, '/Items?Recursive=true&Filters=IsPlayed', '/Items?Recursive=true&Filters=IsFavorite&IsFavorite=true', '/Items?Recursive=true&Filters=IsResumable', '/Items?Recursive=true&Filters=Dislikes',
    `/Items?ParentId=${SHOW}`, `/Items?Recursive=true&IncludeItemTypes=Episode`, '/Items?Recursive=true&IncludeItemTypes=Playlist', `/Items?ParentId=${LIB}&SortBy=Random`, '/Items?Recursive=true&PersonIds=x', '/Items?Recursive=true&AnyProviderIdEquals=imdb.tt1', `/Items?ParentId=${LIB}&MinPremiereDate=2026-01-01`, `/Items?ParentId=${LIB}&SomethingNew=1`, '/Search/Hints?searchTerm=dune', '/System/Info', `/Items/${ITEM}/Images/Primary`,
    `/Items?Ids=${ITEM},${SHOW}`, `/Shows/NextUp?NextUpDateCutoff=2026-11-01`, `/Users/${me}/Items/Resume?SearchTerm=x`];
  for (const path of never) {for (let n = 0; n < 2; n++) assert.equal((await ada(path)).how, null, path);} await idle(); assert.deepEqual(keptRows(), []);
  // Pages past Home: asked for every time, and their server's answer is what the app gets (their copies only stand in, below).
  const pages = [`/Users/${me}/Items/Resume`, '/UserItems/Resume', '/Shows/NextUp', `/Items?Ids=${ITEM}`, `/Items/${ITEM}`, `/Users/${me}/Items/${ITEM}`, `/Shows/${SHOW}/Episodes`, `/Shows/${SHOW}/Seasons`];
  for (const path of pages) {for (let n = 0; n < 2; n++) assert.equal((await ada(path)).how, 'fresh', path);} await idle(); assert.deepEqual(sql('SELECT ask FROM kept WHERE down = 0'), []); sql('DELETE FROM kept');
  assert.equal((await ada(`/Items?ParentId=${LIB}`, {method: 'HEAD'})).how, null);
  // A show under an id that says nothing of it, told by its answer; one holding a sign-in; one that isn't JSON or isn't 200.
  for (const set of [{type: 'Season'}, {type: 'Episode'}, {secret: true}, {homeDown: 404}]) {Object.assign(fake, set); assert.ok(['fresh', null].includes((await ada(`/Items?ParentId=${LIB}`)).how)); await idle(); assert.deepEqual(keptRows(), [], JSON.stringify(set)); Object.assign(fake, {type: null, secret: false, homeDown: null});}
  // Larger than a copy may be: not kept, and what was kept of it before is let go rather than shown for days.
  assert.equal((await ada('/Items?Recursive=true&Limit=2000')).how, 'fresh'); await idle(); assert.equal(keptRows().length, 1); later(6 * minute); fake.many = 8000; assert.match((await ada('/Items?Recursive=true&Limit=2000')).how, /^kept/); await idle(); assert.deepEqual(keptRows(), []); assert.equal((await ada('/Items?Recursive=true&Limit=2000')).how, 'fresh'); await idle(); assert.deepEqual(keptRows(), []); fake.many = 1;
  // Paused, and past the day's limit.
  const list = () => ada(`/Items?ParentId=${LIB}`); await list(); await idle(); assert.match((await list()).how, /^kept/);
  sql("UPDATE people SET paused = 1 WHERE id = 'ada'"); await owner('PUT', '/api/people/ada/pause', {paused: true}).catch(() => null);
  const paused = homeApp((await signInAs('Ada')).AccessToken); assert.equal((await paused(`/Items?ParentId=${LIB}`)).how, null); sql("UPDATE people SET paused = 0 WHERE id = 'ada'");
  // Off for the whole site.
  const vars = set => fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)}); await vars({KEPT: 'off'}); const before = keptRows();
  for (let n = 0; n < 2; n++) assert.equal((await list()).how, null); await idle(); assert.deepEqual(keptRows(), before); assert.equal((await owner('GET', '/api/state')).body.hub.jobs.keptDue, undefined); await vars({});
  assert.match((await list()).how, /^kept/);
});
test('what someone just did never looks undone: after a play, a mark, a heart, a drop, or a tick that came from Trakt, a Home waits for the answer', async () => {
  await afresh(); sql("UPDATE people SET paused = 0"); adaKept = await signInAs('Ada'); const ada = homeApp(adaKept.AccessToken), me = adaKept.User.Id, list = () => ada(`/Items?ParentId=${LIB}`), post = (path, body, method = 'POST') => ada(path, {method, body: body && JSON.stringify(body)});
  const acts = {'a stop': () => post('/Sessions/Playing/Stopped', {ItemId: ITEM, PositionTicks: 5900e7}), 'an older stop': () => post(`/Users/${me}/PlayingItems/${ITEM}?PositionTicks=1`, undefined, 'DELETE'), 'a tick': () => post(`/Users/${me}/PlayedItems/${ITEM}`), 'a tick taken away': () => post(`/Users/${me}/PlayedItems/${ITEM}`, undefined, 'DELETE'), 'a tick by UserData': () => post(`/UserItems/${ITEM}/UserData`, {Played: true}), 'a clear': () => post(`/UserItems/${ITEM}/UserData`, {PlaybackPositionTicks: 0}),
    'a heart': () => post(`/Users/${me}/FavoriteItems/${ITEM}`), 'a heart taken away': () => post(`/Users/${me}/FavoriteItems/${ITEM}`, undefined, 'DELETE'), 'a drop': () => post(`/UserItems/${SHOW}/Rating?likes=false`), 'a drop taken back': () => post(`/UserItems/${SHOW}/Rating`, undefined, 'DELETE'), 'anything else it changes': () => post('/Playlists', {Name: 'x'})};
  for (const [what, act] of Object.entries(acts)) {
    fake.edition = 1; sql('DELETE FROM kept'); await list(); await idle(); sql("UPDATE kept_people SET moved = 0"); sql('UPDATE kept SET at = at - 1000'); assert.match((await list()).how, /^kept/, what);
    await act(); fake.edition = 2; const got = await list(); assert.deepEqual([got.how, got.name.split(' ')[1]], ['fresh', '2'], what);
    // A server still taking it in: within the minute no copy is trusted yet, and one made in it waits too, however old it gets.
    await idle(); fake.edition = 3; const soon = await list(); assert.equal(soon.name.split(' ')[1], '3', `${what}: a minute`); await idle();
    later(2 * minute); fake.edition = 4; assert.equal((await list()).name.split(' ')[1], '4', `${what}: a copy made in that minute`); await idle(); fake.edition = 5; const settled = await list(); assert.deepEqual([settled.how.split(' ')[0], settled.name.split(' ')[1]], ['kept', '4'], `${what}: settled`);
  }
  // While something plays, at most once a minute is it noted; a ping, a capability or a title being opened changes nothing.
  const movedAt = () => sql("SELECT moved FROM kept_people WHERE person = 'ada'")[0]?.moved ?? 0; sql('UPDATE kept_people SET moved = 0');
  for (const path of ['/Sessions/Capabilities/Full', '/Sessions/Playing/Ping', `/Items/${ITEM}/PlaybackInfo`, '/DisplayPreferences/x']) await post(path, {}); await idle(); assert.equal(movedAt(), 0);
  await post('/Sessions/Playing/Progress', {ItemId: ITEM, PositionTicks: 100e7}); await idle(); const noted = movedAt(); assert.ok(noted > 0); await post('/Sessions/Playing/Progress', {ItemId: ITEM, PositionTicks: 200e7}); await idle(); assert.equal(movedAt(), noted);
  // Asked for behind as it was marked: the answer, from before, is kept as that old and not used.
  sql("DELETE FROM kept; UPDATE kept_people SET moved = 0"); fake.edition = 1; await list(); await idle(); later(6 * minute); fake.homeWait = 1500; assert.match((await list()).how, /^kept/); await pause(300); await acts['a tick'](); fake.edition = 2; fake.homeWait = 0; await idle(); assert.equal((await list()).name.split(' ')[1], '2');
});
test('a setup saved, a limit changed, a group changed, a list no longer shared: no copy from before is used for anything', async () => {
  await afresh(); const ada = homeApp(adaKept.AccessToken), list = () => ada(`/Items?ParentId=${LIB}`), ready = async () => {fake.homeDown = null; sql("UPDATE kept_people SET moved = 0, void = 0"); fake.edition = 1; await list(); await idle(); await list(); await idle(); assert.match((await list()).how, /^kept/);}; // (Once more: the first after a save only reads the sign-in anew.)
  const gone = async (what, how = 'fresh') => {fake.edition = 2; fake.homeDown = 503; const down = await list(); assert.deepEqual([down.status, down.how], [503, 'fresh'], `${what}: not even while the server is down`); fake.homeDown = null; const got = await list(); assert.deepEqual([got.how, got.name.split(' ')[1]], [how, '2'], what); await idle();};
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  // Saved, and sent to the setups: the version moves with it. (A sync that changes nothing moves nothing.)
  await ready(); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.match((await list()).how, /^kept/);
  const was = await state(); assert.equal((await owner('PUT', '/api/hub', {...was, defaults: {...was.defaults, spoilers: !was.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); await gone('a setting saved');
  // A new pick of the day for her, saved to her setup as any pick is.
  await ready(); const picks = sql("SELECT picks FROM foryou WHERE person = 'ada'")[0]?.picks; sql(`INSERT INTO foryou (hub, person, picks, pool, never, at, day, sig) SELECT id, 'ada', '{}', '[]', '[]', 1, '', '' FROM hubs WHERE true ON CONFLICT DO NOTHING; UPDATE foryou SET picks = json_set(coalesce(picks, '{}'), '$."for-you-1"', json('{"kind":"because","key":"because:m27205","name":"Because you watched Kept","type":"movie","serve":"foryou_because_m27205","why":{}}')) WHERE person = 'ada'`);
  const sent = playerOf('Ada')[1].config.configVersion; assert.deepEqual(await syncAll(), {state: 'ok'}); assert.ok(playerOf('Ada')[1].config.configVersion > sent, 'the pick reached her setup'); await gone('a new pick'); if (picks !== undefined) sql(`UPDATE foryou SET picks = '${picks.replaceAll("'", "''")}' WHERE person = 'ada'`);
  // A limit, from the moment it is saved, before any setup is.
  await ready(); await setPerson('ada', me => ({settings: {...me.settings, limit: 'teen'}})); await gone('her limit'); await setPerson('ada', me => {const settings = {...me.settings}; delete settings.limit; return {settings};}); await syncAll();
  await ready(); const group = (await state()).groups.find(item => item.id === 'mein'); assert.equal((await owner('PUT', '/api/groups/mein', {...group, settings: {...group.settings, limit: 'kids'}})).status, 200); await gone('her group’s limit'); const now = (await state()).groups.find(item => item.id === 'mein'), back = {...now.settings}; delete back.limit; assert.equal((await owner('PUT', '/api/groups/mein', {...now, settings: back})).status, 200); await syncAll();
  // Moved to a group with another limit.
  await ready(); assert.equal((await owner('PUT', '/api/groups/keptkids', {name: 'Kept kids', rows: null, settings: {limit: 'kids'}, paused: false})).status, 200); await setPerson('ada', () => ({groupId: 'keptkids'})); await gone('another group'); await setPerson('ada', () => ({groupId: 'mein'})); assert.equal((await owner('DELETE', '/api/groups/keptkids')).status, 200); await syncAll();
  // Asked for under the old setup and answered under the new: not kept.
  await idle(); sql('DELETE FROM kept'); await idle(); fake.homeWait = 2500; const slow = list(); await pause(600); const at2 = await state(); assert.equal((await owner('PUT', '/api/hub', {...at2, defaults: {...at2.defaults, spoilers: !at2.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); fake.homeWait = 0; await slow; await idle(); assert.deepEqual(keptRows(), []);
  // A list someone else shared, unshared: everyone's copies go at once, and one asked for before that is never kept.
  await ready(); sql("INSERT OR REPLACE INTO shared_lists (hub, person, list, id, sharer, name, at) SELECT id, 'ada', 'trakt-mine.77', 'shkept', 'sbkept', 'Kept', 1 FROM hubs"); later(6 * minute); fake.homeWait = 1500; fake.edition = 3; await list(); await pause(300);
  assert.equal((await adaSite('POST', '/api/people/ada/share', {list: 'trakt-mine.77', on: false})).status, 200); assert.deepEqual(keptRows(), []); await idle(); assert.deepEqual(keptRows(), [], 'nor one under way'); fake.homeWait = 0; sql('UPDATE kept_people SET void = 0');
  // A copy from an older version of the hub's code.
  await ready(); sql('UPDATE kept SET v = v - 1'); await gone('an older version');
  // Over three days old.
  await ready(); later(3 * 86_400_000 + minute); await gone('three days');
  // Signed out.
  const out = await signInAs('Ada'), leaving = homeApp(out.AccessToken, {deviceId: 'leaving'}); assert.equal((await leaving(`/Items?ParentId=${LIB}`)).status, 200); await leaving('/Sessions/Logout', {method: 'POST'}); assert.equal((await leaving(`/Items?ParentId=${LIB}`)).status, 401);
});
test('their own lists are asked for while the server answers; with it down every copy stands in, and the Servers card says so', async () => {
  await afresh(); adaKept = await signInAs('Ada'); const ada = homeApp(adaKept.AccessToken), own = [viewOf('all', 'custom.aiohub_rows.all.watchlist'), viewOf('all', 'custom.aiohub_rows.all.history'), viewOf('series', 'custom.aiohub_rows.series.up_next'), viewOf('all', 'custom.aiohub_rows.all.upnext_new')];
  assert.equal(viewOf('movie', 'tmdb.trending'), VIEW.replace(/-/g, ''), 'as AIOMetadata names a library, seen on a real one');
  for (const [n, id] of own.entries()) {const path = `/Items?ParentId=${n % 2 ? id : id.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')}&Limit=20`; fake.edition = 1; await ada(path); await idle(); fake.edition = 2; const got = await ada(path); assert.deepEqual([got.how, got.name.split(' ')[1]], ['fresh', '2'], path); await idle(); assert.equal(keptRows().filter(row => row.own).length, n + 1);}
  const watchlist = `/Items?ParentId=${own[0]}&Limit=20`, list = `/Items?ParentId=${LIB}`; await ada(watchlist); await ada(list); await ada('/UserViews'); await idle(); later(2 * 86_400_000);
  // No answer, an error, too many, a page that isn't JSON.
  for (const how of ['cut', 503, 429, 'page']) {
    fake.homeDown = how; for (const path of [watchlist]) {const got = await ada(path); assert.deepEqual([got.status, got.how.split(' ')[0], got.name.split(' ')[1]], [200, 'down', '2'], `${how} ${path}`); assert.ok(Number(got.how.split(' ')[1]) >= 2 * 86400, got.how); if (how === 'cut') {await idle(); assert.ok(sql("SELECT stood FROM kept_people WHERE person = ''")[0]?.stood > 0, 'noted');}}
    for (const path of [list, '/UserViews']) {const got = await ada(path); assert.equal(got.status, 200); assert.match(got.how, /^kept/);} await idle();
  }
  // Marked while it is down: the copy stands in all the same, as there is nothing else. With none kept, it fails as it did.
  fake.homeDown = null; await ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST'}); fake.homeDown = 503; assert.match((await ada(list)).how, /^down/); assert.equal((await ada(`/Items?ParentId=${LIB2}`)).status, 503);
  await idle(); const stood = sql("SELECT stood FROM kept_people WHERE person = ''")[0]?.stood ?? 0; assert.ok(stood > Date.now() / 1000 - 120);
  sql(`INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) SELECT id, 'aiometadata', ${stood - 300}, ${stood + 60}, 30, 40, 5 FROM hubs; INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) SELECT id, 'aiostreams', ${stood - 300}, ${stood + 60}, 30, 40, 5 FROM hubs`);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.trouble.filter(span => span.since === stood - 300).map(span => [span.server, !!span.stood]).sort(), [['aiometadata', true], ['aiostreams', false]]); sql(`DELETE FROM server_trouble WHERE started = ${stood - 300}`);
  // Back: asked for again.
  fake.homeDown = null; fake.edition = 3; assert.deepEqual([(await ada(watchlist)).name.split(' ')[1], (await ada(list)).name.split(' ')[1]], ['3', '3']);
});
test('an empty answer, or fewer libraries, replaces a copy only when it comes so again, a minute on; an empty one is never kept', async () => {
  await afresh(); const ada = homeApp(adaKept.AccessToken), list = () => ada(`/Items?ParentId=${LIB}`), views = () => ada('/UserViews'), latest = () => ada(`/Items/Latest?ParentId=${LIB}`), all = async () => {const got = [await list(), await views(), await latest()]; await idle(); return got;};
  fake.empty = true; await list(); await latest(); await idle(); assert.deepEqual(keptRows(), []); fake.empty = false;
  await all(); later(6 * minute); fake.empty = true; fake.views = 1; fake.edition = 2; await all();
  let got = await all(); assert.ok(got.every(one => /^kept/.test(one.how) && /"Name"/.test(one.text)), 'once: what was kept'); assert.equal(got[1].text.split('"Name"').length - 1, 3);
  later(2 * minute); fake.empty = false; fake.views = 3; await all(); got = await all(); assert.deepEqual(got.map(one => one.name.split(' ').find(word => /^\d$/.test(word) && word === '2') ?? ''), ['2', '2', '2'], 'and what comes after it, whole');
  later(6 * minute); fake.empty = true; fake.views = 1; await all(); later(2 * minute); await all(); got = await all(); assert.ok(/"Items":\[\]/.test(got[0].text) && got[2].text === '[]', 'twice: so it is'); assert.equal(got[1].text.split('"Name"').length - 1, 1);
  fake.empty = false; fake.views = 3;
});
test('copies are made again behind once things settle, so the next Home does not wait: only those used lately, a few people a run, and not while the server is down', async () => {
  assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync'); await afresh(); const ada = homeApp(adaKept.AccessToken, {client: 'Odin'}), ben = homeApp(benKept.AccessToken), mine = `/Items?ParentId=${LIB}`, old = `/Items?ParentId=${LIB2}`, watchlist = `/Items?ParentId=${viewOf('all', 'custom.aiohub_rows.all.watchlist')}`;
  for (const path of [mine, old, `${mine}&StartIndex=20`, watchlist]) await ada(path); await ben(mine); await idle(); sql("UPDATE kept_people SET setup = (SELECT substr(value, 4, 16) FROM secrets s WHERE s.owner = kept_people.person AND s.kind = 'aiom')"); sql(`INSERT OR REPLACE INTO kept_people (hub, person, setup, made) SELECT p.hub, p.id, substr(s.value, 4, 16), 1 FROM people p JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'`);
  sql(`UPDATE kept SET used = used - ${3 * 86_400_000} WHERE ask = '/Items?ParentId=${LIB2}'`); const due = async () => (await owner('GET', '/api/state')).body.hub.jobs.keptDue;
  const runs = async () => {for (let n = 0; n < 8; n++) {await cron(); await idle();}};
  await runs(); later(4 * minute); await runs(); fake.homeAsked = []; await runs(); assert.deepEqual(fake.homeAsked, [], 'nothing moved, nothing asked'); assert.equal(await due(), 0);
  // She stops watching. Nothing while it is fresh; then hers are made again, and not the one unused for days, a later page, or her own list.
  await ada('/Sessions/Playing/Stopped', {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 10e7})}); fake.edition = 7; await runs(); assert.deepEqual(fake.homeAsked, []); assert.equal(await due(), 0);
  later(4 * minute); assert.equal(await due(), 1); fake.homeDown = 503; await runs(); assert.equal(await due(), 0, 'down: passed over for a while'); assert.ok(fake.homeAsked.length >= 1); sql('UPDATE kept_people SET again = 0'); assert.equal(await due(), 1, 'still due'); fake.homeDown = null; fake.homeAsked = [];
  await runs(); assert.deepEqual(fake.homeAsked, [mine], JSON.stringify(fake.homeAsked)); assert.equal(await due(), 0); assert.ok((await owner('GET', '/api/state')).body.hub.jobs.keptAt > Date.now() / 1000 - 120);
  // (Her finish may have had her picked for again, and her setup saved: a sign-in this copy of the Worker read before then is read anew first.)
  await ada(mine); await idle(); fake.homeWait = 3000; const got = await ada(mine); assert.match(got.how, /^kept/); assert.ok(got.name.startsWith('Ada 7') && got.name.includes('odin'), got.name); assert.ok(got.ms < 1000); fake.homeWait = 0;
  // Every setup saved: both are due, and made under the new one.
  const state = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, unreleased: !state.defaults.unreleased}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'}); await idle(); assert.equal(await due(), 0, 'not while it settles'); later(4 * minute); assert.equal(await due(), 2); fake.edition = 8; await runs(); assert.equal(await due(), 0);
  for (const [as, name] of [[ada, 'Ada 8'], [ben, 'Ben 8']]) {await as(mine); await idle(); const made = await as(mine); assert.match(made.how, /^kept/); assert.ok(made.name.startsWith(name), made.name);}
  // Past their age, gone.
  later(4 * 86_400_000); await cron(Date.UTC(2026, 0, 1, 3)); await idle(); assert.deepEqual(keptRows(), []);
  await afresh(); fake.home = null;
});
// A test's own start: copies and what is known of them gone, the two signed in anew.
const keptAnew = async () => {await afresh(); fake.mark = false; assert.deepEqual(await syncAll(), {state: 'ok'}); await idle(); adaKept = await signInAs('Ada'); benKept = await signInAs('Ben'); sql('DELETE FROM kept; DELETE FROM kept_people; DELETE FROM foryou_sync'); return [homeApp(adaKept.AccessToken), homeApp(benKept.AccessToken)];};
const settled = () => sql('UPDATE kept_people SET moved = 0, void = 0');
test('while the database takes no writes a tick never looks undone: what moved is remembered, and copies only stand in', async () => {
  const [ada, ben] = await keptAnew(), list = as => as(`/Items?ParentId=${LIB}`); for (const as of [ada, ben]) {await list(as); await idle(); assert.match((await list(as)).how, /^kept/);}
  // Reads answer, writes do not.
  sql('ALTER TABLE kept_people RENAME TO kept_people_was; CREATE VIEW kept_people AS SELECT * FROM kept_people_was');
  try {
    assert.equal((await ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST'})).status, 200); fake.edition = 2; const got = await list(ada); assert.deepEqual([got.how, got.name.split(' ')[1]], ['fresh', '2']);
    // Nobody else's either: what other running copies noted may be missing. They stand in all the same.
    assert.equal((await list(ben)).how, 'fresh'); fake.homeDown = 503; assert.match((await list(ben)).how, /^down/); fake.homeDown = null;
    // Eleven minutes on, writes still dead: hers waits for the answer, as her tick is remembered here; his is used again.
    const on = {headers: {'x-test-later': String(11 * minute)}}; assert.equal((await ada(`/Items?ParentId=${LIB}`, on)).how, 'fresh'); assert.equal((await ben(`/Items?ParentId=${LIB}`, on)).how, 'fresh', 'nor his, as writes are not taken');
  } finally {sql('DROP VIEW kept_people; ALTER TABLE kept_people_was RENAME TO kept_people'); fake.homeDown = null;}
  // Writes taken again, her tick's lost: remembered here, so hers waits for the answer; his is used again.
  // (Past the ten minutes the last try set: 11 minutes on was tried above.)
  const after = {headers: {'x-test-later': String(22 * minute)}}; assert.equal((await ada(`/Items?ParentId=${LIB}`, after)).how, 'fresh'); assert.match((await ben(`/Items?ParentId=${LIB}`, after)).how, /^kept/);
  await idle(); settled(); await list(ada); await idle(); settled(); await list(ada); await idle(); assert.match((await list(ada)).how, /^kept/);
});
test('what a person’s apps may have kept is bounded: known names and values only, in copies and in bytes, seen to at every write', async () => {
  const [ada] = await keptAnew(), me = adaKept.User.Id, never = ['Tags=mine', 'Genres=Drama', 'GenreIds=1', 'Years=1999', 'Studios=x', 'StudioIds=x', 'OfficialRatings=PG', 'Limit=abc', 'Limit=-1', 'SortBy=Anything', 'SortOrder=Up', 'Recursive=maybe', 'IncludeItemTypes=Movie,Whatever', 'IncludeItemTypes=movie', 'EnableImageTypes=Nope', 'ImageTypeLimit=ab', 'StartIndex=201', 'StartIndex=x', 'PresetViews=abc'];
  for (const ask of never) assert.equal((await ada(`/Items?ParentId=${LIB}&${ask}`)).how, null, ask);
  for (const parent of ['abc', 'x'.repeat(32), `${LIB},${LIB2}`]) assert.equal((await ada(`/Items?ParentId=${parent}`)).how, null, parent); await idle(); assert.deepEqual(keptRows(), []);
  // Said in another way, the same: the order of a list, a name AIOMetadata does not know, how many past what it gives, what the app's name holds.
  const same = [`Fields=Overview,Genres&Limit=500&IncludeItemTypes=Movie,Series`, 'fields=genres,OVERVIEW,Nonsense1&limit=2000&includeItemTypes=Series&includeItemTypes=Movie', 'Fields=Genres&Fields=Overview&Limit=9999&IncludeItemTypes=Movie,Series'];
  assert.equal((await ada(`/Items?ParentId=${LIB}&${same[0]}`)).how, 'fresh'); await idle(); for (const ask of same) assert.match((await ada(`/Items?ParentId=${LIB.replaceAll('-', '')}&${ask}`)).how, /^kept/, ask);
  assert.match((await homeApp(adaKept.AccessToken, {client: 'Str%0Aanéd'.replace('é', '%C3%A9')})(`/Items?ParentId=${LIB}&${same[0]}`)).how, /^kept/); assert.equal(keptRows().length, 1);
  // The apps' own requests, as their logs show them (docs/players.md), are all kept.
  for (const ask of [`/Items?userId=${me}&IncludeItemTypes=Movie,Series,Video,BoxSet&Fields=ProviderIds,Overview,Genres,Tags,Studios,SortName,DateCreated,DateLastMediaAdded,ChildCount,RecursiveItemCount,PrimaryImageAspectRatio,MediaStreams,Overview,People&EnableImages=true&EnableImageTypes=Primary,Backdrop,Thumb,Logo&EnableUserData=true&EnableTotalRecordCount=true&StartIndex=50&Limit=500&IsMissing=false&Recursive=false&ParentId=${LIB}`,
    `/Items?userId=${me}&IncludeItemTypes=Movie&Recursive=true&SortBy=DateCreated&SortOrder=Descending&Fields=ProviderIds,DateCreated,Genres,Overview,People&EnableImages=true&EnableImageTypes=Primary,Backdrop,Logo&Limit=100`, `/Items?userId=${me}&IncludeItemTypes=Movie&Recursive=true&ParentId=${LIB}&IsMissing=false&EnableUserData=true&ExcludeLocationTypes=Virtual&Fields=Tags&ImageTypes=Primary&EnableImages=true&ImageTypeLimit=1&EnableTotalRecordCount=false&StartIndex=0&Limit=3`,
    `/Users/${me}/Items?Recursive=true&EnableTotalRecordCount=false&IncludeItemTypes=Movie,Series,Video,MusicVideo&SortBy=SortName&SortOrder=Ascending&Limit=50&Fields=ProviderIds,UserData,DateCreated,PremiereDate&StartIndex=0&ParentId=${LIB}`, `/Shows/Upcoming?UserId=${me}&Limit=50&Fields=ProviderIds,PremiereDate&EnableUserData=false&EnableImages=false`,
    `/Items?userId=${me}&parentId=${LIB}&recursive=true&includeItemTypes=Movie&fields=Overview,Genres,ProviderIds,PremiereDate&imageTypeLimit=1&enableImageTypes=Primary,Backdrop,Logo&sortBy=DateCreated,SortName&sortOrder=Descending&startIndex=0&limit=20&enableTotalRecordCount=true`,
    `/Items?userId=${me}&startIndex=0&limit=36&recursive=true&sortOrder=Ascending&parentId=${LIB}&fields=PrimaryImageAspectRatio&fields=SortName&includeItemTypes=Movie&includeItemTypes=Series&sortBy=SortName`]) {await ada(ask); await idle(); assert.match((await ada(ask)).how, /^kept/, ask);}
  // In bytes: a megabyte each, and never over eight.
  sql('DELETE FROM kept'); fake.many = 3000; const sizes = () => sql("SELECT count(*) AS n, sum(octet_length(body)) AS bytes, max(octet_length(body)) AS most FROM kept WHERE person = 'ada'")[0];
  for (let n = 0; n < 12; n++) {await ada(`/Items?ParentId=${LIB}&Limit=${100 + n}`); await idle();} const held = sizes(); assert.ok(held.most > 800_000 && held.bytes <= 8_000_000 && held.n >= 6 && held.n < 12, JSON.stringify(held)); assert.ok(keptRows().some(row => row.ask.includes('Limit=100&')) && !keptRows().some(row => row.ask.includes('Limit=111&')), 'within one Home being opened, what is kept stays');
  sql(`UPDATE kept SET used = used - ${20 * minute}`); await ada(`/Items?ParentId=${LIB}&Limit=112`); await idle(); assert.ok(keptRows().some(row => row.ask.includes('Limit=112&')) && !keptRows().some(row => row.ask.includes('Limit=100&')), 'later, the ones used longest ago go'); assert.ok(sizes().bytes <= 8_000_000);
  // The site's budget (KEPT_MB) is shared among the people who used the hub lately, not everyone on it: a hundred more on it change nothing.
  const vars = set => fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)}), share = () => sql("SELECT octet_length(body) AS n FROM kept WHERE person = 'ada' AND ask LIKE '%Limit=5&%'")[0]?.n;
  sql(`INSERT INTO people (hub, id, grp, name, data, created, jf, invite, login) SELECT h.id, 'crowd' || j.value, 'mein', 'C', '{"rows":null,"settings":{},"can":{}}', 1, 'crowd' || j.value, 'crowd' || j.value, 'crowd' || j.value FROM hubs h, json_each('[${Array.from({length: 100}, (_, n) => n)}]') j`);
  await vars({KEPT_MB: '100'}); await ada(`/Items?ParentId=${LIB2}&Limit=5`); await idle(); assert.ok(sizes().bytes > 4_000_000, JSON.stringify(sizes()));
  // A hundred of them active: a megabyte each. What a Home being opened now has used stays, and a new one waits for room;
  sql(`INSERT INTO kept_people (hub, person, moved) SELECT h.id, 'crowd' || j.value, ${Date.now()} FROM hubs h, json_each('[${Array.from({length: 100}, (_, n) => n)}]') j`); later(6 * minute); fake.edition = 2;
  await ada(`/Items?ParentId=${LIB2}&Limit=5`); await idle(); assert.ok(keptRows().some(row => row.body.includes('Ada 1')) && !keptRows().some(row => row.body.includes('Ada 2')), 'waits');
  // used a while ago, they make room for it.
  sql(`UPDATE kept SET used = used - ${20 * minute}`);
  await ada(`/Items?ParentId=${LIB2}&Limit=5`); await idle(); assert.ok(sizes().bytes <= 1_000_000 && share() > 800_000, JSON.stringify(sizes())); assert.ok(keptRows()[0].body.includes('Ada 2'));
  // An answer larger than a share: not kept, and the one from before goes rather than be shown for days.
  fake.many = 4000; later(6 * minute); await ada(`/Items?ParentId=${LIB2}&Limit=5`); await idle(); assert.equal(share(), undefined); assert.deepEqual(keptRows(), []);
  sql("DELETE FROM people WHERE id LIKE 'crowd%'; DELETE FROM kept_people WHERE person LIKE 'crowd%'"); await vars({});
  // In copies: 150.
  fake.many = 1; sql(`DELETE FROM kept; INSERT INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, body) SELECT h.id, 'ada', 'x' || j.value, '/Items', 'x', 0, 0, 'x', 'all', 2, 1, j.value, 'x', 0, '{}' FROM hubs h, json_each('[${Array.from({length: 170}, (_, n) => n)}]') j`);
  await ada(`/Items?ParentId=${LIB}`); await idle(); assert.equal(sizes().n, 150);
});
test('for a minute after a setup is saved nothing its server says is kept, as it may still answer by the old one', async () => {
  const [ada] = await keptAnew(), list = () => ada(`/Items?ParentId=${LIB}`), state = (await owner('GET', '/api/state')).body.hub; await list(); await idle(); settled(); await list(); await idle(); assert.equal(keptRows().length, 1);
  assert.equal((await owner('PUT', '/api/hub', {...state, defaults: {...state.defaults, unreleased: !state.defaults.unreleased}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  // The old setup's answer, from the server that has not taken the new one in: given as now, never kept, not even to stand in.
  fake.edition = 66; for (let n = 0; n < 3; n++) {assert.equal((await list()).how, 'fresh'); await idle();} assert.ok(!keptRows().some(row => row.body.includes('Ada 66')), 'not kept'); fake.homeDown = 503; assert.equal((await list()).status, 503); fake.homeDown = null;
  later(2 * minute); fake.edition = 67; await list(); await idle(); assert.ok(keptRows().some(row => row.body.includes('Ada 67'))); assert.match((await list()).how, /^kept/);
  // And the two who are due wait for it too.
  assert.ok(sql("SELECT moved FROM kept_people WHERE person = 'ada'")[0].moved > 0);
});
test('after something they did, a row that is the same whatever they watch (Trending, Top Rated, a Services folder, the libraries) is there at once and asked for again behind, and only the rows that follow their watching (Recommended, For you) wait and are made again; with Watched titles left out everywhere, every row does, as before', async () => {
  const [ada] = await keptAnew(), me = adaKept.User.Id, due = async () => (await owner('GET', '/api/state')).body.hub.jobs.keptDue, runs = async () => {for (let n = 0; n < 8; n++) {await cron(); await idle();}};
  const hashed = said => {const hash = createHash('md5').update(said).digest(); hash[0] = 0xb2; return hash.toString('hex');}, dashedId = id => id.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  // As their apps know them (AIOMetadata 4.2.3, idsCodec.ts): a library by its catalog, a folder by its collection's id and its own.
  const rows = {trending: viewOf('movie', 'trakt.trending.movies'), top: dashedId(viewOf('series', 'tmdb.top_rated')), folder: hashed('boxset|57582437-4bcf-4241-a02e-b7d667fb7323|7283ac71-fdb0-4644-9198-091e48bf58e7'),
    recommended: viewOf('movie', 'custom.aiohub_rows.movie.recommended'), forYou: dashedId(viewOf('movie', 'custom.aiohub_rows.movie.foryou_because_m27205'))};
  const asks = {...Object.fromEntries(Object.entries(rows).map(([row, id]) => [row, `/Items?ParentId=${id}&Limit=20`])), views: '/UserViews'}, all = Object.keys(asks).sort(), following = ['forYou', 'recommended'];
  const which = path => Object.keys(rows).find(row => path.toLowerCase().replaceAll('-', '').includes(rows[row].replaceAll('-', ''))) ?? (/^\/userviews/i.test(path) ? 'views' : path);
  const editionOf = (row, name) => name.split(' ')[row === 'views' ? 2 : 1], asked = () => [...new Set(fake.homeAsked.map(which).filter(row => row in asks))].sort();
  // Each kept and settled, under the setup she has now and made again since (so only what she does makes them due).
  const ready = async () => {
    fake.edition = 1; for (const ask of Object.values(asks)) await ada(ask); await idle();
    sql("UPDATE kept_people SET moved = 0, void = 0, made = 1, setup = (SELECT substr(value, 4, 16) FROM secrets s WHERE s.hub = kept_people.hub AND s.owner = kept_people.person AND s.kind = 'aiom') WHERE person != ''"); sql('UPDATE kept SET at = at - 1000');
    for (const [row, ask] of Object.entries(asks)) assert.match((await ada(ask)).how, /^kept/, row); await idle(); assert.equal(await due(), 0);
  };
  const acts = {'a stop': () => ada('/Sessions/Playing/Stopped', {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 10e7})}), 'a tick': () => ada(`/Users/${me}/PlayedItems/${ITEM}`, {method: 'POST'})};
  await ready(); assert.deepEqual(Object.fromEntries(sql("SELECT ask, acts FROM kept WHERE person = 'ada'").map(row => [which(row.ask), row.acts])), {trending: 0, top: 0, folder: 0, views: 0, recommended: 1, forYou: 1}, 'what each copy says of itself');
  for (const [what, act] of Object.entries(acts)) {
    await ready(); fake.edition = 2; fake.homeAsked = []; assert.equal((await act()).status < 300, true, what);
    const got = {}; for (const [row, ask] of Object.entries(asks)) {const answer = await ada(ask); got[row] = [answer.how.split(' ')[0], editionOf(row, answer.name)];}
    assert.deepEqual(got, {trending: ['kept', '1'], top: ['kept', '1'], folder: ['kept', '1'], views: ['kept', '1'], recommended: ['fresh', '2'], forYou: ['fresh', '2']}, what);
    // The ones answered at once were asked for again behind, so the marks on their titles catch up by the next open.
    await idle(); assert.deepEqual(asked(), all, what); const next = await ada(asks.trending); assert.deepEqual([next.how.split(' ')[0], editionOf('trending', next.name)], ['kept', '2'], what); await idle();
  }
  // Made again behind once it is quiet: only what follows her watching.
  await ready(); fake.edition = 3; await acts['a stop'](); later(4 * minute); assert.equal(await due(), 1); fake.homeAsked = []; await runs();
  assert.deepEqual(asked(), following, 'made again: only what follows her watching'); assert.equal(await due(), 0);
  // Something moved and nothing of hers that follows it was used lately: nobody is due, nothing is asked.
  sql(`UPDATE kept SET used = used - ${3 * 86_400_000} WHERE acts = 1`); await acts['a stop'](); later(4 * minute); assert.equal(await due(), 0); fake.homeAsked = []; await runs(); assert.deepEqual(asked(), []); sql('DELETE FROM kept');
  // Watched titles left out everywhere (hers, or the hub's as she has none of her own; true is that too): every row waits, and every one is made again.
  for (const [whose, set, back] of [['hers', "UPDATE people SET data = json_set(data, '$.settings.hideWatched', 'everywhere') WHERE id = 'ada'", "UPDATE people SET data = json_remove(data, '$.settings.hideWatched') WHERE id = 'ada'"],
    ['the hub’s', "UPDATE hubs SET data = json_set(data, '$.defaults.hideWatched', json('true'))", "UPDATE hubs SET data = json_remove(data, '$.defaults.hideWatched')"]]) {
    const was = sql("SELECT data -> '$.defaults.hideWatched' AS hides FROM hubs")[0].hides; sql(set);
    try {
      await ready(); fake.edition = 4; fake.homeAsked = []; await acts['a stop']();
      for (const [row, ask] of Object.entries(asks)) {const answer = await ada(ask); assert.deepEqual([answer.how, editionOf(row, answer.name)], ['fresh', '4'], `${whose}: ${row}`);}
      await idle(); later(4 * minute); assert.equal(await due(), 1, whose); fake.homeAsked = []; await runs(); assert.deepEqual(asked(), all, `${whose}: every one made again`);
    } finally {sql(back); if (was !== null) sql(`UPDATE hubs SET data = json_set(data, '$.defaults.hideWatched', json('${was.replaceAll("'", "''")}'))`);}
  }
  // And with it as it was, Trending is at once again.
  await ready(); await acts['a stop'](); assert.match((await ada(asks.trending)).how, /^kept/); await idle();
});
test('made again behind, one row or one person never stops the rest, nor does an app’s odd name', async () => {
  const [, ben] = await keptAnew(), odd = homeApp(adaKept.AccessToken, {client: 'Od%0Ain%22'}), runs = async () => {for (let n = 0; n < 30 && (n < 8 || await due()); n++) {await cron(); await idle();}}, due = async () => (await owner('GET', '/api/state')).body.hub.jobs.keptDue;
  const more = ['b2aa0000-0000-4000-8000-000000000004', 'b2aa0000-0000-4000-8000-000000000005', 'b2aa0000-0000-4000-8000-000000000006', 'b2aa0000-0000-4000-8000-000000000007'], rows = [LIB, LIB2, 'b2aa0000-0000-4000-8000-000000000003'];
  for (const id of [...more, LIB, ...rows.slice(1)]) await odd(`/Items?ParentId=${id}`); await odd(`/Items?ParentId=${adaKept.User.Id}`); await ben(`/Items?ParentId=${LIB}`); await idle();
  // (One kept before app names were made plain, its name as an app sent it.)
  sql(`UPDATE kept SET app = 'od' || char(10) || 'in' WHERE ask = '/Items?ParentId=${more[0]}'`); sql("UPDATE kept_people SET setup = ''; UPDATE kept SET at = at - 1000"); fake.edition = 3; fake.homeAsked = []; fake.homeClients = [];
  // One of her rows always fails, and one is not there.
  fake.homeDown = rest => rest.includes(LIB2) ? 500 : rest.includes(rows[2]) ? 404 : null; later(4 * minute); await runs();
  assert.equal(await due(), 0); const by = who => Object.fromEntries(keptRows(who).map(row => [row.ask, /Ada|Ben/.test(row.body) ? / (\d) /.exec(row.body)[1] : row.body.slice(0, 80)]));
  assert.equal(by('ada')[`/Items?ParentId=${LIB}`], '3'); for (const id of more) assert.equal(by('ada')[`/Items?ParentId=${id}`], '3', id); assert.equal(by('ada')[`/Items?ParentId=${LIB2}`], '1', 'what was kept stays'); assert.equal(by('ada')[`/Items?ParentId=${rows[2]}`], '1', 'and of the one not there'); assert.equal(by('ben')[`/Items?ParentId=${LIB}`], '3');
  assert.ok(fake.homeClients.some(header => header?.includes('Client="od0ain22"') || header?.includes('Client="odin"')), JSON.stringify([...new Set(fake.homeClients)])); assert.ok(fake.homeClients.every(header => !/[\n\r]/.test(header ?? '')));
  // What is under the person's own id is asked for by their id there, as an app's own is (and kept without either).
  const [hers] = playerOf('Ada'); assert.ok(fake.homeAsked.includes(`/Items?ParentId=${hers}`), JSON.stringify(fake.homeAsked)); assert.ok(keptRows().some(row => row.ask === '/Items?ParentId=aiohub-me'));
  // Everything of hers fails: she is passed over for a while, and the next is done in the same run.
  fake.homeDown = (rest, uuid) => uuid === hers ? 503 : null; fake.edition = 4; sql("UPDATE kept_people SET setup = '', made = 0"); sql("UPDATE kept_people SET made = 1 WHERE person = 'ben'"); fake.homeAsked = []; await cron(); await runs();
  assert.equal(by('ben')[`/Items?ParentId=${LIB}`], '4'); assert.equal(by('ada')[`/Items?ParentId=${LIB}`], '3'); assert.equal(await due(), 0, 'for now'); const asked = fake.homeAsked.length; assert.ok(asked <= 8, `${asked}`); await runs(); assert.equal(fake.homeAsked.length, asked);
  fake.homeDown = null; sql('UPDATE kept_people SET again = 0'); assert.equal(await due(), 1); await runs(); assert.equal(by('ada')[`/Items?ParentId=${LIB}`], '4');
});
test('only a list with something in it is kept: an error said as a 200, or an empty list however it is put, leaves the copy; nor one that holds the marks', async () => {
  const [ada] = await keptAnew(), list = () => ada(`/Items?ParentId=${LIB}`);
  for (const body of [{error: 'no'}, {Items: null}, {TotalRecordCount: 0, StartIndex: 0, Items: []}]) {sql('DELETE FROM kept'); fake.body = body; await list(); await idle(); assert.deepEqual(keptRows(), [], JSON.stringify(body)); fake.body = null;}
  await list(); await idle();
  for (const body of [{error: 'no'}, {Items: null}, {TotalRecordCount: 0, StartIndex: 0, Items: []}]) {later(6 * minute); fake.body = body; assert.match((await list()).how, /^kept/); await idle(); assert.equal(keptRows().length, 1, JSON.stringify(body)); assert.match((await list()).name ?? '', /^Ada/); fake.body = null;}
  // Asked for first, as something moved: an error in a 200 is no answer, and the copy stands in.
  await ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST'}); fake.body = {error: 'no'}; assert.match((await list()).how, /^down/); fake.body = null;
  settled(); sql('DELETE FROM kept'); fake.mark = true; assert.ok((await list()).text.includes('{{aiohub:person}}')); await idle(); assert.deepEqual(keptRows(), []); fake.mark = false;
});
test('a 404, or any other no: the copy stands in and stays, until the row is gone for good', async () => {
  const [ada] = await keptAnew(), list = () => ada(`/Items?ParentId=${LIB}`), views = () => ada('/UserViews'), moved = () => ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST'}); await views(); await idle(); await list(); await idle(); assert.equal(sql("SELECT lib FROM kept WHERE ask LIKE '%ParentId%'")[0].lib, 1);
  for (const no of [404, 403, 400, 410]) {
    // Behind: what is kept stays. Asked for first: it stands in.
    later(6 * minute); fake.homeDown = no; assert.match((await list()).how, /^kept/); await idle(); assert.equal(keptRows().length, 2, `${no}`); await moved(); const got = await list(); assert.deepEqual([got.status, got.how.split(' ')[0]], [200, 'down'], `${no}`); assert.match((await views()).how, /^(down|kept)/); await idle(); assert.equal(keptRows().length, 2); fake.homeDown = null; settled();
  }
  // An outage of hours in which the libraries are a 404 too: it stands in all along.
  await list(); await views(); await idle(); sql('UPDATE kept SET gone = 0'); await moved(); fake.homeDown = 404; assert.match((await list()).how, /^down/); sql(`UPDATE kept SET gone = gone - ${5 * 3_600_000}, at = at - ${5 * 3_600_000} WHERE gone > 0; UPDATE kept SET at = at - ${5 * 3_600_000} WHERE views = 1`); await moved(); assert.match((await list()).how, /^down/, 'hours on, nothing answering'); assert.match((await views()).how, /^kept/, 'the libraries, the same whatever she does: at once, asked for again behind');
  // It answers: that is over. (A while on: the libraries, answered at once, are asked for again behind once the wait after the last
  // try that failed is over; a write here lets the test's Worker forget it, as minutes passing would.)
  fake.homeDown = null; sql('UPDATE kept SET doubt = doubt'); await list(); await views(); await idle(); assert.deepEqual(sql('SELECT gone FROM kept').map(row => row.gone), [0, 0]);
  // Only this row, again hours later, with the libraries answering: it is gone, and the app is told.
  fake.homeDown = rest => rest.includes('ParentId') ? 404 : null; await moved(); assert.match((await list()).how, /^down/); await views(); await idle(); assert.match((await list()).how, /^down/, 'not yet'); sql(`UPDATE kept SET gone = gone - ${4 * 3_600_000} WHERE gone > 0`); await views(); await idle(); await moved(); const gone = await list(); assert.deepEqual([gone.status, gone.how], [404, 'fresh']); await idle(); assert.equal(keptRows().length, 1);
  // Its library no longer among their libraries, which answered since: at once.
  fake.homeDown = null; settled(); await list(); await idle(); assert.equal(keptRows().length, 2); fake.noLibrary = true; later(6 * minute); await views(); await idle(); fake.homeDown = rest => rest.includes('ParentId') ? 404 : null; await moved(); const left = await list(); assert.equal(left.status, 404); await idle(); assert.equal(keptRows().length, 1); fake.homeDown = null; fake.noLibrary = false;
});
// Pages past Home as the apps ask for them (models of Strand, Odin, Nuvio and Streamyfin, 1 to 4 Dec): Continue Watching both ways, Next Up,
// a title at its address (both ways, the same copy) and by its id, a show's seasons and its episodes.
const pagesOf = me => [`/Users/${me}/Items/Resume?IncludeItemTypes=Movie,Episode,Video,MusicVideo&Limit=20&Fields=ProviderIds,UserData,DateCreated,PremiereDate&StartIndex=0`, `/UserItems/Resume?userId=${me}&Limit=24&MediaTypes=Video`,
  `/Shows/NextUp?UserId=${me}&Limit=20&Fields=ProviderIds,UserData&EnableResumable=false&EnableRewatching=true`, `/Items/${PAGE}?userId=${me}`, `/Users/${me}/Items/${PAGE.replace(/-/g, '')}`,
  `/Items?UserId=${me}&Ids=${PAGE}&Fields=Overview,People&EnableUserData=true&Limit=1`, `/Shows/${PAGE_SHOW}/Seasons?userId=${me}`, `/Shows/${PAGE_SHOW}/Episodes?UserId=${me}&SeasonNumber=1&Fields=ProviderIds,MediaStreams,UserData`];
const pageRows = (who = 'ada') => sql(`SELECT id, ask, at, body FROM kept WHERE person = '${who}' AND down = 1 ORDER BY ask`);
test('pages past Home (Continue Watching, Next Up, a title, its seasons and episodes) are asked for every time while her server answers, and kept as they come: hers alone, without the versions, written only when they change', async () => {
  const [ada, ben] = await keptAnew(); fake.pastHome = true; const me = adaKept.User.Id, pages = pagesOf(me);
  for (const path of pages) {const got = await ada(path); assert.deepEqual([got.status, got.how, got.name?.split(' ').slice(0, 2).join(' ')], [200, 'fresh', 'Ada 1'], path);}
  // One copy for a title at either address.
  await idle(); assert.deepEqual(pageRows().map(row => row.ask.split('?')[0]).sort(), ['/Items', `/Items/${PAGE.replace(/-/g, '')}`, `/Shows/${PAGE_SHOW.replace(/-/g, '')}/Episodes`, `/Shows/${PAGE_SHOW.replace(/-/g, '')}/Seasons`, '/Shows/NextUp', '/UserItems/Resume', '/UserItems/Resume'].sort());
  // Never answered from its copy while the server answers, however soon after.
  fake.edition = 2; for (const path of pages) {const got = await ada(path); assert.deepEqual([got.how, got.name?.split(' ')[1]], ['fresh', '2'], path);}
  // The title as it comes has its versions; what is kept has none, nor their addresses or tracks, nor anything of her setup or sign-in.
  assert.ok((await ada(pages[3])).text.includes('debrid.test')); await idle();
  for (const row of pageRows()) for (const secret of ['MediaSources', 'MediaStreams', 'debrid.test', 'subs.test', playerOf('Ada')[0], `aiom-token-${playerOf('Ada')[0]}`, adaKept.AccessToken, BASE, at(), me]) assert.ok(!row.body.includes(secret), `${row.ask} holds ${secret}`);
  assert.ok(pageRows().every(row => row.body.includes('Ada 2')));
  // The same answer an hour on writes nothing; over six hours on, it is written once, to say it is still so.
  const times = () => pageRows().map(row => row.at), was = times(); later(3_600_000); const hour = times(); for (const path of pages) await ada(path); await idle(); assert.deepEqual(times(), hour, 'nothing written');
  later(6 * 3_600_000); for (const path of pages) await ada(path); await idle(); assert.ok(times().every(at => at > Date.now() - minute), JSON.stringify([was, times()]));
  // Hers alone: Ben's are his; asked for in his name, Ada's request is passed on and nothing is kept.
  assert.equal((await ben(pages[3].replace(me, benKept.User.Id))).name.split(' ')[0], 'Ben'); await idle(); assert.equal(pageRows('ben').length, 1);
  assert.equal((await ada(`/Users/${benKept.User.Id}/Items/${PAGE}`)).how, null); assert.equal((await ada(`/Users/${benKept.User.Id}/Items/Resume`)).how, null); await idle(); assert.equal(pageRows().length, 7);
  // Their server is asked without waiting to hear of the copy: with the database 900 ms slow, the answer comes in the server's time;
  // down, the copy still stands in once heard of.
  for (const path of [pages[0], pages[3], pages[7]]) {const got = await ada(path, {headers: {'x-test-slow': '900'}}); assert.equal(got.how, 'fresh', path); assert.ok(got.ms < 450, `${path}: ${got.ms} ms`);}
  fake.homeDown = 503; for (const path of [pages[0], pages[3]]) {const got = await ada(path, {headers: {'x-test-slow': '900'}}); assert.equal(got.how?.split(' ')[0], 'down', path); assert.ok(got.ms >= 850, `${got.ms} ms`);} fake.homeDown = null; await idle();
  // Never live TV or a playlist.
  for (const type of ['TvChannel', 'Playlist']) {fake.pageType = type; assert.equal((await ada(`/Items/${PAGE.replace('0a0000', '0d0000')}?userId=${me}`)).how, 'fresh'); await idle(); assert.equal(pageRows().length, 7, type);} fake.pageType = null;
  // Down, Ben has only his own: Next Up, never kept for him, fails as it did.
  fake.homeDown = 503; assert.equal((await ben(pages[2].replace(me, benKept.User.Id))).status, 503); assert.match((await ben(pages[3].replace(me, benKept.User.Id))).text, /"Name":"Ben/); fake.homeDown = null; fake.pastHome = false;
});
test('while her server is down a page past Home stands in: no answer, an error, a page, a 404 where her server never says one; a title’s 404 only for a day after its copy; an empty show stands in, an empty Continue Watching is so; the Servers card hears of it', async () => {
  const [ada] = await keptAnew(); fake.pastHome = true; const me = adaKept.User.Id, pages = pagesOf(me), title = path => path.includes(PAGE) || path.includes(PAGE.replace(/-/g, ''));
  for (const path of pages) await ada(path); await idle(); fake.edition = 2; later(minute);
  for (const how of ['cut', 503, 'page', 404]) {fake.homeDown = how; for (const path of pages) {const got = await ada(path); assert.deepEqual([got.status, got.how?.split(' ')[0], got.name?.split(' ')[1]], [200, 'down', '1'], `${how} ${path}`);}}
  // Noted for the Servers card, apart from a Home's.
  await idle(); const noted = sql("SELECT stood, opened FROM kept_people WHERE person = ''")[0]; assert.ok(noted.opened > Date.now() / 1000 - 120 && !noted.stood, JSON.stringify(noted));
  sql(`INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) SELECT id, 'aiometadata', ${noted.opened - 300}, ${noted.opened + 60}, 30, 40, 5 FROM hubs`);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.trouble.filter(span => span.since === noted.opened - 300).map(span => [span.server, !!span.stood, !!span.opened]), [['aiometadata', false, true]]); sql(`DELETE FROM server_trouble WHERE started = ${noted.opened - 300}`);
  // Copies over a day old: a title's 404 reaches the app (the title may really be gone); every other page stands in, and so does a
  // title for anything else.
  later(25 * 3_600_000); for (const path of pages) {const got = await ada(path); assert.deepEqual([got.status, got.how?.split(' ')[0]], title(path) ? [404, 'fresh'] : [200, 'down'], path);}
  fake.homeDown = 503; for (const path of pages) assert.equal((await ada(path)).how?.split(' ')[0], 'down', path);
  // Over three days old, nothing stands in.
  later(2 * 86_400_000); for (const path of pages) assert.equal((await ada(path)).status, 503, path);
  // Nothing in it: a show with no seasons or episodes, or none of the titles asked for, is her server failing, and the copy stands in;
  // Continue Watching and Next Up with nothing in them are passed on as so, and their copies stay until something of hers moved since.
  const ownRows = () => pageRows().filter(row => /Resume|NextUp/.test(row.ask)).length;
  fake.homeDown = null; fake.edition = 3; for (const path of pages) await ada(path); await idle(); fake.empty = true;
  for (const path of pages) {const got = await ada(path), real = /Resume|NextUp/.test(path); assert.deepEqual([got.status, got.how?.split(' ')[0], /"Name"/.test(got.text)], real ? [200, 'fresh', false] : [200, title(path) && !path.includes('Ids=') ? 'fresh' : 'down', true], path);}
  await idle(); assert.equal(ownRows(), 3, 'nothing moved: kept for an outage');
  await ada(`/Users/${me}/PlayedItems/${PAGE_EP}`, {method: 'POST'}); for (const path of pages.slice(0, 3)) assert.equal((await ada(path)).how, 'fresh', path); await idle(); assert.equal(ownRows(), 0, 'moved since: so');
  // A 404, then the same answer as before: what it said is over, so a 404 hours on, while the libraries answer, still finds the copy.
  fake.empty = false; await ada('/UserViews'); fake.homeDown = 404; assert.match((await ada(pages[6])).how, /^down/); await idle(); fake.homeDown = null; assert.equal((await ada(pages[6])).how, 'fresh'); await idle();
  sql(`UPDATE kept SET gone = CASE gone WHEN 0 THEN 0 ELSE gone - ${4 * 3_600_000} END`); await ada('/UserViews'); await idle(); fake.homeDown = 404;
  const again = await ada(pages[6]); assert.deepEqual([again.status, again.how?.split(' ')[0]], [200, 'down']); fake.homeDown = null; fake.pastHome = false;
  await idle(); sql(`DELETE FROM plays WHERE replace(item, '-', '') = '${PAGE_EP.replace(/-/g, '')}'; DELETE FROM sittings WHERE replace(item, '-', '') = '${PAGE_EP.replace(/-/g, '')}'`);
});
test('a page standing in says where she got to as the hub last heard it: a spot or a finish heard since its copy was made, never the older one', async () => {
  const [ada] = await keptAnew(); fake.pastHome = true; const resume = pagesOf(adaKept.User.Id)[0], item = async () => JSON.parse((await ada(resume)).text).Items[0].UserData;
  await ada(resume); await idle(); later(10 * minute); fake.homeDown = 503;
  assert.deepEqual((await item()).PlaybackPositionTicks, 100e7, 'nothing heard since');
  // Heard since: 25 minutes into a 50-minute episode.
  sql(`INSERT INTO plays (hub, person, item, title, position, duration, device, playing, updated) SELECT id, 'ada', '${PAGE_EP.replace(/-/g, '')}', 'Kept show', 1500, 3000, 'Strand · Mac', 0, unixepoch() FROM hubs`);
  let got = await item(); assert.deepEqual([got.PlaybackPositionTicks, got.PlayedPercentage, got.Played], [1500e7, 50, false]);
  // Left at its end (a tick, or played through): watched, with no spot.
  sql("UPDATE plays SET position = 3000 WHERE title = 'Kept show'"); got = await item(); assert.deepEqual([got.PlaybackPositionTicks, got.PlayedPercentage, got.Played], [0, undefined, true]);
  // Heard before the copy was made: the copy's own.
  sql("UPDATE plays SET position = 2000, updated = unixepoch() - 7200 WHERE title = 'Kept show'"); assert.deepEqual((await item()).PlaybackPositionTicks, 100e7);
  // While the server answers, its answer as it came.
  sql("UPDATE plays SET updated = unixepoch() WHERE title = 'Kept show'"); fake.homeDown = null; assert.deepEqual((await item()).PlaybackPositionTicks, 100e7);
  sql("DELETE FROM plays WHERE title = 'Kept show'"); fake.pastHome = false;
});
test('pages past Home are a few a person: at most sixty, a third of her share of bytes, and they go before any of her Home', async () => {
  const [ada] = await keptAnew(); fake.pastHome = true; const me = adaKept.User.Id, id = n => `a1110100-0000-0000-0100-ffff${(0x10000 + n).toString(16).padStart(8, '0')}`;
  const home = () => sql("SELECT ask FROM kept WHERE person = 'ada' AND down = 0").length, pages = () => sql("SELECT count(*) AS n, coalesce(sum(octet_length(body)), 0) AS bytes FROM kept WHERE person = 'ada' AND down = 1")[0];
  for (const path of ['/UserViews', `/Items?ParentId=${LIB}`, `/Items?ParentId=${LIB2}`]) await ada(path); await idle();
  // Seventy titles opened: the sixty opened last.
  for (let n = 0; n < 70; n++) {await ada(`/Items/${id(n)}?userId=${me}`); await idle();}
  assert.equal(pages().n, 60); assert.equal(home(), 3); const kept = sql("SELECT ask FROM kept WHERE person = 'ada' AND down = 1").map(row => row.ask);
  assert.ok(!kept.includes(`/Items/${id(9).replace(/-/g, '')}`) && kept.includes(`/Items/${id(10).replace(/-/g, '')}`) && kept.includes(`/Items/${id(69).replace(/-/g, '')}`));
  // In bytes: a third of her share (here 3 MB, so 1 MB), the ones used longest ago going.
  const vars = set => fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)}); await vars({KEPT_MB: '3'}); fake.overview = 300_000; sql(`UPDATE kept SET used = used - ${20 * minute} WHERE down = 1`);
  for (let n = 0; n < 6; n++) {await ada(`/Items/${id(100 + n)}?userId=${me}`); await idle();} assert.ok(pages().bytes <= 1_000_000 && pages().bytes > 600_000, JSON.stringify(pages()));
  assert.ok(sql("SELECT ask FROM kept WHERE person = 'ada' AND down = 1").some(row => row.ask.includes(id(105).replace(/-/g, ''))));
  // Her share full: pages past Home go before any of her Home's.
  sql(`UPDATE kept SET used = used - ${20 * minute}`); fake.many = 4500; for (const path of [`/Items?ParentId=${LIB}&Limit=50`, `/Items?ParentId=${LIB2}&Limit=50`]) {await ada(path); await idle();}
  assert.equal(home(), 5); assert.ok(pages().n < 3, JSON.stringify(pages())); assert.ok(sql("SELECT sum(octet_length(body)) AS n FROM kept WHERE person = 'ada'")[0].n <= 3_000_000);
  await vars({}); fake.many = 1; fake.overview = 10; fake.pastHome = false;
});
test('a paused player, or one left open, is not something moving; a route the server does not have changed nothing; a second’s worth is noted once', async () => {
  const [ada] = await keptAnew(), movedAt = () => sql("SELECT moved FROM kept_people WHERE person = 'ada'")[0]?.moved ?? 0, report = (at, paused) => ada('/Sessions/Playing/Progress', {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: at * 1e7, IsPaused: paused})});
  const at = (ms, paused, minutes) => ada('/Sessions/Playing/Progress', {method: 'POST', headers: {'x-test-later': String(minutes * minute)}, body: JSON.stringify({ItemId: ITEM, PositionTicks: ms * 1e7, IsPaused: paused})});
  await at(100, false, 0); await idle(); const first = movedAt(); assert.ok(first > 0);
  await at(160, false, 1.1); await idle(); const second = movedAt(); assert.ok(second > first, 'a minute on, further in');
  await at(160, true, 2.2); await at(160, false, 3.3); await idle(); assert.equal(movedAt(), second, 'paused, then left open: standing still');
  await at(400, false, 4.4); await idle(); assert.ok(movedAt() > second, 'and on again'); await pause(1100); const noted = movedAt();
  assert.equal((await ada(`/Users/${adaKept.User.Id}/FavoriteItems/nothing-here`, {method: 'POST', headers: {'x-test-later': String(5 * minute)}})).status, 404); await idle(); assert.equal(movedAt(), noted);
  await pause(1100); const act = () => ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST', headers: {'x-test-later': String(6 * minute)}}); await act(); const one = movedAt(); assert.ok(one > noted); await act(); await act(); assert.equal(movedAt(), one, 'within the second'); await pause(1100); await act(); assert.ok(movedAt() > one);
});
test('a copy that may not be used any more as the server gives up does not stand in; a slow database holds nobody up; a sign-in from before a save keeps nothing', async () => {
  const [ada] = await keptAnew(), list = (init = {}) => ada(`/Items?ParentId=${LIB}`, init), me = adaKept.User.Id; await list(); await idle(); assert.match((await list()).how, /^kept/);
  // The limit changes while the server takes its time to fail.
  await ada(`/Users/${me}/PlayedItems/${ITEM}`, {method: 'POST'}); fake.homeDown = 503; fake.homeWait = 1500; const waiting = list(); await pause(500); await setPerson('ada', who => ({settings: {...who.settings, limit: 'kids'}})); assert.equal((await waiting).status, 503); await setPerson('ada', who => {const settings = {...who.settings}; delete settings.limit; return {settings};}); fake.homeDown = null; fake.homeWait = 0;
  // The database slow to say: the answer is asked for instead.
  assert.deepEqual(await syncAll(), {state: 'ok'}); await idle(); settled(); await list(); await idle(); settled(); await list(); await idle(); assert.match((await list()).how, /^kept/); const began = Date.now(), got = await list({headers: {'x-test-slow': '8000'}}); assert.equal(got.how, 'fresh'); assert.ok(Date.now() - began < 4000, `${Date.now() - began} ms`);
  // Asked for behind twice over: the same answer as the copy that was there never freshens another.
  await idle(); fake.edition = 1; sql('DELETE FROM kept'); await list(); await idle(); later(6 * minute); fake.homeWait = 1200; await list(); await pause(300); sql("UPDATE kept SET hash = 'another', body = replace(body, 'Ada', 'Zed')"); const at = keptRows()[0].at; await idle(); assert.equal(keptRows()[0].at, at); fake.homeWait = 0;
  // Her setup saved elsewhere, this copy of the Worker still holding the sign-in from before: nothing is kept of that answer, and the next is asked for anew.
  sql('DELETE FROM kept'); await list(); await idle(); const value = sql("SELECT value FROM secrets WHERE owner = 'ada' AND kind = 'aiom'")[0].value; sql(`UPDATE secrets SET value = 'v1.ZZZZ' || substr(value, 8) WHERE owner = 'ada' AND kind = 'aiom'; DELETE FROM kept`);
  await list(); await idle(); assert.deepEqual(keptRows(), []); await list(); await idle(); assert.equal(keptRows().length, 1); sql(`UPDATE secrets SET value = '${value}' WHERE owner = 'ada' AND kind = 'aiom'; DELETE FROM kept; DELETE FROM kept_people`);
  // Past their age they go in any run, whatever else it has to do.
  await list(); await idle(); await list(); await idle(); assert.equal(keptRows().length, 1); sql(`UPDATE kept SET at = at - ${4 * 86_400_000}; INSERT INTO foryou_sync (hub, at, tries) SELECT id, unixepoch() - 900, 0 FROM hubs WHERE true ON CONFLICT DO NOTHING`); await cron(Date.UTC(2026, 0, 1, 3)); await idle(); assert.deepEqual(keptRows(), []);
  assert.deepEqual(await syncAll(), {state: 'ok'}); sql('DELETE FROM foryou_sync'); await afresh(); fake.home = null;
});
test('a running copy that wrote nothing lately finds out whether writes are taken before it answers from a copy at once', async () => {
  const [ada, ben] = await keptAnew(), list = as => as(`/Items?ParentId=${LIB}`); for (const as of [ada, ben]) {await list(as); await idle(); assert.match((await list(as)).how, /^kept/);}
  // As a copy of the Worker that has written nothing (what this one knows let go): what another copy failed to note it cannot know, so it tries.
  sql('DELETE FROM kept WHERE 0'); sql('ALTER TABLE kept_people RENAME TO kept_people_was; CREATE VIEW kept_people AS SELECT * FROM kept_people_was');
  try {assert.equal((await list(ben)).how, 'fresh'); fake.homeDown = 503; assert.match((await list(ben)).how, /^down/);}
  finally {sql('DROP VIEW kept_people; ALTER TABLE kept_people_was RENAME TO kept_people'); fake.homeDown = null;}
  // It tries again some minutes on, and they are taken.
  assert.equal((await list(ben)).how, 'fresh'); assert.match((await ben(`/Items?ParentId=${LIB}`, {headers: {'x-test-later': String(11 * minute)}})).how, /^kept/);
});
test('copies are made again only in a run nothing else needed: a ready-made row due, someone’s copies due, the row first', async () => {
  const [ada] = await keptAnew(); await ada(`/Items?ParentId=${LIB}`); await idle(); sql("UPDATE kept_people SET setup = 'x', moved = 1, made = 0; UPDATE kept SET at = at - 1000");
  sql("INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, '#hub', 'titles', 1, '{\"next\":0}' FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET at = 1, items = '{\"next\":0}'"); const titlesAt = () => sql("SELECT at FROM rows_cache WHERE kind = 'titles'")[0].at;
  fake.homeAsked = []; for (let n = 0; n < 10 && titlesAt() === 1; n++) {await cron(); await idle(); if (titlesAt() === 1) assert.deepEqual(fake.homeAsked, [], 'not before the row');}
  assert.ok(titlesAt() > 1); for (let n = 0; n < 40 && !fake.homeAsked.length; n++) {await cron(); await idle();} assert.deepEqual(fake.homeAsked, [`/Items?ParentId=${LIB}`]);
});
test('copies go three days after they were last used, and what moved of someone with them; the libraries go by the same app’s whole list', async () => {
  const [ada] = await keptAnew(), odin = homeApp(adaKept.AccessToken, {client: 'Odin'}); await ada('/UserViews'); await ada(`/Items?ParentId=${LIB}`); await idle(); assert.equal(sql("SELECT lib FROM kept WHERE ask LIKE '%ParentId%'")[0].lib, 1);
  // Another app's own libraries say nothing of it: the same list from an app whose libraries were never asked for is not known to be one.
  await odin(`/Items?ParentId=${LIB}`); await idle(); assert.equal(sql("SELECT lib FROM kept WHERE ask LIKE '%ParentId%' AND app = 'odin'")[0].lib, 0); sql("DELETE FROM kept WHERE app = 'odin'");
  // Another app's libraries, or a page of them, without it: nothing is said by them.
  fake.noLibrary = true; await odin('/UserViews'); await ada('/UserViews?Limit=1'); await idle(); fake.noLibrary = false; settled();
  await ada(`/Users/${adaKept.User.Id}/PlayedItems/${ITEM}`, {method: 'POST'}); fake.homeDown = rest => rest.includes('ParentId') ? 404 : null; assert.match((await ada(`/Items?ParentId=${LIB}`)).how, /^down/); await idle(); assert.equal(keptRows().filter(row => row.ask.includes('ParentId')).length, 1); fake.homeDown = null;
  // Asked for again and again behind, but by no app for three days: gone at the hour; and someone's line with nothing in three days.
  settled(); sql(`UPDATE kept SET used = used - ${3 * 86_400_000 + minute}; UPDATE kept_people SET moved = ${Date.now() - 3 * 86_400_000 - minute}, made = 1 WHERE person = 'ada'`); await cron(Date.UTC(2026, 0, 1, 3)); await idle();
  assert.deepEqual(keptRows(), []); assert.deepEqual(sql("SELECT person FROM kept_people WHERE person = 'ada'"), []);
});
// The copies due to be made again are read from kept_people alone (worker/kept.ts, DUE), so everyone with a copy has a line there.
test('everyone with a copy has a line there to be made again by: written with the first copy, kept at the hour while a copy is, and due as having none was', async () => {
  const [ada] = await keptAnew(), due = async () => (await owner('GET', '/api/state')).body.hub.jobs.keptDue, line = () => sql("SELECT moved, made, setup FROM kept_people WHERE person = 'ada'");
  await ada(`/Items?ParentId=${LIB}`); await idle(); assert.deepEqual(line(), [{moved: 0, made: 0, setup: ''}], 'written with her first copy, nothing noted');
  assert.equal(await due(), 1, 'never made again behind: due, as with no line before');
  // Nothing of hers noted for four days, her copy used today: at the hour her line stays, and nothing is due.
  const old = Date.now() - 4 * 86_400_000; sql(`UPDATE kept_people SET moved = ${old}, made = ${old}, setup = (SELECT substr(value, 4, 16) FROM secrets WHERE owner = 'ada' AND kind = 'aiom') WHERE person = 'ada'`);
  await cron(Date.UTC(2026, 0, 1, 3)); await idle(); assert.equal(line().length, 1); assert.equal(keptRows().length, 1); assert.equal(await due(), 0);
});
// A place picked anew is a library no app has asked for yet (worker/kept.ts, picked): its row is kept ahead, as her app asked for the one it
// replaced, once the pick's setup is saved and has settled; the first open is answered from it.
test('a For you or Right now row picked anew is kept ahead: once its setup is saved and settled, its first open is answered from a copy, made as her app asked for the row it replaced', async () => {
  const [ada] = await keptAnew(), me = adaKept.User.Id, note = () => sql("SELECT items FROM rows_cache WHERE person = 'ada' AND kind = 'kept_picked'");
  const dashed = hex => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`, views = () => fyOf('Ada').map(item => dashed(viewOf(item.type, item.id)));
  const row = id => `/Users/${me}/Items?ParentId=${id}&Limit=20&Fields=Overview`, before = views(); assert.ok(before.length >= 2, JSON.stringify(before));
  for (const id of before) assert.equal((await ada(row(id))).how, 'fresh'); await idle();
  // She stops the kinds her rows hold: picked for anew by the next run (a change, pickChanged), noted with the pick, and made ahead once
  // her setup is saved and quiet.
  const kinds = [...new Set(Object.values(picksOf('ada') ?? {}).map(pick => pick.kind))], changed = () => sql("SELECT 1 FROM rows_cache WHERE person = 'ada' AND kind = 'foryou_changed'").length;
  await setPerson('ada', me => ({settings: {...me.settings, forYouOff: kinds}})); for (let n = 0; n < 8 && changed(); n++) {await cron(); await idle();}
  assert.equal(changed(), 0, 'picked'); await settle(Date.UTC(2026, 0, 1, 3)); const picked = views().filter(id => !before.includes(id));
  assert.ok(picked.length >= 1, 'some place picked anew'); assert.ok(picked.every(id => note()[0]?.items.includes(id)), JSON.stringify(note()));
  fake.homeAsked = []; later(4 * minute); for (let n = 0; n < 40 && note().length; n++) {await cron(); await idle();}
  assert.deepEqual(note(), [], 'made, and the note let go'); for (const id of picked) assert.ok(fake.homeAsked.some(ask => ask.includes(`ParentId=${id}`)), `${id} asked ahead`);
  // Each kept as last used when the row it replaced was, not now: no app has opened it yet.
  const used = id => sql(`SELECT used FROM kept WHERE ask LIKE '%ParentId=${id}%'`).map(one => one.used), last = Math.max(...before.flatMap(used));
  for (const id of picked) assert.deepEqual(used(id), [last], id);
  // Her app opens Home (its first request reads her sign-in anew after the save), then the new rows: each at once, from its copy.
  fake.homeWait = 3000; await ada('/UserViews');
  for (const id of picked) {const got = await ada(row(id)); assert.match(got.how, /^kept/, id); assert.ok(got.ms < 1000, `${got.ms} ms`);}
  fake.homeWait = 0;
  // Her apps unused for three days: her next pick (her kinds back) is noted, and nothing of hers is made again or ahead.
  sql(`UPDATE kept SET used = used - ${3 * 86_400_000} WHERE person = 'ada'`);
  await setPerson('ada', me => {const {forYouOff: _, ...settings} = me.settings; return {settings};}); for (let n = 0; n < 8 && changed(); n++) {await cron(); await idle();} await settle(Date.UTC(2026, 0, 1, 3));
  fake.homeAsked = []; later(4 * minute); for (let n = 0; n < 10; n++) {await cron(); await idle();}
  assert.deepEqual(fake.homeAsked.filter(ask => ask.includes('ParentId=')), [], 'unused for days: nothing asked'); sql("DELETE FROM rows_cache WHERE kind = 'kept_picked'");
});
test('all copies together keep within the site’s budget (KEPT_MB), the ones used longest ago going, whoever’s', async () => {
  const [ada, ben] = await keptAnew(), vars = set => fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)}); fake.many = 2000;
  for (const [n, as] of [ada, ben, ada].entries()) {await as(`/Items?ParentId=${LIB}&Limit=${50 + n}`); await idle(); sql(`UPDATE kept SET used = used - ${(3 - n) * minute} WHERE ask LIKE '%Limit=${50 + n}&%'`);}
  const total = () => sql('SELECT sum(octet_length(body)) AS n FROM kept')[0].n ?? 0; assert.ok(total() > 1_000_000);
  await vars({KEPT_MB: '1'}); await cron(Date.UTC(2026, 0, 1, 3)); await idle(); await vars({});
  assert.ok(total() <= 1_000_000, `${total()}`); assert.deepEqual(sql('SELECT person, ask FROM kept').map(row => `${row.person} ${/Limit=(\d+)/.exec(row.ask)[1]}`), ['ada 52']); fake.many = 1;
});
test('two players standing still on two devices are nothing moving, however they take turns', async () => {
  const [ada] = await keptAnew(), other = homeApp((await signInAs('Ada', 'kept-other')).AccessToken, {deviceId: 'kept-other'}), movedAt = () => sql("SELECT moved FROM kept_people WHERE person = 'ada'")[0]?.moved ?? 0;
  const at = (as, ms, minutes) => as('/Sessions/Playing/Progress', {method: 'POST', headers: {'x-test-later': String(minutes * minute)}, body: JSON.stringify({ItemId: ITEM, PositionTicks: ms * 1e7, IsPaused: true})});
  await at(ada, 100, 0); await at(other, 900, 1.1); await idle(); const still = movedAt(); assert.ok(still > 0);
  for (let n = 2; n < 6; n++) {await at(n % 2 ? other : ada, n % 2 ? 900 : 100, n * 1.1); await idle();} assert.equal(movedAt(), still);
  adaKept = await signInAs('Ada');
});
test('the same list asked for again while the first is on its way is one call to their server, each app with its own sign-in; never across something they did, and the call goes on when the first app hangs up', async () => {
  const [ada] = await keptAnew(), twin = await signInAs('Ada', 'kept-twin'), there = BASE.replace('127.0.0.1', 'localhost'), other = homeApp(twin.AccessToken, {deviceId: 'kept-twin', base: there}), me = adaKept.User.Id, list = `/Items?ParentId=${LIB}&Limit=20`;
  // Odin asks for the libraries and the newest titles twice as it opens: one call, and each answer is its own app's (the hub's address as it
  // asked). (Answers that hold a sign-in, so none is kept and each goes to their server.)
  fake.homeWait = 800; fake.secret = true;
  const three = await Promise.all([ada(list), ada(list), other(list)]); assert.deepEqual(three.map(got => [got.status, got.how]), [[200, 'fresh'], [200, 'fresh'], [200, 'fresh']]); assert.equal(fake.homeAsked.length, 1, 'one call');
  assert.ok(three[0].text.includes(BASE + at()) && !three[0].text.includes(there), 'her own'); assert.ok(three[2].text.includes(there + at()) && !three[2].text.includes(BASE), 'the other app’s own');
  // A tick while the first is on its way: the next asks anew.
  await idle(); fake.homeAsked = []; const first = ada(list); await pause(300); assert.ok((await ada(`/Users/${me}/PlayedItems/${ITEM}`, {method: 'POST'})).status < 300); const second = ada(list);
  assert.deepEqual((await Promise.all([first, second])).map(got => got.status), [200, 200]); assert.equal(fake.homeAsked.length, 2, 'not joined across a tick');
  // The first app hangs up: the one that joined still has the answer, from the one call.
  await idle(); fake.homeAsked = []; const quit = new AbortController(), gone = ada(list, {signal: quit.signal}).catch(() => null); await pause(300); const joined = other(list); await pause(100); quit.abort();
  const late = await joined; await gone; assert.equal(late.status, 200); assert.ok(late.name.startsWith('Ada'), late.name); assert.equal(fake.homeAsked.length, 1, 'the call went on');
  // The first call fails: the one that joined asks on its own.
  await idle(); fake.homeAsked = []; let cuts = 1; fake.homeDown = () => cuts-- > 0 ? 'cut' : null; const [, own] = await Promise.all([ada(list).catch(() => null), pause(200).then(() => other(list))]);
  assert.equal(own.status, 200); assert.ok(own.name.startsWith('Ada'), own.name); assert.equal(fake.homeAsked.length, 2); Object.assign(fake, {homeDown: null, homeWait: 0, secret: false}); await idle();
  adaKept = await signInAs('Ada');
});
test('where a list ends, once their server said so: a page past it is answered at once, and a count that only says more follow says where it ends, until something moves', async () => {
  const [ada] = await keptAnew(), me = adaKept.User.Id, LONG = 230, idOf = n => `a1110100-0000-0000-0100-${String(n).padStart(12, '0')}`, calls = () => fake.homeAsked.filter(ask => ask.includes(LIB2)).length;
  // As AIOMetadata 4.2.3 pages (listTotal): more than 100 asked for is 50, 0 is 1, and "one more page" until the page it ends on.
  fake.home = (rest, uuid, headers) => {
    const [path, query = ''] = rest.split('?'), ask = new URLSearchParams(query); if (!/\/items$/i.test(path) || ask.get('ParentId') !== LIB2) return homeOf(rest, uuid, headers);
    const start = Number(ask.get('StartIndex') ?? 0), asked = Math.min(Math.max(1, Number(ask.get('Limit') ?? 100)), 500), size = asked > 100 ? 50 : asked, shown = Math.max(0, Math.min(size, LONG - start));
    return {Items: Array.from({length: shown}, (_, n) => homeItem(uuid, `Long ${start + n}`, {Id: idOf(start + n)})), TotalRecordCount: start + shown < LONG ? start + shown + size : start + shown, StartIndex: start};
  };
  const page = async (ask, as = ada) => {const got = await as(ask); return {...JSON.parse(got.text), how: got.how};}, strand = start => page(`/Users/${me}/Items?ParentId=${LIB2}&Limit=100&StartIndex=${start}&EnableTotalRecordCount=false&Fields=ProviderIds`);
  const count = (more = '') => page(`/Items?ParentId=${LIB2}${more}&Limit=0&EnableTotalRecordCount=true&EnableImages=false`);
  // Nothing known yet: as their server says (a count alone says 2).
  assert.equal((await count('&IncludeItemTypes=Movie')).TotalRecordCount, 2);
  // Strand pages until a page comes back empty: the one past the end is answered at once.
  const totals = []; for (const start of [0, 100, 200]) totals.push((await strand(start)).TotalRecordCount); assert.deepEqual(totals, [200, 300, 230]); assert.equal(calls(), 4);
  const beyond = await strand(230); assert.deepEqual(beyond, {Items: [], TotalRecordCount: 230, StartIndex: 230, how: 'end'}); assert.equal(calls(), 4, 'not asked');
  // Opened again: its count says where it ends, from its copy as fresh; so does a count alone, and Odin's 500 (50 a page).
  const again = await strand(0); assert.deepEqual([again.Items.length, again.TotalRecordCount], [100, 230]); assert.equal((await count()).TotalRecordCount, 230);
  assert.deepEqual(await page(`/Items?ParentId=${LIB2}&Limit=500`).then(got => [got.Items.length, got.TotalRecordCount]), [50, 230]);
  // Another list, another app: their own.
  assert.equal((await count('&IncludeItemTypes=Movie')).TotalRecordCount, 2); assert.equal((await page(`/Items?ParentId=${LIB2}&Limit=0`, homeApp(adaKept.AccessToken, {client: 'Odin'}))).TotalRecordCount, 2);
  // Something of theirs moved: asked for again.
  await pause(5); assert.ok((await ada(`/Users/${me}/PlayedItems/${ITEM}`, {method: 'POST'})).status < 300); const asked = calls(), after = await strand(230); assert.deepEqual([after.Items.length, after.TotalRecordCount], [0, 230]); assert.notEqual(after.how, 'end'); assert.equal(calls(), asked + 1);
  fake.home = homeOf; await idle();
});
test('unwatched across every library leaves out what is ticked and what came twice, as their server does not', async () => {
  const [ada] = await keptAnew(), me = adaKept.User.Id, idOf = n => `a1110100-0000-0000-0100-${String(n).padStart(12, '0')}`;
  fake.home = (rest, uuid, headers) => !/\/items$/i.test(rest.split('?')[0]) ? homeOf(rest, uuid, headers) : {Items: [0, 1, 2, 1, 3, 4].map(n => homeItem(uuid, `Pick ${n}`, {Id: idOf(n), UserData: {Played: n === 2 || n === 4}})), TotalRecordCount: 6, StartIndex: 0};
  const odin = `/Users/${me}/Items?IncludeItemTypes=Movie,Series&Recursive=true&Filters=IsUnplayed&ImageTypes=Primary&SortBy=Random&SortOrder=Ascending&EnableUserData=true&EnableTotalRecordCount=true&IsMissing=false&Limit=240&StartIndex=0`, names = async ask => {const got = JSON.parse((await ada(ask)).text); return [got.Items.map(item => item.Name), got.TotalRecordCount];};
  for (const ask of [odin, odin.replace('Filters=IsUnplayed', 'IsPlayed=false')]) assert.deepEqual(await names(ask), [['Pick 0', 'Pick 1', 'Pick 3'], 3], ask);
  // Anything else, and within a library (where their server reads it): as it came.
  for (const ask of [odin.replace('Filters=IsUnplayed&', ''), `${odin}&ParentId=${LIB}`]) assert.equal((await names(ask))[0].length, 6, ask);
  fake.home = homeOf; await idle();
});
test('pictures go to the hub’s own Home setup, never to a person’s', async () => {
  const [home] = [...fake.homes.entries()].find(([, item]) => !item.config.jellyfinAppPassword);
  for (const token_ of ['', token]) {
    const picture = await raw(`/Items/${ITEM}/Images/Primary?tag=x`, token_);
    assert.equal(picture.status, 302); assert.equal(picture.location, `${UP}/jellyfin/${home}/Items/${ITEM}/Images/Primary?tag=x`);
  }
});
test('signing out and removing a person', async () => {
  assert.equal((await raw('/Sessions/Logout', token, {method: 'POST'})).status, 204);
  assert.equal((await raw('/System/Info', token)).status, 401);
  // Removed with Favorites from his watchlist on and hearts in its ledger (put there directly): both go with him, and nothing
  // is taken off anyone's Trakt.
  Object.assign(playerOf('Ben')[1].config, {jellyfinWatchlistServices: ['mdblist'], mdblistWatchTracking: true});
  sql("INSERT INTO favs (hub, person) SELECT id, 'ben' FROM hubs; INSERT INTO hearts (hub, person, key, item, state, listed, at) SELECT id, 'ben', 'movie:tt7000001', 'x', 'hub', 1, 1 FROM hubs");
  const removesBefore = removes();
  // Their kept copies go with them (worker/kept.ts).
  const copy = who => sql(`INSERT OR REPLACE INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, body) SELECT id, '${who}', 'x', '/UserViews', 'strand', 0, 1, 'x', 'all', 1, 1, 1, 'x', 1, '{}' FROM hubs; INSERT OR REPLACE INTO kept_people (hub, person, moved) SELECT id, '${who}', 1 FROM hubs`); copy('ben');
  fake.postWait = 1500; const bens = homeApp((await signInAs('Ben')).AccessToken), marking = bens(`/Users/x/PlayedItems/${ITEM}`, {method: 'POST'}); await pause(400);
  assert.equal((await owner('DELETE', '/api/people/ben')).status, 200); await marking; fake.postWait = 0; await idle();
  await cron(); await pause(500); assert.deepEqual(sql('SELECT person FROM favs'), []);
  assert.deepEqual(sql("SELECT person FROM kept WHERE person = 'ben' UNION ALL SELECT person FROM kept_people WHERE person = 'ben'"), []); assert.deepEqual(sql('SELECT person FROM hearts'), []); assert.equal(removes(), removesBefore); assert.equal(trakt.removals.length, removalsMade, 'nor any play off anyone’s Trakt history');
  assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(playerOf('Ben'), undefined); assert.equal(fake.homes.size, 2);
  assert.ok(!players().variants.some(item => item.id === 'hub-c-ben'));
});
test('what came back when a title was asked to play is counted for the Servers card: none for a title someone here has played, or AIOMetadata saying AIOStreams did not answer, is AIOStreams’ failure; none for a title nobody here has played is counted apart; a version is fine', {skip: !process.features.typescript}, async () => {
  const {judge, streamed} = await import('../worker/servers.ts'), held = name => ({Id: 'p1', Type: 'Placeholder', Path: '/jellyfin/placeholder.mp4', Name: name}), of = sources => JSON.stringify({MediaSources: sources});
  assert.equal(streamed(of([held('Load the stream list'), {Id: 'v1', Type: 'Default', Path: 'https://files.test/v.mkv'}])), 'found');
  assert.equal(streamed(JSON.stringify({MediaSources: [], ErrorCode: 'NoCompatibleStream'})), 'empty'); assert.equal(streamed('<html>'), null);
  // What AIOMetadata 4.2.3 says when AIOStreams fails (streams.ts, fetchStreams), and what it says otherwise.
  for (const name of ['Stream addon not reachable', 'Stream addon did not answer within 15s', 'Stream addon answered 503: the addon is having trouble', 'Stream addon answered 429: too many requests, try again later']) assert.equal(streamed(of([held(name)])), 'failed', name);
  for (const name of ['No streams found for this title', 'No playable stream for this title', 'Stream addon answered 401: check the UUID and password in the addon URL', '[x] Torrentio timed out']) assert.equal(streamed(of([held(name)])), 'empty', name);
  // Through the hub, from her app: a title she played, one nobody here has, one AIOMetadata says AIOStreams did not answer for, one found.
  const PLAYED = 'a1110100-0000-eaf7-78ff-ffffff510000', OBSCURE = 'a1110100-0000-eaf7-78ff-ffffff520000', SAID = 'a1110100-0000-eaf7-78ff-ffffff530000', FOUND = 'a1110100-0000-eaf7-78ff-ffffff540000';
  sql(`DELETE FROM stream_counts; INSERT OR REPLACE INTO plays (hub, person, item, title, updated) SELECT id, 'ben', '${PLAYED}', 'Played Before', 1 FROM hubs`);
  fake.playback = id => ({[PLAYED]: {MediaSources: [], ErrorCode: 'NoCompatibleStream'}, [OBSCURE]: {MediaSources: [], ErrorCode: 'NoCompatibleStream'}, [SAID]: {MediaSources: [held('Stream addon not reachable')]}, [FOUND]: {MediaSources: [{Id: 'v1', Type: 'Default', Path: 'https://files.test/v.mkv'}]}})[id];
  const signed = await signInAs('Ada', 'streams'), app = homeApp(signed.AccessToken, {deviceId: 'streams'});
  try {for (const id of [PLAYED, OBSCURE, SAID, FOUND]) assert.equal((await app(`/Items/${id}/PlaybackInfo`, {method: 'POST', body: '{}'})).status, 200, id);} finally {fake.playback = null;}
  await idle(); assert.deepEqual(sql('SELECT asked, failed, none FROM stream_counts'), [{asked: 4, failed: 2, none: 1}]);
  const shown = (await owner('GET', '/api/state')).body.hub.streams; assert.deepEqual(shown, {asked: 4, failed: 2, none: 1, since: new Date().toISOString().slice(0, 10)});
  // Not AIOMetadata's trouble: it answered every one, and a 200 is fine by the rule for its calls.
  assert.equal(judge('POST', `/Items/${PLAYED}/PlaybackInfo`, 200, 300), 'ok');
  sql("DELETE FROM stream_counts; DELETE FROM plays WHERE item = '" + PLAYED + "'");
});
/* ---------- moving to another server (worker/native.ts, moveHome) ---------- */
// The vault as the hub keeps it, opened and sealed with the test run's own key (tests/local.vars): a test sees every setup the hub knows,
// and can put one in as the hub would.
const VAULT = createHash('sha256').update('local-test-vault-key').digest();
const opened = (where, text) => {
  if (!text?.startsWith('v1.')) return null; const raw = Buffer.from(text.slice(3), 'base64url'), open = createDecipheriv('aes-256-gcm', VAULT, raw.subarray(0, 12));
  open.setAAD(Buffer.from(where)); open.setAuthTag(raw.subarray(raw.length - 16)); return JSON.parse(Buffer.concat([open.update(raw.subarray(12, raw.length - 16)), open.final()]).toString());
};
const sealed = (where, value) => {const iv = randomBytes(12), shut = createCipheriv('aes-256-gcm', VAULT, iv); shut.setAAD(Buffer.from(where)); const data = Buffer.concat([shut.update(JSON.stringify(value)), shut.final()]); return `v1.${Buffer.concat([iv, data, shut.getAuthTag()]).toString('base64url')}`;};
const vaultNow = () => sql('SELECT hub, owner, kind, value FROM secrets').map(row => ({owner: row.owner, kind: row.kind, value: opened(`${row.hub}/${row.owner}/${row.kind}`, row.value)}));
const keepSecret = (owner, kind, value) => {const id = sql('SELECT id FROM hubs')[0].id; sql(`INSERT OR REPLACE INTO secrets (hub, owner, kind, value) VALUES ('${id}', '${owner}', '${kind}', '${sealed(`${id}/${owner}/${kind}`, value)}')`);};
const leftNow = () => vaultNow().filter(row => row.kind.startsWith('left:'));
// The setups left behind, made due at once (as a day later), and the cron run until it has nothing more to try.
// (A person's own setup is held until their history is seen on the new one, which the history step checks in a run with nothing else to
// do, or ahead of the rest the run ten minutes into each half hour (worker/index.ts): while one is held and could be let go, a few runs
// more, at that time.)
const HISTORY_TURN = Date.UTC(2026, 0, 1, 3, 10);
const leaveNow = async () => {
  for (const row of leftNow()) if (!row.value.gaveUp) keepSecret(row.owner, row.kind, {...row.value, next: 0});
  sql('UPDATE server_history SET retry = 0 WHERE owed > 0');
  const due = () => leftNow().some(row => row.value.hold) && sql(`SELECT count(*) AS n FROM server_history WHERE owed > 0 AND retry <= ${Date.now()}`)[0].n > 0;
  for (let n = 0; n < 4 || (n < 12 && due()); n++) {await cron(n < 4 ? undefined : HISTORY_TURN); await idle();}
  for (let n = 0; n < 2 && leftNow().some(row => !row.value.hold && !row.value.gaveUp && row.value.next <= Date.now() / 1000); n++) {await cron(); await idle();}
};
const MOVERS = ['Ada', 'Cat', 'Dan', 'Eli'], tokens = {};
const aiomOf = name => vaultNow().find(row => row.owner === name.toLowerCase() && row.kind === 'aiom')?.value;
const unknownNow = () => {const rows = vaultNow(), known = new Set(rows.flatMap(row => [row.value?.uuid, row.value?.made?.uuid]).filter(Boolean)); return [...fake.homes.keys(), ...fake.configs.keys()].filter(uuid => !known.has(uuid));};
let strays = [];
/* What holds at every moment of a move: everyone has a setup and the sign-in for it, on a server that holds it; one claim at a time each;
   and every setup on either server is one the hub knows. */
function whole(what) {
  const rows = vaultNow(), of = (owner, kind) => rows.find(row => row.owner === owner && row.kind === kind)?.value;
  for (const name of MOVERS) {
    const setup = of(name.toLowerCase(), 'aiom'), via = of(name.toLowerCase(), 'upstream-aiom'), there = setup && fake.homes.get(setup.uuid);
    assert.ok(setup && via, `${what}: ${name} has a setup and a sign-in`);
    assert.ok(via.base === `${setup.at}/jellyfin/${setup.uuid}` && there && (there.server ?? 'one') === (setup.at === TWO ? 'two' : 'one'), `${what}: ${name}’s sign-in is for her setup, on the server that holds it`);
  }
  const claims = sql("SELECT kind, target FROM ops WHERE state = 'requested'").map(row => `${row.kind} ${row.target.split('@')[0]}`);
  assert.equal(new Set(claims).size, claims.length, `${what}: one claim at a time each (${claims})`);
  assert.deepEqual(unknownNow().filter(uuid => !strays.includes(uuid)), [], `${what}: every setup on either server is one the hub knows`);
}
const turnedAway = async () => (await Promise.all(MOVERS.map(async name => [name, (await homeApp(tokens[name], {deviceId: `move-${name}`})('/UserViews')).status]))).filter(([, status]) => status === 401);
// Passes of the sync stopped after 1, 2, 3, then 4 calls, in turn, until it is done: after each, all is whole and no app is turned away.
// What each made of calls to either AIOMetadata server for a setup (made, read, written, removed, signed in to) is within what it was given.
async function inSteps(what) {
  for (let n = 0, most = 1; ; n++, most = most % 4 + 1) {
    const asked = fake.asked.length, got = (await owner('POST', '/api/sync', {}, {'x-test-most': String(most)})).body;
    whole(`${what}, pass ${n + 1} of ${most}`); assert.deepEqual(await turnedAway(), [], `${what}, pass ${n + 1}: no app is turned away`);
    const calls = fake.asked.slice(asked).filter(call => /:aiom (POST|PUT|DELETE) /.test(call)); assert.ok(calls.length <= most, `${what}, pass ${n + 1}: ${calls.length} calls for ${most}: ${calls}`);
    if (got.state === 'ok' && !got.more) return n + 1; assert.ok(n < 60, JSON.stringify(got));
  }
}
test('another AIOMetadata server is tried before the hub moves there, by doing: one that takes no new setups, or does not speak to player apps, is refused in words of its own and nothing is saved; one that cannot take history along is taken with a warning; the setup tried is always removed', async () => {
  const metaNow = async () => (await owner('GET', '/api/state')).body.hub.metaUrl, homes = new Set(fake.homes.keys()), asked = fake.asked.length;
  const tried = async () => {const got = await owner('PUT', '/api/host', {aiostreams: '', aiometadata: TWO}); assert.deepEqual([...fake.homes.keys()].filter(uuid => !homes.has(uuid)), [], 'the setup tried is removed'); return got;};
  fake.refuse = {server: 'two', after: 0, how: 403}; let got = await tried(); fake.refuse = null;
  assert.equal(got.status, 400); assert.match(got.body.message, /^That AIOMetadata server doesn’t allow new setups/); assert.equal(await metaNow(), '');
  fake.noPlayers = true; got = await tried(); fake.noPlayers = false;
  assert.equal(got.status, 400); assert.match(got.body.message, /^That AIOMetadata server doesn’t speak to player apps/); assert.equal(await metaNow(), '');
  fake.ownPages = false; got = await tried(); fake.ownPages = true;
  assert.equal(got.status, 200); assert.match(got.body.warning, /^Saved. That server can’t take people’s history along/); assert.equal(await metaNow(), TWO);
  // Four calls a try (made, asked, asked, removed) after the address is asked what it is, all to the new server; and back as it was,
  // which is tried the same way.
  assert.equal(fake.asked.slice(asked).filter(call => call.startsWith('two:aiom')).length, (1 + 1) + (1 + 4) + (1 + 4)); assert.ok(!fake.asked.slice(asked).some(call => call.startsWith('one:')));
  got = await owner('PUT', '/api/host', {aiostreams: '', aiometadata: ''}); assert.deepEqual([got.status, got.body.warning, await metaNow()], [200, undefined, '']);
  assert.deepEqual([...fake.homes.keys()].filter(uuid => !homes.has(uuid)), []);
});
test('moving to another AIOMetadata server: every setup is made there and checked before anyone is switched to it; with the old one silent and each pass stopped after any call, nobody is left without a setup, a sign-in or a Home, and no setup is one the hub does not know', async () => {
  const person = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  for (const name of MOVERS.slice(1)) assert.equal((await owner('PUT', `/api/people/${name.toLowerCase()}`, {...person, name, groupId: 'mein'})).status, 200);
  assert.deepEqual(await syncAll(), {state: 'ok'}); await afresh(); strays = unknownNow();
  for (const name of MOVERS) tokens[name] = (await signInAs(name, `move-${name}`)).AccessToken;
  // Each app has its Home, and a copy of it is kept.
  assert.deepEqual(await turnedAway(), []); await idle();
  const before = new Set(vaultNow().filter(row => ['aiom', 'catalogs'].includes(row.kind)).map(row => row.value.uuid));
  fake.dead.add('one:aiom');
  assert.equal((await owner('PUT', '/api/host', {aiostreams: '', aiometadata: TWO})).status, 200);
  await inSteps('the old server silent');
  // Everyone is on the new server, signed in there already; each old setup is left behind, to be removed.
  for (const name of MOVERS) assert.equal(aiomOf(name).at, TWO, name);
  assert.deepEqual(new Set(leftNow().map(row => row.value.uuid)), before); assert.ok(leftNow().every(row => row.value.at === UP && row.value.next === row.value.since + 600), 'not tried for ten minutes');
  // Their watched marks are brought level on the new server (level.ts).
  const levelled = sql("SELECT person FROM level WHERE why = 'move'").map(row => row.person); assert.ok(MOVERS.every(name => levelled.includes(name.toLowerCase())), String(levelled));
  // The apps' sign-ins are read anew in a moment (front.ts, REMEMBER): they go to the new server, signed in, never turned away.
  await pause(21_000); const from = fake.asked.length; assert.deepEqual(await turnedAway(), []);
  for (const name of MOVERS) assert.equal((await homeApp(tokens[name], {deviceId: `move-${name}`})('/System/Info')).status, 200, name);
  assert.ok(fake.asked.slice(from).filter(call => /^two:aiom GET .*\/System\/Info$/.test(call)).length === MOVERS.length && !fake.asked.slice(from).some(call => call.startsWith('one:aiom')), fake.asked.slice(from).join('\n'));
  // Her Home is kept as it was: her copy is still hers on the new setup, answered at once or, with the new server down too, standing in
  // (it holds no address of either).
  fake.dead.add('two:aiom'); const stood = await homeApp(tokens.Ada, {deviceId: 'move-Ada'})('/UserViews'); fake.dead.delete('two:aiom');
  assert.equal(stood.status, 200); assert.match(stood.how ?? '', /^(kept|down) /); assert.ok(!stood.text.includes(UP) && !stood.text.includes(TWO));
  // The manager is told what is still on the old server; the cron removes it once that answers, not while it is silent.
  let shown = (await owner('GET', '/api/state')).body.hub;
  assert.deepEqual(shown.leaving, [{host: new URL(UP).host, count: before.size, gaveUp: 0}]); assert.equal(shown.jobs.leftDue, before.size);
  // (A person's own, while their history is not yet seen on the new setup, is not even tried: history.ts, verify.)
  await leaveNow(); assert.equal(leftNow().length, before.size); assert.ok(leftNow().every(row => (row.value.hold && !row.value.tries) || (row.value.tries >= 1 && row.value.next > Date.now() / 1000 + 86_000)));
  fake.dead.delete('one:aiom'); await leaveNow();
  assert.deepEqual(leftNow(), []); assert.ok([...before].every(uuid => !fake.homes.has(uuid)));
  shown = (await owner('GET', '/api/state')).body.hub; assert.equal(shown.leaving, undefined); assert.equal(shown.jobs.leftDue, 0); assert.ok(shown.jobs.leftAt > 0);
  // One not removed in thirty days is given up on: the card says it stays there, and that is let go thirty days on.
  const ago = Math.floor(Date.now() / 1000) - 31 * 86_400; keepSecret('#hub', 'left:gone-1', {uuid: 'gone-1', password: 'p', at: 'http://127.0.0.1:9', kind: 'catalogs', since: ago, next: 0, tries: 29});
  await leaveNow(); assert.deepEqual(leftNow().map(row => [row.value.gaveUp > 0, row.value.password]), [[true, '']]);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.leaving, [{host: '127.0.0.1:9', count: 0, gaveUp: 1}]);
  keepSecret('#hub', 'left:gone-1', {...leftNow()[0].value, gaveUp: ago}); await leaveNow(); assert.deepEqual(leftNow(), []);
  whole('after');
});
test('the new server refusing midway (refused, too busy, no answer) leaves everyone on whichever server they are on, working, and a later pass finishes; what the hub does not own of a setup comes along while the old one answers', async () => {
  const ada = aiomOf('Ada'); fake.homes.get(ada.uuid).config.byHand = 'set in Advanced';
  assert.equal((await owner('PUT', '/api/host', {aiostreams: '', aiometadata: UP})).status, 200);
  const onOne = () => vaultNow().filter(row => ['aiom', 'catalogs'].includes(row.kind) && row.value.at === UP).length;
  // Two are made, then the third is refused outright: those two move, the rest stay where they are.
  fake.refuse = {server: 'one', after: 2, how: 401}; let got = (await owner('POST', '/api/sync', {})).body;
  assert.match(got.message, /refused/); whole('refused'); assert.deepEqual(await turnedAway(), []); assert.equal(onOne(), 2);
  for (const how of [429, 0]) {fake.refuse = {server: 'one', after: 0, how}; got = (await owner('POST', '/api/sync', {})).body; assert.notEqual(got.state, 'ok'); whole(`refused with ${how || 'no answer'}`); assert.deepEqual(await turnedAway(), []); assert.equal(onOne(), 2);}
  // A make that never heard back holds its claim for ten minutes (it may be there), then it is made again.
  fake.refuse = null; assert.deepEqual(await syncAll(), null, 'still held'); sql("UPDATE ops SET created = created - 700 WHERE state = 'requested'");
  assert.deepEqual(await syncAll(), {state: 'ok'}); whole('done'); assert.equal(aiomOf('Ada').at, UP);
  assert.equal(fake.homes.get(aiomOf('Ada').uuid).config.byHand, 'set in Advanced', 'her hand edit came along');
  await leaveNow(); assert.deepEqual(leftNow(), []);
});
test('moving both servers at once, the old ones silent: a new AIOStreams setup is made first, and the old one is kept until every Home finds its streams through the new one, then left to be removed', async () => {
  const streamsWere = vaultNow().find(row => row.owner === '#hub' && row.kind === 'players').value;
  // The server id apps know the hub by, before: the first AIOStreams server's.
  const ids = async (what, signedIn = true) => {
    const info = JSON.parse((await raw('/System/Info/Public')).text).Id, signed = signedIn ? await signInAs('Ada', 'server-id') : null, app = signed && homeApp(signed.AccessToken, {deviceId: 'server-id'});
    const shown = app ? [signed.ServerId, JSON.parse((await app('/System/Info')).text).Id, JSON.parse((await app(`/Users/${signed.User.Id}/Items/${ITEM}`)).text).ServerId] : [];
    assert.deepEqual([info, ...shown], Array(1 + shown.length).fill('aiosserverid'), what);
  };
  await ids('before'); assert.equal((await raw('/System/Ping')).status, 200);
  fake.dead.add('one:aiom'); fake.dead.add('one:aios');
  assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200);
  await inSteps('both silent');
  const rows = vaultNow(), streams = rows.find(row => row.owner === '#hub' && row.kind === 'players').value;
  assert.equal(streams.at, TWO); assert.equal(fake.configs.get(streams.uuid).server, 'two');
  for (const name of MOVERS) {assert.equal(aiomOf(name).at, TWO); assert.ok(fake.homes.get(aiomOf(name).uuid).config.jellyfinStreamUrl.startsWith(`${TWO}/stremio/${streams.uuid}/`), name);}
  // Kept while setups still found streams through it; once all did, left behind with the old AIOMetadata ones.
  assert.ok(!rows.some(row => row.kind === 'players-was')); assert.deepEqual(leftNow().filter(row => row.value.kind === 'players').map(row => [row.value.uuid, row.value.at]), [[streamsWere.uuid, UP]]);
  fake.dead.delete('one:aiom'); await leaveNow();
  // The old AIOStreams is still silent: its setup waits (for the last test, which deletes the hub).
  assert.deepEqual(leftNow().map(row => row.value.kind), ['players']); whole('both moved');
  // The server id is the same one on the new server (which says it is another), and with that one silent too and this copy of the
  // Worker as if just started: its public info stands in, by the hub's one id.
  await ids('moved'); assert.equal((await raw('/System/Ping')).status, 200); fake.dead.add('two:aios'); sql('UPDATE hubs SET version = version WHERE 0');
  const down = await raw('/System/Info/Public'); assert.equal(down.status, 200); assert.equal(JSON.parse(down.text).ServerName, 'AIOHub'); await ids('down, a copy just started');
  assert.equal((await raw('/System/Ping')).status, 200); fake.dead.delete('two:aios');
});
test('a setup its server lost is made again there, once: the first 401 is noted, the same ten minutes on makes it anew, and nobody is without a sign-in meanwhile', async () => {
  const dan = aiomOf('Dan'), made = fake.made; fake.homes.delete(dan.uuid);
  const hubNow = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...hubNow, defaults: {...hubNow.defaults, spoilers: !hubNow.defaults.spoilers}})).status, 200);
  assert.equal((await owner('POST', '/api/sync', {})).body.state, 'partial'); assert.ok(aiomOf('Dan').lost > 0); assert.equal(fake.made, made);
  keepSecret('dan', 'aiom', {...aiomOf('Dan'), lost: aiomOf('Dan').lost - 700});
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(fake.made, made + 1); assert.notEqual(aiomOf('Dan').uuid, dan.uuid); whole('made again');
  assert.ok(!leftNow().some(row => row.value.uuid === dan.uuid), 'nothing to remove of one its server lost');
  assert.deepEqual(await syncAll(), {state: 'ok'}); assert.equal(fake.made, made + 1, 'once');
});
/* ---------- a person's history, taken along and kept (worker/history.ts) ---------- */
// What a server holds of someone's history (`n` makes it theirs): a tick, a dated episode, a pause, a save, a drop and a rating, in the
// shapes AIOMetadata 4.2.3 exports them (seen on the server, 4 Dec).
const HISTORY = n => ({
  playstate: [{profile: '', videoId: `tt013309${n}`, positionMs: 0, runtimeMs: 8160000, played: true, playCount: 1, lastPlayedAt: '2026-12-01T20:00:00.000Z', lastPlayedKind: 'mark', updatedAt: '2026-12-01T20:00:00.000Z', origin: 'server'},
    {profile: '', videoId: 'tt1375666', positionMs: 2400000, runtimeMs: 8880000, played: false, playCount: 0, lastPlayedAt: '2026-12-03T21:30:00.000Z', lastPlayedKind: 'viewing', updatedAt: '2026-12-03T21:30:00.000Z', origin: 'server'}],
  watches: [{profile: '', videoId: `tt013309${n}`, watchedAt: '2026-12-01T20:00:00.000Z', origin: 'server'}, {profile: '', videoId: 'tt0903747:1:2', watchedAt: '2026-11-20T20:00:00.000Z', origin: 'server'}],
  ratings: [{profile: '', metaId: `tt013309${n}`, rating: 8, metaType: 'movie', updatedAt: '2026-12-01T20:01:00.000Z'}],
  watchlist: [{profile: '', metaId: 'tt15239678', mediaType: 'movie', metaType: 'movie', listed: true, updatedAt: '2026-12-02T10:00:00.000Z'}],
  dropped: [{profile: '', metaId: 'tt0411008', updatedAt: '2026-12-02T11:00:00.000Z'}],
});
const historyOf = name => fake.homes.get(aiomOf(name).uuid)?.history;
// Eli has MDBList sync on for these tests: her key kept and the switch on.
const listing = on => {sql(`UPDATE people SET data = json_set(data, '$.lists', json('${on}')) WHERE id = 'eli'`); if (on) keepSecret('eli', 'mdblist', {key: 'eli-mdblist-key'}); else sql("DELETE FROM secrets WHERE owner = 'eli' AND kind = 'mdblist'");};
// What was sent to a tracker: Trakt's writes, MDBList's.
const tracked = () => [trakt.calls.length, lists.all.filter(call => !call.startsWith('GET')).length, fake.watched.length, fake.pauses.length];
// Whether someone has MDBList sync on (the tests before may have turned it on for some).
const synced = name => sql(`SELECT 1 AS y FROM people p WHERE id = '${name.toLowerCase()}' AND json_extract(p.data, '$.lists') = 1 AND EXISTS (SELECT 1 FROM secrets WHERE owner = p.id AND kind = 'mdblist')`).length > 0;
const imports = (from, uuid) => fake.pages.slice(from).filter(call => call.endsWith(` import+apply ${uuid}`)).length;
test('a move takes each person’s history along before they are switched: a tick, a dated episode, a pause, a save, a drop and a rating, read from the old setup; nothing reaches a tracker; someone with MDBList sync too (their MDBList brings back only what they watched)', async () => {
  // Everyone is on the second servers (the moves above); AIOStreams stays there (the first is silent).
  listing(true);
  try {
    assert.ok(synced('Eli'));
    for (const [n, name] of MOVERS.entries()) fake.homes.get(aiomOf(name).uuid).history = HISTORY(n);
    const sent = tracked(), from = fake.pages.length, were = Object.fromEntries(MOVERS.map(name => [name, aiomOf(name).uuid])), nth = name => MOVERS.indexOf(name);
    // The new server takes its time: nobody is switched before it has their history, Eli (MDBList sync) as anyone.
    fake.importAs = 'running';
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200);
    assert.equal(await syncAll(), null, 'still waiting');
    assert.deepEqual(vaultNow().filter(row => row.kind === 'aiom-new').map(row => [row.owner, row.value.history]).sort(), MOVERS.map(name => [name.toLowerCase(), 'sent']));
    for (const name of MOVERS) assert.equal(aiomOf(name).at, TWO, `${name} waits`);
    whole('waiting for history'); assert.deepEqual(await turnedAway(), []);
    fake.importAs = undefined; for (const home of fake.homes.values()) if (home.job) home.job.status = 'done';
    await inSteps('history along');
    for (const name of MOVERS) {assert.equal(aiomOf(name).at, UP); assert.deepEqual(historyOf(name), HISTORY(nth(name)), name); assert.equal(imports(from, aiomOf(name).uuid), 1, `${name}: once`); assert.ok(fake.pages.slice(from).includes(`two export ${were[name]}`), name);}
    for (const name of MOVERS) assert.equal(sql(`SELECT carried FROM server_history WHERE person = '${name.toLowerCase()}'`)[0].carried, 'old', name);
    assert.deepEqual(tracked(), sent, 'nothing sent to Trakt or MDBList');
    // And back again, the old answering: the same history, nothing twice, a later change kept.
    const [first, ...rest] = MOVERS, n = nth(first); fake.homes.get(aiomOf(first).uuid).history.ratings[0] = {...HISTORY(n).ratings[0], rating: 9, updatedAt: '2026-12-04T09:00:00.000Z'};
    const back = fake.pages.length;
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200); await inSteps('and back');
    assert.deepEqual(historyOf(first), {...HISTORY(n), ratings: [{...HISTORY(n).ratings[0], rating: 9, updatedAt: '2026-12-04T09:00:00.000Z'}]});
    for (const name of rest) {assert.deepEqual(historyOf(name), HISTORY(nth(name)), name); assert.equal(imports(back, aiomOf(name).uuid), 1);}
    // Refused there: the switch goes ahead without it, as before.
    fake.importRefuse = 403; assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200); await inSteps('refused');
    for (const name of MOVERS) {assert.equal(aiomOf(name).at, UP); assert.equal(historyOf(name), undefined, name);}
    assert.deepEqual(tracked(), sent, 'nothing sent to Trakt or MDBList');
  } finally {listing(false); fake.importAs = undefined; fake.importRefuse = 0;}
  await leaveNow(); assert.deepEqual(leftNow().filter(row => row.value.kind !== 'players'), [], 'the old AIOStreams one waits for the last test');
});
test('a new server too busy for the history keeps everyone where they are and is tried again a few passes on; one that has not taken it in half an hour, or would not after three tries, lets the switch go ahead', async () => {
  const carried = MOVERS, nth = name => MOVERS.indexOf(name);
  for (const name of carried) fake.homes.get(aiomOf(name).uuid).history = HISTORY(nth(name));
  // Too busy once: nobody whose history goes is switched, and nobody is turned away; then it goes, once.
  fake.importRefuse = 503; assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200);
  try {
    assert.notEqual((await owner('POST', '/api/sync', {})).body.state, 'ok'); whole('busy'); assert.deepEqual(await turnedAway(), []);
    for (const name of carried) assert.equal(aiomOf(name).at, UP, name);
    fake.importRefuse = 0; let from = fake.pages.length; assert.deepEqual(await syncAll(), {state: 'ok'}); whole('busy, then not');
    // (The copy kept Ada's later rating from the test before: the older one her old setup is now said to hold is not taken over it.)
    const expected = name => name === MOVERS[0] ? {...HISTORY(0), ratings: [{...HISTORY(0).ratings[0], rating: 9, updatedAt: '2026-12-04T09:00:00.000Z'}]} : HISTORY(nth(name));
    for (const name of carried) {assert.equal(aiomOf(name).at, TWO); assert.deepEqual(historyOf(name), expected(name), name); assert.equal(imports(from, aiomOf(name).uuid), 1);}
    // Busy every time: three tries, then the switch goes ahead without it.
    fake.importRefuse = 503; from = fake.pages.length; assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200);
    for (let n = 0; n < 2; n++) {await owner('POST', '/api/sync', {}); for (const name of carried) assert.equal(aiomOf(name).at, TWO, `${name}, try ${n + 1}`);}
    assert.deepEqual(await syncAll(), {state: 'ok'}); whole('busy for good');
    for (const name of carried) {assert.equal(aiomOf(name).at, UP); assert.equal(historyOf(name), undefined); assert.equal(imports(from, aiomOf(name).uuid), 3, name);}
    // Taken but not done in half an hour: the switch goes ahead.
    fake.importRefuse = 0; fake.importAs = 'running'; for (const name of carried) fake.homes.get(aiomOf(name).uuid).history = HISTORY(nth(name));
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200); assert.equal(await syncAll(), null);
    for (const row of vaultNow().filter(row => row.kind === 'aiom-new')) keepSecret(row.owner, row.kind, {...row.value, since: row.value.since - 1801});
    assert.deepEqual(await syncAll(), {state: 'ok'}); for (const name of MOVERS) assert.equal(aiomOf(name).at, TWO); whole('not done in time');
  } finally {fake.importRefuse = 0; fake.importAs = undefined;}
  // Back on the first, as the tests after this one have it.
  assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200); await inSteps('back'); await leaveNow();
});
// The cron run until it asked a server for someone's history (or six runs): what it asked of the servers' pages.
// (`uuid`: until that setup's is asked; `after`: runs more once it was, so one due behind it would be asked too.)
const copyRuns = async (uuid, after = 0) => {
  const from = fake.pages.length, run = async () => {await cron(); await idle();};
  for (let n = 0; n < 6 && !fake.pages.slice(from).some(call => uuid ? call.endsWith(` export ${uuid}`) : call.includes(' export ')); n++) await run();
  for (let n = 0; n < after; n++) await run();
  return fake.pages.slice(from);
};
const copyOf = who => sql(`SELECT at, hash, size, hex(body) AS body, tried, counts FROM server_history WHERE person = '${who}'`)[0];
// Eli made due beside a check that nothing is asked (her copy a week old): her copy, asked in the same runs, shows the step did run.
const witness = () => {sql(`UPDATE server_history SET at = at - ${8 * 86_400_000} WHERE person = 'eli'`); return `one export ${aiomOf('Eli').uuid}`;};
const unasked = async seen => (await copyRuns(seen.split(' ').pop(), 2)).filter(call => call.includes(' export '));
// Something of theirs changed this long ago (milliseconds), as an app or the hub would have noted it.
const changedAgo = (who, ms) => sql(`INSERT INTO kept_people (hub, person, moved, changed) SELECT id, '${who}', 0, ${Date.now() - ms} FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET changed = excluded.changed`);
// A kept copy opened as the hub would, for that hub and person: the file as their server exported it.
const openedCopy = (body, where) => {const raw = Buffer.from(body, 'hex'), open = createDecipheriv('aes-256-gcm', VAULT, raw.subarray(0, 12)); open.setAAD(Buffer.from(where)); open.setAuthTag(raw.subarray(raw.length - 16)); return JSON.parse(gunzipSync(Buffer.concat([open.update(raw.subarray(12, raw.length - 16)), open.final()])));};
test('a copy of each person’s history is kept here, MDBList sync or not: a first copy for everyone at once, several a run; then half an hour after something of theirs changed, and a week on regardless; the same history never written again; never thinner; its counts beside it; gone with the person', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id; await cron(); await idle();
  for (const [n, name] of MOVERS.entries()) fake.homes.get(aiomOf(name).uuid).history = HISTORY(n);
  listing(true);
  try {
    // A first copy for everyone with a setup of their own, with nothing of theirs changed, Eli (MDBList sync) too: several in one run.
    sql('DELETE FROM server_history'); sql('UPDATE kept_people SET changed = 0');
    const own = vaultNow().filter(row => row.kind === 'aiom').map(row => row.owner).sort(); assert.ok(own.length >= 4 && own.length <= 6 && own.includes('eli'), String(own));
    assert.equal((await owner('GET', '/api/state')).body.hub.jobs.historyToCopy, own.length, 'Background work says how many are still to copy');
    let runs = 0, first = [];
    for (; runs < 6 && !first.length; runs++) {const from = fake.pages.length; await cron(); await idle(); first = fake.pages.slice(from).filter(call => call.includes(' export '));}
    assert.equal(first.length, own.length, `all in one run: ${first}`); assert.deepEqual(sql('SELECT person FROM server_history WHERE body IS NOT NULL ORDER BY person').map(row => row.person), own);
    assert.equal((await owner('GET', '/api/state')).body.hub.jobs.historyToCopy, undefined);
    // Its counts beside it, as an import takes them in: a title taken off the watchlist is not counted.
    assert.deepEqual(JSON.parse(copyOf('cat').counts), {playstate: 2, watches: 2, ratings: 1, watchlist: 1, dropped: 1});
    // Locked for this hub and person, and it opens as the file her server gave.
    const kept = copyOf('cat'), file = openedCopy(kept.body, `${hubId}/cat/history`); assert.equal(file.format, 'aiometadata-history'); for (const section of Object.keys(HISTORY(0))) assert.deepEqual(file[section], HISTORY(1)[section], section);
    assert.throws(() => openedCopy(kept.body, `another/cat/history`), 'it opens for no other hub'); assert.throws(() => openedCopy(kept.body, `${hubId}/dan/history`), 'nor anyone else');
    assert.deepEqual(JSON.parse(copyOf('eli').counts), {playstate: 2, watches: 2, ratings: 1, watchlist: 1, dropped: 1}, 'Eli’s too');
    // Nothing changed: not asked again. Changed, but not settled: not yet.
    let seen = witness(); assert.deepEqual(await unasked(seen), [seen], 'nothing changed');
    sql("UPDATE server_history SET at = at - 3600000 WHERE person = 'cat'"); changedAgo('cat', minute); seen = witness(); assert.deepEqual(await unasked(seen), [seen], 'not while it settles');
    // Settled, an hour after the last copy: asked; the same history is not written again, only its date moves on.
    const was = copyOf('cat').at; changedAgo('cat', 31 * minute);
    assert.deepEqual((await copyRuns()).filter(call => call.includes(' export ')), [`one export ${aiomOf('Cat').uuid}`]);
    const same = copyOf('cat'); assert.equal(same.body, kept.body, 'not written again'); assert.equal(same.hash, kept.hash); assert.ok(same.at > was, 'its date moved on');
    seen = witness(); assert.deepEqual(await unasked(seen), [seen], 'and not asked again');
    // A week on, nothing changed: asked again.
    sql(`UPDATE server_history SET at = at - ${7 * 86_400_000 + minute} WHERE person = 'cat'`); assert.deepEqual((await copyRuns(aiomOf('Cat').uuid)).filter(call => call.includes(' export ')), [`one export ${aiomOf('Cat').uuid}`], 'a week on');
    // Something new there, and a rating gone (thinner in one kind): the two are put together, never the thinner one over the copy.
    const theirs = fake.homes.get(aiomOf('Cat').uuid).history; theirs.ratings = []; theirs.watches.push({profile: '', videoId: 'tt0944947:1:1', watchedAt: '2026-12-05T20:00:00.000Z', origin: 'server'});
    theirs.playstate[1] = {...theirs.playstate[1], positionMs: 4800000, updatedAt: '2026-12-05T21:00:00.000Z'};
    // (And a title taken off the watchlist, which an import does not take in where it was never listed: not counted.)
    theirs.watchlist.push({profile: '', metaId: 'tt0111161', mediaType: 'movie', metaType: 'movie', listed: false, updatedAt: '2026-12-05T10:00:00.000Z'});
    sql("UPDATE server_history SET at = at - 3600000 WHERE person = 'cat'"); changedAgo('cat', 31 * minute); await copyRuns(aiomOf('Cat').uuid);
    const next = copyOf('cat'), opened = openedCopy(next.body, `${hubId}/cat/history`); assert.notEqual(next.hash, kept.hash);
    assert.deepEqual(opened.ratings, HISTORY(1).ratings, 'the rating stays in the copy'); assert.equal(opened.watches.length, 3); assert.equal(opened.playstate.find(row => row.videoId === 'tt1375666').positionMs, 4800000, 'the newer spot');
    assert.deepEqual(JSON.parse(next.counts), {playstate: 2, watches: 3, ratings: 1, watchlist: 1, dropped: 1}); assert.deepEqual(sql("SELECT count(*) AS n FROM server_history WHERE person = 'cat'"), [{n: 1}]);
    // The same thinner file again: not written again.
    sql("UPDATE server_history SET at = at - 3600000 WHERE person = 'cat'"); changedAgo('cat', 31 * minute); await copyRuns(aiomOf('Cat').uuid); assert.equal(copyOf('cat').body, next.body);
    // Her server not answering: tried again hours later, not every run.
    const knocked = () => fake.asked.filter(call => call === `one:aiom POST /api/own-page/${aiomOf('Dan').uuid}/session`).length, knocks = knocked();
    sql("UPDATE server_history SET at = at - 3600000 WHERE person = 'dan'"); fake.dead.add('one:aiom'); changedAgo('dan', 31 * minute); await copyRuns(); fake.dead.delete('one:aiom');
    assert.ok(copyOf('dan').tried > 0); assert.equal(knocked(), knocks + 1); await copyRuns(); assert.equal(knocked(), knocks + 1, 'not again for hours');
    sql("UPDATE server_history SET tried = 0 WHERE person = 'dan'");
  } finally {listing(false); sql('UPDATE kept_people SET changed = 0');}
  // MDBList sync turned on from her page: hers stays. (After the runs above a kept connection may have been dropped under the test
  // while it waited on the database, as the cron's own call allows for: a call that never reached the Worker is made again.)
  const again = call => call().catch(error => ['ECONNRESET', 'UND_ERR_SOCKET', 'EPIPE'].includes(error?.cause?.code) ? call() : Promise.reject(error));
  assert.ok(copyOf('cat')?.body); assert.deepEqual((await again(() => owner('POST', '/api/people/cat/mdblist', {key: 'ada-mdblist-key'}))).body, {username: 'adalists'}); assert.ok(copyOf('cat')?.body);
  assert.equal((await owner('DELETE', '/api/people/cat/mdblist')).status, 200); assert.ok(!synced('Cat')); sql("UPDATE kept_people SET changed = 0 WHERE person = 'cat'");
  // A save of her setup is no change of her history; a tick from her app is.
  const changed = () => sql("SELECT changed FROM kept_people WHERE person = 'ada'")[0]?.changed ?? 0, before = changed();
  const hubNow = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...hubNow, defaults: {...hubNow.defaults, spoilers: !hubNow.defaults.spoilers}})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  assert.equal(changed(), before, 'a setup saved');
  const me = await signInAs('Ada', 'history-tick'); assert.equal((await homeApp(me.AccessToken, {deviceId: 'history-tick'})(`/Users/${me.User.Id}/PlayedItems/${pack('movie', 'tt0209144')}`, {method: 'POST'})).status, 200); await idle();
  assert.ok(changed() > before, 'a tick from her app'); sql("UPDATE kept_people SET changed = 0 WHERE person = 'ada'");
  // Gone with the person; someone new has one at once.
  const person = {rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/fay', {...person, name: 'Fay', groupId: 'mein'})).status, 200); assert.deepEqual(await syncAll(), {state: 'ok'});
  await signInAs('Fay', 'fay'); assert.deepEqual(await syncAll(), {state: 'ok'});
  await copyRuns(vaultNow().find(row => row.owner === 'fay' && row.kind === 'aiom').value.uuid); assert.ok(copyOf('fay')?.body, 'hers kept');
  assert.equal((await owner('DELETE', '/api/people/fay')).status, 200); assert.equal(copyOf('fay'), undefined); assert.deepEqual(await syncAll(), {state: 'ok'});
});
// Her setup gone from its server, and seen so twice, ten minutes apart (as the test of that, above).
async function lose(name) {
  fake.homes.delete(aiomOf(name).uuid);
  const hubNow = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...hubNow, defaults: {...hubNow.defaults, spoilers: !hubNow.defaults.spoilers}})).status, 200);
  assert.equal((await owner('POST', '/api/sync', {})).body.state, 'partial'); keepSecret(name.toLowerCase(), 'aiom', {...aiomOf(name), lost: aiomOf(name).lost - 700});
  const sent = tracked(); assert.deepEqual(await syncAll(), {state: 'ok'}); assert.deepEqual(tracked(), sent, 'nothing sent to Trakt or MDBList'); whole(`${name} made again`);
}
test('a setup its server lost is made again with the history kept here, and only this hub’s copy of that person’s: another hub’s, with the same person, is never theirs', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id; sql("DELETE FROM server_history WHERE person = 'dan'");
  fake.homes.get(aiomOf('Dan').uuid).history = HISTORY(2); changedAgo('dan', 31 * minute); await copyRuns(aiomOf('Dan').uuid); assert.ok(copyOf('dan')?.body);
  // The copy under another hub, with the same person: nothing is sent.
  sql(`UPDATE server_history SET hub = 'another' WHERE person = 'dan'`); let from = fake.pages.length;
  await lose('Dan'); assert.equal(historyOf('Dan'), undefined); assert.equal(imports(from, aiomOf('Dan').uuid), 0);
  // Hers again: it comes back on the setup made again, as it was.
  // (The switch kept his outcome on a row of its own under this hub: the copy takes its place.)
  sql(`DELETE FROM server_history WHERE hub = '${hubId}' AND person = 'dan'; UPDATE server_history SET hub = '${hubId}' WHERE person = 'dan'`); from = fake.pages.length;
  await lose('Dan'); assert.deepEqual(historyOf('Dan'), HISTORY(2)); assert.equal(imports(from, aiomOf('Dan').uuid), 1);
  assert.ok(!fake.pages.slice(from).some(call => call.includes(' export ')), 'from the copy: the lost setup is not asked');
  assert.equal(sql("SELECT carried FROM server_history WHERE person = 'dan'")[0].carried, 'copy');
});
test('a copy a setup made again did not take in is owed to it: never replaced by its thinner history (what it gains there is put with it), sent again three tries an hour apart then a day on, paid once taken in and seen there or once the setup holds as much, said after a day; one too big to keep leaves the copy before', async () => {
  const owedNow = () => sql("SELECT owed, tries, retry FROM server_history WHERE person = 'dan'")[0], shown = async () => (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'dan').historyOwed;
  const vars = set => fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)});
  // Made again with the copy (the test above): owed until the next run sees it there.
  assert.ok(owedNow().owed > 0); await copyRuns(aiomOf('Dan').uuid); assert.equal(owedNow().owed, 0, 'seen there');
  const was = copyOf('dan'), held = name => openedCopy(copyOf(name).body, `${sql('SELECT id FROM hubs')[0].id}/${name}/history`); assert.ok(was.body);
  // Refused by the setup made again: owed, and not said yet.
  fake.importRefuse = 403;
  try {
    await lose('Dan'); assert.equal(historyOf('Dan'), undefined); assert.ok(owedNow().owed > Date.now() - 60_000); assert.equal(await shown(), undefined);
    // Something watched there since: its thinner history is not copied over the kept one; the kept one is sent again, an hour apart, and
    // after three tries a day on.
    const uuid = aiomOf('Dan').uuid, one = HISTORY(9); fake.homes.get(uuid).history = {playstate: [one.playstate[0]], watches: [one.watches[0]], ratings: [], watchlist: [], dropped: []}; changedAgo('dan', 31 * minute);
    for (const n of [1, 2, 3]) {
      sql("UPDATE server_history SET retry = 0 WHERE person = 'dan'"); const asked = await copyRuns(uuid);
      assert.ok(asked.includes(`one import+apply ${uuid}`), `try ${n}: ${asked}`);
      for (const kind of Object.keys(HISTORY(2))) assert.ok(HISTORY(2)[kind].every(row => held('dan')[kind].some(kept => JSON.stringify(kept) === JSON.stringify(row))), `try ${n}: the kept copy keeps ${kind}`);
      assert.equal(held('dan').playstate.length, 3, `try ${n}: and has what was watched there`);
      const {tries, retry} = owedNow(), wait = retry - Date.now(); assert.equal(tries, n);
      assert.ok(n < 3 ? wait > 50 * minute && wait < 70 * minute : wait > 23 * 60 * minute, `try ${n}: ${wait}`);
    }
    // Resting, and due by the day otherwise: still not copied over.
    sql("UPDATE server_history SET at = at - 172800000 WHERE person = 'dan'"); changedAgo('dan', 31 * minute);
    const resting = copyOf('dan').body; assert.deepEqual((await copyRuns(uuid, 1)).filter(call => call.endsWith(uuid)), [], 'resting'); assert.equal(copyOf('dan').body, resting);
    // Owed over a day: said on their page (and under Needs a look).
    sql(`UPDATE server_history SET owed = ${Date.now() - 2 * 86_400_000} WHERE person = 'dan'`); assert.ok(await shown() > 0);
    // Taken in: paid, and the copy is made again as ever, now of all of it.
    fake.importRefuse = 0; sql("UPDATE server_history SET retry = 0 WHERE person = 'dan'"); await copyRuns(uuid);
    assert.ok(owedNow().owed > 0, 'taken in, not yet seen there'); await copyRuns(uuid);
    assert.equal(owedNow().owed, 0); assert.equal(await shown(), undefined);
    for (const kind of Object.keys(HISTORY(2))) assert.ok(HISTORY(2)[kind].every(row => fake.homes.get(uuid).history[kind].some(held => JSON.stringify(held) === JSON.stringify(row))), kind);
    sql("UPDATE server_history SET at = at - 172800000 WHERE person = 'dan'"); changedAgo('dan', 31 * minute); await copyRuns(uuid);
    const now = copyOf('dan'); assert.notEqual(now.hash, was.hash); assert.equal(openedCopy(now.body, `${sql('SELECT id FROM hubs')[0].id}/dan/history`).playstate.length, 3);
    // Owed to a setup that already holds as much: paid without sending anything, and that is the copy.
    sql(`UPDATE server_history SET owed = ${Date.now()}, retry = 0 WHERE person = 'dan'`); const asked = await copyRuns(uuid);
    assert.equal(owedNow().owed, 0); assert.ok(!asked.some(call => call.includes(' import')), String(asked)); assert.equal(copyOf('dan').hash, now.hash);
    // Too big to keep: not kept, the copy before stays, and Background work says so; once it fits again it is kept.
    await vars({HISTORY_KB: '0.1'}); fake.homes.get(uuid).history.ratings.push({profile: '', metaId: 'tt0944947', rating: 9, metaType: 'series', updatedAt: '2026-12-04T11:00:00.000Z'});
    sql("UPDATE server_history SET at = at - 172800000 WHERE person = 'dan'"); changedAgo('dan', 31 * minute); await copyRuns(uuid);
    const big = sql("SELECT big, hash, hex(body) AS body FROM server_history WHERE person = 'dan'")[0]; assert.ok(big.big > 0); assert.equal(big.body, now.body); assert.equal(big.hash, now.hash);
    assert.equal((await owner('GET', '/api/state')).body.hub.jobs.historyBig, 1);
    await vars({}); sql("UPDATE server_history SET at = at - 172800000 WHERE person = 'dan'"); changedAgo('dan', 31 * minute); await copyRuns(uuid);
    const fits = sql("SELECT big, hash FROM server_history WHERE person = 'dan'")[0]; assert.equal(fits.big, 0); assert.notEqual(fits.hash, now.hash); assert.equal((await owner('GET', '/api/state')).body.hub.jobs.historyBig, 0);
  } finally {fake.importRefuse = 0; await vars({});}
});
test('a move is safe for history: each person’s outcome is kept; the setup they leave stays until the new one holds at least as many of each kind as the copy, read once into the copy when it answers, the copy sent again until then; their 30 days to be removed count from then; the Servers card says how many', async () => {
  const outcome = name => sql(`SELECT owed, switched, carried, verified FROM server_history WHERE person = '${name.toLowerCase()}'`)[0];
  const heldNow = name => leftNow().filter(row => row.owner === name.toLowerCase() && row.value.kind === 'aiom');
  const moved = async () => {const jobs = (await owner('GET', '/api/state')).body.hub.jobs; return [jobs.historyMoved, jobs.historyMoving];};
  const owing = () => sql('SELECT count(*) AS n FROM server_history WHERE owed > 0')[0].n, runs = async (most, until) => {for (let n = 0; n < most && !until(); n++) {await cron(HISTORY_TURN); await idle();}};
  // Everyone's copy made afresh.
  for (const [n, name] of MOVERS.entries()) fake.homes.get(aiomOf(name).uuid).history = HISTORY(n);
  sql('DELETE FROM server_history'); await runs(8, () => sql('SELECT count(*) AS n FROM server_history WHERE body IS NOT NULL')[0].n >= MOVERS.length);
  // Something Dan rated on his server after his copy was made: only the setup he is on has it.
  fake.homes.get(aiomOf('Dan').uuid).history.ratings.push({profile: '', metaId: 'tt0944947', rating: 7, metaType: 'series', updatedAt: '2026-12-06T10:00:00.000Z'});
  const first = Object.fromEntries(MOVERS.map(name => [name, aiomOf(name).uuid]));
  fake.importRefuse = 403;
  try {
    // A move the new server will not take anyone's history in for: the switch goes ahead without it, each person's outcome is kept, and
    // the setups they left are not removed.
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200); await inSteps('refused');
    for (const name of MOVERS) {const got = outcome(name); assert.equal(got.carried, 'none', name); assert.ok(got.owed > 0 && got.switched > 0 && !got.verified, name); assert.equal(heldNow(name).length, 1, name);}
    assert.deepEqual(await moved(), [0, MOVERS.length], 'the Servers card: still being brought over');
    await leaveNow(); for (const name of MOVERS) assert.deepEqual(heldNow(name).map(row => row.value.uuid), [first[name]], `${name}: kept while short`);
    // And back again at once, still refused: both setups they left wait.
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200); await inSteps('back, refused');
    await leaveNow(); for (const name of MOVERS) {assert.equal(heldNow(name).length, 2, name); assert.ok(outcome(name).owed > 0, name);}
    // Taken in now: the copy is sent again, then seen there; Dan's rating, read from the setup he first left, with it.
    fake.importRefuse = 0; sql('UPDATE server_history SET retry = 0, tries = 0'); await runs(20, () => !owing());
    for (const [n, name] of MOVERS.entries()) {
      const got = outcome(name); assert.equal(got.owed, 0, name); assert.ok(got.verified >= got.switched, name);
      for (const kind of Object.keys(HISTORY(n))) assert.ok(HISTORY(n)[kind].every(row => historyOf(name)[kind].some(kept => JSON.stringify(kept) === JSON.stringify(row))), `${name}: ${kind}`);
      // Let go, the 30 days counting from now.
      for (const row of heldNow(name)) {assert.equal(row.value.hold, undefined, name); assert.ok(row.value.since * 1000 >= got.verified - 1000, `${name}: from then`);}
    }
    assert.ok(historyOf('Dan').ratings.some(row => row.metaId === 'tt0944947'), 'from the setup he first left');
    assert.deepEqual(await moved(), [MOVERS.length, 0], 'the Servers card: brought over');
    await leaveNow(); for (const name of MOVERS) assert.deepEqual(heldNow(name), [], `${name}: removed`);
  } finally {fake.importRefuse = 0;}
});
test('a new setup that takes the history in and stays short (a title its server cannot take) keeps the setup they left: sent the history three tries, then rested a day, never every run; thirty days on, let be, the copy keeping what it lacks', async () => {
  const owedOf = name => sql(`SELECT owed, tries, retry FROM server_history WHERE person = '${name}'`)[0], dan = () => aiomOf('Dan').uuid;
  const heldNow = () => leftNow().filter(row => row.owner === 'dan' && row.value.kind === 'aiom' && row.value.hold);
  // Dan's copy holds a rating (the test above) the new server cannot take in.
  assert.ok(openedCopy(copyOf('dan').body, `${sql('SELECT id FROM hubs')[0].id}/dan/history`).ratings.some(row => row.metaId === 'tt0944947'));
  fake.unresolved = new Set(['tt0944947']);
  try {
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200); await inSteps('one short');
    const from = fake.pages.length;
    for (let n = 0; n < 12; n++) {await cron(HISTORY_TURN); await idle();}
    // Three sends after the switch, then a day's rest: still owed, the setup he left still held; everyone else there and let go.
    assert.equal(imports(from, dan()), 3, 'three tries, not one a run'); const {owed, tries, retry} = owedOf('dan');
    assert.ok(owed > 0 && tries === 3 && retry - Date.now() > 23 * 3_600_000, JSON.stringify({tries, wait: retry - Date.now()})); assert.equal(heldNow().length, 1);
    for (const name of MOVERS.filter(name => name !== 'Dan')) assert.equal(owedOf(name.toLowerCase()).owed, 0, name);
    assert.deepEqual((await owner('GET', '/api/state')).body.hub.jobs.historyMoving, 1);
    // Thirty days on, still short: let be. The setup he left is let go, nothing more is sent, and the copy keeps the title.
    sql(`UPDATE server_history SET retry = 0, owed = ${Date.now() - 31 * 86_400_000} WHERE person = 'dan'`); const sent = fake.pages.length;
    for (let n = 0; n < 8 && owedOf('dan').owed; n++) {await cron(HISTORY_TURN); await idle();}
    assert.equal(owedOf('dan').owed, 0); assert.deepEqual(heldNow(), []); assert.equal(imports(sent, dan()), 0);
    assert.ok(openedCopy(copyOf('dan').body, `${sql('SELECT id FROM hubs')[0].id}/dan/history`).ratings.some(row => row.metaId === 'tt0944947'), 'kept in the copy');
  } finally {fake.unresolved = new Set();}
  // Back on the first, as the tests after this one have it.
  assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200); await inSteps('back'); await leaveNow();
});
test('a setup left behind is never let go before it is read: its server silent at the switch and after, the new setup is copied here meanwhile (with or without a copy before) and the old one waits; once it answers, what only it had comes along, and then it is let go', async () => {
  const outcome = name => sql(`SELECT owed, verified, body IS NOT NULL AS kept FROM server_history WHERE person = '${name}'`)[0];
  const heldNow = name => leftNow().filter(row => row.owner === name && row.value.kind === 'aiom' && row.value.hold);
  // Eli has a copy; Cat has none. Something Eli rated after his copy was made is only on the setup he is on.
  const late = {profile: '', metaId: 'tt0903747', rating: 9, metaType: 'series', updatedAt: '2026-12-06T11:00:00.000Z'};
  fake.homes.get(aiomOf('Eli').uuid).history.ratings.push(late); const cats = structuredClone(fake.homes.get(aiomOf('Cat').uuid).history);
  assert.ok(cats.playstate.length > 0 && outcome('eli').kept);
  fake.dead.add('one:aiom'); sql("DELETE FROM server_history WHERE person = 'cat'");
  try {
    assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: TWO})).status, 200); await inSteps('the old server silent');
    // However often it is tried while the old server is silent: owed, the setups they left held, never let go.
    for (let n = 0; n < 3; n++) await leaveNow();
    for (const name of ['eli', 'cat']) {const got = outcome(name); assert.ok(got.owed > 0 && !got.verified, name); assert.equal(heldNow(name).length, 1, name); assert.ok(!heldNow(name)[0].value.read, name);}
    // Cat, with no copy before, has one now: of what her new setup holds.
    assert.equal(outcome('cat').kept, 1, 'a copy of her new setup');
    // It answers: read once into the copy, sent on, seen there, and let go.
    fake.dead.delete('one:aiom'); await leaveNow();
    for (const name of ['eli', 'cat']) {const got = outcome(name); assert.equal(got.owed, 0, name); assert.ok(got.verified > 0, name); assert.deepEqual(heldNow(name), [], name);}
    assert.ok(historyOf('Eli').ratings.some(row => row.metaId === late.metaId), 'what only his old setup had');
    for (const kind of Object.keys(cats)) assert.ok(cats[kind].every(row => historyOf('Cat')[kind].some(kept => JSON.stringify(kept) === JSON.stringify(row))), `Cat: ${kind}`);
  } finally {fake.dead.delete('one:aiom');}
  // Back on the first, as the tests after this one have it.
  assert.equal((await owner('PUT', '/api/host', {aiostreams: TWO, aiometadata: UP})).status, 200); await inSteps('back'); await leaveNow();
});
/* ---------- a backup (worker/backup.ts; sealed and opened as the page does, src/backup.ts) ---------- */
const PHRASE = 'amber anchor apple arrow aspen badge bamboo basil', PLANTED = 'planted-9f3a';
let backupFile = '';
// Made as the page makes it (src/pages.tsx, BackupSheet): begun with the password, then each page of each table read.
async function backupNow(password = 'correct horse') {
  const start = await owner('POST', '/api/backup', {password}); assert.equal(start.status, 200, JSON.stringify(start.body));
  const {stamp, tables: names, ...head} = start.body, tables = {}, counts = {};
  for (const table of names) for (let after = 0; ;) {
    const got = await owner('GET', `/api/backup/${encodeURIComponent(table)}?after=${after}&stamp=${encodeURIComponent(stamp)}`), into = tables[table] ??= {}; assert.equal(got.status, 200, table);
    if (got.body.rows) (into.rows ??= []).push(...got.body.rows); if (got.body.locked) (into.locked ??= []).push(got.body.locked); counts[table] = (counts[table] ?? 0) + got.body.count; if (got.body.next === null) break; after = got.body.next;
  }
  return {...head, tables, counts};
}
test('every table of the database is placed in a backup: in it, locked in it, or left out and why (a migration that adds one says where)', async () => {
  const source = readFileSync('worker/backup.ts', 'utf8'), block = /export const PLACES[^{]*\{([\s\S]*?)\n\};/.exec(source)[1], placed = new Set([...block.matchAll(/(\w+): '/g)].map(match => match[1]));
  const own = new RegExp(/export const OWN_TABLES = \/(.*)\/;/.exec(source)[1]), tables = sql("SELECT name FROM sqlite_master WHERE type = 'table'").map(row => row.name).filter(name => !own.test(name));
  assert.deepEqual(tables.filter(name => !placed.has(name)), [], 'tables no backup places (worker/backup.ts, PLACES)'); assert.deepEqual([...placed].filter(name => !tables.includes(name)), [], 'places for tables that are not there');
});
test('a backup: the manager’s part holds the hub, and what only a person may see is locked inside it, opened only with this copy’s key; no Trakt sign-in, MDBList key, own setup, password or synced title is in what the manager can open; the passphrase alone opens the file', {skip: !process.features.typescript}, async () => {
  const {seal, open, offered, strong} = await import('../src/backup.ts');
  // Planted: Ada joined, with a password of her own, her MDBList key, a Trakt sign-in and a title in what was synced for her.
  sql(`UPDATE people SET joined = 1, pass = 'pbkdf2.50000.${PLANTED}.hash' WHERE id = 'ada'; INSERT OR REPLACE INTO sent (hub, person, place, play, at, title) SELECT id, 'ada', 'trakt', 'p-${PLANTED}', 1, 'Title ${PLANTED}' FROM hubs`);
  keepSecret('ada', 'mdblist', {key: `${PLANTED}-mdblist`}); keepSecret('ada', 'trakt-scrobble', {access: `${PLANTED}-trakt`, refresh: `${PLANTED}-trakt-refresh`, name: 'Ada'});
  assert.equal((await owner('POST', '/api/backup', {password: 'not it'})).status, 403);
  const backup = await backupNow(), own = aiomOf('Ada'), seen = JSON.stringify({...backup, tables: Object.fromEntries(Object.entries(backup.tables).map(([name, part]) => [name, part.rows ?? []]))});
  for (const secret of [PLANTED, own.password, own.uuid]) assert.ok(!seen.includes(secret), `${secret} is not in the manager’s part`);
  assert.ok(Object.values(backup.tables).flatMap(part => part.locked ?? []).every(page => page.startsWith('b1.') && !page.includes(PLANTED)));
  assert.ok(backup.tables.people.rows.some(row => row.id === 'ada' && row.pass === undefined)); assert.ok(backup.tables.secrets.rows.some(row => row.kind === 'key:tmdb' && row.value === 'good-tmdb-key'));
  assert.ok(backup.tables.secrets.rows.some(row => row.owner === 'ada' && row.kind === 'signin' && row.value.password)); assert.equal(backup.hub.server, 'aiosserverid'); assert.ok(backup.schema.startsWith('0076'));
  assert.ok((await owner('GET', '/api/state')).body.hub.jobs.backupAt > 0, 'when it was made, for General');
  // Sealed with the passphrase: it opens with that alone; not with another, a byte changed, cut short, or from a newer version.
  const file = await seal(PHRASE, backup), sealed = JSON.parse(file); assert.ok(!file.includes(PLANTED) && !file.includes('good-tmdb-key'));
  assert.deepEqual(await open(PHRASE, file), backup);
  await assert.rejects(open(`${PHRASE}x`, file), /does not open/); await assert.rejects(open(PHRASE, JSON.stringify({...sealed, data: `${sealed.data[0] === 'A' ? 'B' : 'A'}${sealed.data.slice(1)}`})), /does not open/);
  await assert.rejects(open(PHRASE, file.slice(0, file.length / 2)), /not a backup/); await assert.rejects(open(PHRASE, JSON.stringify({...sealed, version: 2})), /newer version/);
  await assert.rejects(open(PHRASE, JSON.stringify({...sealed, rounds: sealed.rounds - 1})), /does not open/, 'the header is part of what is sealed');
  assert.ok(strong(offered()) && offered().split(' ').length === 8 && !strong('eleven char'));
  backupFile = file;
});
test('deleting the hub removes every setup; one whose server does not answer is said once, with where it is, and Delete anyway leaves it there', async () => {
  const me = (await owner('GET', '/api/state')).body;
  sql("INSERT OR REPLACE INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, body) SELECT id, 'ada', 'x', '/UserViews', 'strand', 0, 1, 'x', 'all', 1, 1, 1, 'x', 1, '{}' FROM hubs; INSERT OR REPLACE INTO server_history (hub, person, at, hash, size) SELECT id, 'ada', 1, 'x', 1 FROM hubs; INSERT OR REPLACE INTO kept_people (hub, person, moved) SELECT id, 'ada', 1 FROM hubs");
  // The AIOStreams setup left on the first server (the moves above) is still to be removed, and that server is silent.
  const refused = await owner('POST', '/api/hub/delete', {password: 'correct horse'});
  assert.equal(refused.status, 409); assert.match(refused.body.message, new RegExp(`^One setup on ${new URL(UP).host} could not be removed`));
  assert.equal(fake.homes.size, 0); assert.deepEqual([...fake.configs.values()].map(config => config.server ?? 'one'), ['one']); assert.equal((await owner('GET', '/api/state')).status, 200, 'nothing else was deleted');
  const done = await owner('POST', '/api/hub/delete', {password: 'correct horse', anyway: true});
  assert.equal(done.status, 200, JSON.stringify(done.body)); assert.deepEqual(done.body.stays, [{host: new URL(UP).host, count: 1}]); assert.equal(fake.configs.size, 1, 'that one stays there');
  assert.ok(me); assert.deepEqual(sql('SELECT person FROM kept UNION ALL SELECT person FROM kept_people UNION ALL SELECT person FROM server_history'), []); assert.deepEqual(sql('SELECT count(*) AS n FROM secrets'), [{n: 0}]);
  fake.dead.clear();
});
test('a backup restores only into a copy with no hub: as it was, its code kept, a new password, what only a person may see opened with this copy’s key; nobody’s sync on, no Trakt, and nothing sent to Trakt or MDBList in its first hour', {skip: !process.features.typescript}, async () => {
  const {open} = await import('../src/backup.ts'), backup = await open(PHRASE, backupFile), back = client(), hub = {id: backup.hub.id, code: backup.hub.code};
  assert.equal((await back('POST', '/api/restore', {code: 'not it', version: 1, hub})).status, 403); assert.equal((await back('POST', '/api/restore', {code: 'local-claim', version: 2, hub})).status, 400);
  const pages = async (stamp, only) => {
    for (const [table, part] of Object.entries(backup.tables).filter(([table]) => !only || only.includes(table))) {
      for (let at = 0; at < (part.rows?.length ?? 0); at += 500) assert.equal((await back('POST', `/api/restore/${encodeURIComponent(table)}`, {stamp, hub, rows: part.rows.slice(at, at + 500)})).status, 200, table);
      for (const locked of part.locked ?? []) assert.equal((await back('POST', `/api/restore/${encodeURIComponent(table)}`, {stamp, hub, locked})).body.skipped, undefined, table);
    }
  };
  // Broken off after a few pages, then begun again from the start with the same file: one hub, every row once.
  let {stamp} = (await back('POST', '/api/restore', {code: 'local-claim', version: 1, hub})).body; await pages(stamp, ['groups', 'people', 'plays']);
  assert.equal((await back('GET', '/api/state')).status, 401, 'no hub until it is done'); stamp = (await back('POST', '/api/restore', {code: 'local-claim', version: 1, hub})).body.stamp; await pages(stamp);
  // A page locked with another copy's key (as one is, a byte changed) is left out, and said.
  const other = backup.tables['secrets:own'].locked[0]; assert.equal((await back('POST', '/api/restore/secrets:own', {stamp, hub, locked: `${other.slice(0, 10)}${other[10] === 'A' ? 'B' : 'A'}${other.slice(11)}`})).body.skipped, true);
  const done = await back('POST', '/api/restore/done', {stamp, hub: backup.hub, password: 'restored horse'});
  assert.equal(done.status, 200, JSON.stringify(done.body)); assert.equal(done.body.code, backup.hub.code); assert.equal(done.body.people, backup.counts.people); assert.equal(done.body.plays, backup.counts.plays); assert.equal(done.body.joined, 1);
  assert.equal((await client()('POST', '/api/restore', {code: 'local-claim', version: 1, hub})).status, 403, 'nothing over a hub');
  // As it was: its people and groups, under its code, signed in with the new password.
  const state = (await back('GET', '/api/state')).body.hub; assert.equal(state.code, backup.hub.code);
  assert.deepEqual(state.people.map(person => person.name).sort(), backup.tables.people.rows.map(row => row.name).sort()); assert.deepEqual(state.groups.map(group => group.id).sort(), backup.tables.groups.rows.map(row => row.id).sort());
  assert.equal((await client()('POST', '/api/signin', {username: backup.hub.code, password: 'restored horse'})).status, 200);
  // Her own sign-in opened here, and her MDBList key, sealed again for here; no Trakt sign-in, no setup (made anew), nobody's sync on.
  assert.deepEqual(sql("SELECT joined, substr(pass, 1, 24) AS pass FROM people WHERE id = 'ada'"), [{joined: 1, pass: `pbkdf2.50000.${PLANTED}`.slice(0, 24)}]);
  const rows = vaultNow(); assert.equal(rows.find(row => row.owner === 'ada' && row.kind === 'mdblist').value.key, `${PLANTED}-mdblist`);
  assert.deepEqual(rows.filter(row => /^(trakt|aiom|catalogs|players|upstream|left:)/.test(row.kind)).map(row => row.kind), []);
  assert.ok(state.people.every(person => !person.trakt && !person.lists), 'nobody’s sync is on');
  // Its first hour: its setups made anew, an app signed in and playing, the cron run: nothing reaches Trakt or MDBList.
  const before = [trakt.calls.length, trakt.refreshed.length, lists.all.filter(call => !call.startsWith('GET ')).length, fake.watched.length, fake.pauses.length, lists.saved.length];
  for (let n = 0; n < 4 && (await back('POST', '/api/sync', {})).body.more; n++);
  const pass = (await back('GET', '/api/people/ada/signin')).body.password, signed = JSON.parse((await raw('/Users/AuthenticateByName', '', {method: 'POST', headers: app('', 'restored'), body: JSON.stringify({Username: 'Ada', Pw: pass})})).text);
  const ada = homeApp(signed.AccessToken, {deviceId: 'restored'}); assert.equal(signed.ServerId, 'aiosserverid', 'the server apps know, the same');
  await ada('/Sessions/Playing', {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 0})}); await ada('/Sessions/Playing/Stopped', {method: 'POST', body: JSON.stringify({ItemId: ITEM, PositionTicks: 60e8})});
  for (let n = 0; n < 3; n++) {await cron(); await idle();}
  assert.deepEqual([trakt.calls.length, trakt.refreshed.length, lists.all.filter(call => !call.startsWith('GET ')).length, fake.watched.length, fake.pauses.length, lists.saved.length], before);
});
