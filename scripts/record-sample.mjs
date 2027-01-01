// Records the made-up hub behind the preview (/?sample) into src/sample/recorded.json.
// It runs against the local test Worker that `tests/run.sh sample` starts (a throwaway local database, no real accounts):
// it builds a small hub through the hub's own API and player address, then keeps the answers the pages ask for.
//   npm run sample:record   builds the hub and writes the file
//   npm run sample:check    builds the hub and only says whether the file still has the shape the Worker answers with
// The people, the keys and the places are invented. The titles are real (src/sample/titles.json: recorded once from a test hub's Homes
// and TMDB), so the stand-ins answer with them; nothing else is read from any real hub.
import http from 'node:http';
import {createECDH, createHash, generateKeyPairSync, randomBytes} from 'node:crypto';
import {PORT, STANDIN, UP, idle, query} from '../tests/local.mjs';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`, CHECK = process.argv.includes('--check');
const FILE = new URL('../src/sample/recorded.json', import.meta.url);
const say = text => console.log(`sample: ${text}`), pause = ms => new Promise(done => setTimeout(done, ms));
const hash = text => {let h = 7; for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h;};

/* ---------- the titles ---------- */
// Filler names for the made-up lists the stand-ins answer with (discover, recommendations): what the Worker only counts and ranks,
// which no page shows. The titles people watch, their directors and watchlists are real (titles.json, `held`).
const A = ['Quiet', 'Paper', 'Copper', 'Winter', 'Hollow', 'Bright', 'Distant', 'Amber', 'Silver', 'Northern', 'Second', 'Borrowed'];
const B = ['Signal', 'Atlas', 'Parade', 'Meadow', 'Lantern', 'Harvest', 'Compass', 'Station', 'Orchard', 'Tide', 'Summer', 'Letters'];
const made = id => `The ${A[id % A.length]} ${B[Math.floor(id / A.length) % B.length]}`;
const H = JSON.parse(readFileSync(new URL('../src/sample/titles.json', import.meta.url), 'utf8')).held;
// The id AIOMetadata gives a title on a person's own server, worked out from its TMDB id (worker/here.ts, packed).
function packed(kind, tmdb, season, episode) {
  const bytes = new Uint8Array(16), s = kind === 4 ? season : 0xffff, e = kind === 4 ? episode : 0xffff;
  bytes[0] = 0xa1; bytes[1] = (kind << 4) | 2; bytes[2] = kind === 1 ? 1 : 2;
  for (let at = 8, rest = tmdb; at >= 3; at--, rest = Math.floor(rest / 256)) bytes[at] = rest % 256;
  bytes[9] = s >> 8; bytes[10] = s & 255; bytes[11] = e >> 8; bytes[12] = e & 255; bytes[13] = 1;
  const hex = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
/* `SCALE`: the sittings below were written for titles `was` minutes long; each plays the same share of the real one (sitting). */
const HELD = {}, SCALE = {};
const movie = ({tmdb, title, runtime}, was) => {const Id = packed(1, tmdb); HELD[Id] = {Id, Type: 'Movie', Name: title, RunTimeTicks: runtime * 60e7, ProviderIds: {Tmdb: String(tmdb)}}; SCALE[Id] = runtime / was; return Id;};
const show = ({tmdb, title}) => {const Id = packed(2, tmdb); HELD[Id] = {Id, Type: 'Series', Name: title, ProviderIds: {Tmdb: String(tmdb)}}; return Id;};
const episode = (held, season, number, was) => {const [name, minutes] = held.episodes[`${season}x${number}`], Id = packed(4, held.tmdb, season, number), SeriesId = packed(2, held.tmdb); HELD[Id] = {Id, Type: 'Episode', Name: name, SeriesId, SeriesName: HELD[SeriesId].Name, ParentIndexNumber: season, IndexNumber: number, RunTimeTicks: minutes * 60e7, ProviderIds: {}}; SCALE[Id] = minutes / was; return Id;};
const GLASS = movie(H.glass, 104), KITES = movie(H.kites, 92), ORBIT = movie(H.orbit, 118), ENGINES = movie(H.engines, 96), FERRY = movie(H.ferry, 88);
show(H.harbor); show(H.north);
const HARBOR = {s1e1: episode(H.harbor, 1, 1, 48), s2e3: episode(H.harbor, 2, 3, 50), s2e4: episode(H.harbor, 2, 4, 50)};
const NORTH = {e7: episode(H.north, 1, 7, 44), e8: episode(H.north, 1, 8, 44), e9: episode(H.north, 1, 9, 46)};
const heldBy = tmdb => Object.values(H).find(one => one.tmdb === tmdb);
const nameOf = id => heldBy(id)?.title ?? made(id);

/* ---------- stand-ins: AIOStreams, AIOMetadata (each setup also a Jellyfin server), TMDB, Trakt, MDBList ---------- */
// `dead`: the stand-ins (by port) whose AIOMetadata answers nothing, the connection cut. `notified`: what the hub sent to a notification
// address or a device (tests/run.sh, NOTIFY_VIA), its body as text.
// The manager's own servers (the AIOMetadata one is the one that fails), the public ones the hub keeps as backups (the recorded site's
// own choice, AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN, as an operator may set them), and the manager's refresher: the addresses the local
// run's stand-ins are shown under. All made up, the public ones too: Lighthouse, of the preview's made-up list (src/sample/uptime.json).
const MINE = {home: 'https://aiometadata.example.com', streams: 'https://aiostreams.example.com'}, PUBLIC = {home: 'https://aiometadata.lighthouse.example.net', streams: 'https://aiostreams.lighthouse.example.net'};
const REFRESHER = 'https://refresher.example.com', REFRESHER_PING = `${REFRESHER}/ping/our-place`;
const fake = {configs: new Map(), homes: new Map(), made: 0, missed: new Set(), trakt: 0, dead: new Set(), notified: []};
const uuidOf = n => `${String(n).padStart(8, '0')}-0000-4000-8000-0000000000aa`;
const films = (from, count) => Array.from({length: count}, (_, n) => ({id: from + n, title: made(from + n), name: made(from + n), vote_average: 7.2 + (n % 5) / 5, release_date: '2021-03-01', first_air_date: '2021-03-01'}));
function tmdb(where, ask) {
  const [kind, id, more] = where.split('/'), n = Number(id);
  if (kind === 'discover') return {results: films(930000 + hash(ask.toString()) % 5000, 20)};
  if (kind === 'collection') return {name: `${made(n)} Collection`, parts: films(n * 3 % 90000 + 940000, 3)};
  if (more === 'recommendations' || more === 'similar') return {results: films(950000 + n % 4000 * 10, 10)};
  if (more === 'release_dates') return {results: [{iso_3166_1: 'US', release_dates: [{certification: 'PG'}]}]};
  if (more === 'content_ratings') return {results: [{iso_3166_1: 'US', rating: 'TV-PG'}]};
  if (more) return null;
  // A held film's own director (a crew pick names them); any other film's, made up, as no page shows it.
  if (kind === 'movie') return {id: n, title: nameOf(n), belongs_to_collection: n % 2 ? {id: 960000 + n % 100, name: `${nameOf(n)} Collection`} : null, genres: [{id: 18}, {id: 35}], credits: {crew: [{...(heldBy(n)?.director ?? {id: 970000 + n % 7, name: 'Someone'}), job: 'Director'}]}};
  if (kind === 'tv') return {id: n, name: nameOf(n), genres: [{id: 18}], last_episode_to_air: {season_number: 2, episode_number: 6}, backdrop_path: '/sample.jpg'};
  return null;
}
const WATCHLIST = [{type: 'movie', listed_at: '2026-01-01T00:00:00.000Z', movie: {title: H.engines.title, year: H.engines.year, ids: {trakt: 4, tmdb: H.engines.tmdb}}}, {type: 'show', listed_at: '2026-01-01T00:00:00.000Z', show: {title: H.north.title, year: H.north.year, ids: {trakt: 12, tmdb: H.north.tmdb}}}];
const TRAKT = {
  '/sync/last_activities': {movies: {watched_at: '2020-01-01T00:00:00.000Z', paused_at: '2020-01-01T00:00:00.000Z'}, episodes: {watched_at: '2020-01-01T00:00:00.000Z', paused_at: '2020-01-01T00:00:00.000Z'}},
  '/sync/watchlist/all/added/desc': WATCHLIST,
  '/recommendations/movies': films(980000, 12).map(item => ({title: item.title, year: 2021, ids: {trakt: item.id, tmdb: item.id}})),
  '/recommendations/shows': films(981000, 8).map(item => ({title: item.title, year: 2021, ids: {trakt: item.id, tmdb: item.id}})),
  '/users/me/lists': [{name: 'Weekend rewatches', privacy: 'private', item_count: 24, ids: {trakt: 501, slug: 'weekend-rewatches'}}, {name: 'Heist nights', privacy: 'public', item_count: 12, ids: {trakt: 502, slug: 'heist-nights'}}],
  '/users/likes/lists': [{type: 'list', list: {name: 'Sunday slow films', privacy: 'public', item_count: 18, ids: {trakt: 777}}}],
};
function traktAnswer(request, path, body, send, answer) {
  // Jonah's connection is one Trakt no longer takes (build, below): renewing it is turned away, as Trakt does a connection taken back.
  if (path === '/oauth/token' && body?.refresh_token === 'sample-refresh-jonah') return send(400, {error: 'invalid_grant'});
  if (path === '/oauth/token') {const n = ++fake.trakt; return send(200, {access_token: `sample-access-${n}`, refresh_token: `sample-refresh-${n}`, expires_in: 7 * 86400, created_at: Math.floor(Date.now() / 1000), token_type: 'bearer', scope: 'public'});}
  if (path === '/oauth/revoke') return send(200, {});
  if (path === '/users/settings') return send(200, {user: {username: 'nora_watches', ids: {slug: 'nora-watches'}}});
  const [where, query] = path.split('?');
  if (request.method === 'GET') {
    const items = /\/lists\/\d+\/items$/.test(where) ? films(982000 + hash(where) % 500, 4).map(item => ({type: 'movie', movie: {title: item.title, year: 2021, votes: 100, ids: {trakt: item.id, tmdb: item.id}}})) : TRAKT[where] ?? (/^\/shows\/\d+\/progress/.test(where) ? null : []);
    if (!items) return send(404, {});
    const ask = new URLSearchParams(query ?? ''), limit = Number(ask.get('limit')) || 100, page = Number(ask.get('page')) || 1;
    answer.writeHead(200, {'content-type': 'application/json', 'x-pagination-page': String(page), 'x-pagination-page-count': String(Array.isArray(items) ? Math.max(1, Math.ceil(items.length / limit)) : 1)});
    return answer.end(JSON.stringify(Array.isArray(items) && ask.has('page') ? items.slice((page - 1) * limit, page * limit) : items));
  }
  if (path === '/sync/watchlist' || path === '/sync/history') return send(201, {added: {movies: 0, shows: 0, episodes: 0}, existing: {movies: 0, shows: 0}, not_found: {movies: [], shows: [], episodes: []}});
  if (path.endsWith('/remove')) return send(200, {deleted: {movies: 0, episodes: 0, shows: 0}, not_found: {movies: [], shows: [], seasons: [], episodes: [], ids: []}});
  return send(201, {});
}
const KEYS = new Set(['hub-mdblist-key', 'jonah-mdblist-key']);
function mdblist(request, path, send) {
  const [where, query] = path.split('?'), ask = new URLSearchParams(query ?? '');
  if (!KEYS.has(ask.get('apikey'))) return send(403, {});
  if (where === '/user') return send(200, {username: ask.get('apikey') === 'jonah-mdblist-key' ? 'jonah_lists' : 'ourplace'});
  if (where === '/lists/user') return send(200, [{id: 4242, name: 'Award winners', slug: 'award-winners', items: 60, mediatype: 'movie'}, {id: 4243, name: 'Under 90 minutes', slug: 'under-90-minutes', items: 41, mediatype: 'movie'}]);
  if (where === '/lists/liked') return send(200, {lists: [{id: 6161, name: 'Rainy day shows', slug: 'rainy-day-shows', items: 15, mediatype: 'show', user_name: 'someone'}], pagination: {page: 1, limit: 50, offset: 0, total: 1, has_more: false}});
  if (/^\/lists\/\d+\/items$/.test(where)) return send(200, [{id: H.glass.tmdb, rank: 1, title: H.glass.title, mediatype: 'movie', ids: {tmdb: H.glass.tmdb}}]);
  if (/^\/lists\/[\w.-]+\/[\w.-]+$/.test(where)) return send(200, [{id: 5151, name: where.split('/')[3].replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), mediatype: 'movie', items: 30}]);
  if (where === '/watchlist/items') return send(200, Number(ask.get('offset')) ? [] : [{id: H.ferry.tmdb, title: H.ferry.title, mediatype: 'movie', ids: {tmdb: H.ferry.tmdb}, watchlist_at: '2026-01-01T00:00:00.000Z'}]);
  if (where === '/sync/playback') return send(200, []);
  if (where === '/sync/watched' && request.method === 'GET') return send(200, {movies: [], shows: [], episodes: []});
  if (/^\/sync\/history\/(movie|show)\//.test(where)) return send(200, {type: where.split('/')[3], play_count: 0, truncated: false, plays: []});
  if (where === '/sync/watched') return send(200, {added: {movies: 1}, not_found: {movies: [], shows: [], episodes: []}});
  if (where.startsWith('/scrobble/')) return send(201, {action: where.split('/')[2]});
  return send(200, {});
}
async function answerAsked(request, answer) {
  const send = (status, body) => {answer.writeHead(status, {'content-type': 'application/json'}); answer.end(JSON.stringify(body));};
  const chunks = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const bytes = Buffer.concat(chunks), raw = bytes.toString(); let body = {}; try {body = raw ? JSON.parse(raw) : {};} catch { /* not JSON */ }
  const url = request.url, [id, pass] = request.headers.authorization?.startsWith('Basic ') ? atob(request.headers.authorization.slice(6)).split(':') : [];
  const mine = () => fake.configs.get(id)?.password === pass ? fake.configs.get(id) : null;
  if (url.startsWith('/notice/')) {answer.writeHead(204); return answer.end();}
  if (url.startsWith('/notify/')) {fake.notified.push({path: url, body: raw}); return send(201, {});}
  if (fake.dead.has(request.socket.localPort) && /^\/(api\/config|jellyfin|stremio)\//.test(url)) return request.socket.destroy();
  if (url === '/') return send(200, {});
  if (url.startsWith('/trakt/')) return traktAnswer(request, url.slice(6), body, send, answer);
  if (url.startsWith('/mdblist/')) return mdblist(request, url.slice(8), send);
  if (url.startsWith('/tmdb3/')) {const [where, query] = url.slice(7).split('?'), found = tmdb(where, new URLSearchParams(query ?? '')); return found ? send(200, found) : send(404, {});}
  const chart = /^\/flix\/([a-z-]+)\.json$/.exec(url);
  if (chart) return send(200, {region: chart[1], charts: [{catalog_id: 'netflix.movies', entries: films(990000, 10).map((item, n) => ({rank: n + 1, title: item.title, tmdb: {id: item.id, media_type: 'movie'}}))}, {catalog_id: 'netflix.series', entries: films(991000, 10).map((item, n) => ({rank: n + 1, title: item.title, tmdb: {id: item.id, media_type: 'tv'}}))}]});
  if (url.startsWith('/tmdb')) return send(200, {});
  if (url === '/api/v1/status') return send(200, {data: {settings: {protected: false, presets: ['custom', 'torrentio', 'comet', 'meteor', 'stremthruTorz', 'stremthruStore', 'subsource'].map(ID => ({ID}))}}});
  // Each setup's own page (AIOMetadata's): a session opened with its password, then its history read out whole or put in, as a job
  // that is done at once. A setup's history is what was last put in, else none.
  if (url === '/api/own-page/status') return send(200, {enabled: true, hours: 12});
  const page = /^\/api\/own-page\/([0-9a-f-]{36})\/session$/.exec(url), board = /^\/api\/dashboard\/jellyfin\/([0-9a-f-]{36})\/(export|import)(\?apply=1)?$/.exec(url);
  if (page) return fake.homes.get(page[1])?.password === body.password ? send(200, {token: `page-${page[1]}`}) : send(401, {});
  if (board) {
    const home = fake.homes.get(board[1]); if (!home || request.headers['x-own-page'] !== `page-${board[1]}`) return send(401, {});
    if (board[2] === 'export') {answer.writeHead(200, {'content-type': 'application/json'}); return answer.end(home.history ?? JSON.stringify({format: 'aiometadata-history', version: 1, playstate: [], watches: [], ratings: [], watchlist: [], dropped: []}));}
    if (request.method === 'POST') {home.history = bytes; return send(202, {job: {status: 'running'}});}
    return send(200, {job: {status: 'done'}});
  }
  if (url === '/api/config' && request.method === 'GET') return send(200, {addonVersion: '4.1.0'});
  if (url === '/api/config/save') {const uuid = uuidOf(++fake.made); fake.homes.set(uuid, {password: body.password, config: {...body.config, configVersion: 1}}); return send(200, {success: true, userUUID: uuid});}
  if (url.startsWith('/api/config/')) {
    const home = fake.homes.get(url.split('/').pop()); if (!home || home.password !== body.password) return send(401, {});
    if (url.includes('/load/')) return send(200, {success: true, config: home.config});
    if (url.includes('/update/')) {if (body.baseVersion !== home.config.configVersion) return send(409, {}); home.config = {...body.config, configVersion: home.config.configVersion + 1}; return send(200, {success: true});}
    if (url.includes('/delete-user/')) {fake.homes.delete(url.split('/').pop()); return send(200, {success: true});}
  }
  // A row's titles as a player app would get them: seven pictures, told apart by row (the preview puts real posters in their place).
  const row = /^\/stremio\/([^/]+)\/catalog\/([^/]+)\/([^/]+)\.json$/.exec(url);
  if (row) return send(200, {metas: Array.from({length: 7}, (_, n) => ({poster: `https://img.test/${row[3]}/${n}.jpg`}))});
  // A Streams setup's manifest, or the server's own: what the hub's check of a listed server opens.
  if (/^\/stremio\/(.+\/)?manifest\.json$/.test(url)) return send(200, {id: 'com.aiostreams.sample', name: 'AIOStreams', version: '2.0.0'});
  if (url.startsWith('/stremio/')) return send(200, {metas: []});
  if (url.startsWith('/api/v1/user')) {
    if (request.method === 'POST') {const uuid = `cfg-${fake.configs.size + 1}`; fake.configs.set(uuid, {password: body.password, config: body.config}); return send(201, {success: true, data: {uuid}});}
    if (!mine()) return send(401, {});
    if (request.method === 'GET') return send(200, {success: true, data: {userData: {...mine().config}, encryptedPassword: 'sample-sealed'}});
    if (request.method === 'PUT') {mine().config = body.config; return send(200, {success: true});}
    if (request.method === 'DELETE') {fake.configs.delete(id); return send(200, {success: true});}
  }
  if (url === '/jellyfin/System/Info/Public') return send(200, {Id: 'sampleserverid', ServerName: 'AIOStreams'});
  const jf = /^\/jellyfin\/([0-9a-f-]{36})(\/.*)$/.exec(url);
  if (jf) {
    const [, uuid, rest] = jf, home = fake.homes.get(uuid); if (!home) return send(404, {});
    // What a player app asks first, with no sign-in: this setup's server, its app side on.
    if (rest === '/System/Info/Public') return send(200, {Id: uuid, ServerName: 'AIOMetadata', Version: '10.10.7'});
    if (/^\/Items\/[^/]+\/Images\//.test(rest)) {answer.writeHead(200, {'content-type': 'image/jpeg'}); return answer.end('jpeg');}
    if (rest === '/Users/AuthenticateByName') return !home.config.jellyfinAppPassword || body.Pw !== home.config.jellyfinAppPassword ? send(401, {}) : send(200, {AccessToken: `aiom-token-${uuid}`, ServerId: uuid, User: {Id: uuid, Name: home.config.jellyfinUserName, ServerId: uuid}, SessionInfo: {UserId: uuid, Id: uuid.replace(/-/g, '')}});
    if (!(request.headers.authorization ?? '').includes(`Token="aiom-token-${uuid}"`)) return send(401, {});
    if (rest === '/System/Info') return send(200, {Id: uuid, ServerName: 'AIOMetadata', LocalAddress: `${UP}/jellyfin/${uuid}`});
    if (rest === '/Users') return send(200, [{Id: uuid, Name: home.config.jellyfinUserName}]);
    if (rest.startsWith('/Sessions/')) return send(204, {});
    if (rest.startsWith('/UserViews')) return send(200, {Items: []});
    if (/^\/(Videos\/[^/]+\/stream|Items\/[^/]+\/(Download|File))/i.test(rest)) {answer.writeHead(200, {'content-type': 'video/mp4'}); return answer.end('film');}
    const tick = /^\/(?:Users\/[^/]+\/PlayedItems|UserPlayedItems)\/([^/?]+)/.exec(rest);
    if (tick) return send(200, {Played: request.method === 'POST'});
    if (/^\/(?:Users\/[^/]+\/FavoriteItems|UserFavoriteItems)\//.test(rest)) return send(200, {IsFavorite: request.method === 'POST'});
    if (/^\/Users\/[^/]+\/Items\/[^/?]+\/UserData/.test(rest)) return send(200, {});
    if (rest.startsWith('/Shows/')) {const series = decodeURIComponent(rest.split('/')[2]); return send(200, {Items: Object.values(HELD).filter(item => item.SeriesId === series)});}
    if (rest.startsWith(`/Users/${uuid}/Items?`)) {const ids = new URLSearchParams(rest.split('?')[1]).get('Ids'); return send(200, {Items: ids ? ids.split(',').map(item => HELD[item]).filter(Boolean) : []});}
    if (rest.startsWith(`/Users/${uuid}/Items/`)) {const held = HELD[decodeURIComponent(rest.split('/').pop().split('?')[0])]; return held ? send(200, {...held, ServerId: uuid, UserData: {Key: uuid}}) : send(404, {});}
    if (rest.startsWith('/Items')) return send(200, {Items: []});
  }
  fake.missed.add(`${request.method} ${url.split('?')[0]}`);
  send(404, {});
}
const standIn = http.createServer(answerAsked).listen(STANDIN, '127.0.0.1');
// A second Home server and a second Streams server, for the hub's lists: the same stand-ins at addresses of their own.
const another = () => new Promise(done => {const server = http.createServer(answerAsked).listen(0, '127.0.0.1', () => done(server));});
const [homeTwo, streamsTwo] = await Promise.all([another(), another()]);
const HOME2 = `http://127.0.0.1:${homeTwo.address().port}`, STREAMS2 = `http://127.0.0.1:${streamsTwo.address().port}`;

/* ---------- the hub's own API, as the site calls it ---------- */
function client() {
  const jar = new Map();
  return async (method, path, body, headers = {}) => {
    const answer = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
    for (const set of answer.headers.getSetCookie()) {const [pair] = set.split(';'), at = pair.indexOf('='); if (pair.slice(at + 1)) jar.set(pair.slice(0, at), pair.slice(at + 1)); else jar.delete(pair.slice(0, at));}
    return {status: answer.status, body: await answer.json().catch(() => null)};
  };
}
const owner = client();
const ok = async (who, method, path, body, headers) => {const got = await who(method, path, body, headers); if (got.status >= 300) throw new Error(`${method} ${path} answered ${got.status}: ${JSON.stringify(got.body)}`); return got.body;};
const stateOf = async () => (await ok(owner, 'GET', '/api/state')).hub;
const syncAll = async () => {for (let i = 0; i < 12; i++) {const got = await ok(owner, 'POST', '/api/sync', {}); if (!got.more) return got;} throw new Error('the apps never caught up');};
const step = async (name, time) => {const got = await (await fetch(`${BASE}/api/__test/step?name=${name}${time ? `&time=${time}` : ''}`, {method: 'POST'})).json(); await idle(); return got.worked;};
const cron = (time = Date.now()) => fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}&time=${time}`).then(answer => answer.text());
const sql = command => query(command);

/* ---------- the made-up hub ---------- */
// `home`: their own Home's changes. Theo switched Top Rated Movies off, so it stays off for Theo when Family's moves up (docs/shape-home.md).
const PEOPLE = [
  {id: 'nora', name: 'Nora', groupId: 'family', can: {arrange: true, add: true, playback: true, limit: false}, settings: {}},
  {id: 'theo', name: 'Theo', groupId: 'family', can: {arrange: true, add: false, playback: false, limit: false}, settings: {limit: 'kids', dailyShare: 5}, home: [{id: 'top-movies', on: false}]},
  {id: 'jonah', name: 'Jonah', groupId: 'family', can: {arrange: true, add: true, playback: true, limit: false}, settings: {languages: ['English', 'Hindi']}},
  {id: 'priya', name: 'Priya', groupId: 'friends', can: {arrange: true, add: true, playback: false, limit: false}, settings: {}},
];
const JOINED = ['nora', 'theo', 'jonah', 'priya'], HOME = {city: 'Lagos', country: 'NG', net: 'SpaceX Services, Inc.'}, ACROSS = {city: 'London', country: 'GB', net: 'British Telecommunications PLC'},
  // A phone's own network, shared with a laptop when the internet at home goes.
  HOTSPOT = {city: 'Lagos', country: 'NG', net: 'MTN Nigeria Communication limited'};
// Nora, Theo and Jonah share a house (docs/dev/story.md). Priya moved to London in the autumn, so Where you watch reads "Automatic:
// United Kingdom" for them, as Your Home and Your people tell it (docs/your-home.md, docs/people.md).
// Player apps as they name themselves (the Client and Device of their sign-in, worker/front.ts).
const DEVICES = {
  nora: [{key: 'tv', app: 'Strand', name: 'Nora’s Apple TV', where: HOME}, {key: 'phone', app: 'Streamyfin', name: 'Nora’s iPhone', where: HOME}],
  theo: [{key: 'tablet', app: 'Nuvio', name: 'Theo’s tablet', where: HOME}],
  jonah: [{key: 'tv', app: 'Odin', name: 'Apple TV', where: HOME}, {key: 'laptop', app: 'Jellyfin Web', name: 'Chrome', where: HOME}],
  priya: [{key: 'phone', app: 'Strand', name: 'Priya’s iPhone', where: ACROSS}],
};
// Nora's other sign-ins, for Connect's list: key, app, the name it signs in as, and how long ago it was last used.
const NORA_MORE = [
  ['kitchen', 'Streamyfin', 'Kitchen iPad', 2 * 3600], ['office', 'Jellyfin Web', 'Safari', 5 * 3600 + 900], ['work', 'Jellyfin Web', 'Edge', 3 * 86400 + 4 * 3600],
  ['ipad', 'Swiftfin', 'Nora’s iPad', 4 * 86400 + 2 * 3600], ['cast', 'Jellyfin Android TV', 'Chromecast', 6 * 86400 + 3 * 3600],
  ['firetv', 'Jellyfin for Fire TV', 'Fire TV Stick', 15 * 86400], ['holiday', 'Infuse', 'Holiday flat TV', 23 * 86400], ['oldphone', 'Streamyfin', 'Nora’s old iPhone', 34 * 86400],
  ['deck', 'Jellyfin Media Player', 'Steam Deck', 41 * 86400], ['roku', 'Jellyfin Roku', 'Roku Express', 48 * 86400], ['pc', 'Jellyfin Web', 'Chrome', 55 * 86400],
];
let code = '', lastRun = 0;
const kept = {};
const seats = {};
const head = (seat, ago = 0) => ({'content-type': 'application/json', authorization: `MediaBrowser Client="${seat.app}", Device="${encodeURIComponent(seat.name)}", DeviceId="sample-${seat.person}-${seat.key}", Version="1.0"${seat.token ? `, Token="${seat.token}"` : ''}`,
  'x-test-city': seat.where.city, 'x-test-country': seat.where.country, 'x-test-net': seat.where.net, ...(ago ? {'x-test-ago': String(Math.round(ago))} : {})});
const player = async (seat, method, path, body, ago = 0) => {const answer = await fetch(`${BASE}/h/${code}${path}`, {method, headers: head(seat, ago), body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual'}); await answer.arrayBuffer(); if (answer.status >= 400) throw new Error(`${seat.app} ${method} ${path} answered ${answer.status}`); return answer;};
const MIN = 60, HOUR = 3600, DAY = 86400;
/* One sitting, played through in no time. It began `from` seconds ago and went as `script` says: ['play', a, b] plays from minute a
   of the title to minute b (starting somewhere other than where it was is a jump), ['pause', n] sits paused for n minutes,
   ['where', place] goes on from another place or network, heard from there at once.
   The app reports every five minutes, as apps do every few seconds. `end`: 'stop' (the app says it stopped), or nothing (it is
   still going, or went quiet without a word). Returns where it was left, for a report made later (carryOn). Minutes into the title are
   the same share of it as the script's were of the title it was written for (SCALE). */
async function sitting(sat, item, from, written, end) {
  const k = SCALE[item] ?? 1, script = written.map(([what, a, b]) => what === 'play' ? [what, Math.round(a * k * 2) / 2, Math.round(b * k * 2) / 2] : [what, a, b]);
  let t = 0, at = script[0][1], paused = false, begun = false, seat = sat;
  const tell = async (kind = '/Progress') => {await player(seat, 'POST', `/Sessions/Playing${kind}`, {ItemId: item, PositionTicks: Math.round(at * 60e7), ...(kind === '/Progress' ? {IsPaused: paused} : {})}, Math.max(0, from - t * MIN)); await pause(260);};
  for (const [what, a, b] of script) {
    if (what === 'where') {seat = {...seat, where: a}; t += 0.05; await tell(); continue;}
    if (what === 'pause') {paused = true; t += 0.05; await tell(); for (let left = a; left > 0; left -= 9) {t += Math.min(9, left); if (left > 9) await tell();} continue;}
    if (!begun) {begun = true; await tell('');} else if (paused || a !== at) {paused = false; at = a; t += 0.05; await tell();}
    while (at < b) {const step = Math.min(5, b - at); at += step; t += step; await tell();}
  }
  if (end) {t += 0.05; await tell('/Stopped');}
  return {seat: sat, item, at, from, t};
}
/* The same player, heard from once more just now, still playing: the minutes since count as played. */
const carryOn = left => player(left.seat, 'POST', '/Sessions/Playing/Progress', {ItemId: left.item, PositionTicks: Math.round((left.at + Math.max(0, left.from / MIN - left.t)) * 60e7), IsPaused: false});

async function build() {
  const offer = (await client()('GET', '/api/open')).body;
  await ok(owner, 'POST', '/api/signup', {password: 'sample password', code: 'local-claim', hub: offer.hub, proof: offer.proof});
  await ok(owner, 'PUT', '/api/account', {name: 'Sam', theme: 'auto'});
  // A hub just made, before anything is set up: what the preview starts first-time setup from.
  kept.fresh = {'GET /api/state': await ok(owner, 'GET', '/api/state')};
  for (const [name, key] of [['TorBox', 'sample-torbox-key'], ['Real-Debrid', 'sample-realdebrid-key'], ['AllDebrid', 'sample-alldebrid-key']]) await ok(owner, 'PUT', `/api/services/${encodeURIComponent(name)}`, {key});
  await ok(owner, 'PUT', '/api/keys/tmdb', {key: 'sample-tmdb-key'}); await ok(owner, 'PUT', '/api/keys/mdblist', {key: 'hub-mdblist-key'});
  let hub = await stateOf(); code = hub.code;
  // Sam dragged Top Rated Movies up on Family's Home, to just after Watchlist (docs/shape-home.md).
  await ok(owner, 'PUT', '/api/groups/family', {name: 'Family', rows: null, home: [{id: 'top-movies', after: 'watchlist'}], settings: {}});
  await ok(owner, 'PUT', '/api/groups/friends', {name: 'Friends', rows: hub.rows.map(row => row.id === 'mixed-genre' ? {...row, on: false} : row), settings: {quality: 'saver', maxSizeGb: 10, debrid: 'Real-Debrid'}});
  hub = await stateOf();
  await ok(owner, 'PUT', '/api/hub', {hostUrl: hub.hostUrl, serverName: 'Our place', addons: hub.addons, defaults: hub.defaults, rows: hub.rows, order: ['family', 'friends'], v: hub.v});
  for (const person of PEOPLE) await ok(owner, 'PUT', `/api/people/${person.id}`, {name: person.name, groupId: person.groupId, rows: null, home: person.home, settings: person.settings, can: person.can, paused: false, trakt: false, lists: false});
  await syncAll();
  // Everyone opens their link and chooses a password.
  const site = {};
  for (const id of JOINED) {site[id] = client(); await ok(site[id], 'POST', '/api/join', {token: (await ok(owner, 'GET', `/api/people/${id}/signin`)).link.split('/join/')[1], password: `sample ${id} password`});}
  // Watch together is each person's to turn on: Nora, Theo and Priya did; Jonah hasn't.
  for (const id of ['nora', 'theo', 'priya']) await ok(site[id], 'PUT', '/api/together/open', {on: true});
  // Nora connects Trakt and turns sync and Watchlist on; Jonah connects MDBList and turns its sync on (and Trakt, below); Theo and Priya connect nothing.
  await ok(site.nora, 'POST', '/api/people/nora/scrobble/link', {access: 'sample-access-0', refresh: 'sample-refresh-0', lasts: 7 * 86400, created: Math.floor(Date.now() / 1000), username: 'nora_watches', slug: 'nora-watches', redirect: `${BASE}/api/trakt/callback`});
  await ok(site.nora, 'POST', '/api/people/nora/matching', {on: true, earlier: false});
  await ok(site.jonah, 'POST', '/api/people/jonah/mdblist', {key: 'jonah-mdblist-key', keep: true});
  await syncAll();
  await ok(site.nora, 'POST', '/api/people/nora/favorites', {on: true});
  await ok(site.jonah, 'POST', '/api/people/jonah/mdblist', {reuse: true, moving: true}); await syncAll();
  const moved = {};
  for (let i = 0; i < 10; i++) {moved.answer = await ok(site.jonah, 'POST', '/api/people/jonah/compare/here-mdblist', {switch: true}); if (moved.answer.switched || !moved.answer.more) break;}
  await syncAll(); kept.jonah = {'POST /api/people/jonah/compare/here-mdblist': moved.answer};
  // Jonah has kept Trakt for years and connected it too, a week ago; Trakt has since taken that connection back, so the first call
  // that renews it (their lists, here) is turned away, and Trakt needs them to sign in again: a Needs a look line (src/data.ts, needsOf).
  await ok(site.jonah, 'POST', '/api/people/jonah/scrobble/link', {access: 'sample-access-jonah', refresh: 'sample-refresh-jonah', lasts: 7 * 86400, created: Math.floor(Date.now() / 1000) - 7 * 86400 + 3600, username: 'jonah_tv', slug: 'jonah-tv', redirect: `${BASE}/api/trakt/callback`});
  await ok(site.jonah, 'GET', '/api/people/jonah/lists');
  if (!(await stateOf()).people.find(person => person.id === 'jonah').history?.again) throw new Error('Jonah’s Trakt does not need signing in again');
  // Nora has a Home of their own: the group's (in its order, Top Rated Movies after Watchlist), with a row of their own Trakt lists.
  const nora = (await stateOf()).people.find(person => person.id === 'nora'), top = hub.rows.find(row => row.id === 'top-movies'), inFamily = hub.rows.filter(row => row !== top);
  inFamily.splice(inFamily.findIndex(row => row.id === 'watchlist') + 1, 0, top);
  await ok(owner, 'PUT', '/api/people/nora', {name: nora.name, groupId: nora.groupId, picks: nora.picks, settings: nora.settings, can: nora.can, paused: false, trakt: nora.trakt, lists: nora.lists, v: nora.v,
    rows: inFamily.map(row => row.id === 'trakt-lists' ? {id: 'trakt-lists', title: 'My lists', kind: 'Collection · 2 lists', source: 'Trakt · your lists', origin: 'own', on: true} : row)});
  await syncAll();
  // The refresher the manager runs as a Worker of their own (docs/configuration.md): its ping address, and its page for people.
  await ok(owner, 'PUT', '/api/notice', {address: REFRESHER_PING}); await ok(owner, 'PUT', '/api/notice/page', {address: REFRESHER});
  // A passkey on the manager's account: only its public half is ever sent, so one made here is as good as a device's.
  const start = await ok(owner, 'POST', '/api/account/passkeys/options', {}), b64 = bytes => Buffer.from(bytes).toString('base64url');
  const pair = generateKeyPairSync('ec', {namedCurve: 'P-256'});
  await ok(owner, 'POST', '/api/account/passkeys', {id: b64(createHash('sha256').update('sample passkey').digest()), key: b64(pair.publicKey.export({type: 'spki', format: 'der'})), alg: -7, clientData: b64(JSON.stringify({type: 'webauthn.create', challenge: b64(start.challenge), origin: BASE})), challenge: start.challenge, proof: start.proof, name: 'Mac · Safari'});

  // Player apps sign in, each as itself.
  for (const [person, list] of Object.entries(DEVICES)) for (const device of list) {
    const seat = {...device, person}, password = (await ok(owner, 'GET', `/api/people/${person}/signin`)).password;
    const signed = await (await fetch(`${BASE}/h/${code}/Users/AuthenticateByName`, {method: 'POST', headers: head(seat), body: JSON.stringify({Username: PEOPLE.find(item => item.id === person).name, Pw: password})})).json();
    if (!signed.AccessToken) throw new Error(`${seat.app} could not sign in as ${person}`);
    seats[`${person}/${device.key}`] = {...seat, token: signed.AccessToken, user: signed.User.Id};
  }
  // Jonah names their laptop, as anyone can under Devices (a browser signs in under its own name).
  await ok(owner, 'PUT', `/api/people/jonah/devices/${(await stateOf()).people.find(person => person.id === 'jonah').devices.find(device => device.name === 'Chrome').id}`, {name: 'Jonah’s laptop'});
  await pause(21_000);
  const tv = seats['nora/tv'], phone = seats['nora/phone'], tablet = seats['theo/tablet'], odin = seats['jonah/tv'], laptop = seats['jonah/laptop'], strand = seats['priya/phone'];
  // Earlier in the week, oldest first.
  await sitting(odin, GLASS, 4 * DAY + 2 * HOUR, [['play', 0, 73]], 'stop');                                   // Jonah: stopped at 70%
  await sitting(tv, FERRY, 3 * DAY + 3 * HOUR, [['play', 0, 104]], 'stop');                                   // Nora: a file that runs longer than listed
  await sitting(strand, GLASS, 3 * DAY, [['play', 0, 14], ['play', 31, 49], ['pause', 6], ['play', 70, 91]], 'stop'); // Priya: three parts, two skips
  await sitting(laptop, NORTH.e7, 2 * DAY + HOUR, [['play', 0, 43.5]], 'stop');
  await sitting(tv, FERRY, 2 * DAY + 4 * HOUR, [['play', 60, 103]], 'stop');                                  // Nora again: this time it is known where it ends
  await sitting(tablet, HARBOR.s1e1, DAY + 5 * HOUR, [['play', 0, 47.5]], 'stop');
  await sitting(tablet, ENGINES, DAY + 3 * HOUR, [['play', 0, 39.5]], 'stop');                                // Theo: stopped at 41%
  await sitting(phone, GLASS, DAY + 2 * HOUR, [['play', 0, 103]], 'stop');                                    // Nora: finished, then marked unwatched today
  await sitting(odin, NORTH.e8, DAY + HOUR, [['play', 0, 43.5]], 'stop');
  // Today.
  await sitting(tv, HARBOR.s2e3, 5 * HOUR, [['play', 0, 49]], 'stop');
  await sitting(tablet, KITES, 2 * HOUR + 40 * MIN, [['play', 0, 91]], 'stop');
  // Jonah's laptop: the internet at home went, it carried on from a phone's network, then came back; it went quiet without saying it stopped.
  await sitting(laptop, NORTH.e9, 70 * MIN, [['play', 0, 6.5], ['where', HOTSPOT], ['play', 6.5, 14], ['where', HOME], ['play', 14, 21]]);
  await sitting(odin, ORBIT, 40 * MIN, [['play', 0, 33.5], ['pause', 6]]);                                    // Jonah: paused a few minutes ago
  const now = await sitting(tv, HARBOR.s2e4, 34 * MIN, [['play', 0, 10], ['play', 16, 39.5]]);                // Nora: watching now, having skipped ahead once
  await player(phone, 'DELETE', `/UserPlayedItems/${GLASS}`); await pause(500);                               // Nora marks Home Alone unwatched in an app
  await player(strand, 'POST', `/Users/${strand.user}/PlayedItems/${ENGINES}`, {}); await pause(400);         // Priya ticks one as watched
  // Titles saved to a device to watch later.
  await player(phone, 'GET', `/Items/${KITES}/Download`, undefined, 6 * HOUR); await player(strand, 'GET', `/Items/${ORBIT}/Download`, undefined, DAY + 4 * HOUR); await pause(600);
  // A shared laptop signed everyone in to Jellyfin Web at once, two days ago (one line on Activity: api.ts folds them).
  const hubId = sql('SELECT id FROM hubs')[0].results[0].id, family = Math.floor(Date.now() / 1000) - 2 * DAY - 5 * HOUR;
  sql(`INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, place, net) VALUES ${PEOPLE.map((person, n) => `('shared-${person.id}', 'shared-ref-${person.id}', '${hubId}', '${person.id}', 'shared-laptop-${person.id}', 'Jellyfin Web', 'Firefox', ${family + n * 20}, ${family + n * 20}, 'Lagos, NG', 'SpaceX Services, Inc.')`).join(', ')}`);
  // Titles added to and taken off a watchlist in an app.
  await player(phone, 'POST', `/Users/${phone.user}/FavoriteItems/${ENGINES}`, undefined, 3 * HOUR); await player(tablet, 'DELETE', `/UserFavoriteItems/${GLASS}`, undefined, DAY + 6 * HOUR); await pause(600);
  // The background work runs a few times: Trakt sync, then one person's For you picks a run.
  await ok(site.nora, 'POST', '/api/people/nora/matching/pass', {});
  // (Dated after the hours the daily work starts at and well before midnight UTC, so every run is on the same day.)
  const day = new Date().toISOString().slice(0, 10), time = Math.min(Math.max(Date.now(), Date.parse(`${day}T06:10:00Z`)), Date.parse(`${day}T22:00:00Z`));
  for (let run = 0; run < 16; run++) {await cron(lastRun = time + run * 5 * MIN * 1000); await pause(900);}
  await syncAll();
  // Nora has signed in on many apps over the months, as someone who tries every one does: each signs in through the hub as an app
  // does, then is dated (when it signed in, when it was last used: some this week, some weeks back), as Connect's sign-ins list shows them
  // (the week's first, the rest folded). Signed in weeks ago, so Activity's week has no line of them.
  for (const [key, app, name, used] of NORA_MORE) {
    const seat = {key, app, name, person: 'nora', where: HOME}, password = (await ok(owner, 'GET', '/api/people/nora/signin')).password;
    const signed = await (await fetch(`${BASE}/h/${code}/Users/AuthenticateByName`, {method: 'POST', headers: head(seat), body: JSON.stringify({Username: 'Nora', Pw: password})})).json();
    if (!signed.AccessToken) throw new Error(`${app} could not sign in as nora`);
    const at = Math.floor(Date.now() / 1000) - used;
    sql(`UPDATE devices SET seen = ${at}, created = ${Math.min(at, Math.floor(Date.now() / 1000) - 9 * DAY - used)} WHERE hub = '${hubId}' AND device = 'sample-nora-${key}'`);
  }
  // Devices were last used at different times.
  sql(`UPDATE devices SET seen = seen - 97200 WHERE name = 'Nora’s iPhone'; UPDATE devices SET seen = seen - 9000 WHERE name = 'Theo’s tablet'; UPDATE devices SET seen = seen - 4200 WHERE name = 'Jonah’s laptop'; UPDATE devices SET seen = seen - 3 * 86400 WHERE name = 'Priya’s iPhone';`);
  await servers(); await notifications();
  await circle(site, hubId);
  // Jonah asks Priya to watch together (they share Den): the session is Jonah's, and Priya's invite waits for their Join or Not now.
  await ok(site.jonah, 'POST', '/api/together', {people: ['priya']});
  // The hub was made nine days ago, and Sam downloaded a backup two days ago (Hub, General), so no backup is due.
  sql('UPDATE hubs SET created = created - 9 * 86400');
  await ok(owner, 'POST', '/api/backup', {password: 'sample password'});
  sql(`UPDATE rows_cache SET at = at - 2 * 86400 - 3 * 3600 WHERE hub = '${hubId}' AND person = '#hub' AND kind = 'backup'`);
  // Which sources offered each title played and which found it, as the version record and the sittings keep them (worker/front.ts, offered
  // and note): made up here, as the recording's streams go through no AIOStreams. Sources counts them (worker/found.ts; learned:D-AD-4).
  const OFFERED = [['Torrentio', 'Comet', 'StremThru Store'], ['StremThru Store'], ['Comet', 'Torrentio', 'Meteor'], ['Torrentio'], ['Meteor', 'Comet'], ['Torrentio', 'Meteor']], SAID = {'StremThru Store': 'Library'};
  sql(`SELECT DISTINCT person, item FROM sittings WHERE hub = '${hubId}' AND played > 0 ORDER BY person, item`)[0].results.forEach(({person, item}, n) => {
    const by = OFFERED[n % OFFERED.length], v = Object.fromEntries(by.map((a, k) => [`made${n}x${k}`, {a, w: SAID[a] ?? a}]));
    sql(`INSERT OR REPLACE INTO versions (hub, person, item, at, items) VALUES ('${hubId}', '${person}', '${item.toLowerCase().replace(/-/g, '')}', ${Math.floor(Date.now() / 1000)}, '${JSON.stringify({v, t: item})}')`);
    sql(`UPDATE sittings SET source = '${SAID[by[0]] ?? by[0]}' WHERE hub = '${hubId}' AND person = '${person}' AND item = '${item}' AND played > 0`);
  });
  // Jonah's laptop started another version as it moved to the phone's network (`tried`, worker/front.ts, note; learned:D-VR-3), made up
  // as the versions are: the 1080p it began on, then a 720p from where it was heard from the phone's network (`wheres`; learned:D-AC-8).
  {
    const [sat] = sql(`SELECT started, source, wheres FROM sittings WHERE hub = '${hubId}' AND person = 'jonah' AND item = '${NORTH.e9}' ORDER BY started DESC LIMIT 1`)[0].results, moved = JSON.parse(sat.wheres ?? '[]')[1];
    if (!moved) throw new Error('Jonah’s laptop kept no change of network');
    const tried = [{id: 'made-1080', d: '1080p · 1.2 GB', w: sat.source, t: 0, p: 0, e: moved.p}, {id: 'made-720', d: '720p · 540 MB', w: sat.source, t: moved.t + 20, p: moved.p}];
    sql(`UPDATE sittings SET version = '720p · 540 MB', version_id = 'made-720', tried = '${JSON.stringify(tried)}' WHERE hub = '${hubId}' AND person = 'jonah' AND item = '${NORTH.e9}' AND started = ${sat.started}`);
  }
  // And what each did on the lookups of the last three days, as streams.ts counts them (source_counts; learned:D-AD-5): every source on
  // was asked on each, Meteor failed on a few.
  const LOOKED = {library: [21, 0], torrentio: [52, 0], comet: [47, 0], meteor: [30, 3]}, ASKED = [17, 26, 21];
  sql(`INSERT INTO source_counts (hub, day, source, asked, had, failed, late) VALUES ${ASKED.flatMap((asked, ago) => Object.entries(LOOKED).map(([source, [had, failed]]) => {
    const share = asked / ASKED.reduce((a, b) => a + b), day = new Date(Date.now() - ago * DAY * 1000).toISOString().slice(0, 10);
    return `('${hubId}', '${day}', '${source}', ${asked}, ${Math.round(had * share)}, ${ago === 1 ? failed : 0}, 0)`;
  })).join(', ')}`);
  // Theo's daily limit, 5% of the hub's budget, is reached: what an evening of a kid's watching asks of the hub, the tablet's requests
  // counted one by one (worker/requests.ts: a limit this small is counted exactly), until the hub says Theo is past it. Needs a look
  // then says so, with Add 10% today (src/data.ts, needsOf).
  for (let n = 0; n < 40 && !(await stateOf()).people.find(person => person.id === 'theo').over; n++) await Promise.all(Array.from({length: 40}, () => player(tablet, 'GET', `/UserViews?userId=${tablet.user}`)));
  if (!(await stateOf()).people.find(person => person.id === 'theo').over) throw new Error('Theo did not reach their daily limit');
  await carryOn(now); await pause(400);
  return site;
}
/* The circles, as the docs tell them (docs/dev/story.md, docs/shared-screen.md): Nora makes Living room and manages it, and Theo and
   Jonah join with its code. Jonah protects their profile with a PIN. Two TVs sign in with the circle's login: Living room TV was on Nora
   and is on Theo now; Bedroom TV was on Jonah until Nora switched its profile from the circle's card, so it waits at the picker. Across town,
   Priya makes Den and invites Jonah, who accepts. So each circle screen has something to show: who is on each TV, when each person last
   was, Switch profile, Wasn’t you?, the members and the circle's link. */
async function circle(site, hubId) {
  const made = await ok(site.nora, 'POST', '/api/circles', {name: 'Living room'}), at = `/api/circles/${made.circle.id}`;
  for (const person of ['theo', 'jonah']) await ok(site[person], 'POST', '/api/circles/code', {code: (await ok(site.nora, 'GET', `${at}/link`)).code});
  await ok(site.jonah, 'PUT', '/api/people/jonah/pin', {pin: '2580'});
  const tv = async (key, name) => {
    const seat = {key, app: 'AIOStreams', name, where: HOME, person: 'circle'};
    const signed = await (await fetch(`${BASE}/h/${code}/Users/AuthenticateByName`, {method: 'POST', headers: head(seat), body: JSON.stringify({Username: made.username, Pw: made.password})})).json();
    if (!signed.AccessToken) throw new Error(`${name} could not sign in with the circle's login`);
    return {...seat, token: signed.AccessToken};
  };
  const ask = async (seat, method, path, body) => {const answer = await fetch(`${BASE}/h/${code}${path}`, {method, headers: head(seat), body: body === undefined ? undefined : JSON.stringify(body)}); if (answer.status >= 400) throw new Error(`${seat.name} ${method} ${path} answered ${answer.status}`); return answer.json();};
  const room = await tv('living-room', 'Living room TV'), bedroom = await tv('bedroom', 'Bedroom TV');
  const roster = Object.fromEntries((await ask(room, 'GET', '/AIOStreams/Users')).map(entry => [entry.user.Name, entry.user.Id]));
  const pick = async (seat, name, pin) => {seat.token = (await ask(seat, 'POST', '/AIOStreams/Token', {UserId: roster[name], ...(pin ? {Pw: pin} : {})})).AccessToken;};
  await pick(room, 'Nora'); await pick(room, 'Theo');
  await pick(bedroom, 'Jonah', '2580');
  const ref = (await ok(site.nora, 'GET', '/api/state')).hub.circles.find(one => one.id === made.circle.id).tvs.find(one => one.name === 'Bedroom TV').id;
  await ok(site.nora, 'POST', `${at}/picker/${ref}`, {});
  // When each happened: Living room TV signed in this afternoon and went from Nora to Theo three hours ago; Bedroom TV was Jonah's last night.
  const id = made.circle.id, time = Math.floor(Date.now() / 1000);
  sql(`UPDATE circle_seen SET at = ${time - 3 * HOUR} WHERE hub = '${hubId}' AND circle = '${id}' AND person = 'nora'; UPDATE circle_seen SET at = ${time - 20 * HOUR} WHERE hub = '${hubId}' AND circle = '${id}' AND person = 'jonah';
    UPDATE devices SET created = ${time - 6 * HOUR}, seen = ${time - 25 * MIN} WHERE hub = '${hubId}' AND circle = '${id}'; UPDATE circle_gates SET created = ${time - 22 * HOUR} WHERE hub = '${hubId}' AND circle = '${id}';`);
  // Priya's own circle, Den, for the TV in their flat: Jonah, who watches there most weekends, accepts the invitation.
  const den = await ok(site.priya, 'POST', '/api/circles', {name: 'Den'});
  await ok(site.priya, 'POST', `/api/circles/${den.circle.id}/invites`, {person: 'jonah'});
  await ok(site.jonah, 'POST', `/api/circles/${den.circle.id}/join`, {});
}
/* The manager's notifications: on in this browser and on their phone, and sent to an ntfy topic too (the code the hub sends there, typed
   back). Each device is made up, at a push service the hub knows: what is sent to it reaches the stand-in (NOTIFY_VIA). */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const device = endpoint => {const keys = createECDH('prime256v1'); keys.generateKeys(); return {endpoint, keys: {p256dh: keys.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url')}, on: true};};
async function notifications() {
  const phone = client();
  await ok(phone, 'POST', '/api/signin', {username: code, password: 'sample password'}, {'user-agent': IPHONE});
  await ok(owner, 'PUT', '/api/push', device('https://fcm.googleapis.com/fcm/send/sample-manager-browser'));
  await ok(phone, 'PUT', '/api/push', device('https://web.push.apple.com/sample-manager-iphone'), {'user-agent': IPHONE});
  const address = 'https://ntfy.sh/aiohub-sample-alerts', {proof} = await ok(owner, 'POST', '/api/host/notify/code', {address});
  const said = /\b(\d{6})\b/.exec(fake.notified.findLast(one => one.path.startsWith('/notify/ntfy.sh/'))?.body ?? '')?.[1];
  if (!said) throw new Error('no code reached the ntfy topic');
  await ok(owner, 'PUT', '/api/host/notify', {address, code: said, proof});
  await ok(owner, 'POST', '/api/host/notify/test', {});
}
/* A second server on each list, kept ready. Then, an hour and ten minutes ago, the Home server stopped answering: everyone's apps failed
   on it and its own check failed twice, a minute apart, so the hub moved everyone to the second by itself (worker/failover.ts). An hour
   on, the first answered its hourly check again, and it is the backup now, kept ready. The manager's own servers have a name they gave
   them, Harbor (worker/api.ts, setHostName), and the public ones the tracker's, so the card shows both kinds. */
async function servers() {
  await ok(owner, 'PUT', '/api/host/homes', {list: [HOME2]}); await ok(owner, 'PUT', '/api/host/streams', {list: [STREAMS2]});
  await ok(owner, 'PUT', '/api/host/name', {url: UP, name: 'Harbor'});
  for (let n = 0; n < 12 && !(await stateOf()).homesAlso?.[0]?.ready; n++) await step('homes');
  for (let n = 0; n < 12 && !(await stateOf()).streamsAlso?.[0]?.ready; n++) await step('streams');
  const hubId = sql('SELECT id FROM hubs')[0].results[0].id, at = Math.floor(Date.now() / 60_000) * 60_000 - 70 * 60_000 + 17_000;
  const failing = time => sql(`INSERT OR IGNORE INTO server_people (hub, server, minute, mark) VALUES ${[1, 2, 3].map(n => `('${hubId}', 'aiometadata', ${Math.floor(time / 60_000) * 60 - 60}, 'f${n}')`).join(', ')}`);
  await step('failover', at - 120_000);
  fake.dead.add(STANDIN);
  try {for (const time of [at - 60_000, at]) {failing(time); await step('failover', time);}} finally {fake.dead.delete(STANDIN);}
  if (!(await stateOf()).failover?.moved) throw new Error('Home did not move by itself');
  sql('DELETE FROM server_people');
  await step('failover', Date.now() - 5 * 60_000);
  for (let n = 0; n < 12 && !(await stateOf()).homesAlso?.[0]?.ready; n++) await step('homes');
  // Everyone's history follows them there, in the runs after the move.
  // (Each run five minutes after the last the cron was given, so none is taken for one already run.)
  // (Up to 30 runs: a loaded machine has needed more than 12; each run moves what it can in its time.)
  for (let n = 0; n < 30 && (await stateOf()).jobs.historyMoving; n++) {await cron(lastRun = Math.max(Date.now(), lastRun + 5 * MIN * 1000)); await idle();}
  const left = (await stateOf()).jobs.historyMoving;
  if (left) throw new Error(`history was not brought over after the move (${left} still owed after 30 runs)`);
  // And everyone's places brought level after it (worker/level.ts, one person a run), so no page shows a copy still under way: done,
  // as it is by the evening after.
  for (let n = 0; n < 60 && (await stateOf()).jobs.levelling; n++) {await cron(lastRun = Math.max(Date.now(), lastRun + 5 * MIN * 1000)); await idle();}
  if ((await stateOf()).jobs.levelling) throw new Error('places were not brought level after the move');
  await syncAll();
}

/* ---------- what the pages ask for ---------- */
async function record(site) {
  const answers = {...kept}, keep = async (who, as, method, path, body) => {const got = await who(method, path, body, as === 'owner' ? {} : {'x-as': as}); if (got.status >= 300) throw new Error(`${as}: ${method} ${path} answered ${got.status}: ${JSON.stringify(got.body)}`); (answers[as] ??= {})[`${method} ${path}`] = got.body;};
  const hub = await stateOf();
  for (const path of ['/api/state', '/api/activity', '/api/previews', '/api/open', '/api/sources']) await keep(owner, 'owner', 'GET', path);
  for (const group of hub.groups) await keep(owner, 'owner', 'GET', `/api/previews?group=${group.id}`);
  for (const person of hub.people) {await keep(owner, 'owner', 'GET', `/api/previews?person=${person.id}`); await keep(owner, 'owner', 'GET', `/api/people/${person.id}/signin`);}
  await keep(owner, 'owner', 'POST', '/api/hub/advanced', {password: 'sample password'});
  await keep(owner, 'owner', 'POST', '/api/account/recovery', {});
  await keep(owner, 'owner', 'POST', '/api/lists', {link: 'https://mdblist.com/lists/someone/cosy-mysteries'});
  // A person's own view, reached as on the site: their link, in the manager's browser, which asks for their password.
  for (const person of hub.people) {
    const token = answers.owner[`GET /api/people/${person.id}/signin`].link.split('/join/')[1];
    await keep(owner, 'owner', 'POST', '/api/join', {token}); answers.owner[`POST /api/join ${person.id}`] = answers.owner['POST /api/join']; delete answers.owner['POST /api/join'];
    if (!person.joined) continue;
    await ok(owner, 'POST', '/api/join', {token, password: `sample ${person.id} password`});
    for (const path of ['/api/state', '/api/activity', '/api/previews', `/api/people/${person.id}/signin`, `/api/people/${person.id}/because`]) await keep(owner, person.id, 'GET', path);
    if ((person.history && !person.history.again) || person.lists) await keep(owner, person.id, 'GET', `/api/people/${person.id}/lists`);
    if (person.matching?.on) {await keep(owner, person.id, 'GET', `/api/people/${person.id}/matching`); await keep(owner, person.id, 'GET', `/api/people/${person.id}/matching/synced`); await keep(owner, person.id, 'POST', `/api/people/${person.id}/matching/pass`, {});}
  }
  await keep(owner, 'owner', 'POST', '/api/sync', {});
  await keep(owner, 'owner', 'PUT', '/api/host', {aiostreams: '', aiometadata: ''});
  void site;
  return answers;
}
/* Nothing of the local run is kept that looks like a key or an address of this machine: sign-in details, tokens and setup ids are
   replaced with readable made-up ones, and the hub's own address with a mark the preview fills in. */
const WORDS = ['maple', 'river', 'copper', 'lantern', 'meadow', 'harbor', 'ember', 'willow', 'pebble', 'comet'];
const password = seed => {const h = hash(seed); return `${WORDS[h % 10]}-${WORDS[(h >>> 4) % 10]}-${WORDS[(h >>> 8) % 10]}-${10 + (h >>> 12) % 90}`;};
function scrubbed(answers) {
  const hubCode = answers.owner['GET /api/state'].hub.code;
  for (const [as, list] of Object.entries(answers)) for (const [key, answer] of Object.entries(list)) {
    const person = /\/api\/people\/([^/]+)\/signin$/.exec(key)?.[1];
    if (person) {answer.password = password(`app ${person}`); answer.link = `{site}#/join/sample-${person}`; if (answer.pin) answer.pin = String(100000 + hash(person) % 900000);}
    if (key === 'POST /api/account/recovery') answer.codes = answer.codes.map((_, n) => `sample-${1000 + n * 731 % 9000}-${2000 + n * 419 % 8000}`);
    if (key === 'GET /api/open') {answer.hub = 'n3w4ub'; answer.proof = 'sample-proof';}
    if (key === 'POST /api/hub/advanced') {
      let n = 0; const door = found => {if (!found?.id) return; const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; found.open = found.open.replace(found.id, id).replace(/\/stremio\/[^/]+\/[^/]+\/configure$/, `/stremio/${id}/configure`); found.id = id; found.password = password(`setup ${n}`);};
      door(answer.aiostreams); for (const found of [answer.aiometadata, ...(answer.own ?? [])]) {door(found); if (found?.open) found.open = found.open.replace(UP, MINE.home);}
    }
    // The local run has one stand-in for both of the manager's own servers. The site's usual ones, what a new hub starts on, are the
    // public ones; this hub names its own Streams server (the stand-in) rather than leaving it to the usual one.
    const hub = answer?.hub;
    if (hub?.usual) hub.usual = {...hub.usual, aiostreams: PUBLIC.streams, aiometadata: PUBLIC.home};
    if (as === 'owner' && hub?.usual && hub.hostUrl === '') hub.hostUrl = MINE.streams;
    // That stand-in on the Home side, wherever the hub names its servers: the AIOMetadata one, by its address or its host.
    const home = item => item && JSON.parse(JSON.stringify(item).replaceAll(UP, MINE.home).replaceAll(new URL(UP).host, new URL(MINE.home).host));
    if (hub?.metaUrl === UP) hub.metaUrl = MINE.home;
    if (hub?.homesAlso) hub.homesAlso = home(hub.homesAlso);
    if (hub?.failover?.moved) hub.failover.moved = home(hub.failover.moved);
    for (const list of [hub?.failover?.failing, hub?.failover?.leaving, hub?.leaving]) for (const [n, item] of (list ?? []).entries()) if (item.side === 'home') list[n] = home(item);
    // (The stand-in's name is both of the manager's own servers' names.)
    if (hub?.hostNames) hub.hostNames = Object.fromEntries(Object.entries(hub.hostNames).flatMap(([host, name]) => host === new URL(UP).host ? [[new URL(MINE.home).host, name], [new URL(MINE.streams).host, name]] : [[host, name]]));
  }
  const text = JSON.stringify(answers).replaceAll(HOME2, PUBLIC.home).replaceAll(new URL(HOME2).host, new URL(PUBLIC.home).host)
    .replaceAll(STREAMS2, PUBLIC.streams).replaceAll(new URL(STREAMS2).host, new URL(PUBLIC.streams).host).replaceAll(`${UP}/api/auth/trakt`, `${MINE.home}/api/auth/trakt`).replaceAll(`${UP}/jellyfin`, `${MINE.home}/jellyfin`).replaceAll(UP, MINE.streams).replaceAll(BASE, '{site}').replaceAll(BASE.replace('127.0.0.1', 'localhost'), '{site}')
    .replaceAll(`"code":"${hubCode}"`, '"code":"k7m2x9"').replaceAll('local-trakt-client', 'sample-trakt-client');
  // (Nor an address of the local run's. The hub's own servers and refresher are shown under made-up example.com addresses (MINE,
  // REFRESHER: the author's real ones were showing, 27 Dec), and its public ones under made-up ones too (PUBLIC, src/sample/uptime.json).)
  const shown = [MINE.home, MINE.streams, PUBLIC.home, PUBLIC.streams, REFRESHER].map(origin => new URL(origin).host);
  if (/127\.0\.0\.1|localhost|sample password|\.example\b|example\.com/.test(shown.reduce((left, host) => left.replaceAll(host, ''), text))) throw new Error('something of the local run is still in the recording');
  return JSON.parse(text);
}
/* The shape of an answer: every key it has, a few levels down, with lists read as one item holding every key any of theirs has.
   Values, ids and times are left out, so two recordings of the same Worker have the same shape. */
function shape(value, depth = 4) {
  if (Array.isArray(value)) {const items = value.map(item => shape(item, depth)); return [items.every(item => typeof item === 'string') ? [...new Set(items)].sort().join('|') : items.reduce((all, item) => typeof item === 'object' && item && !Array.isArray(item) ? {...all, ...item} : all, {})];}
  if (value && typeof value === 'object') return depth ? Object.fromEntries(Object.keys(value).sort().map(key => [key, shape(value[key], depth - 1)])) : 'object';
  return value === null ? 'null' : typeof value;
}
/* What two shapes differ by, as short lines. A value that is there in one and null in the other is not a difference. */
function differences(was, now, at = '') {
  const out = [], loose = value => value === 'null' || value === undefined;
  if (typeof was !== 'object' || typeof now !== 'object' || !was || !now) {if (was !== now && !loose(was) && !loose(now) && !(typeof was === 'string' && typeof now === 'string' && (was === '' || now === ''))) out.push(`${at}: was ${JSON.stringify(was)}, now ${JSON.stringify(now)}`); return out;}
  if (Array.isArray(was) !== Array.isArray(now)) return [`${at}: a list on one side only`];
  if (Array.isArray(was)) return differences(was[0], now[0], `${at}[]`);
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    if (!(key in was)) {if (!loose(now[key])) out.push(`${at}.${key}: new`);} else if (!(key in now)) {if (!loose(was[key])) out.push(`${at}.${key}: gone`);} else out.push(...differences(was[key], now[key], `${at}.${key}`));
  }
  return out;
}
/* A person's view differs from their manager's in a few places only: those are kept, not the whole answer twice. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function slim(answers) {
  const whole = answers.owner['GET /api/state'].hub;
  for (const [as, list] of Object.entries(answers)) if (as !== 'owner' && as !== 'fresh') {
    const mine = list['GET /api/state'].hub, me = mine.people[0], theirs = whole.people.find(person => person.id === as);
    list['GET /api/state'] = {role: 'person', personId: as, differs: Object.fromEntries(Object.entries(mine).filter(([key, value]) => key !== 'people' && key !== 'groups' && !same(value, whole[key]))), absent: Object.keys(whole).filter(key => !(key in mine)),
      self: Object.fromEntries(Object.entries(me).filter(([key, value]) => !same(value, theirs[key])))};
  }
  return answers;
}

try {
  const answers = scrubbed(await record(await build())), shapes = Object.fromEntries(Object.entries(answers).map(([as, list]) => [as, Object.fromEntries(Object.entries(list).map(([key, answer]) => [key, shape(answer)]))]));
  if (fake.missed.size) say(`stand-ins had no answer for: ${[...fake.missed].join(', ')}`);
  if (CHECK) {
    const kept = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null, found = kept ? differences(kept.shapes, shapes) : ['src/sample/recorded.json is missing'];
    if (found.length) {console.log(`✖ sample: the preview’s recorded answers no longer match the Worker (${found.length}). Run npm run sample:record. First: ${found.slice(0, 6).join('; ')}`); process.exitCode = 1;}
    else say('recorded answers match the Worker (ok)');
  } else {
    const at = answers.owner['GET /api/activity'].now, body = {at, answers: slim(answers), shapes};
    mkdirSync(new URL('.', FILE), {recursive: true});
    writeFileSync(FILE, `${JSON.stringify({stamp: createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12), ...body})}\n`);
    say(`recorded ${Object.values(answers).reduce((sum, list) => sum + Object.keys(list).length, 0)} answers for ${Object.keys(answers).length} views into src/sample/recorded.json`);
  }
} catch (error) {console.log(`✖ sample: ${error.message}`); process.exitCode = 1;} finally {for (const server of [standIn, homeTwo, streamsTwo]) {server.close(); server.closeAllConnections?.();}}
