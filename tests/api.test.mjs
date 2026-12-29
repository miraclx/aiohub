// Runs against `wrangler dev` with a throwaway local database. No real accounts or upstream calls.
import assert from 'node:assert/strict';
import {beforeEach, test} from 'node:test';
import labels from '../src/labels.json' with {type: 'json'};
import clipsMade from '../worker/clips.json' with {type: 'json'};
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const answer = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
    const set = answer.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return {status: answer.status, body: await answer.json().catch(() => null)};
  };
}
import http from 'node:http';
import net from 'node:net';
import {execFileSync} from 'node:child_process';
import {createCipheriv, createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify} from 'node:crypto';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {PORT, STANDIN, UP, idle, offMidnight, query} from './local.mjs';
// At the end, every query the part ran is read by an index (tests/plans.mjs).
import {after} from 'node:test';
import {indexed} from './plans.mjs';
after(indexed);
// No test straddles midnight (learned:L-TS-01).
beforeEach(() => offMidnight());
// Stand-ins. AIOStreams: holds the hub's one setup, and signs in only someone that setup still lists as a user (`upSignIns`).
// AIOMetadata: setups by id, each also a Jellyfin server once it has an app password; it counts sign-ins (`signIns`), accepts only
// the token it last gave out for a setup, and can be told to refuse everything (`refuseAll`) or to refuse making anyone a
// setup of their own (`refusePlayers`).
const uuidOf = n => `${String(n).padStart(8, '0')}-0000-4000-8000-0000000000aa`, AIOM_ITEM = 'a1110100-0000-eaf7-78ff-ffffff010000';
// Every request the stand-ins are sent is logged (`asked`, method and path), so a test can say nothing was asked of them.
const fake = {signIns: 0, upSignIns: 0, upValid: '', creates: 0, made: 0, refuseAll: false, refusePlayers: false, configs: new Map(), homes: new Map(), asked: [], playbackBodies: [], introdb: [], introdbMode: 'ok'};
// IntroDB's answers by IMDb id (two as it gave them on 30 Nov 2026, one made up with a scene inside the credits); any other film
// has nothing. `introdbMode`: 'fail' answers 500, 'slow' answers after 3.5 s. Every request it is sent is kept whole (`introdb`).
/* AIOMetadata's id for a film, a show or an episode (under its show), by its IMDb id or, given a number, its TMDB id (worker/here.ts). */
const pack = (kind, id, season, episode) => {
  const b = Buffer.alloc(16), imdb = typeof id === 'string'; b[0] = 0xa1; b[1] = ({movie: 1, series: 2, episode: 4}[kind] << 4) | (imdb ? 1 : 2); b[2] = kind === 'movie' ? 1 : 2; b.writeUIntBE(imdb ? Number(id.slice(2)) : id, 3, 6);
  b.writeUInt16BE(kind === 'episode' ? season : 0xffff, 9); b.writeUInt16BE(kind === 'episode' ? episode : 0xffff, 11); b[13] = 1; const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const INTRODB = {
  tt0371746: {imdb_id: 'tt0371746', media_type: 'movie', is_movie: true, season: 0, episode: 0, intro: {start_sec: 7512, end_sec: 7545, start_ms: 7512000, end_ms: 7545000, confidence: 1, submission_count: 1}, recap: null, outro: {start_sec: 7038, end_sec: 7540, start_ms: 7038000, end_ms: 7540000, confidence: 1, submission_count: 1}, post_credits: {start_sec: 7540, end_sec: 7580, start_ms: 7540000, end_ms: 7580000, confidence: 1, submission_count: 1}, no_intro: false, no_recap: false, no_outro: false},
  tt33764258: {imdb_id: 'tt33764258', media_type: 'movie', is_movie: true, season: 0, episode: 0, intro: {start_sec: 0, end_sec: 33.367, start_ms: 0, end_ms: 33367, confidence: 1, submission_count: 1}, recap: null, outro: {start_sec: 9941.182, end_sec: 10355.679, start_ms: 9941182, end_ms: 10355679, confidence: 0.9166667, submission_count: 2}, post_credits: null, no_intro: false, no_recap: false, no_outro: false},
  tt0000010: {imdb_id: 'tt0000010', media_type: 'movie', is_movie: true, intro: null, recap: {start_ms: 0, end_ms: 60000}, outro: {start_ms: 6000000, end_ms: 6500000}, post_credits: {start_ms: 6200000, end_ms: 6260000}},
};
// What a player's server says of a title, by its id.
// What AIOMetadata 4.2.3 tells the apps of a user's subtitles (its jellyfin/dto.ts, userConfiguration), with a field the hub leaves alone.
const USER_CONFIGURATION = {SubtitleMode: 'Default', SubtitleLanguagePreference: '', PlayDefaultAudioTrack: true};
const TITLES = {
  'film-9': {Name: 'Paper Kites', Type: 'Movie', RunTimeTicks: 3000 * 1e7},
  // Reported by `itemId`; one its server will not name at first (learned:L-RP-05).
  'film-lc': {Name: 'Quiet Harbour', Type: 'Movie', RunTimeTicks: 3000 * 1e7}, 'film-late': {Name: 'Late Light', Type: 'Movie', RunTimeTicks: 3000 * 1e7},
  'ep-7': {Name: 'The One With The Test', Type: 'Episode', SeriesName: 'Harbor Lights', SeriesId: 'show-3', ParentIndexNumber: 2, IndexNumber: 4, RunTimeTicks: 3000 * 1e7},
  // Listed at 11 minutes; its file holds more (two segments), as the reports for it below show.
  'show-9': {Name: 'Salt Roads', Type: 'Series'},
  'ep-short': {Name: 'Two Shorts', Type: 'Episode', SeriesName: 'Tiny Tales', SeriesId: 'show-4', ParentIndexNumber: 1, IndexNumber: 2, RunTimeTicks: 660 * 1e7},
  // A new show's later episode with no runtime listed yet (learned:L-MK-02); the test below gives it one partway. The two after it
  // are noted from before pictures were kept (no art) and are listed at 30 minutes.
  'ep-unlisted': {Name: 'Late Listing', Type: 'Episode', SeriesName: 'Open Front', SeriesId: 'show-lr', ParentIndexNumber: 1, IndexNumber: 4},
  // Another with none listed, whose versions say their length as AIOMetadata gives it (the file's own, from the stream addon).
  'ep-filed': {Name: 'Filed Length', Type: 'Episode', SeriesName: 'Open Front', SeriesId: 'show-lr', ParentIndexNumber: 1, IndexNumber: 7, MediaSources: [['fl-a', 2677], ['fl-b', 2744]].map(([Id, seconds]) => ({Id, Name: Id, RunTimeTicks: seconds * 1e7, MediaStreams: [{Type: 'Video', Width: 1920, Height: 1080}], Path: `https://streams.example/${Id}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'}))},
  ...Object.fromEntries(['ep-noart-0', 'ep-noart-k'].map((id, n) => [id, {Name: `Old Note ${n}`, Type: 'Episode', SeriesName: 'Open Front', SeriesId: 'show-lr', ParentIndexNumber: 1, IndexNumber: 5 + n, RunTimeTicks: 1800 * 1e7}])),
  // Strand on a Mac that reports a play, then plays on without sending its progress (learned:D-DL-2 as widened 11 Dec): 41-minute episodes.
  ...Object.fromEntries([1, 2, 3, 4].map(n => [`e${n}-ep`, {Name: `Part ${n}`, Type: 'Episode', SeriesName: 'Quiet Strand', SeriesId: 'show-qs', ParentIndexNumber: 1, IndexNumber: n, RunTimeTicks: 2460 * 1e7}])),
  // A film with two versions, in its details and in its PlaybackInfo and MediaSources (the paused gate, below).
  // A film with a skip marker of its own (worker/skips.ts).
  [pack('movie', 'tt0000004')]: {Name: 'Marked Already', Type: 'Movie', Segments: [{Id: 'own-intro', ItemId: pack('movie', 'tt0000004'), Type: 'Intro', StartTicks: 0, EndTicks: 300e7}]},
  // Films whose versions say their size (Size, in bytes), for how far a download of one got (worker/front.ts, sized): 100 MiB each.
  ...Object.fromEntries([['r-full', ['src-full-1', 'src-full-2']], ['r-part', ['r-part']], ['r-live', ['other-version']], ['r-whole', ['r-whole']]].map(([id, versions]) =>
    [id, {Name: `Sized ${id}`, Type: 'Movie', RunTimeTicks: 3000 * 1e7, MediaSources: versions.map((version, n) => ({Id: version, Name: `v${n}`, Path: `https://streams.example/${version}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', Size: n ? 99 : 100 * 1048576}))}])),
  // A film with three versions as AIOStreams names them, for which one each sitting played (worker/front.ts, versionOf): the first with
  // an aiostreams.id of its own, as AIOMetadata gives the first version the title's id (learned:L-VR-02); one with its
  // video track's size (wide, 1920x800), one whose label names its resolution, one whose label is a file's name, with no size.
  'film-sized': {Name: 'Copper Bay', Type: 'Movie', RunTimeTicks: 3000 * 1e7, MediaSources: [
    {Id: 'vq-1', aiostreams: {id: 'vq-own-1'}, Name: '[TB+] 4K HDR', Size: 12.4e9, MediaStreams: [{Type: 'Video', Width: 1920, Height: 800}, {Type: 'Audio'}], Path: 'https://streams.example/vq1.mkv', Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'},
    {Id: 'vq-2', Name: '[RD+] 720p WEB', Size: 1.5e9, Path: 'https://streams.example/vq2.mkv', Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'},
    {Id: 'vq-3', Name: 'Copper.Bay.2026.2160p.WEB-DL.mkv', Path: 'https://streams.example/vq3.mkv', Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'}]},
  // A film offered through AIOStreams, for the version record (worker/front.ts, offered; learned:D-VR-2): three versions as AIOMetadata
  // gives them, each with its own aiostreams.id, the first under the title's id. The first runs ten minutes of the listed fifty, so it
  // goes down and the next takes its Id (versions.ts, arranged), and its video track says no size; AIOStreams' answer (fake.streamAnswers,
  // set by its test) says where the first two come from, by their addresses; of the third it says nothing.
  'film-src': {Name: 'Salt Meridian', Type: 'Movie', RunTimeTicks: 3000 * 1e7, MediaSources: [
    {Id: 'film-src', aiostreams: {id: 'src-own-1'}, Name: '⚡ made-up label', Size: 8.2e9, RunTimeTicks: 600 * 1e7, MediaStreams: [{Type: 'Video'}, {Type: 'Audio'}], Path: 'https://streams.example/src1.mkv?key=s3cret-debrid'},
    {Id: 'src-own-2', aiostreams: {id: 'src-own-2'}, Name: 'Pithos', Size: 706e6, RunTimeTicks: 3000 * 1e7, MediaStreams: [{Type: 'Video', Width: 1920, Height: 1080}, {Type: 'Audio'}], Path: 'https://streams.example/src2.mkv?key=s3cret-debrid'},
    {Id: 'src-own-3', aiostreams: {id: 'src-own-3'}, Name: 'plain', Size: 1.5e9, MediaStreams: [{Type: 'Video', Width: 1280, Height: 720}, {Type: 'Audio'}], Path: 'https://streams.example/src3.mkv'}].map(source => ({...source, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'}))},
  // A film whose versions name their tracks' languages, for the subtitle each starts with (worker/front.ts, subtitleIndex): one in Japanese
  // with English forced lines, English and French; one in English with English forced lines and English.
  'film-subs': {Name: 'Night Ferry', Type: 'Movie', RunTimeTicks: 5400 * 1e7, MediaSources: [
    {Id: 'subs-jp', Name: 'JP', Path: 'https://streams.example/jp.mkv', Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultAudioStreamIndex: 0, DefaultSubtitleStreamIndex: null,
      MediaStreams: [{Type: 'Audio', Index: 0, Language: 'jpn'}, {Type: 'Subtitle', Index: 1, Language: 'eng', IsForced: true}, {Type: 'Subtitle', Index: 2, Language: 'eng'}, {Type: 'Subtitle', Index: 3, Language: 'fre'}]},
    {Id: 'subs-en', Name: 'EN', Path: 'https://streams.example/en.mkv', Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultAudioStreamIndex: 0, DefaultSubtitleStreamIndex: null,
      MediaStreams: [{Type: 'Audio', Index: 0, Language: 'eng'}, {Type: 'Subtitle', Index: 1, Language: 'eng', IsForced: true}, {Type: 'Subtitle', Index: 2, Language: 'eng'}]}]},
  // Anime as releases label it (learned:L-PL-04): the full English lines flagged forced and named so, the signs and songs not flagged; one
  // version in Japanese, one dubbed in English.
  'film-anime': {Name: 'Blue Lantern', Type: 'Movie', RunTimeTicks: 5400 * 1e7, MediaSources: ['jpn', 'eng'].map(audio => ({Id: `anime-${audio}`, Name: audio.toUpperCase(), Path: `https://streams.example/anime-${audio}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultAudioStreamIndex: 0, DefaultSubtitleStreamIndex: null,
    MediaStreams: [{Type: 'Audio', Index: 0, Language: audio}, {Type: 'Subtitle', Index: 1, Language: 'eng', IsForced: true, Title: 'English - Full (Forced)'}, {Type: 'Subtitle', Index: 2, Language: 'eng', IsForced: false, Title: 'English - Signs-Songs'}]}))},
  // A film made in Japanese (its server says "ja"; the tracks say "jpn" and "ja"), for the audio each version starts with (worker/front.ts,
  // startingAudio) and the subtitle that follows it: one version with English and Japanese audio, English signs and songs and full
  // English lines; an English dub with full English lines; one in Italian and French with English lines (the file starts on French);
  // and one with English and Japanese audio, the Japanese track labelled with two letters. Their server gives each its track 1, or the
  // file's own, as AIOMetadata does. The same again with no original language said (film-audio-unsaid).
  ...Object.fromEntries([['film-audio', 'ja', 'aud'], ['film-audio-unsaid', null, 'aun']].map(([id, original, v]) => [id, {Name: original ? 'Harbor Moon' : 'Harbor Moon Again', Type: 'Movie', RunTimeTicks: 5400 * 1e7, OriginalLanguage: original, MediaSources: [
    {Id: `${v}-dual`, Name: 'DUAL', DefaultAudioStreamIndex: 1, MediaStreams: [{Type: 'Video', Index: 0}, {Type: 'Audio', Index: 1, Language: 'eng'}, {Type: 'Audio', Index: 2, Language: 'jpn'}, {Type: 'Subtitle', Index: 3, Language: 'eng', Title: 'English - Signs & Songs'}, {Type: 'Subtitle', Index: 4, Language: 'eng', Title: 'English - Full'}]},
    {Id: `${v}-dub`, Name: 'DUB', DefaultAudioStreamIndex: 1, MediaStreams: [{Type: 'Video', Index: 0}, {Type: 'Audio', Index: 1, Language: 'eng'}, {Type: 'Subtitle', Index: 2, Language: 'eng'}]},
    {Id: `${v}-other`, Name: 'OTHER', DefaultAudioStreamIndex: 2, MediaStreams: [{Type: 'Video', Index: 0}, {Type: 'Audio', Index: 1, Language: 'ita'}, {Type: 'Audio', Index: 2, Language: 'fre'}, {Type: 'Subtitle', Index: 3, Language: 'eng'}]},
    {Id: `${v}-ja`, Name: 'JA', DefaultAudioStreamIndex: 1, MediaStreams: [{Type: 'Video', Index: 0}, {Type: 'Audio', Index: 1, Language: 'eng'}, {Type: 'Audio', Index: 2, Language: 'ja'}]}].map(source => ({...source, Path: `https://streams.example/${source.Id}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultSubtitleStreamIndex: null}))}])),
  // Forced lines in other languages (29 Dec: French, Italian and Czech "forced" tracks were turned on for English films): an English film
  // with French forced lines and full English ones (FR); French and English forced lines (BOTH); French forced lines and forced lines
  // that name no language (UND); audio that names no language, with full English lines and English signs and songs (BARE). The same
  // again for a film made in Japanese (film-forced-ja), where the audio that names none is taken as Japanese.
  ...Object.fromEntries([['film-forced', 'en', 'ff'], ['film-forced-ja', 'ja', 'fj']].map(([id, original, v]) => [id, {Name: original === 'en' ? 'Paper Harbor' : 'Paper Harbor East', Type: 'Movie', RunTimeTicks: 5400 * 1e7, OriginalLanguage: original, MediaSources: [
    {Id: `${v}-fr`, Name: 'FR', MediaStreams: [{Type: 'Audio', Index: 0, Language: 'eng'}, {Type: 'Subtitle', Index: 1, Language: 'fre', IsForced: true, Title: 'French Forced'}, {Type: 'Subtitle', Index: 2, Language: 'eng', Title: 'English'}]},
    {Id: `${v}-both`, Name: 'BOTH', MediaStreams: [{Type: 'Audio', Index: 0, Language: 'eng'}, {Type: 'Subtitle', Index: 1, Language: 'fre', IsForced: true}, {Type: 'Subtitle', Index: 2, Language: 'eng', IsForced: true}]},
    {Id: `${v}-und`, Name: 'UND', MediaStreams: [{Type: 'Audio', Index: 0, Language: 'eng'}, {Type: 'Subtitle', Index: 1, Language: 'ita', IsForced: true}, {Type: 'Subtitle', Index: 2, IsForced: true}]},
    {Id: `${v}-bare`, Name: 'BARE', MediaStreams: [{Type: 'Audio', Index: 0}, {Type: 'Subtitle', Index: 1, Language: 'eng', Title: 'English - Full'}, {Type: 'Subtitle', Index: 2, Language: 'eng', Title: 'English - Signs & Songs'}]}].map(source => ({...source, Path: `https://streams.example/${source.Id}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultAudioStreamIndex: 0, DefaultSubtitleStreamIndex: null}))}])),
  // Anime as AIOStreams ranked it (29 Dec, Attack on Titan): a one-track English dub in the library first, another ready to play, then a
  // Japanese release ready to play with full English lines, and one with English and Japanese still to be fetched (film-dub). The
  // same with the Japanese release gone (film-dub-wait): only the one to be fetched has Japanese.
  ...Object.fromEntries([['film-dub', 'du', true], ['film-dub-wait', 'dw', false]].map(([id, v, ready]) => [id, {Name: ready ? 'Iron Lotus' : 'Iron Lotus Again', Type: 'Movie', RunTimeTicks: 1440 * 1e7, OriginalLanguage: 'ja', MediaSources: [
    {Id: `${v}-dub`, Name: '☁️ DUB', MediaStreams: [{Type: 'Video', Index: 0, Width: 1920, Height: 1080}, {Type: 'Audio', Index: 1, Language: 'eng'}, {Type: 'Subtitle', Index: 2, Language: 'eng', Title: 'English - Signs & Songs'}]},
    {Id: `${v}-dub2`, Name: '⚡ DUB2', MediaStreams: [{Type: 'Video', Index: 0, Width: 1920, Height: 1080}, {Type: 'Audio', Index: 1, Language: 'eng'}]},
    ...(ready ? [{Id: `${v}-jp`, Name: '⚡ JP', MediaStreams: [{Type: 'Video', Index: 0, Width: 1920, Height: 1080}, {Type: 'Audio', Index: 1, Language: 'jpn'}, {Type: 'Subtitle', Index: 2, Language: 'eng', Title: 'English - Full'}]}] : []),
    {Id: `${v}-dual`, Name: '⏳ DUAL', MediaStreams: [{Type: 'Video', Index: 0, Width: 1920, Height: 1080}, {Type: 'Audio', Index: 1, Language: 'eng'}, {Type: 'Audio', Index: 2, Language: 'jpn'}, {Type: 'Subtitle', Index: 3, Language: 'eng', Title: 'English - Full'}]}].map(source => ({...source, Path: `https://streams.example/${source.Id}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv', DefaultAudioStreamIndex: 1, DefaultSubtitleStreamIndex: null, RunTimeTicks: 1440 * 1e7}))}])),
  'film-gate': {Name: 'Lantern Road', Type: 'Movie', RunTimeTicks: 5400 * 1e7, MediaSources: ['1080p', '2160p'].map((name, n) => ({Id: `src${n}0000000000000000000000000000`, Name: name, Path: `https://streams.example/${n}.mkv`, Protocol: 'Http', IsRemote: true, SupportsDirectPlay: true, Container: 'mkv'}))},
};
/* A socket asked of a person's own AIOMetadata setup (/jellyfin/<setup>/socket), as a Jellyfin server takes one: signed in by a header
   (Authorization or X-Emby-Authorization, Token="…") or in the address (api_key), the setup's own token only; else refused 401. Taken,
   it says one thing (ForceKeepAlive, as Jellyfin's first message) and stays open. Each is kept (`sockets`: its path, the token it
   carried and where, and every header it came with). */
function socketAnswer(request, socket) {
  const url = new URL(request.url, UP), uuid = /^\/jellyfin\/([0-9a-f-]{36})\/socket$/.exec(url.pathname)?.[1], home = uuid ? fake.homes.get(uuid) : null;
  const inHeader = ['authorization', 'x-emby-authorization'].map(name => /Token="([^"]+)"/.exec(request.headers[name] ?? '')?.[1]).find(Boolean), inAddress = url.searchParams.get('api_key');
  (fake.sockets ??= []).push({path: url.pathname, token: inHeader ?? inAddress ?? '', by: inHeader ? 'header' : inAddress ? 'address' : 'none', headers: {...request.headers}});
  if (!home || !home.token || (inHeader ?? inAddress) !== home.token) {socket.end('HTTP/1.1 401 Unauthorized\r\ncontent-length: 0\r\nconnection: close\r\n\r\n'); return;}
  const accept = createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64'), said = Buffer.from(JSON.stringify({MessageType: 'ForceKeepAlive', Data: 60}));
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}\r\n\r\n`);
  socket.write(Buffer.concat([Buffer.from([0x81, said.length]), said])); socket.on('error', () => {});
}
http.createServer(async (request, answer) => {
  const send = (status, body) => {answer.writeHead(status, {'content-type': 'application/json'}); answer.end(JSON.stringify(body));};
  const chunks = []; for await (const chunk of request) chunks.push(chunk); const bytes = Buffer.concat(chunks), raw = bytes.toString();
  // A device's notification (worker/push.ts): the test run sends each here as /notify/<host><path>, kept whole (`pushed`: its path, headers
  // and bytes). As a push service answers: 201; an address with `gone` in it 410 (the device dropped it), with `busy` 429.
  if (request.url.startsWith('/notify/')) {(fake.pushed ??= []).push({path: request.url, headers: {...request.headers}, body: bytes}); answer.writeHead(request.url.includes('gone') ? 410 : request.url.includes('busy') ? 429 : 201); return answer.end();}
  // Avatar pack hosts (worker/api.ts, the avatars route, by AVATARS_VIA), each asked as /avatars/<host><path> and counted (`avatarsAsked`).
  // packs.example and more.example hold packs (AVATAR_MANIFESTS); just.example is exactly the 4 MB the hub reads (src/avatars.ts,
  // AVATAR_MANIFEST_MAX); big.example a byte more, saying its length (sized.json) or not (streamed.json); down.example answers 500.
  if (request.url.startsWith('/avatars/')) {
    const [, , host, ...rest] = request.url.split('/'), path = `/${rest.join('/')}`, most = 4 * 1024 * 1024; (fake.avatarsAsked ??= []).push(`${host}${path}`);
    answer.on('error', () => {}); request.socket.on('error', () => {});
    if (host === 'down.example') return send(500, {});
    if (host === 'just.example') {answer.writeHead(200, {'content-type': 'application/json'}); return answer.end('{"packs":[]}'.padEnd(most, ' '));}
    if (host === 'big.example' && path === '/sized.json') {answer.writeHead(200, {'content-type': 'application/json', 'content-length': String(most + 1)}); return answer.end(Buffer.alloc(most + 1, 32));}
    if (host === 'big.example') {answer.writeHead(200, {'content-type': 'application/json'}); answer.write(Buffer.alloc(most, 32)); return answer.end(Buffer.alloc(1, 32));}
    return AVATAR_MANIFESTS[`${host}${path}`] ? send(200, AVATAR_MANIFESTS[`${host}${path}`]) : send(404, {});
  }
  // Addon hosts (worker/api.ts, addon-name, and worker/addons.ts, by ADDONS_VIA), each asked as /addons/<host><path> and counted
  // (`addonsAsked`): ADDON_MANIFESTS, a stand-in configurable addon (its setup in its path, as such links carry it), one that says nothing
  // of configuring, and one checked for its streams; what a test sets in `addonAnswers` over them.
  if (request.url.startsWith('/addons/')) {
    const [, , host, ...rest] = request.url.split('/'), path = `/${rest.join('/')}`.split('?')[0], answers = {...ADDON_MANIFESTS, ...fake.addonAnswers}; (fake.addonsAsked ??= []).push(`${host}${path}`);
    return answers[`${host}${path}`] ? send(200, answers[`${host}${path}`]) : send(404, {});
  }
  const body = raw ? JSON.parse(raw) : {};
  fake.asked.push(`${request.method} ${request.url.split('?')[0]}`);
  const [id, pass] = request.headers.authorization?.startsWith('Basic ') ? atob(request.headers.authorization.slice(6)).split(':') : [];
  const mine = () => fake.configs.get(id)?.password === pass ? fake.configs.get(id) : null;
  // The uptime tracker's public status (worker/uptime.ts), as its file is laid out: `uptime` what it answers (a status alone: that).
  // Each public AIOMetadata server the picker lists, as it answers GET /api/config (worker/uptime.ts, by SERVERS_VIA): `serverConfigs`,
  // by host, what each says (none: not found). Each ask counted. And each public AIOStreams server as it answers GET /api/v1/status, as Pick
  // for me checks it (worker/api.ts, pickServers): `serverStatus`, by host (none: not found).
  if (request.url.startsWith('/servers/')) {
    const [, , host, ...rest] = request.url.split('/'); fake.configAsked = [...fake.configAsked ?? [], `${request.method} ${host} /${rest.join('/')}`];
    if (rest.join('/') === 'api/v1/status') return fake.serverStatus?.[host] ? send(200, fake.serverStatus[host]) : send(404, {});
    return fake.serverConfigs?.[host] ? send(200, fake.serverConfigs[host]) : send(404, {});
  }
  if (request.url.startsWith('/uptime')) {
    fake.uptimeAsked = (fake.uptimeAsked ?? 0) + 1; fake.uptimeHeard = {method: request.method, url: request.url, body: raw, cookie: request.headers.cookie ?? '', auth: request.headers.authorization ?? ''};
    return typeof fake.uptime === 'number' ? send(fake.uptime, {}) : send(200, fake.uptime ?? {services: []});
  }
  if (request.url.startsWith('/introdb/')) {
    fake.introdb.push({method: request.method, url: request.url, headers: {...request.headers}});
    if (fake.introdbMode === 'fail') return send(500, {});
    if (fake.introdbMode === 'slow') await new Promise(done => setTimeout(done, 3500));
    const imdb = new URL(request.url, UP).searchParams.get('imdb_id');
    return send(200, INTRODB[imdb] ?? {imdb_id: imdb, media_type: 'movie', is_movie: true, season: 0, episode: 0, intro: null, recap: null, outro: null, post_credits: null, no_intro: false, no_recap: false, no_outro: false});
  }
  if (request.url.startsWith('/tmdb')) return send(request.url.includes('api_key=good-tmdb-key') ? 200 : 401, {});
  // AIOStreams' status, as v2.38.1 lists its presets (SubSource's among them); `statusDown`: no answer to it.
  if (request.url === '/api/v1/status') return fake.statusDown ? send(503, {}) : send(200, {data: {settings: {protected: false, presets: ['custom', 'stremthruStore', 'torrentio', 'comet', 'meteor', 'stremthruTorz', 'opensubtitles-v3-plus', 'subsource'].map(ID => ({ID}))}}});
  if (request.url.startsWith('/mdblist/lists/')) return request.url.includes('/someone/heist-nights?apikey=good-mdblist-key') ? send(200, [{id: 4242, name: 'Heist Nights', mediatype: 'movie'}]) : send(404, {});
  // (A key MDBList will not check just now: too many calls, or a fault on its side.)
  if (request.url.startsWith('/mdblist/user') && request.url.includes('apikey=busy-mdblist-key')) return send(429, {}); if (request.url.startsWith('/mdblist/user') && request.url.includes('apikey=down-mdblist-key')) return send(503, {});
  if (request.url.startsWith('/mdblist/user')) return request.url.includes('apikey=bens-own-mdblist-key') ? send(200, {username: 'benlists'}) : send(request.url.includes('apikey=good-mdblist-key') ? 200 : 403, {username: 'hublists'});
  // AIOMetadata's setups: refused without a TMDB key, changed only against the version that was read.
  if (request.url === '/api/config/save') {
    if (!body.config?.apiKeys?.tmdb || (fake.refusePlayers && body.config.jellyfinUserName)) return send(400, {missingKeys: ['tmdb']});
    const uuid = uuidOf(++fake.made); fake.homes.set(uuid, {password: body.password, config: {...body.config, configVersion: 1}}); return send(200, {success: true, userUUID: uuid, configVersion: 1});
  }
  if (request.url.startsWith('/api/config/')) {
    const home = fake.homes.get(request.url.split('/').pop()); if (!home || home.password !== body.password) return send(401, {});
    if (request.url.includes('/load/')) return send(200, {success: true, config: {...home.config, keptByTheServer: true}});
    if (request.url.includes('/update/')) {if (body.baseVersion !== home.config.configVersion) return send(409, {error: 'CONFIG_CHANGED'}); home.config = {...body.config, configVersion: home.config.configVersion + 1}; return send(200, {success: true, configVersion: home.config.configVersion});}
    if (request.url.includes('/delete-user/')) {fake.homes.delete(request.url.split('/').pop()); return send(200, {success: true});}
  }
  // A title's streams, as AIOStreams answers (`streamAnswers`, by the title's id, set by a test): with streamData only for a user agent that
  // starts "AIO", as AIOStreams gives it.
  const streamsOf = /^\/stremio\/.*\/stream\/\w+\/([^/?]+)\.json(?:\?|$)/.exec(request.url)?.[1], answered = streamsOf && fake.streamAnswers?.[streamsOf];
  if (answered) return send(200, String(request.headers['user-agent'] ?? '').startsWith('AIO') ? answered : {streams: answered.streams.map(({streamData, ...stream}) => stream)});
  if (request.url.startsWith('/stremio/')) return send(200, {metas: [{name: 'One', poster: 'https://img.example/1.jpg'}, {name: 'Two', poster: 'https://img.example/2.jpg'}, {name: 'No art'}]});
  if (request.url.startsWith('/api/v1/user')) {
    // As AIOStreams does: year matching without a TMDB key in the setup refuses the whole save.
    if ((request.method === 'POST' || request.method === 'PUT') && body.config?.yearMatching?.enabled && !body.config.tmdbApiKey && !body.config.tmdbAccessToken) {fake.refusedYear = (fake.refusedYear ?? 0) + 1; return send(400, {success: false, error: {message: 'A TMDB API key or access token is required for the following features: year matching'}});}
    if (request.method === 'POST') {if (!body.config?.sortCriteria?.global) return send(400, {}); fake.creates++; const uuid = `cfg-${fake.creates}`; fake.configs.set(uuid, {password: body.password, config: body.config}); return send(201, {success: true, data: {uuid}});}
    if (!mine()) return send(401, {});
    // The setup as it is kept, and the form of its password that AIOStreams puts in a stream address.
    if (request.method === 'GET') return send(200, {success: true, data: {userData: {...mine().config, keptByTheServer: true}, encryptedPassword: 'enc+pw/1'}});
    if (request.method === 'PUT') {mine().config = body.config; return send(200, {success: true});}
    if (request.method === 'DELETE') {fake.configs.delete(id); return send(200, {success: true});}
  }
  if (request.url === '/jellyfin/System/Info/Public') return send(200, {Id: 'aiosserverid', ServerName: 'AIOStreams'});
  // A person's own setup as a Jellyfin server: the setup's id is the user's id and the server's.
  const jf = /^\/jellyfin\/([0-9a-f-]{36})(\/.*)$/.exec(request.url);
  if (jf) {
    const [, uuid, rest] = jf, home = fake.homes.get(uuid); if (!home) return send(404, {});
    if (rest === '/Users/AuthenticateByName') {
      if (!home.config.jellyfinAppPassword || body.Username !== home.config.jellyfinUserName || body.Pw !== home.config.jellyfinAppPassword) return send(401, {});
      fake.signIns++; home.token = `aiom-token-${fake.signIns}`; (home.given ??= new Set()).add(home.token);
      return send(200, {AccessToken: home.token, ServerId: uuid, User: {Id: uuid, Name: home.config.jellyfinUserName, ServerId: uuid, Configuration: {...USER_CONFIGURATION}}, SessionInfo: {UserId: uuid, Id: uuid.replace(/-/g, '')}});
    }
    // TEMPORARY (worker/look.ts, to 15 Jan 2027): a person's server's word on a show, for the manager's look at it (`fake.look`, set by its
    // test alone): any token it gave out holds, as a real server's do (the look uses the hub's kept one, never a new one).
    if (fake.look && request.method === 'GET' && /^\/(Shows\/|Users\/[^/]+\/Items\/Resume)/.test(rest)) {
      if (fake.refuseAll || !home.given?.has(/Token="([^"]+)"/.exec(request.headers.authorization ?? '')?.[1])) return send(401, {});
      const asked = new URL(rest, UP), list = Items => send(200, {Items, TotalRecordCount: Items.length, StartIndex: 0});
      if (asked.pathname === `/Shows/${fake.look.series}/Episodes`) return list(fake.look.episodes);
      if (asked.pathname === `/Users/${uuid}/Items/Resume`) return list(fake.look.resume);
      if (asked.pathname === '/Shows/NextUp') return list(fake.look.nextUp.filter(item => !asked.searchParams.get('SeriesId') || item.SeriesId === asked.searchParams.get('SeriesId')));
      if (asked.pathname === '/Shows/Upcoming') return list(fake.look.upcoming ?? []);
    }
    if (fake.refuseAll || /Token="([^"]+)"/.exec(request.headers.authorization ?? '')?.[1] !== home.token) return send(401, {});
    if (rest === '/System/Info') return send(200, {Id: uuid, ServerName: 'AIOMetadata', LocalAddress: `${UP}/jellyfin/${uuid}`});
    if (rest.startsWith('/Sessions/Playing')) return send(204, {});
    // A title's skip markers, as AIOMetadata answers them: its own where it has them (none for a film), else none.
    if (rest.startsWith('/MediaSegments/')) {const items = TITLES[rest.split('/')[2].split('?')[0]]?.Segments ?? []; return send(200, {Items: items, TotalRecordCount: items.length, StartIndex: 0});}
    const offered = /^\/Items\/([^/?]+)\/(?:PlaybackInfo|MediaSources)(?:\?|$)/.exec(rest);
    if (offered && TITLES[offered[1]]?.MediaSources) {
      if (rest.includes('/PlaybackInfo')) fake.playbackBodies.push({item: offered[1], query: new URL(rest, UP).searchParams.get('EnableRequiredHttpHeaders'), body: body?.EnableRequiredHttpHeaders, asked: {...body}});
      return send(200, {MediaSources: TITLES[offered[1]].MediaSources, PlaySessionId: 'ps1'});
    }
    // One title by its Id: a version's Id is no title's, so it is not found, as a server says it.
    const one = request.method === 'GET' ? /^\/(?:Users\/[^/]+\/)?Items\/([^/?]+)(?:\?|$)/.exec(rest)?.[1] : '';
    if (one && !TITLES[one] && Object.values(TITLES).some(title => title.MediaSources?.some(source => source.Id === one))) return send(404, {});
    if (one && TITLES[one] && !rest.startsWith('/Users/')) return send(200, TITLES[one]);
    const item = rest.startsWith(`/Users/${uuid}/Items/`) ? rest.split('/').pop().split('?')[0] : '';
    // (A title its server will not say for now, as one that does not answer in time: `fake.unnamed`.)
    if (fake.unnamed?.has(item)) return send(503, {});
    if (TITLES[item]) return send(200, TITLES[item]);
    if (item === AIOM_ITEM) return send(200, {Id: AIOM_ITEM, Name: 'Meta Movie', ServerId: uuid, UserData: {Key: uuid}, Poster: `${UP}/jellyfin/${uuid}/Items/${AIOM_ITEM}/Images/Primary`});
    if (rest === '/Users/Configuration' || rest === `/Users/${uuid}/Configuration`) {
      if (request.method === 'POST') {home.configWrite = body; home.storedConfig = {...(home.storedConfig ?? {}), ...body}; return send(204, {});}
      return send(200, {...USER_CONFIGURATION, ...(home.storedConfig ?? {})});
    }
    if (rest === '/Users/Me' || rest === `/Users/${uuid}`) return send(200, {Id: uuid, Name: home.config.jellyfinUserName, ServerId: uuid, Via: `${UP}/jellyfin/${uuid}/thing`, Configuration: {...USER_CONFIGURATION}});
    return send(200, {Id: uuid, Name: 'x', Via: `${UP}/jellyfin/${uuid}/thing`});
  }
  // AIOStreams' own Jellyfin server, for someone with no setup of their own yet: only a user the hub's setup lists.
  if (request.url === '/jellyfin/Users/AuthenticateByName') {
    const [uuid, name] = String(body.Username).split('/'), config = fake.configs.get(uuid);
    if (!config || config.password !== body.Pw || !config.config.jellyfin.personas.some(user => user.name === name)) return send(401, {});
    fake.upSignIns++; fake.upValid = `up-token-${fake.upSignIns}`; return send(200, {AccessToken: fake.upValid, User: {Id: 'upstream-user-id', Name: name}, SessionInfo: {}});
  }
  if (fake.refuseAll || /Token="([^"]+)"/.exec(request.headers.authorization ?? '')?.[1] !== fake.upValid) return send(401, {});
  if (request.url.startsWith('/jellyfin/Sessions/Playing')) return send(204, {});
  send(200, {Id: 'upstream-user-id', Name: 'x', Via: `${UP}/jellyfin/thing`});
}).on('upgrade', socketAnswer).listen(STANDIN, '127.0.0.1').unref();
const owner = client(), stranger = client(), guest = client();
// The avatar pack manifests the stand-in holds, by host and path. Both have a pack `shared`.
const avatarPack = (id, name) => ({id, name, source: 'Test packs', items: [{id: `${id}-1`, name: `${name} one`, url: `https://img.example/${id}.png`}]});
const ADDON_MANIFESTS = {'tuned.example/setup-one/manifest.json': {id: 'example.tuned', name: 'Tuned Streams', description: 'Made-up streams with a setup page.', behaviorHints: {configurable: true}},
  'tuned.example/setup-two/manifest.json': {id: 'example.tuned', name: 'Tuned Streams', description: 'Made-up streams, set up again.', behaviorHints: {configurable: true, configurationRequired: false}},
  'plain.example/manifest.json': {id: 'example.plain', name: 'Plain Streams', description: 'Made-up streams with nothing to set up.', behaviorHints: {configurable: 'yes'}},
  // A source checked for its streams (worker/addons.ts): its manifest, and its streams for the film it is asked for.
  'checked.example/s3cret-token/manifest.json': {id: 'example.checked', name: 'Checked Streams', description: 'Made-up streams.', resources: ['stream'], types: ['movie'], idPrefixes: ['tt']},
  'checked.example/s3cret-token/stream/movie/tt0111161.json': {streams: [{name: 'Checked', title: 'The film 1080p', url: 'https://cdn.example/film.mkv'}]}};
const AVATAR_MANIFESTS = {'packs.example/one.json': {name: 'Sample Faces', packs: [avatarPack('faces', 'Faces'), avatarPack('shared', 'Shared')]}, 'more.example/packs.json': {packs: [avatarPack('shared', 'Shared again'), avatarPack('pets', 'Pets')]}};
// The hub's one AIOStreams setup; the hub's own Home setup on AIOMetadata (no app signs in to it, and it names no age rating);
// a person's own setup there, by their name; a group's (it names an age rating, and nobody signs in to it either).
const players = () => [...fake.configs.values()][0].config;
const hubHome = () => [...fake.homes.values()].find(home => !home.config.jellyfinUserName && !('ageRating' in home.config));
const playerOf = name => [...fake.homes.values()].find(home => home.config.jellyfinUserName === name);
/* Where someone's streams are asked for (worker/streams.ts): their setup's stream address is the hub's, of their own, and a title's
   streams asked there reach AIOStreams as this (method and path), with the hub's setup and their variant, if any. */
const streamedBy = async name => {
  const address = playerOf(name).config.jellyfinStreamUrl; assert.match(address, new RegExp(`^${BASE}/api/streams/s[\\w-]{32}/manifest\\.json$`));
  const from = fake.asked.length; assert.equal((await fetch(address.replace(/\/manifest\.json$/, '/stream/movie/tt0000001.json'))).status, 200);
  return fake.asked.slice(from).filter(call => call.includes('/stremio/'));
};
const groupHomes = () => [...fake.homes.values()].filter(home => !home.config.jellyfinUserName && 'ageRating' in home.config);
// Reads the local test database directly.
const sql = command => query(command)[0].results;
/* What a test refuses on purpose (a sign-in sent twice, a copied passkey, a wrong password) is given back afterwards off the count kept
   for where every test's requests come from (worker/util.ts, guesses: 40 in ten minutes), which the tests that count tries lean on. */
const givenBack = () => {const was = sql("SELECT key, count, reset FROM attempts WHERE key LIKE 'ip:%'"); return () => {sql("DELETE FROM attempts WHERE key LIKE 'ip:%'"); for (const row of was) sql(`INSERT INTO attempts (key, count, reset) VALUES ('${row.key.replaceAll("'", "''")}', ${row.count}, ${row.reset})`);};};
// Sets the Worker's DAILY_REQUESTS for the tests that follow ({} for unset), through the test Worker's own route (tests/entry.ts).
const vars = async set => {const got = await fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)}); assert.equal(got.status, 200);};
let hub, link, password, offer;

// The tests' SQL (tests/local.mjs, query): a large one comes back whole, and one that is never answered (a server that takes the
// request and says nothing; it is this process's, which waits on curl, so it could not answer anyway) fails within its wait, named.
test('the tests’ SQL: a large statement goes and comes back whole; one never answered fails within its wait, naming it', async () => {
  const text = 'x'.repeat(60_000); assert.equal(sql(`SELECT '${text}' AS v`)[0].v, text);
  const silent = net.createServer(() => {}); await new Promise(done => silent.listen(0, '127.0.0.1', done));
  const began = Date.now();
  try {assert.throws(() => query('SELECT 1 AS never', {wait: 1, port: silent.address().port}), /^Error: sql: no answer in 1 s to POST \/api\/__test\/sql: SELECT 1 AS never$/);}
  finally {silent.close();}
  assert.ok(Date.now() - began < 7_000, `${Date.now() - began} ms`);
});

// The settings as the Worker reads them (worker/util.ts), loaded straight from the source where this Node can (22.18 and later).
test('the servers are read under their new names, and under the earlier ones when those are all that is set; the web player link can be changed or turned off', {skip: !process.features.typescript}, async () => {
  const {named, webPlayer} = await import('../worker/util.ts'), origins = env => {const got = named(env); return [got.UP_ORIGIN, got.AIOM_ORIGIN];};
  assert.deepEqual(origins({UP_ORIGIN: 'https://old.example', AIOM_ORIGIN: 'https://oldmeta.example'}), ['https://old.example', 'https://oldmeta.example']);
  assert.deepEqual(origins({AIOSTREAMS_ORIGIN: 'https://new.example', AIOMETADATA_ORIGIN: 'https://newmeta.example'}), ['https://new.example', 'https://newmeta.example']);
  assert.deepEqual(origins({UP_ORIGIN: 'https://old.example', AIOM_ORIGIN: 'https://oldmeta.example', AIOSTREAMS_ORIGIN: 'https://new.example', AIOMETADATA_ORIGIN: 'https://newmeta.example'}), ['https://new.example', 'https://newmeta.example'], 'the new name wins');
  assert.deepEqual(origins({UP_ORIGIN: 'https://old.example', AIOSTREAMS_ORIGIN: 'https://new.example'}), ['https://new.example', undefined]);
  assert.deepEqual([undefined, 'https://play.example/', '', 'off', 'not an address'].map(WEB_PLAYER => webPlayer({WEB_PLAYER})), ['https://web.aiostreams.org', 'https://play.example', '', '', '']);
});
// An error line says which kind of request it came with (worker/util.ts, routeOf; learned:L-CF-03), in a word of the hub's own.
test('an error line names the kind of request it came with by a word of its own, never anything taken from the path', {skip: !process.features.typescript}, async () => {
  const {routeOf, API_WORDS} = await import('../worker/util.ts'), id = 'a142020000000f1bb2000c001e010000', dashed = 'a1420200-0000-0f1b-b200-0c001e010000';
  assert.deepEqual([`/Items/${id}`, `/Users/u1/Items/${dashed}`, `/Items/${id}/PlaybackInfo`, `/Items/${id}/MediaSources`, '/Users/u1/Items', '/Items/Latest', '/Items/Resume', `/Videos/${id}/stream.mkv`,
    `/Videos/${id}/${id}/Subtitles/3/0/Stream.srt`, `/Items/${id}/Images/Primary`, `/Shows/${dashed}/Episodes`, `/Shows/${dashed}/Seasons`, '/Shows/NextUp', '/Sessions/Playing/Progress', `/UserPlayedItems/${id}`,
    `/Users/u1/FavoriteItems/${id}`, '/socket', '/System/Info/Public', '/Search/Hints', '/k7m2x9', '/abcdef/Items', `/${id}`, '/'].map(routeOf),
  ['versions', 'versions', 'versions', 'versions', 'items', 'items', 'items', 'stream', 'subtitles', 'images', 'episodes', 'seasons', 'shows', 'reports', 'marks', 'marks', 'socket', 'system', 'search', 'other', 'other', 'other', 'other']);
  assert.deepEqual(['/api/state', '/api/people/ada/signin', '/api/streams/t0k3n/manifest.json', '/api/k7m2x9', '/api/abcdef', '/api/__test/sql'].map(routeOf), ['api:state', 'api:people', 'api:streams', 'api:other', 'api:other', 'api:other']);
  // Every first word the API goes by (api.ts) is a label of its own.
  for (const [, word] of readFileSync('worker/api.ts', 'utf8').matchAll(/first === '([^']+)'/g)) assert.ok(API_WORDS.has(word), word);
});
test('nothing is readable signed out', async () => {
  assert.equal((await stranger('GET', '/api/state')).status, 401);
  offer = (await stranger('GET', '/api/open')).body;
  assert.equal(offer.signup, true); assert.equal(offer.code, true); assert.match(offer.hub, /^[a-z0-9]{6}$/); assert.ok(offer.proof);
});
test('sign-up needs the setup code, then the site is full', async () => {
  assert.equal((await owner('POST', '/api/signup', {password: 'correct horse', code: 'nope'})).status, 403);
  assert.equal((await owner('POST', '/api/signup', {password: 'short', code: 'local-claim'})).status, 400);
  // Nobody picks their own hub code: one the site did not issue is refused, however it is dressed up.
  assert.equal((await owner('POST', '/api/signup', {password: 'correct horse', code: 'local-claim', hub: 'vanity', proof: offer.proof})).status, 400);
  assert.equal((await owner('POST', '/api/signup', {password: 'correct horse', code: 'local-claim', hub: 'vanity'})).status, 400);
  assert.equal((await owner('POST', '/api/signup', {password: 'correct horse', code: 'local-claim', hub: offer.hub, proof: offer.proof})).status, 200);
  // The Home a new hub starts with, its five pick places among the rows.
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.rows.map(row => `${row.id}${row.on ? '' : ' off'}`), ['new-for-you', 'watchlist', 'right-now', 'for-you-1', 'recommended-movies', 'recommended-series', 'trakt-lists', 'trakt-liked-lists', 'trending-movies', 'trending-series', 'for-you-2', 'movies-by-service',
    'movies-by-genre', 'for-you-3', 'top-movies', 'top-series', 'for-you-4', 'mixed-genre', 'recently-watched', 'up-next off', 'popular-movies off', 'popular-series off']);
  assert.equal((await stranger('POST', '/api/signup', {password: 'correct horse', code: 'local-claim'})).status, 403);
  // Full, the site asks for no setup code: there is no sign-up to give it to.
  assert.deepEqual((await stranger('GET', '/api/open')).body, {signup: false, code: false});
});
test('a write from another site is refused', async () => {
  assert.equal((await owner('PUT', '/api/account', {name: 'X', theme: 'dark'}, {origin: 'https://elsewhere.example'})).status, 403);
});
test('the manager builds a hub', async () => {
  hub = (await owner('GET', '/api/state')).body.hub;
  assert.equal(hub.webPlayer, 'https://web.aiostreams.org', 'the web player the Connect page links to, unless the site names another');
  assert.equal(hub.groups.length, 0); assert.equal(hub.me.name, ''); assert.equal(hub.code, offer.hub);
  assert.equal((await owner('PUT', '/api/groups/family', {name: 'Family', rows: null, settings: {}})).status, 200);
  assert.equal((await owner('PUT', '/api/groups/family', {name: 'Family', rows: null, settings: {}})).status, 409);
  assert.equal((await owner('PUT', '/api/groups/friends', {name: 'Friends', rows: null, settings: {quality: 'saver'}})).status, 200);
  assert.equal((await owner('PUT', '/api/groups/friends', {name: 'Friends', rows: null, settings: {quality: 'ultra'}, v: 1})).status, 400);
  // Kinds of pick switched at a level are kept as sent, kinds no longer offered dropped; anything but on or off refused.
  assert.equal((await owner('PUT', '/api/groups/kinds', {name: 'Kinds', rows: null, settings: {forYouKinds: {because: false, talked: true, bogus: true}}})).status, 200);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.groups.find(group => group.id === 'kinds').settings.forYouKinds, {because: false, talked: true});
  assert.equal((await owner('PUT', '/api/groups/kinds', {name: 'Kinds', rows: null, settings: {forYouKinds: {because: 'off'}}, v: 1})).status, 400);
  assert.equal((await owner('PUT', '/api/groups/kinds', {name: 'Kinds', rows: null, settings: {forYouKinds: ['because']}, v: 1})).status, 400);
  assert.equal((await owner('DELETE', '/api/groups/kinds')).status, 200);
  const person = {name: 'Ada', groupId: 'family', rows: null, settings: {}, can: {arrange: true, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/ada', person)).status, 200);
  assert.equal((await owner('PUT', '/api/people/ada', {...person, name: 'Ada L', v: 1})).status, 200);
  assert.equal((await owner('PUT', '/api/people/ada', {...person, name: 'Stale', v: 1})).status, 409);
  assert.equal((await owner('PUT', '/api/people/ben', {...person, name: 'Ben', groupId: 'gone'})).status, 400);
  assert.equal((await owner('PUT', '/api/people/ben', {...person, name: 'Ben'})).status, 200);
  // The name is the sign-in, so two people in a hub cannot share one, however it is typed.
  assert.equal((await owner('PUT', '/api/people/ada-2', {...person, name: 'ada  l'})).status, 409);
  assert.equal((await owner('PUT', '/api/people/ben', {...person, name: 'Ada-L', v: 1})).status, 409);
  assert.equal((await owner('DELETE', '/api/groups/family')).status, 400);
  const saved = await owner('PUT', '/api/hub', {...hub, defaults: {...hub.defaults, quality: 'best'}});
  assert.equal(saved.status, 200); assert.equal(saved.body.v, 2);
  assert.equal((await owner('PUT', '/api/hub', {...hub, v: 1})).status, 409);
  // Groups are listed in the manager's order, and a whole group can be paused.
  assert.equal((await owner('PUT', '/api/hub', {...hub, defaults: {...hub.defaults, quality: 'best'}, order: ['friends', 'family'], v: 2})).status, 200);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.groups.map(group => group.id), ['friends', 'family']);
  assert.equal((await owner('PUT', '/api/groups/friends', {name: 'Friends', rows: null, settings: {quality: 'saver'}, paused: true, v: 1})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.groups.find(group => group.id === 'friends').paused, true);
  assert.equal((await owner('PUT', '/api/groups/friends', {name: 'Friends', rows: null, settings: {quality: 'saver'}, v: 2})).status, 200);
  assert.equal((await owner('PUT', '/api/hub', {...hub, defaults: {...hub.defaults, quality: 'best'}, order: ['family', 'friends'], v: 3})).status, 200);
});
test('sign-in details load one person at a time and never ride in the page', async () => {
  const state = (await owner('GET', '/api/state')).body;
  assert.equal(state.hub.defaults.quality, 'best');
  assert.ok(!JSON.stringify(state).includes('password":"' + 'x') && state.hub.people.every(person => person.password === '' && !('pin' in person)));
  const details = (await owner('GET', '/api/people/ada/signin')).body;
  // A username, the app password and the invite link: nothing else (the PIN once made for each person was never asked for, and is gone).
  assert.deepEqual(Object.keys(details).sort(), ['link', 'password', 'username']);
  assert.match(details.password, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/); assert.match(details.link, /#\/join\/i[\w-]{20,}$/);
  link = details.link.split('/join/')[1]; password = details.password;
  assert.ok(!JSON.stringify(state).includes(link) && !JSON.stringify(state).includes(password));
});
test('a debrid key goes in and never comes back', async () => {
  assert.equal((await owner('PUT', '/api/services/TorBox', {key: 'tb-secret-key-123'})).status, 200);
  const state = (await owner('GET', '/api/state')).body;
  assert.deepEqual(state.hub.services, ['TorBox']); assert.ok(!JSON.stringify(state).includes('tb-secret'));
});
test('the hub has a name apps and Trakt show, the same for everyone', async () => {
  const at = `/h/${hub.code}`, ask = async () => (await (await fetch(BASE + at + '/System/Info/Public')).json()).ServerName;
  assert.equal(await ask(), 'AIOHub');
  const state = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...state, serverName: '  Our <b>place</b>  '})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.serverName, 'Our bplace/b');
  assert.equal(await ask(), 'Our bplace/b');
  const again = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...again, serverName: ''})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.serverName, '');
});
test('the TMDB key is checked, stored, and never comes back', async () => {
  assert.equal((await owner('GET', '/api/state')).body.hub.tmdb, false);
  assert.equal((await owner('PUT', '/api/keys/tmdb', {key: 'a-wrong-key'})).status, 400);
  assert.equal((await owner('PUT', '/api/keys/tmdb', {key: 'good-tmdb-key'})).status, 200);
  const state = (await owner('GET', '/api/state')).body; assert.equal(state.hub.tmdb, true); assert.ok(!JSON.stringify(state).includes('good-tmdb-key'));
});
test('an invited person joins and sees only themselves', async () => {
  assert.deepEqual((await guest('POST', '/api/join', {token: 'i-not-a-real-one'})).body, {gone: true});
  assert.deepEqual((await guest('POST', '/api/join', {token: link})).body, {ask: {name: 'Ada L', username: 'Ada L', owner: '', joined: false}});
  assert.equal((await guest('POST', '/api/join', {token: link, password: 'short'})).status, 400);
  const before = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.equal((await guest('POST', '/api/join', {token: link, password: 'my own password'})).status, 200);
  // Joining must not make the manager's open page stale: their next save for this person still goes through.
  const edit = {name: before.name, groupId: before.groupId, rows: before.rows, settings: before.settings, can: before.can, trakt: false, lists: false, v: before.v};
  assert.equal((await owner('PUT', '/api/people/ada', edit)).status, 200);
  const state = (await guest('GET', '/api/state')).body;
  assert.equal(state.role, 'person'); assert.deepEqual(state.hub.people.map(person => person.id), ['ada']);
  assert.deepEqual(state.hub.groups.map(group => group.id), ['family']); assert.equal(state.hub.hostUrl, ''); assert.equal(state.hub.me.name, '');
  assert.equal((await client()('POST', '/api/join', {token: link, password: 'wrong password'})).status, 403);
  assert.equal((await client()('POST', '/api/join', {token: link, password: 'my own password'})).status, 200);
});
test('an invited person is held to what the manager allowed', async () => {
  const me = (await guest('GET', '/api/state')).body.hub.people[0], rows = (await guest('GET', '/api/state')).body.hub.rows;
  const mine = {name: me.name, groupId: me.groupId, rows: me.rows, settings: me.settings, can: me.can, trakt: me.trakt, lists: me.lists, v: me.v};
  assert.equal((await guest('PUT', '/api/people/ben', mine)).status, 403);
  assert.equal((await guest('GET', '/api/people/ben/signin')).status, 403);
  assert.equal((await guest('PUT', '/api/people/ada', {...mine, settings: {quality: 'best'}})).status, 403);
  assert.equal((await guest('PUT', '/api/people/ada', {...mine, rows: [...rows, {id: 'mine', title: 'Mine', kind: 'Movies', source: 'TMDB', origin: 'own', on: true}]})).status, 403);
  const reordered = await guest('PUT', '/api/people/ada', {...mine, rows: [...rows].reverse(), can: {arrange: true, add: true, playback: true}, paused: false});
  assert.equal(reordered.status, 200);
  const after = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  assert.deepEqual(after.can, {arrange: true, add: false, playback: false, limit: false}); assert.equal(after.rows[0].id, rows.at(-1).id);
  // Playback opened up, but not the content limit: the rest can change, the limit cannot, until that is opened up as well.
  const open = async (can, settings) => {const p = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: settings ?? p.settings, can: {...p.can, ...can}, v: p.v})).status, 200);};
  const settled = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').settings;
  const own = async settings => {const p = (await guest('GET', '/api/state')).body.hub.people[0]; return (await guest('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, ...settings}, can: p.can, trakt: p.trakt, lists: p.lists, v: p.v})).status;};
  await open({playback: true});
  assert.equal(await own({quality: 'best'}), 200); assert.equal(await own({limit: 'all'}), 403);
  await open({limit: true}); assert.equal(await own({limit: 'teen'}), 200);
  await open({playback: false, limit: true}, settled); assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').can, {arrange: true, add: false, playback: false, limit: false}, 'the limit goes with playback');
  // Adding a row changes Home, so it goes with arranging: the hub never keeps Add on with Arrange off.
  await open({arrange: false, add: true}); assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').can, {arrange: false, add: false, playback: false, limit: false}, 'adding goes with arranging');
  await open({arrange: true});
  for (const [method, path] of [['PUT', '/api/hub'], ['PUT', '/api/groups/family'], ['DELETE', '/api/people/ben'], ['PUT', '/api/services/TorBox'], ['PUT', '/api/keys/tmdb'], ['PUT', '/api/keys/subsource'], ['DELETE', '/api/keys/subsource'], ['PUT', '/api/account']]) assert.equal((await guest(method, path, method === 'DELETE' ? undefined : {})).status, 403, path);
});
// A member's setting is judged by what it is about, not the record it is kept in (learned:D-PE-5): the kinds of pick shape Home, so
// they go with Arrange their Home; the rest of the settings with Change playback; a save that changes both needs both.
test('kinds of pick go with arranging Home, not with playback; the rest goes with playback; a change of both needs both', async () => {
  const theirs = async () => (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), was = await theirs();
  const allow = async can => {const p = await theirs(); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: p.settings, can: {...p.can, ...can}, v: p.v})).status, 200);};
  // A save from their own page, its settings as they are with these changed; the answer's status and message.
  const own = async settings => {const p = (await guest('GET', '/api/state')).body.hub.people[0], got = await guest('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, ...settings}, can: p.can, trakt: p.trakt, lists: p.lists, v: p.v}); return [got.status, got.body?.message];};
  const kept = async () => (await theirs()).settings, OFF_ARRANGING = 'Arranging Home is turned off for you', OFF_PLAYBACK = 'Changing playback is turned off for you';
  try {
    // Arranging on, playback off: a kind switched and a kind placed are kept; quality is not.
    await allow({arrange: true, playback: false});
    assert.deepEqual(await own({forYouKinds: {talked: true}}), [200, undefined]);
    assert.deepEqual(await own({forYouPlaces: [{id: 'top10', after: null}]}), [200, undefined]);
    assert.deepEqual((await kept()).forYouKinds, {talked: true}); assert.deepEqual((await kept()).forYouPlaces, [{id: 'top10', after: null}]);
    assert.deepEqual(await own({quality: 'saver'}), [403, OFF_PLAYBACK]);
    // A save that changes both is refused whole: neither part is kept.
    assert.deepEqual(await own({forYouKinds: {}, quality: 'saver'}), [403, OFF_PLAYBACK]);
    assert.deepEqual((await kept()).forYouKinds, {talked: true}); assert.equal((await kept()).quality, was.settings.quality);
    // Arranging off, playback on: quality changes; the kinds do not, alone or with quality.
    await allow({arrange: false, playback: true});
    assert.deepEqual(await own({quality: 'saver'}), [200, undefined]); assert.equal((await kept()).quality, 'saver');
    assert.deepEqual(await own({forYouKinds: {}}), [403, OFF_ARRANGING]);
    assert.deepEqual(await own({forYouPlaces: []}), [403, OFF_ARRANGING]);
    assert.deepEqual(await own({forYouKinds: {}, quality: 'best'}), [403, OFF_ARRANGING]);
    // A daily row's own sheet is arranging too (learned:D-PE-7): another option, keeping one, never again, and allowing one again.
    for (const [place, body] of [['for-you-1', {use: 'top10:movie'}], ['for-you-1', {keep: true}], ['for-you-1', {never: true}], ['never', {seed: 'm680'}]]) {const got = await guest('POST', `/api/people/ada/foryou/${place}`, body); assert.deepEqual([got.status, got.body?.error ?? got.body?.message], [403, OFF_ARRANGING], `${place} ${JSON.stringify(body)}`);}
    // The manager's is never refused for it.
    assert.notEqual((await owner('POST', '/api/people/ada/foryou/never', {seed: 'm680'})).status, 403);
    assert.deepEqual((await kept()).forYouKinds, {talked: true}); assert.equal((await kept()).quality, 'saver');
    // Their settings sent back as they are change nothing, so need neither.
    await allow({arrange: false, playback: false});
    assert.deepEqual(await own({}), [200, undefined]);
    // Both on: a change of both is kept.
    await allow({arrange: true, playback: true});
    assert.deepEqual(await own({forYouKinds: {because: false}, quality: 'best'}), [200, undefined]);
    assert.deepEqual((await kept()).forYouKinds, {because: false}); assert.equal((await kept()).quality, 'best');
    // The manager changes their kinds whatever they may change themselves.
    await allow({arrange: false, playback: false});
    const p = await theirs();
    assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, forYouKinds: {talked: true}}, can: p.can, v: p.v})).status, 200);
    assert.deepEqual((await kept()).forYouKinds, {talked: true});
  } finally {
    const p = await theirs();
    assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: was.settings, can: was.can, v: p.v})).status, 200);
  }
});
// The hub's SubSource key (worker/api.ts, subsourceKey; learned:D-SS-1): the manager's alone, kept sealed, said only as on or off.
test('the SubSource key: the manager’s alone, kept sealed and said only as on, never in an answer; the AIOStreams server asked first, and one not answering keeps nothing', async () => {
  const KEY = 'api-subsource-key-31c9';
  assert.equal((await owner('GET', '/api/state')).body.hub.subsource, false);
  fake.statusDown = true;
  try {const got = await owner('PUT', '/api/keys/subsource', {key: KEY}); assert.equal(got.status, 502); assert.ok(!JSON.stringify(got.body).includes(KEY));} finally {fake.statusDown = false;}
  assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:subsource'"), []);
  const saved = await owner('PUT', '/api/keys/subsource', {key: KEY}); assert.deepEqual([saved.status, saved.body], [200, {}]);
  assert.ok(fake.asked.includes('GET /api/v1/status'));
  const state = await owner('GET', '/api/state'); assert.equal(state.body.hub.subsource, true); assert.ok(!JSON.stringify(state.body).includes(KEY));
  assert.ok(!sql("SELECT value FROM secrets WHERE kind = 'key:subsource'")[0].value.includes(KEY), 'sealed in the vault');
  const removed = await owner('DELETE', '/api/keys/subsource'); assert.equal(removed.status, 200); assert.ok(!JSON.stringify(removed.body).includes(KEY));
  assert.equal((await owner('GET', '/api/state')).body.hub.subsource, false); assert.deepEqual(sql("SELECT kind FROM secrets WHERE kind = 'key:subsource'"), []);
});
let player;
test('two passwords: their own for the site, a replaceable one for player apps', async () => {
  // The player password is still the one the hub made; choosing a site password did not touch it, and the manager cannot read the site one.
  const details = (await owner('GET', '/api/people/ada/signin')).body;
  assert.equal(details.password, password); assert.ok(!JSON.stringify(details).includes('my own password'));
  player = (await owner('POST', '/api/people/ada/rotate', {})).body.password;
  assert.notEqual(player, password); assert.equal((await guest('GET', '/api/state')).status, 200, 'replacing the player password must not sign them out of the site');
  assert.equal((await owner('POST', '/api/people/ada/password', {old: 'my own password', password: 'managers cannot'})).status, 404);
  assert.equal((await guest('POST', '/api/people/ada/password', {old: 'nope', password: 'another password'})).status, 403);
  assert.equal((await guest('POST', '/api/people/ada/password', {old: player, password: 'another password'})).status, 403);
  assert.equal((await guest('POST', '/api/people/ada/password', {old: 'my own password', password: 'another password'})).status, 200);
  assert.equal((await guest('GET', '/api/state')).status, 200); assert.equal((await owner('GET', '/api/people/ada/signin')).body.password, player);
  assert.equal((await client()('POST', '/api/join', {token: link, password: player})).status, 403);
  // Forgotten: the manager cannot see it, only let them choose again through their link.
  assert.equal((await guest('POST', '/api/people/ada/reset', {})).status, 404);
  assert.equal((await owner('POST', '/api/people/ada/reset', {})).status, 200); assert.equal((await guest('GET', '/api/state')).status, 401);
  // Through a new link: whoever holds a link nobody has chosen a password on chooses it, so the old one, wherever it went, opens
  // nothing now, not even to choose one.
  assert.deepEqual((await client()('POST', '/api/join', {token: link})).body, {gone: true}); assert.deepEqual((await client()('POST', '/api/join', {token: link, password: 'the old link holder'})).body, {gone: true});
  const was = link; link = (await owner('GET', '/api/people/ada/signin')).body.link.split('/join/')[1]; assert.notEqual(link, was);
  assert.equal((await guest('POST', '/api/join', {token: link})).body.ask.joined, false);
  assert.equal((await guest('POST', '/api/join', {token: link, password: 'chosen again'})).status, 200);
});
test('avatar sources: a list in order that may be empty, read as one from a hub that kept one, checked, and each manifest read to 4 MB at most', async () => {
  const GALLERY = 'https://aio-avatars.miraclx.workers.dev/packs.json', ONE = 'https://packs.example/one.json', MORE = 'https://more.example/packs.json';
  const stored = () => JSON.parse(query(`SELECT data FROM hubs WHERE code = '${hub.code}'`)[0].results[0].data);
  const put = async change => owner('PUT', '/api/hub', {...(await owner('GET', '/api/state')).body.hub, ...change});
  const listed = async who => (await who('GET', '/api/avatars/sources')).body?.sources;
  const read = (who, address) => who('GET', `/api/avatars?url=${encodeURIComponent(address)}`);
  // A hub that never chose has the default gallery alone: on the manager's page, and for everyone's Picture sheet.
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.avatarSources, [GALLERY]);
  assert.deepEqual(await listed(owner), [GALLERY]); assert.deepEqual(await listed(guest), [GALLERY]);
  assert.equal((await guest('GET', '/api/state')).body.hub.avatarSources, undefined, 'the list is the manager’s to see');
  assert.equal((await stranger('GET', '/api/avatars/sources')).status, 401);
  // The one manifest field kept before the list (avatarPacks) is neither read nor written: the list alone says.
  query(`UPDATE hubs SET data = json_set(json_remove(data, '$.avatarSources'), '$.avatarPacks', '${ONE}') WHERE code = '${hub.code}'`);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.avatarSources, [GALLERY]); assert.equal((await owner('GET', '/api/state')).body.hub.avatarPacks, undefined);
  assert.equal((await put({avatarSources: undefined, avatarPacks: MORE})).status, 200); assert.deepEqual(stored().avatarSources, [GALLERY]);
  // The list as sent, in order, each address once.
  assert.equal((await put({avatarSources: [ONE, GALLERY, ONE]})).status, 200);
  assert.deepEqual(stored().avatarSources, [ONE, GALLERY]);
  assert.equal((await put({avatarSources: [GALLERY, MORE]})).status, 200); assert.deepEqual(await listed(guest), [GALLERY, MORE]);
  // A save of something else leaves it as it is.
  assert.equal((await put({serverName: ''})).status, 200); assert.deepEqual(stored().avatarSources, [GALLERY, MORE]);
  // Empty is a list too: the Picture sheet then has no packs to read.
  assert.equal((await put({avatarSources: []})).status, 200);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.avatarSources, []); assert.deepEqual(await listed(guest), []);
  assert.equal((await guest('GET', '/api/avatars')).status, 404);
  // Refused, and nothing kept: not a list, more than 10, an address that is not public https, an empty one.
  for (const avatarSources of [ONE, Array.from({length: 11}, (_, n) => `https://packs.example/${n}.json`), ['http://packs.example/one.json'], ['https://127.0.0.1/packs.json'], ['https://packs.example:8443/one.json'], ['']]) {
    assert.equal((await put({avatarSources})).status, 400, JSON.stringify(avatarSources).slice(0, 80));
  }
  assert.deepEqual(stored().avatarSources, []);
  // Each source is read through the hub as it came; one that fails says why, and the others still read.
  assert.equal((await put({avatarSources: [ONE, 'https://down.example/packs.json']})).status, 200);
  const one = await read(guest, ONE); assert.equal(one.status, 200); assert.deepEqual(one.body, AVATAR_MANIFESTS['packs.example/one.json']);
  assert.deepEqual((await guest('GET', '/api/avatars')).body, AVATAR_MANIFESTS['packs.example/one.json'], 'a page older than the list gets the first source');
  const down = await read(guest, 'https://down.example/packs.json'); assert.equal(down.status, 502); assert.match(down.body.message, /answered with an error \(500\)/);
  // An address not on the list is read for the manager alone, to check it before it is added.
  assert.equal((await read(guest, MORE)).status, 403);
  assert.deepEqual((await read(owner, MORE)).body, AVATAR_MANIFESTS['more.example/packs.json']);
  assert.equal((await read(owner, 'http://more.example/packs.json')).status, 400);
  // To 4 MB: one exactly that long comes through whole; a byte more is refused, whether it says its length or only runs on.
  const whole = await read(owner, 'https://just.example/packs.json'); assert.equal(whole.status, 200); assert.deepEqual(whole.body, {packs: []});
  for (const address of ['https://big.example/sized.json', 'https://big.example/streamed.json']) {
    const big = await read(owner, address); assert.equal(big.status, 502, address); assert.match(big.body.message, /over 4 MB/, address);
  }
  assert.ok(['packs.example/one.json', 'down.example/packs.json', 'more.example/packs.json', 'just.example/packs.json', 'big.example/sized.json', 'big.example/streamed.json'].every(asked => fake.avatarsAsked.includes(asked)));
  // Back to a hub that never chose, for the tests that follow.
  query(`UPDATE hubs SET data = json_remove(data, '$.avatarSources', '$.avatarPacks') WHERE code = '${hub.code}'`);
  assert.deepEqual(await listed(owner), [GALLERY]);
});
test('the Picture sheet merges its sources in order: a pack seen before is left out, a source that can’t be read is named, the rest still show', {skip: !process.features.typescript}, async () => {
  const {mergePacks, readManifest, unreadLine} = await import('../src/avatars.ts');
  const ONE = 'https://packs.example/one.json', MORE = 'https://www.more.example/packs.json', BROKEN = 'https://broken.example/packs.json';
  const first = readManifest(JSON.stringify(AVATAR_MANIFESTS['packs.example/one.json']), ONE);
  // What can't be used in a manifest is left out: a pack with no https picture, no id or no name, one seen already, a picture without
  // an https address. A picture with no name is named by its id.
  const second = readManifest(JSON.stringify({packs: [...AVATAR_MANIFESTS['more.example/packs.json'].packs, avatarPack('pets', 'Pets twice'),
    {id: 'plain', name: 'Plain', items: [{name: 'Not https', url: 'http://img.example/x.png'}]}, {name: 'No id', items: [{name: 'A', url: 'https://img.example/a.png'}]}, {id: 'no-name', items: []}, 'not a pack', null,
    {id: 'mixed', name: 'Mixed', creditUrl: 'javascript:alert(1)', items: [{id: 'm-1', url: 'https://img.example/m1.png'}, {name: 'Bad', url: 'data:image/png;base64,AAAA'}, 'x']}]}), MORE);
  assert.deepEqual(second.packs.map(pack => pack.id), ['shared', 'pets', 'mixed']);
  assert.deepEqual(second.packs[2].items, [{id: 'm-1', name: 'm-1', url: 'https://img.example/m1.png'}]); assert.equal(second.packs[2].creditUrl, undefined);
  assert.equal(second.name, ''); assert.equal(second.packs[0].from, 'more.example', 'no name of its own: its host');
  // Malformed or the wrong shape is no manifest at all, and is never thrown on.
  for (const body of ['{"packs": [', '', 'null', '[]', '"text"', '{"packs": {}}', '{"name": "No packs"}', '{"packs": [{"id": "x", "name": "X", "items": []}]}', '<html>']) {
    assert.equal(readManifest(body, BROKEN), null, body);
  }
  // In the list's order: the first source's `shared` wins, the one that couldn't be read is named, the others still show.
  const merged = mergePacks([{url: ONE, manifest: first}, {url: BROKEN, manifest: null}, {url: MORE, manifest: second}]);
  assert.deepEqual(merged.packs.map(pack => [pack.id, pack.name, pack.from]), [['faces', 'Faces', 'Sample Faces'], ['shared', 'Shared', 'Sample Faces'], ['pets', 'Pets', 'more.example'], ['mixed', 'Mixed', 'more.example']]);
  assert.deepEqual(merged.failed, ['broken.example']); assert.equal(merged.read, 2);
  assert.equal(unreadLine(merged.failed), 'Couldn’t read the packs from broken.example just now.');
  assert.equal(unreadLine(['a.example', 'b.example', 'c.example']), 'Couldn’t read the packs from a.example, b.example and c.example just now.');
  assert.equal(unreadLine([]), '');
  // Another order, another winner; none read, none shown.
  assert.deepEqual(mergePacks([{url: MORE, manifest: second}, {url: ONE, manifest: first}]).packs.find(pack => pack.id === 'shared').name, 'Shared again');
  assert.deepEqual(mergePacks([{url: BROKEN, manifest: null}]), {packs: [], failed: ['broken.example'], read: 0});
  assert.deepEqual(mergePacks([]), {packs: [], failed: [], read: 0});
});
test('New link: the manager replaces a person’s invite link; the old one opens nothing, the new one does, and their sign-ins stay', async () => {
  assert.equal((await guest('POST', '/api/people/ada/invite', {})).status, 404, 'theirs is the manager’s to replace');
  const was = link; assert.equal((await owner('POST', '/api/people/ada/invite', {})).status, 200);
  link = (await owner('GET', '/api/people/ada/signin')).body.link.split('/join/')[1]; assert.notEqual(link, was); assert.match(link, /^i[\w-]{20,}$/);
  assert.deepEqual((await client()('POST', '/api/join', {token: was})).body, {gone: true}); assert.deepEqual((await client()('POST', '/api/join', {token: was, password: 'chosen again'})).body, {gone: true});
  // She has joined: the new link asks for her password, which is unchanged, and her page stays signed in where it was.
  assert.equal((await guest('GET', '/api/state')).status, 200); assert.equal((await client()('POST', '/api/join', {token: link})).body.ask.joined, true);
  assert.equal((await client()('POST', '/api/join', {token: link, password: 'chosen again'})).status, 200);
  assert.ok(!JSON.stringify((await owner('GET', '/api/state')).body).includes(link), 'the link rides only in sign-in details, one person at a time');
});
test('what only the manager can fix (a debrid key under Hub, Sources, which only they can open) is said to a person as the manager’s to do', async () => {
  const was = sql("SELECT json_extract(data, '$.defaults.debrid') AS debrid FROM hubs")[0].debrid; sql("UPDATE hubs SET data = json_set(data, '$.defaults.debrid', 'Real-Debrid')");
  try {
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'needs-key', message: 'Connect Real-Debrid under Hub, Sources, so there is something to play from.'});
    assert.deepEqual((await guest('POST', '/api/sync', {})).body, {state: 'needs-key', message: 'Nothing can play yet: the manager needs to connect Real-Debrid.'});
  } finally {sql(`UPDATE hubs SET data = json_set(data, '$.defaults.debrid', '${was}')`);}
});
test('the player address refuses strangers', async () => {
  const at = `/h/${hub.code}`;
  assert.equal((await stranger('GET', '/h/zzzzzz/System/Info/Public')).status, 404);
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, {'x-emby-token': 'hubforged'})).status, 401);
  assert.equal((await stranger('POST', `${at}/Sessions/Playing`, {})).status, 401);
  assert.equal((await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada', Pw: 'wrong'})).status, 401);
  // Right password, but nothing behind this person yet: the players have not been brought in step.
  const ready = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player});
  assert.equal(ready.status, 401); assert.match(ready.body.Message, /not ready/);
  assert.deepEqual((await stranger('GET', `${at}/QuickConnect/Enabled`)).body, true);
});
test('a person called Hub does not share a drawer with the hub’s keys', async () => {
  const person = {name: 'Hub', groupId: 'family', rows: null, settings: {}, can: {arrange: true, add: true, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/hub', person)).status, 200); assert.equal((await owner('DELETE', '/api/people/hub')).status, 200);
  assert.equal((await owner('PUT', '/api/services/TorBox', {key: 'tb-secret-key-456'})).status, 200); assert.equal((await owner('DELETE', '/api/people/hub')).status, 200);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.services, ['TorBox']);
});
test('the player address: each person on their own AIOMetadata setup, one kept sign-in there, renewed once when refused, never in a loop', async () => {
  const at = `/h/${hub.code}`, app = (token, device = 'd1') => ({authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`});
  // Bringing the players in step creates the hub's own AIOStreams setup once, with the debrid key, sources and label in it, and a
  // setup on AIOMetadata for the hub's Home and for each person.
  assert.equal((await stranger('POST', '/api/sync', {})).status, 401);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(fake.creates, 1);
  // Made with both people in it: each could sign in through AIOStreams until their own setup was there. The first write is the create itself.
  const created = structuredClone(players());
  assert.deepEqual(created.jellyfin.personas.map(user => [user.id, user.name]), [['ada', 'Ada L'], ['ben', 'Ben']]); assert.ok(created.keptByTheServer === undefined, 'first write is the create itself');
  // Everyone has their own setup's sign-in now, and the AIOStreams one is gone; on the next sync AIOStreams keeps no user at all.
  assert.deepEqual(sql("SELECT owner, kind FROM secrets WHERE kind LIKE 'upstream%' ORDER BY owner"), [{owner: 'ada', kind: 'upstream-aiom'}, {owner: 'ben', kind: 'upstream-aiom'}]);
  assert.deepEqual((await guest('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(fake.creates, 1, 'a second sync must not create a second setup');
  const setup = players();
  assert.deepEqual(setup.jellyfin.personas, []); assert.equal(setup.keptByTheServer, true, 'changed by read, patch, write: fields the hub does not own survive');
  assert.deepEqual(setup.services, [{id: 'torbox', enabled: true, credentials: {apiKey: 'tb-secret-key-456'}}]);
  // AIOStreams only finds streams: no Home is kept there, and nothing of it is shown as rows.
  assert.deepEqual(setup.presets.filter(item => item.enabled).map(item => item.type), ['stremthruStore', 'torrentio', 'comet', 'meteor', 'opensubtitles-v3-plus']);
  assert.equal(setup.presets.find(item => item.type === 'custom'), undefined); assert.deepEqual(setup.catalogModifications, []);
  assert.deepEqual(setup.presets.find(item => item.type === 'opensubtitles-v3-plus').options.language, ['en']);
  // Home rows: the hub made its own AIOMetadata setup with the TMDB key and the plain rows in the saved order.
  const home = hubHome().config; assert.equal(home.apiKeys.tmdb, 'good-tmdb-key'); assert.equal(home.language, 'en-US'); assert.equal(home.search.providers.series, 'tmdb.search'); assert.equal(home.blurThumbs, false); assert.equal(home.hideUnreleasedDigital, true); assert.equal(home.posterRatingProvider, 'custom'); assert.equal(home.customPosterUrlPattern, 'https://btttr.cc/poster/imdb/poster-default/{imdb_id}.jpg');
  // Three setups: the hub's Home, and one each for Ada and Ben, which their apps sign in to. Ada put her rows in her own order
  // earlier, so hers holds them that way; Ben's follows the hub's. Each finds its streams through the hub's one AIOStreams setup,
  // with no list of changes of their own (neither changed a playback setting).
  // Their Top Rated rows are the hub's (worker/everyone.ts), at their own rows address; Popular, off, is not sent.
  const topRated = name => playerOf(name).config.catalogs.filter(row => /^custom\.aiohub_rows\.(movie|series)\.top_rated$/.test(row.id) && row.sourceUrl.includes('/api/rows/')).map(row => row.name);
  assert.equal(fake.homes.size, 3); assert.deepEqual(topRated('Ada L'), ['Top Rated Shows', 'Top Rated Movies']); assert.ok(!playerOf('Ada L').config.catalogs.some(row => /^(tmdb\.top_rated|tmdb\.discover\..*popular)/.test(row.id)));
  assert.deepEqual(topRated('Ben'), ['Top Rated Movies', 'Top Rated Shows']);
  assert.deepEqual(setup.variants, []);
  for (const name of ['Ada L', 'Ben']) assert.deepEqual(await streamedBy(name), [`GET /stremio/cfg-1/${encodeURIComponent('enc+pw/1')}/stream/movie/tt0000001.json`]);
  assert.deepEqual(home.catalogs.map(row => [row.id, row.type, row.name, row.enabled]).slice(0, 2), [['trakt.trending.movies', 'movie', 'Trending Movies', true], ['trakt.trending.shows', 'series', 'Trending Shows', true]]);
  // Popular is off: a TMDB search that is off is not sent at all.
  assert.deepEqual(home.catalogs.filter(row => !row.enabled).map(row => row.name), []); assert.ok(!home.catalogs.some(row => row.name.startsWith('Popular')));
  // The site's row previews are the real contents of each row that is on, and are there for an invited person too.
  const real = (await owner('GET', '/api/previews')).body.rows; assert.deepEqual(real['trending-movies'], ['https://img.example/1.jpg', 'https://img.example/2.jpg']); assert.equal(real['popular-movies'], undefined);
  assert.equal((await stranger('GET', '/api/previews')).status, 401);
  // Playback defaults travel too: best quality was chosen earlier, with the default 25 GB cap and cached-first order.
  assert.deepEqual(setup.excludedResolutions, []); assert.equal(setup.preferredResolutions[0], '2160p'); assert.deepEqual(setup.size.global.movies, [0, 25e9]);
  assert.deepEqual(setup.sortCriteria.global.slice(0, 2).map(item => item.key), ['library', 'cached']); assert.equal(setup.dynamicAddonFetching.enabled, true); assert.equal(setup.jellyfin.segments, true);
  assert.deepEqual(setup.preferredLanguages, ['Original', 'Dual Audio', 'Multi', 'English'], 'Original language (the default): the original first, then two or more, then theirs');
  // The right file first: AIOStreams leaves out a file dated another year (not a film with no year in its name) and an episode
  // file named for another episode. Never title matching that drops doubtful files.
  assert.deepEqual(setup.yearMatching, {enabled: true, tolerance: 1, strict: false, requestTypes: [], addons: []}); assert.equal(setup.tmdbApiKey, 'good-tmdb-key');
  assert.deepEqual(setup.episodeTitleMatching, {enabled: true, similarityThreshold: 0.8, requestTypes: [], addons: []}); assert.equal(setup.titleMatching, undefined);
  // A film not out at home offers nothing: the digital release filter, films only, no notice (learned:D-VR-1).
  assert.deepEqual(setup.digitalReleaseFilter, {enabled: true, tolerance: 0, checkResultAge: false, requestTypes: ['movie'], addons: [], showInfoOnFilter: false});
  assert.equal(fake.refusedYear ?? 0, 0, 'no save was refused for year matching');
  // A setup with no TMDB key (the hub's taken away here, and none left in the setup) is saved with year matching off, never refused.
  const key = sql("SELECT hub, owner, kind, value FROM secrets WHERE kind = 'key:tmdb'")[0]; sql("DELETE FROM secrets WHERE kind = 'key:tmdb'"); delete players().tmdbApiKey;
  const without = (await owner('POST', '/api/sync', {})).body; assert.equal(fake.refusedYear ?? 0, 0, JSON.stringify(without));
  assert.equal(players().yearMatching.enabled, false); assert.equal(players().episodeTitleMatching.enabled, true); assert.equal(players().digitalReleaseFilter.enabled, false);
  sql(`INSERT INTO secrets (hub, owner, kind, value) VALUES ('${key.hub}', '${key.owner}', '${key.kind}', '${key.value}')`); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.equal(players().yearMatching.enabled, true); assert.equal(players().tmdbApiKey, 'good-tmdb-key'); assert.equal(players().digitalReleaseFilter.enabled, true);
  // A rename reaches his own setup by read, patch, write: fields the hub does not own survive, and no sign-in detail leaks into page data.
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  assert.equal((await owner('PUT', '/api/people/ben', {name: 'Benjamin', groupId: ben.groupId, rows: ben.rows, settings: ben.settings, can: ben.can, trakt: false, lists: false, v: ben.v})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  // His login follows his name, and Connect is given the new one (learned:D-PE-18).
  assert.equal(sql("SELECT login FROM people WHERE id = 'ben'")[0].login, 'benjamin'); assert.equal((await owner('GET', '/api/people/ben/signin')).body.username, 'benjamin');
  assert.equal(playerOf('Ben'), undefined); assert.equal(playerOf('Benjamin').config.keptByTheServer, true); assert.equal(fake.homes.size, 3);
  assert.ok(!JSON.stringify((await owner('GET', '/api/state')).body).includes('cfg-1'));
  // Switching a row off reaches AIOMetadata by read, patch, write: the hub's own Home setup, and the setup of whoever follows it.
  const now = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...now, rows: now.rows.map(row => row.id === 'trending-series' ? {...row, on: false, title: 'Hot Shows'} : row)})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  const changed = hubHome().config; assert.equal(changed.keptByTheServer, true);
  // Trending is Trakt's chart: switched off, it leaves the setup.
  assert.ok(!changed.catalogs.some(row => row.id === 'trakt.trending.shows' || row.name === 'Hot Shows'));
  // Ben follows the hub's Home, so the row leaves his setup too; so does Ada's: her Home has changes of its own, but not of that row,
  // which follows the hub's (learned:D-HM-1).
  for (const name of ['Benjamin', 'Ada L']) assert.ok(!playerOf(name).config.catalogs.some(row => /^(trakt\.trending\.shows|custom\.aiohub_rows\.series\.trending)$/.test(row.id)), name);
  // The collection rows need an MDBList key. Without one they stay out; with one they travel as folders over lists, each placed
  // after the plain row above it, to the hub's Home and to each person's own setup.
  assert.deepEqual(changed.collections, []); assert.deepEqual(playerOf('Benjamin').config.collections, []); assert.equal((await owner('GET', '/api/state')).body.hub.mdblist, false);
  assert.equal((await owner('PUT', '/api/keys/mdblist', {key: 'a-wrong-key'})).status, 400);
  // Not checked is not refused: nothing is kept, and it says to try again.
  for (const key of ['busy-mdblist-key', 'down-mdblist-key']) assert.equal((await owner('PUT', '/api/keys/mdblist', {key})).status, 502); assert.equal((await owner('GET', '/api/state')).body.hub.mdblist, false);
  assert.equal((await owner('PUT', '/api/keys/mdblist', {key: 'good-mdblist-key'})).status, 200);
  const keyed = (await owner('GET', '/api/state')).body; assert.equal(keyed.hub.mdblist, true); assert.ok(!JSON.stringify(keyed).includes('good-mdblist-key'));
  // The key is kept with whose it is, and the manager's page says so.
  assert.equal(keyed.hub.mdblistAccount, 'hublists');
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  const listed = hubHome().config; assert.equal(listed.apiKeys.mdblist, 'good-mdblist-key'); assert.equal(listed.apiKeys.tmdb, 'good-tmdb-key');
  assert.deepEqual(listed.collections.map(item => item.title), ['Services', 'Genres', 'Mixed Genre Collections']);
  assert.deepEqual(listed.collections.map(item => item.folders.length), [9, 53, 5]);
  // Films and shows in one folder, taken in turn; a folder with one kind has the one list.
  assert.deepEqual(listed.collections[0].folders.map(item => [item.title, item.sources.map(source => source.type).join(' '), item.mergeMode]), [...['Apple TV', 'Netflix', 'Disney+', 'HBO Max', 'Prime Video', 'Paramount+', 'Crunchyroll', 'K-Drama+'].map(name => [name, 'movie series', 'interleaved']), ['Discovery+', 'series', undefined]]);
  assert.ok(listed.collections.flatMap(item => item.folders.flatMap(folder => folder.sources)).every(source => listed.catalogs.some(item => item.id === source.catalogId && item.type === source.type && item.enabled && !item.showInHome)));
  assert.deepEqual(listed.collections[0].after, {id: 'trakt.trending.movies', type: 'movie'}); // Trending Shows is off above, so not sent assert.deepEqual(listed.collections[2].after, {id: 'tmdb.top_rated', type: 'series'});
  // Its picture from the hub's own address, at twice the site's size (scripts/covers.py).
  const folder = listed.collections[0].folders[0]; assert.equal(folder.title, 'Apple TV'); assert.match(folder.coverImageUrl, /^https?:\/\/[^/]+\/art\/fusion-starter-kit\/apple-tv-2x-[0-9a-f]{8}\.jpg$/);
  assert.equal(listed.catalogs.find(item => item.id === folder.sources[0].catalogId && item.type === folder.sources[0].type).showInHome, false);
  assert.deepEqual(playerOf('Benjamin').config.collections.map(item => item.title), ['Services', 'Genres', 'Mixed Genre Collections']);
  assert.deepEqual(players().catalogModifications, [], 'AIOStreams shows no rows');
  // Folders can be put in another order and renamed; the ones the site does not mention keep their place after.
  const withLists = (await owner('GET', '/api/state')).body.hub, service = withLists.rows.find(row => row.id === 'movies-by-service');
  assert.equal(service.covers.length, 9);
  assert.equal((await owner('PUT', '/api/hub', {...withLists, rows: withLists.rows.map(row => row.id === 'movies-by-service' ? {...row, covers: [{...row.covers[1], title: 'Red N'}, row.covers[0], {...row.covers[3], hidden: true}]} : row.id === 'mixed-genre' ? {...row, on: false} : row)})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  const moved = hubHome().config.collections; assert.deepEqual(moved[0].folders.slice(0, 3).map(item => item.title), ['Red N', 'Apple TV', 'Disney+']); assert.equal(moved.length, 2);
  // One hidden is kept as hidden and is not sent: neither its folder nor the list it opens.
  assert.equal(moved[0].folders.length, 8); assert.ok(!moved[0].folders.some(item => item.title === service.covers[3].title)); assert.deepEqual((await owner('GET', '/api/state')).body.hub.rows.find(row => row.id === 'movies-by-service').covers[2], {...service.covers[3], hidden: true});
  {const was = listed.collections[0].folders.find(item => item.title === service.covers[3].title).sources[0].catalogId, sent = hubHome().config; assert.ok(listed.catalogs.some(item => item.id === was)); assert.ok(!sent.catalogs.some(item => item.id === was), 'its list is not sent');}
  // A pasted MDBList link is looked up with the hub's key and becomes a plain row of its own.
  assert.equal((await owner('POST', '/api/lists', {link: 'https://example.com/nothing'})).status, 400); assert.equal((await owner('POST', '/api/lists', {link: 'https://mdblist.com/lists/someone/not-there'})).status, 404);
  const pick = (await owner('POST', '/api/lists', {link: 'https://mdblist.com/lists/someone/heist-nights'})).body; assert.deepEqual(pick, {id: 'mdblist.4242.movie', title: 'Heist Nights', kind: 'Movies', source: 'MDBList', link: 'https://mdblist.com/lists/someone/heist-nights'});
  const listing = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...listing, rows: [{...pick, origin: 'hub', on: true}, ...listing.rows]})).status, 200); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.deepEqual(hubHome().config.catalogs[0], {id: 'mdblist.4242', type: 'movie', name: 'Heist Nights', source: 'mdblist', sort: 'default', enabled: true, showInHome: true});
  // Taking the key away takes the collection rows out again.
  assert.equal((await owner('DELETE', '/api/keys/mdblist')).status, 200); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.deepEqual(hubHome().config.collections, []); assert.equal(hubHome().config.apiKeys.mdblist, undefined);
  assert.ok(!hubHome().config.catalogs.some(item => item.source === 'mdblist'));
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').ready, true);
  // Her setup refusing the hub's sign-in for her (its app password not the one kept, here): the app is told plainly, with nothing of the
  // server, and the failure is kept for the manager's Needs a look (front.ts, SIGNIN_FAILING); the next good sign-in lets it go.
  {const config = playerOf('Ada L').config, kept = config.jellyfinAppPassword; config.jellyfinAppPassword = 'not-hers';
    const refused = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, app('', 'd0')); config.jellyfinAppPassword = kept;
    assert.deepEqual([refused.status, refused.body.Message], [502, 'Couldn’t sign in just now. Try again in a few minutes.']);
    assert.deepEqual(sql("SELECT person, at = json_extract(items, '$.since') AS one FROM rows_cache WHERE kind = 'signin-failing'"), [{person: 'ada', one: 1}]);}
  // Her login is ada-l, as Connect shows it (learned:D-PE-18): capitals don't matter, and nothing else is forgiven, so her name typed
  // with its space is refused, as is any other near miss.
  const restoreTries = givenBack();
  for (const near of ['Ada L', 'ada l', 'ada_l', 'adal', 'ada--l']) assert.equal((await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: near, Pw: player}, app('', 'd-near'))).status, 401, near);
  restoreTries(); assert.equal((await owner('GET', '/api/people/ada/signin')).body.username, 'ada-l', 'the login Connect shows is the one kept');
  const first = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ADA-L', Pw: player}, {...app(), 'x-test-city': 'Abuja', 'x-test-country': 'NG', 'x-test-net': 'Example Fibre, Inc.'});
  assert.equal(first.status, 200); assert.equal(first.body.User.Name, 'Ada L'); assert.match(first.body.AccessToken, /^hub/); assert.equal(fake.signIns, 1);
  assert.deepEqual(sql("SELECT person FROM rows_cache WHERE kind = 'signin-failing'"), [], 'a good sign-in lets it go');
  // Her own setup's id and token never reach the app, and AIOStreams signed nobody in.
  const hers = [...fake.homes.entries()].find(([, made]) => made === playerOf('Ada L'))[0];
  assert.ok(!JSON.stringify(first.body).includes(hers) && !JSON.stringify(first.body).includes('aiom-token')); assert.equal(fake.upSignIns, 0);
  const second = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: '  ada-l ', Pw: player}, app('', 'd2'));
  assert.equal(second.status, 200); assert.equal(fake.signIns, 1, 'a second app must not sign in to her setup again');
  const me = await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken));
  assert.equal(me.status, 200); assert.equal(me.body.Id, first.body.User.Id); assert.equal(me.body.Via, `${BASE}${at}/thing`);
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').devices.length, 2);
  // The device named below is the first one (d1, the one whose plays follow), known by where it signed in from: the list goes by when
  // each was last seen, to the second, so the two sign-ins above can come in either order.
  const named = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').devices.find(device => device.place === 'Abuja, NG');
  assert.ok(named && named.net === 'Example Fibre, Inc.', 'a device keeps where it signed in from');
  assert.equal((await guest('PUT', `/api/people/ada/devices/${named.id}`, {name: 'Living room'})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').devices.find(device => device.id === named.id).name, 'Living room');
  assert.equal((await owner('PUT', `/api/people/ada/devices/${named.id}`, {name: '  '})).status, 400);
  // Quick Connect: a TV asks for a code, the code is approved on the site, and only then is the TV let in, as that person.
  const tv = {authorization: 'MediaBrowser Client="TV App", Device="Living room", DeviceId="tv-1"'};
  assert.deepEqual((await stranger('GET', `${at}/QuickConnect/Enabled`)).body, true);
  const asked = (await stranger('POST', `${at}/QuickConnect/Initiate`, {}, tv)).body; assert.match(asked.Code, /^\d{6}$/); assert.equal(asked.Authenticated, false);
  assert.equal((await stranger('POST', `${at}/Users/AuthenticateWithQuickConnect`, {Secret: asked.Secret}, tv)).status, 401);
  assert.equal((await owner('POST', '/api/people/ada/quick', {code: '000000'})).status, 404);
  assert.equal((await stranger('POST', '/api/people/ada/quick', {code: asked.Code})).status, 401);
  assert.equal((await guest('POST', '/api/people/ben/quick', {code: asked.Code})).status, 403);
  assert.equal((await guest('POST', '/api/people/ada/quick', {code: asked.Code})).status, 200);
  assert.equal((await stranger('GET', `${at}/QuickConnect/Connect?secret=${asked.Secret}`, undefined, tv)).body.Authenticated, true);
  // Streamyfin sends the secret as {secret}; Jellyfin takes either.
  const onTv = await stranger('POST', `${at}/Users/AuthenticateWithQuickConnect`, {secret: asked.Secret}, tv);
  assert.equal(onTv.status, 200); assert.equal(onTv.body.User.Name, 'Ada L'); assert.equal(fake.signIns, 1);
  assert.equal((await stranger('POST', `${at}/Users/AuthenticateWithQuickConnect`, {Secret: asked.Secret}, tv)).status, 404, 'a code works once');
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, {authorization: `${tv.authorization}, Token="${onTv.body.AccessToken}"`})).status, 200);
  // The link a player app shows for Quick Connect points at Jellyfin's web page: it comes to the site, which asks who the TV is for
  // (TvGate in pages.tsx). The code after the # stays with the browser; the hub's code rides along.
  for (const path of ['/web', '/web/', '/web/index.html']) {const page = await fetch(`${BASE}${at}${path}`, {redirect: 'manual'}); assert.equal(page.status, 302, path); assert.equal(page.headers.get('location'), `${BASE}/?tv=${hub.code}`);}
  // Someone else, signed in or not: the TV becomes whoever's name and password for this site are given. Wrong ones, a name nobody
  // here has, or someone who has not joined yet, say so; a code no TV shows says that; nothing else is let in.
  const other = (await stranger('POST', `${at}/QuickConnect/Initiate`, {}, tv)).body, someone = client();
  assert.equal((await someone('POST', '/api/quick', {hub: hub.code, code: other.Code, name: 'Ada L', password: 'not hers'})).status, 403);
  assert.equal((await someone('POST', '/api/quick', {hub: hub.code, code: other.Code, name: 'Nobody', password: 'chosen again'})).status, 403);
  assert.equal((await someone('POST', '/api/quick', {hub: hub.code, code: other.Code, name: 'Ben', password: 'chosen again'})).status, 403);
  assert.equal((await someone('POST', '/api/quick', {hub: hub.code, code: other.Code, name: '', password: 'chosen again'})).status, 400);
  assert.equal((await someone('POST', '/api/quick', {hub: 'nohub', code: other.Code, name: 'Ada L', password: 'chosen again'})).status, 404);
  assert.deepEqual(await someone('POST', '/api/quick', {hub: hub.code, code: '000000', name: 'ada l', password: 'chosen again'}), {status: 404, body: {message: 'No device is showing that code right now. Check the code, or start again on the device.'}});
  assert.equal((await stranger('GET', `${at}/QuickConnect/Connect?secret=${other.Secret}`, undefined, tv)).body.Authenticated, false);
  assert.deepEqual(await someone('POST', '/api/quick', {hub: hub.code, code: other.Code, name: 'ada l', password: 'chosen again'}), {status: 200, body: {name: 'Ada L'}});
  assert.equal((await stranger('GET', `${at}/QuickConnect/Connect?secret=${other.Secret}`, undefined, tv)).body.Authenticated, true);
  assert.equal((await someone('GET', '/api/state')).status, 401, 'no session is made');
  assert.equal((await stranger('POST', '/api/quick', {hub: hub.code, code: other.Code, name: 'Ada L', password: 'chosen again'}, {origin: 'https://elsewhere.example'})).status, 403);
  // What the app reports while playing shows up under Activity: for the manager, and for the person themselves, never for someone else.
  // Each report also notes roughly where the device was (made-up places here, from test headers): the latest one is kept.
  // (Its first ten minutes play over ten minutes, reports dated back: a sitting with under two minutes played is left out once over.)
  const say = (path, body, city = 'Ibadan', ago = 0) => stranger('POST', `${at}${path}`, body, {...app(first.body.AccessToken), 'x-test-city': city, 'x-test-country': 'NG', 'x-test-net': 'Example Fibre, Inc.', 'x-test-ago': String(ago)});
  await say('/Sessions/Playing', {ItemId: 'ep-7', PositionTicks: 0}, 'Ibadan', 700); await say('/Sessions/Playing/Progress', {ItemId: 'ep-7', PositionTicks: 600 * 1e7}, 'Ibadan', 100);
  // A pause is noted as it happens, with since when; a player left paused still counts as there (`updated`) as it keeps reporting.
  await say('/Sessions/Playing/Progress', {ItemId: 'ep-7', PositionTicks: 700 * 1e7, IsPaused: true});
  let held; for (let i = 0; i < 20 && !(held = (await owner('GET', '/api/activity')).body.sittings[0])?.paused; i++) await new Promise(done => setTimeout(done, 150));
  assert.deepEqual([held.position, held.playing, held.paused, held.since > 0], [700, 1, 1, true]);
  await say('/Sessions/Playing/Stopped', {ItemId: 'ep-7', PositionTicks: 1500 * 1e7}, 'Lagos');
  let seen; for (let i = 0; i < 20 && (seen = (await owner('GET', '/api/activity')).body.sittings[0])?.position !== 1500; i++) await new Promise(done => setTimeout(done, 150));
  assert.ok(seen.since >= held.since, 'stopped at, from the stop');
  assert.ok(seen.started > 0 && seen.started <= held.since); assert.ok(seen.played > 0 && seen.played <= held.since, 'last played when it was paused, not at the stop (learned:D-ON-1)'); assert.deepEqual({...seen, started: 0, updated: 0, since: 0, idle: 0, played: 0}, {person: 'ada', item: 'ep-7', started: 0, played: 0, moved: 0, title: 'Harbor Lights', detail: 'Season 2 · Episode 4', position: 1500, duration: 3000, device: 'Test · Living room', playing: 0, paused: 0, since: 0, updated: 0, art: 'show-3', place: 'Lagos, NG', net: 'Example Fibre, Inc.', parts: '0-700', pauses: 0, idle: 0}, 'an episode is pictured by its show, and kept where it was last reported from');
  assert.equal((await guest('GET', '/api/activity')).body.sittings.length, 1); assert.equal((await stranger('GET', '/api/activity')).status, 401);
  // A report that names its title as `itemId`, as AIOMetadata takes it too, is noted; one whose title the person's server will not
  // name then is noted all the same, with no name until a later report's look-up gives one; neither is ever lost (learned:L-RP-05:
  // Strand's play reached the person's server while the hub noted nothing).
  {const play = item => sql(`SELECT title, detail, position FROM plays WHERE item = '${item}'`)[0];
    const until = async check => {for (let i = 0; i < 40; i++) {const got = await check(); if (got) return got; await new Promise(done => setTimeout(done, 100));} return null;};
    await say('/Sessions/Playing', {itemId: 'film-lc', PositionTicks: 0}, 'Ibadan', 900); await say('/Sessions/Playing/Progress', {itemId: 'film-lc', PositionTicks: 600 * 1e7}, 'Ibadan', 300);
    assert.deepEqual(await until(async () => play('film-lc')?.position === 600 && play('film-lc')), {title: 'Quiet Harbour', detail: 'Movie', position: 600});
    fake.unnamed = new Set(['film-late']); await say('/Sessions/Playing', {ItemId: 'film-late', PositionTicks: 0}, 'Ibadan', 900); await say('/Sessions/Playing/Progress', {ItemId: 'film-late', PositionTicks: 300 * 1e7}, 'Ibadan', 600);
    assert.deepEqual(await until(async () => play('film-late')?.position === 300 && play('film-late')), {title: '', detail: '', position: 300}, 'noted with no name');
    fake.unnamed = null;
    try {await say('/Sessions/Playing/Progress', {ItemId: 'film-late', PositionTicks: 600 * 1e7}, 'Ibadan', 300);
      assert.deepEqual(await until(async () => play('film-late')?.title && play('film-late')), {title: 'Late Light', detail: 'Movie', position: 600}, 'named by the next look-up');}
    finally {fake.unnamed = null; sql("DELETE FROM sittings WHERE item IN ('film-lc', 'film-late'); DELETE FROM plays WHERE item IN ('film-lc', 'film-late')");}}
  // Which parts were played. Each report says how long ago it was made (a test header), so an evening plays through in seconds,
  // from almost four hours ago up to now. The film is 50 minutes long. Each sitting has its own parts; the latest one heard is
  // the first in the list.
  const ago = (path, body, seconds) => stranger('POST', `${at}${path}`, body, {...app(first.body.AccessToken), 'x-test-ago': String(seconds)});
  // Read from the database: Activity leaves out a sitting with under two minutes played once it is quiet, as the first is for a while.
  // (Each read takes a moment of real time, so lengths of pauses below are to within half a minute.)
  const sittings = async () => sql("SELECT * FROM sittings WHERE item = 'film-9' ORDER BY updated DESC"), film = async () => (await sittings())[0];
  // A report that is noted: wait until the row says it was heard then. One that is not noted only goes by.
  const noted = async (path, body, seconds) => {
    const sent = Math.floor(Date.now() / 1000); await ago(path, {ItemId: 'film-9', ...body}, seconds);
    for (let i = 0; i < 30; i++) {const row = await film(); if (row && row.updated >= sent - seconds - 1) return row; await new Promise(done => setTimeout(done, 100));}
    assert.fail(`a report from ${seconds} s ago was not noted`);
  };
  const ignored = async (path, body, seconds) => {const before = await film(); await ago(path, {ItemId: 'film-9', ...body}, seconds); await new Promise(done => setTimeout(done, 300)); assert.equal((await film()).updated, before.updated, `a report from ${seconds} s ago is not noted`);};
  await noted('/Sessions/Playing', {PositionTicks: 0}, 13200);
  await noted('/Sessions/Playing', {PositionTicks: 0}, 13190); // sent twice, as some apps do
  // Steady progress makes one part.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 600e7}, 12600);
  assert.equal((await noted('/Sessions/Playing/Progress', {PositionTicks: 1200e7}, 12000)).parts, '0-1200');
  // A jump forward a few seconds later leaves a gap; what follows it is a part of its own. The field names of what the app sends
  // are kept for a while (below), never their values.
  await ignored('/Sessions/Playing/Progress', {PositionTicks: 2000e7, EventName: 'TimeUpdate', PlayMethod: 'DirectPlay', MediaSourceId: 'source-value-77'}, 11990);
  assert.equal((await noted('/Sessions/Playing/Progress', {PositionTicks: 2060e7}, 11940)).parts, '0-1200 2000-2060');
  // A pause is noted at once, and counted once it has lasted a minute (so not the one above); a player that sits paused and
  // keeps saying so is noted once in ten minutes.
  const resting = await noted('/Sessions/Playing/Progress', {PositionTicks: 2060e7, IsPaused: true}, 11930);
  assert.deepEqual([resting.paused, resting.pauses, resting.parts], [1, 0, '0-1200 2000-2060']);
  await ignored('/Sessions/Playing/Progress', {PositionTicks: 2060e7, IsPaused: true}, 11870);
  await ignored('/Sessions/Playing/Progress', {PositionTicks: 2060e7, IsPaused: true}, 11400);
  assert.equal((await noted('/Sessions/Playing/Progress', {PositionTicks: 2060e7, IsPaused: true}, 11320)).since, resting.since, 'still paused since then');
  // Carrying on ends the pause (ten and a half minutes in all); it plays on and stops.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 2060e7}, 11300);
  await noted('/Sessions/Playing/Progress', {PositionTicks: 2660e7}, 10700);
  const ended = await noted('/Sessions/Playing/Stopped', {PositionTicks: 2700e7}, 10680);
  assert.deepEqual([ended.playing, ended.parts, ended.pauses, ended.started], [0, '0-1200 2000-2700', 1, resting.started]); assert.ok(Math.abs(ended.idle - 630) <= 30, `paused for ${ended.idle} s`);
  // Watched again over half an hour later: a sitting of its own, with its own parts. The first keeps what it had.
  const again = await noted('/Sessions/Playing', {PositionTicks: 0}, 8800);
  assert.deepEqual([again.parts, again.pauses, again.idle], ['0-0', 0, 0]); assert.notEqual(again.started, ended.started);
  // A start sent again mid-play, jumps, and stopping then starting again two minutes later somewhere else all stay that sitting.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 240e7}, 8560);
  assert.equal((await noted('/Sessions/Playing', {PositionTicks: 240e7}, 8550)).parts, '0-240');
  await noted('/Sessions/Playing/Stopped', {PositionTicks: 300e7}, 8500);
  await noted('/Sessions/Playing', {PositionTicks: 1500e7}, 8380);
  const back = await noted('/Sessions/Playing/Progress', {PositionTicks: 1560e7}, 8320);
  assert.deepEqual([back.started, back.parts, back.playing], [again.started, '0-300 1500-1560', 1]);
  // A player left paused that keeps saying so (as Strand does) stays one sitting, however long: it is heard every ten minutes.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 1560e7, IsPaused: true}, 8310);
  for (const seconds of [7700, 7090, 6480, 5870]) assert.equal((await noted('/Sessions/Playing/Progress', {PositionTicks: 1560e7, IsPaused: true}, seconds)).started, again.started);
  const woke = await noted('/Sessions/Playing/Progress', {PositionTicks: 1560e7}, 5860);
  assert.deepEqual([woke.started, woke.pauses], [again.started, 1]); assert.ok(Math.abs(woke.idle - 2450) <= 30, `paused for ${woke.idle} s`);
  await noted('/Sessions/Playing/Progress', {PositionTicks: 1620e7}, 5800);
  // One that goes quiet while paused (as Streamyfin does) and carries on over half an hour later starts another sitting, where it was.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 1620e7, IsPaused: true}, 5790);
  const later = await noted('/Sessions/Playing/Progress', {PositionTicks: 1620e7}, 3000);
  assert.deepEqual([later.parts, later.pauses, later.playing], ['1620-1620', 0, 1]); assert.ok(later.started > again.started);
  assert.equal((await noted('/Sessions/Playing/Progress', {PositionTicks: 1680e7}, 2940)).parts, '1620-1680');
  await noted('/Sessions/Playing/Progress', {PositionTicks: 1800e7}, 2820);
  // Three sittings, newest first, each with its own parts; the one left paused still says so.
  const all = await sittings();
  assert.deepEqual(all.map(play => [play.parts, play.paused]), [['1620-1800', 0], ['0-300 1500-1620', 1], ['0-1200 2000-2700', 0]]);
  // A stop long after anything was heard opens no sitting.
  await ago('/Sessions/Playing/Stopped', {ItemId: 'film-9', PositionTicks: 100e7}, 0);
  for (let i = 0; i < 30 && sql("SELECT position FROM plays WHERE item = 'film-9'")[0].position !== 100; i++) await new Promise(done => setTimeout(done, 100));
  assert.equal(sql("SELECT position FROM plays WHERE item = 'film-9'")[0].position, 100, 'the title itself took the stop');
  assert.deepEqual([(await sittings()).length, (await film()).position], [3, 1800]);
  // A player left paused that reports every two seconds, from a little after now (a test header may say a report is still to come):
  // noted once in ten minutes, with every report counted. From a thousand, and while it still reports often, the manager's Activity
  // says how many this pause has used (Needs a look says it); a person's own never does.
  const tick = async (paused, seconds) => {const sent = await ago('/Sessions/Playing/Progress', {ItemId: 'film-9', PositionTicks: 1900e7, IsPaused: paused}, seconds); assert.equal(sent.status, 204);};
  const used = async who => (await who('GET', '/api/activity')).body.sittings.find(row => row.item === 'film-9' && row.paused)?.used;
  await tick(false, -100); await noted('/Sessions/Playing/Progress', {PositionTicks: 1900e7, IsPaused: true}, -102);
  for (let n = 1; n <= 1004; n++) await tick(true, -102 - 2 * n);
  await idle(); const left = await film(); assert.equal(left.paused, 1); assert.ok(left.reports > 1 && left.reports < 1006, `${left.reports} counted`);
  // The rest come with the next note: all of them, whichever copy of the Worker took them.
  await noted('/Sessions/Playing/Progress', {PositionTicks: 1900e7, IsPaused: true}, -2720); assert.equal((await film()).reports, 1006); assert.ok((await film()).pace > 100);
  assert.equal(await used(owner), 1006); assert.equal(await used(guest), undefined, 'the manager’s alone');
  // Asleep, as a Mac is, it wakes to report every 17 minutes: no longer using requests, so not said, and the same pause all the
  // while, missed wakes too (33 minutes), with its count.
  const asleep = await noted('/Sessions/Playing/Progress', {PositionTicks: 1900e7, IsPaused: true}, -3740); assert.equal(await used(owner), undefined);
  const missed = await noted('/Sessions/Playing/Progress', {PositionTicks: 1900e7, IsPaused: true}, -5760);
  assert.deepEqual([asleep.started, missed.started, missed.since, missed.reports], [left.started, left.started, left.since, 1008]); assert.ok(missed.pace < 2);
  // Carrying on, the count goes; a stop, and the sitting is over.
  assert.deepEqual([(await noted('/Sessions/Playing/Progress', {PositionTicks: 1900e7}, -5770)).reports, (await film()).pace], [0, 0]);
  sql(`DELETE FROM sittings WHERE item = 'film-9' AND started = ${left.started}`);
  // Another device has a sitting of its own, even while this one is under way.
  await stranger('POST', `${at}/Sessions/Playing`, {ItemId: 'film-9', PositionTicks: 0}, {authorization: `${tv.authorization}, Token="${onTv.body.AccessToken}"`});
  let elsewhere; for (let i = 0; i < 30 && (elsewhere = await sittings()).length < 4; i++) await new Promise(done => setTimeout(done, 100));
  assert.deepEqual([elsewhere.length, elsewhere[0].device, elsewhere[0].parts], [4, 'TV App · Living room', '0-0']);
  // A file that runs longer than its listing: an episode listed at 660 seconds. A report past the listed length by more than the
  // margin (30 seconds, or 5% of it if that is more: 33 here) says so. From then on the furthest second any report reached is
  // kept with the title (`over`), Activity no longer cuts its parts off at the listed length, and each new sitting keeps how far the title
  // had been reached before it began (`reached`). The listed length stays as it was.
  const short = () => sql("SELECT * FROM sittings WHERE item = 'ep-short' ORDER BY updated DESC"), title = () => sql("SELECT position, duration, parts, over FROM plays WHERE item = 'ep-short'")[0];
  const longOnes = async () => (await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === 'ep-short');
  const runs = async (path, body, seconds) => {
    const sent = Math.floor(Date.now() / 1000); await ago(path, {ItemId: 'ep-short', ...body}, seconds);
    for (let i = 0; i < 30; i++) {const row = short()[0]; if (row && row.updated >= sent - seconds - 1) return row; await new Promise(done => setTimeout(done, 100));}
    assert.fail(`a report from ${seconds} s ago was not noted`);
  };
  // What the page goes by for such a title (src/activity.tsx): finished only from 95% of where earlier sittings got to.
  const finished = row => row.reached > 0 && row.position >= row.reached * 0.95;
  await runs('/Sessions/Playing', {PositionTicks: 0}, 9000); await runs('/Sessions/Playing/Progress', {PositionTicks: 600e7}, 8400);
  // Half a minute past the listed end is within the margin: the listing still stands. What was played is kept as the reports
  // went, and Activity is given it up to the listed end and no further.
  assert.equal((await runs('/Sessions/Playing/Progress', {PositionTicks: 690e7}, 8310)).parts, '0-690'); assert.deepEqual(title(), {position: 690, duration: 660, parts: '0-690', over: 0});
  assert.ok((await longOnes()).every(row => !('over' in row) && !('reached' in row)), 'nothing more is sent for it until then'); assert.deepEqual((await longOnes()).map(row => row.parts), ['0-660'], 'shown up to the listed end');
  // Past the margin: flagged, and this very sitting is now given whole, by the real length: one part with no hole in it, so
  // Activity has nothing to call skipped (it used to lose 660 to 690, played before the hub knew the file was longer).
  assert.equal((await runs('/Sessions/Playing/Progress', {PositionTicks: 755e7}, 8245)).parts, '0-755'); assert.deepEqual(title(), {position: 755, duration: 660, parts: '0-755', over: 755});
  assert.deepEqual((await longOnes()).map(row => row.parts), ['0-755'], 'the first sitting past the listed length has no gap');
  // (A jump is still a jump: nothing is made up. Told below, where a later sitting starts from 400.)
  // Paused there. Activity gets what it needs to draw it against the furthest point reached and say where it is as a time; the
  // first sitting to pass the listed length cannot know where the end is, so it never reads as finished, paused or stopped.
  await runs('/Sessions/Playing/Progress', {PositionTicks: 755e7, IsPaused: true}, 8240);
  const [paused] = await longOnes();
  assert.deepEqual({...paused, started: 0, updated: 0, since: 0, played: 0, moved: 0}, {person: 'ada', item: 'ep-short', started: 0, played: 0, moved: 0, title: 'Tiny Tales', detail: 'Season 1 · Episode 2', position: 755, duration: 660, device: 'Test · Living room', playing: 1, paused: 1, since: 0, updated: 0, art: 'show-4', place: '', net: '', parts: '0-755', pauses: 0, idle: 0, over: 755, reached: 0});
  const opened = await runs('/Sessions/Playing/Stopped', {PositionTicks: 755e7}, 8200);
  assert.deepEqual([opened.position, opened.reached, finished(opened)], [755, 0, false]);
  // Watched again later and left halfway: not finished (against the listed length, 400 of 660 was not either; 600 would have been).
  // The title's own parts start over, as for any rewatch of something left at its end.
  await runs('/Sessions/Playing', {PositionTicks: 0}, 6000); await runs('/Sessions/Playing/Progress', {PositionTicks: 400e7}, 5600);
  const half = await runs('/Sessions/Playing/Stopped', {PositionTicks: 400e7}, 5590);
  assert.deepEqual([half.parts, half.reached, finished(half)], ['0-400', 755, false]); assert.notEqual(half.started, opened.started); assert.deepEqual(title(), {position: 400, duration: 660, parts: '0-400', over: 755});
  // Carried on another time and stopped near the furthest point an earlier sitting reached: finished. Past the listed end, whole.
  await runs('/Sessions/Playing', {PositionTicks: 400e7}, 3000); await runs('/Sessions/Playing/Progress', {PositionTicks: 740e7}, 2660);
  const whole = await runs('/Sessions/Playing/Stopped', {PositionTicks: 745e7}, 2650);
  assert.deepEqual([whole.parts, whole.reached, finished(whole), title().over], ['400-745', 755, true, 755]);
  // A later sitting goes further still (the second segment): the furthest point moves on with it, and the sittings before keep
  // what was known when they began. It got past where earlier ones had, so it reads as finished.
  await runs('/Sessions/Playing', {PositionTicks: 700e7}, 600); await runs('/Sessions/Playing/Progress', {PositionTicks: 1041e7}, 200);
  const further = await runs('/Sessions/Playing/Stopped', {PositionTicks: 1041e7}, 190);
  assert.deepEqual([further.parts, further.reached, finished(further)], ['700-1041', 755, true]); assert.deepEqual(title(), {position: 1041, duration: 660, parts: '0-1041', over: 1041});
  assert.deepEqual((await longOnes()).map(row => [row.position, row.over, row.reached, row.duration]), [[1041, 1041, 755, 660], [745, 1041, 755, 660], [400, 1041, 755, 660], [755, 1041, 0, 660]]);
  // Only for the person who played it, and nothing changes for a title that never passed its listed length.
  assert.deepEqual(sql('SELECT item, over FROM plays WHERE over > 0'), [{item: 'ep-short', over: 1041}]); assert.equal(sql("SELECT count(*) AS n FROM sittings WHERE item != 'ep-short' AND reached != 0")[0].n, 0);
  assert.ok((await owner('GET', '/api/activity')).body.sittings.filter(row => row.item !== 'ep-short').every(row => !('over' in row) && !('reached' in row)));
  // A title with no listed length yet (learned:L-MK-02): a new show's later episode, played whole. With none, Activity has no bar and
  // says where it stopped as a time, and it is never finished. Its listing is read once more by the report that opens each sitting,
  // not by the ones that carry it on: a runtime listed partway through a sitting is taken by the next one, and kept from then on,
  // even should the listing say otherwise later.
  const {linesOf} = await bundled("export {linesOf} from './src/activity';"), {FINISHED} = await bundled("export {FINISHED} from './worker/finished';");
  const unlisted = () => sql("SELECT position, duration, parts, over FROM plays WHERE item = 'ep-unlisted'")[0], isDone = () => sql(`SELECT count(*) AS n FROM plays WHERE item = 'ep-unlisted' AND ${FINISHED}`)[0].n === 1;
  const lineOf = async () => {const got = (await owner('GET', '/api/activity')).body; return linesOf({...got, sittings: got.sittings.filter(row => row.item === 'ep-unlisted')}, hub.code).filter(line => line.title === 'Open Front').map(line => line.detail);};
  const late = async (path, body, seconds) => {
    const sent = Math.floor(Date.now() / 1000); await ago(path, {ItemId: 'ep-unlisted', ...body}, seconds);
    for (let i = 0; i < 30; i++) {const row = sql("SELECT * FROM sittings WHERE item = 'ep-unlisted' ORDER BY updated DESC")[0]; if (row && row.updated >= sent - seconds - 1) return row; await new Promise(done => setTimeout(done, 100));}
    assert.fail(`a report from ${seconds} s ago was not noted`);
  };
  try {
    // (Ten minutes between reports: further apart, the time between is not taken as played.)
    const plays = async (from, to, end) => {for (let at = from; at <= to; at += 600) await late('/Sessions/Playing/Progress', {PositionTicks: at * 1e7}, end + to - at);};
    await late('/Sessions/Playing', {PositionTicks: 0}, 20000); await plays(600, 1200, 18800);
    TITLES['ep-unlisted'].RunTimeTicks = 2950 * 1e7;
    await plays(1800, 2400, 17600); await late('/Sessions/Playing/Progress', {PositionTicks: 2920e7}, 17080); await late('/Sessions/Playing/Stopped', {PositionTicks: 2920e7}, 17070);
    assert.deepEqual([unlisted(), isDone()], [{position: 2920, duration: 0, parts: '0-2920', over: 0}, false], 'read once, at the sitting\'s first report');
    assert.deepEqual(await lineOf(), ['Season 1 · Episode 4 · stopped at 48:40'], 'no bar: where it stopped, as a time; never finished');
    // The next sitting reads it and keeps it: drawn and finished by it, and started over, as a rewatch of one left at its end is.
    await late('/Sessions/Playing', {PositionTicks: 0}, 10000);
    assert.deepEqual(unlisted(), {position: 0, duration: 2950, parts: '0-0', over: 0});
    await plays(600, 2400, 7600); await late('/Sessions/Playing/Stopped', {PositionTicks: 2400e7}, 7590);
    assert.deepEqual([unlisted(), isDone()], [{position: 2400, duration: 2950, parts: '0-2400', over: 0}, true]);
    // Activity draws every sitting of it by the title's length, so the first, at 99% of it, now reads as finished too.
    assert.deepEqual(await lineOf(), ['Season 1 · Episode 4 · finished', 'Season 1 · Episode 4 · finished']);
    // Known now: never read again, nor replaced.
    TITLES['ep-unlisted'].RunTimeTicks = 1000 * 1e7;
    await late('/Sessions/Playing', {PositionTicks: 0}, 3000); await late('/Sessions/Playing/Stopped', {PositionTicks: 300e7}, 2700);
    assert.equal(unlisted().duration, 2950);
    // A row noted with no length from before pictures were kept is looked up on its next start, as it always was: that fills in a missing
    // length too (the insert's ON CONFLICT), and keeps one it had.
    const stamp = Math.floor(Date.now() / 1000) - 50000;
    sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, updated, art) VALUES ('${sql('SELECT id FROM hubs')[0].id}', 'ada', 'ep-noart-0', 'Open Front', 'Season 1 · Episode 5', 100, 0, ${stamp}, ''), ('${sql('SELECT id FROM hubs')[0].id}', 'ada', 'ep-noart-k', 'Open Front', 'Season 1 · Episode 6', 100, 1200, ${stamp}, '')`);
    for (const id of ['ep-noart-0', 'ep-noart-k']) await ago('/Sessions/Playing', {ItemId: id, PositionTicks: 0}, 1000);
    let old; for (let i = 0; i < 30 && (old = sql("SELECT item, duration, art FROM plays WHERE item LIKE 'ep-noart-%' ORDER BY item")).some(row => !row.art); i++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(old, [{item: 'ep-noart-0', duration: 1800, art: 'show-lr'}, {item: 'ep-noart-k', duration: 1200, art: 'show-lr'}]);
    // None listed, but the versions the app was given say theirs: the one it plays gives the length (AIOMetadata judges a watch by it
    // too), kept from then on as a listed one is.
    await ago('/Items/ep-filed/PlaybackInfo', {}, 2000);
    for (let i = 0; i < 50 && !sql("SELECT 1 FROM versions WHERE item = 'epfiled'").length; i++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(Object.fromEntries(Object.entries(JSON.parse(sql("SELECT items FROM versions WHERE item = 'epfiled'")[0].items).v).map(([id, known]) => [id, known.r])), {fla: 2677, flb: 2744});
    const filed = () => sql("SELECT position, duration, over FROM plays WHERE item = 'ep-filed'")[0];
    await ago('/Sessions/Playing', {ItemId: 'ep-filed', MediaSourceId: 'fl-b', PositionTicks: 0}, 1900);
    for (let i = 0; i < 30 && !filed(); i++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(filed(), {position: 0, duration: 2744, over: 0});
  } finally {TITLES['ep-unlisted'].RunTimeTicks = undefined; sql("DELETE FROM sittings WHERE item = 'ep-unlisted' OR item LIKE 'ep-noart-%' OR item = 'ep-filed'; DELETE FROM plays WHERE item = 'ep-unlisted' OR item LIKE 'ep-noart-%' OR item = 'ep-filed'; DELETE FROM versions WHERE item = 'epfiled'");}
  // A title's file fetched with no play to go with it shows on Activity as a download; one that goes with a sitting, however short, does not.
  const pull = (path, ago = 0) => stranger('GET', `${at}${path}`, undefined, {...app(first.body.AccessToken), 'x-test-ago': String(ago)});
  const downs = async () => (await owner('GET', '/api/activity')).body.downloads, rows = n => {for (let i = 0; i < 30 && sql('SELECT count(*) AS n FROM fetches WHERE title IS NOT NULL')[0].n < n; i++) execFileSync('sleep', ['0.1']);};
  assert.equal((await pull('/Videos/saved-1/stream.mkv?static=true&mediaSourceId=x', 8000)).status, 200);
  await pull('/Videos/saved-1/stream.mkv?static=true', 3000); await pull('/Videos/SAVED-1/stream.mkv?Static=True', 2990); // asked again later, and once more: still one
  await pull('/Videos/saved-2/stream.mkv?static=true', 0); // just now: not said yet
  await pull('/Videos/saved-3/stream.mkv?static=true', 900); await say('/Sessions/Playing', {ItemId: 'saved-3', PositionTicks: 0}, 'Ibadan', 895); await say('/Sessions/Playing/Stopped', {ItemId: 'saved-3', PositionTicks: 10e7}, 'Ibadan', 880); // opened and closed
  await pull('/Videos/saved-4/master.m3u8?static=true', 900); await pull('/Videos/saved-4/stream.mkv', 900); // not a file handed over whole
  await pull('/Videos/ep-7/stream.mkv?static=true', 700); // played
  // The Peaky Blinders case: the player asked for the title's intro times and its file, and was closed before it said it played.
  await pull('/Videos/saved-5/stream.mkv?static=true', 950); await pull('/MediaSegments/saved-5', 950);
  rows(5);
  for (let i = 0; i < 30 && !sql("SELECT count(*) AS n FROM sittings WHERE item = 'saved-3'")[0].n; i++) await new Promise(done => setTimeout(done, 100));
  assert.deepEqual((await downs()).map(row => [row.item, row.title, row.detail, row.device, row.person]), [['saved1', 'x', 'Movie', 'Test · Living room', 'ada']]);
  assert.equal(sql("SELECT last - at AS gap FROM fetches WHERE item = 'saved1'")[0].gap, 0, 'a later fetch is a new one'); assert.equal(sql('SELECT count(*) AS n FROM fetches')[0].n, 5);
  assert.ok(sql("SELECT opened FROM fetches WHERE item = 'saved5'")[0].opened > 0, 'its player opening is noted');
  // A download keeps where it was fetched from, as a play does, and Activity says it.
  await stranger('GET', `${at}/Videos/saved-6/stream.mkv?static=true`, undefined, {...app(first.body.AccessToken), 'x-test-ago': '2000', 'x-test-city': 'Lagos', 'x-test-country': 'NG', 'x-test-net': 'Spectranet'});
  for (let i = 0; i < 30 && !(await downs()).some(row => row.item === 'saved6'); i++) await new Promise(done => setTimeout(done, 100));
  assert.deepEqual((await downs()).filter(row => row.item === 'saved6').map(row => [row.place, row.net]), [['Lagos, NG', 'Spectranet']]);
  sql("DELETE FROM fetches WHERE item = 'saved6'");
  // The download address itself always counts, played or not.
  await pull('/Items/ep-7/Download', 690);
  for (let i = 0; i < 30 && (await downs()).length < 2; i++) await new Promise(done => setTimeout(done, 100));
  assert.deepEqual((await downs()).map(row => [row.item, row.title, row.detail]), [['ep7', 'Harbor Lights', 'Season 2 · Episode 4'], ['saved1', 'x', 'Movie']]);
  assert.equal((await guest('GET', '/api/activity')).body.downloads.length, 2, 'their own');
  // How the file was read decides it too (rows.ts, interestRule): a player getting a title ready, or carrying on from the middle,
  // reads a little and is no download, so it is not listed at all. Which version was asked for decides nothing.
  const read = (path, range, ago, agent) => stranger('GET', `${at}${path}`, undefined, {...app(first.body.AccessToken), 'x-test-ago': String(ago), ...(range ? {range} : {}), ...(agent ? {'user-agent': agent} : {})});
  const settled = async n => {for (let i = 0; i < 50 && sql("SELECT count(*) AS n FROM fetches WHERE item LIKE 'r%' AND title IS NOT NULL")[0].n < n; i++) await new Promise(done => setTimeout(done, 100)); await new Promise(done => setTimeout(done, 300));};
  // Strand getting the next episode ready, twice two minutes apart: its version, 64 KB from the start, once more near the end.
  for (const ago of [1600, 1480]) {
    await stranger('POST', `${at}/Items/r-peek/PlaybackInfo`, {}, {...app(first.body.AccessToken), 'x-test-ago': String(ago)});
    await read('/Videos/r-peek/stream.mkv?static=true', 'bytes=0-65535', ago); await read('/Videos/r-peek/stream.mkv?static=true', 'bytes=599018432-', ago - 60);
  }
  await read('/Videos/r-odin/stream?static=true', 'bytes=0-1023', 1600, 'OdinApp/1.0'); // Odin starting a play, never got to report it
  await read('/Videos/r-resume/stream.mkv?static=true', 'bytes=876574791-', 1600); // Nuvio Web carrying on from the middle
  // A download: one read of the whole file, or the download address (learned:D-DL-1). Many bounded reads, each under 8 MB and
  // none of the whole start, are not, however many (they were, learned:L-DL-00); nor, within five minutes, a play either.
  for (let n = 0; n < 12; n++) await read('/Videos/r-chunks/stream.mkv?static=true', `bytes=${n * 4194304}-${(n + 1) * 4194304 - 1}`, 1600 - n);
  await read('/Videos/r-open/stream.mkv?static=true', 'bytes=0-', 1600); await read('/Items/r-asked/Download', 'bytes=0-1023', 1600);
  // A play the app never reported (learned:L-DL-05; the 7 Dec case, learned:L-DL-04): open-ended reads from further and further
  // into the file over 37 minutes, each with a 1 MB read elsewhere, never its start. The eleventh, four minutes after the tenth, is
  // within the ten minutes the writes are held down for (front.ts, NOTED_READS): not noted. (The same device opened another title
  // meanwhile, saved-5 above: no matter for a play this long.)
  const MB = 1048576, at37 = [0, 212, 213, 682, 887, 1100, 1101, 1400, 1700, 2220, 2460];
  for (const [n, t] of at37.entries()) await read('/Videos/r-silent/stream.mkv?static=true', n % 2 ? `bytes=${(1000 + n * 100) * MB}-${(1001 + n * 100) * MB - 1}` : `bytes=${(300 + n * 40) * MB}-`, 3000 - t);
  // Two reads six minutes apart (getting the next episode ready), and three within four minutes: nothing at all.
  await read('/Videos/r-two/stream.mkv?static=true', 'bytes=0-65535', 1600); await read('/Videos/r-two/stream.mkv?static=true', 'bytes=599018432-', 1240);
  for (const t of [0, 100, 230]) await read('/Videos/r-three/stream.mkv?static=true', `bytes=${(400 + t) * MB}-`, 1600 - t);
  await settled(9);
  const reads = Object.fromEntries(sql("SELECT item, reads, whole FROM fetches WHERE item LIKE 'r%'").map(row => [row.item, [row.reads, row.whole]]));
  assert.deepEqual({...reads, rchunks: undefined}, {rpeek: [4, 0], rodin: [1, 0], rresume: [1, 0], ropen: [1, 1], rasked: [1, 0], rchunks: undefined, rsilent: [10, 0], rtwo: [2, 0], rthree: [3, 0]});
  assert.ok(reads.rchunks[0] >= 10 && reads.rchunks[1] === 0, String(reads.rchunks));
  const downItems = async () => (await downs()).map(row => row.item).filter(item => item.startsWith('r')).sort();
  assert.deepEqual(await downItems(), ['rasked', 'ropen']);
  // The play the app never reported is a play of its own on Activity, not a download: from its first read to the last noted,
  // 37 minutes, on its device. Nothing of it is a play here: no sitting, no play, nothing ticked or sent.
  const quiet = async (who = owner) => (await who('GET', '/api/activity')).body.unreported ?? [];
  assert.deepEqual((await quiet()).map(row => [row.item, Math.round((row.last - row.at) / 60), row.device, row.person, row.title]), [['rsilent', 37, 'Test · Living room', 'ada', 'x']]); // (in minutes: each read's second is its own)
  assert.equal((await quiet(guest)).length, 1, 'on their own Activity too');
  assert.deepEqual(sql("SELECT count(*) AS n FROM sittings WHERE item = 'r-silent'").concat(sql("SELECT count(*) AS n FROM plays WHERE item = 'r-silent'")), [{n: 0}, {n: 0}]);
  // Activity is a week at a time (learned:D-AC-1): a sitting ten days old is not in this week's answer, which says where the next
  // earlier week with anything in it ends (`older`); that week, asked for, has it, with what came ten days ago, and says nothing
  // older is kept, only since when (`oldest`). For the manager and for the person alike.
  {
    const hubOf = sql('SELECT id FROM hubs')[0].id, old = Math.floor(Date.now() / 1000) - 864000;
    sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, updated) VALUES ('${hubOf}', 'ada', 'old-1', 'Old Harbour', 'Movie', 1200, 6000, ${old});
      INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts) VALUES ('${hubOf}', 'ada', 'old-1', ${old - 2000}, 'Test · Living room', 1200, 0, 0, 0, ${old}, '0-1200')`);
    for (const who of [owner, guest]) {
      const week = (await who('GET', '/api/activity')).body;
      assert.ok(!week.sittings.some(row => row.item === 'old-1') && week.older === old && !('oldest' in week) && !('to' in week), JSON.stringify({older: week.older, oldest: week.oldest}));
      const before = (await who('GET', `/api/activity?before=${week.older}`)).body;
      assert.deepEqual(before.sittings.map(row => row.item), ['old-1']); assert.deepEqual([before.to, before.older, before.oldest, 'last' in before], [old, undefined, old, false]);
    }
    sql("DELETE FROM sittings WHERE item = 'old-1'; DELETE FROM plays WHERE item = 'old-1'");
  }
  // Whose (learned:D-AC-2): the manager may ask for one person's Activity or one group's, and each week, `older` and `oldest` are
  // that scope's. Zed (Zeds) watched ten days ago and now; Ada twenty days ago. A sign-in line of both lists only whose was asked.
  {
    const hubOf = sql('SELECT id FROM hubs')[0].id, t = Math.floor(Date.now() / 1000), ada20 = t - 20 * 86400, zed10 = t - 10 * 86400;
    const play = (who, item, at) => `INSERT INTO plays (hub, person, item, title, detail, position, duration, updated) VALUES ('${hubOf}', '${who}', '${item}', 'T ${item}', 'Movie', 1200, 6000, ${at});
      INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts) VALUES ('${hubOf}', '${who}', '${item}', ${at - 1300}, 'Test · Den', 1200, 0, 0, 0, ${at}, '0-1200');`;
    sql(`INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES ('${hubOf}', 'zed', 'zeds', 'Zed', '{}', 'jf-zed', 'inv-zed', ${t});
      INSERT INTO groups (hub, id, name, data, created) VALUES ('${hubOf}', 'zeds', 'Zeds', '{}', ${t}), ('${hubOf}', 'quiet', 'Quiet', '{}', ${t});
      INSERT INTO devices (id, ref, hub, person, app, name, seen, created) VALUES ('dz', 'rz', '${hubOf}', 'zed', 'Nuvio', 'Web', ${t - 300}, ${t - 300}), ('da', 'ra', '${hubOf}', 'ada', 'Nuvio', 'Web', ${t - 290}, ${t - 290});
      ${play('ada', 'ada-20', ada20)} ${play('zed', 'zed-10', zed10)} ${play('zed', 'zed-now', t - 100)}`);
    try {
      const week = async (query, who = owner) => (await who('GET', `/api/activity?${query}`)).body;
      const zed = await week('person=zed'), lines = answer => ['sittings', 'downloads', 'unreported', 'watchlist'].flatMap(key => answer[key] ?? []);
      assert.deepEqual(zed.sittings.map(row => row.item), ['zed-now']); assert.ok(lines(zed).every(row => row.person === 'zed'));
      assert.deepEqual(zed.signins.filter(row => row.app === 'Nuvio').map(row => row.people), [['zed']]); assert.ok(!('last' in zed) && !('down' in zed), 'People reads the hub unscoped');
      // The next week of hers is hers (Zed's ten days ago is passed over), and nothing of hers is older: since then.
      const ada = await week('person=ada'); assert.equal(ada.older, ada20);
      const adaBefore = await week(`person=ada&before=${ada.older}`); assert.deepEqual([adaBefore.sittings.map(row => row.item), adaBefore.older, adaBefore.oldest], [['ada-20'], undefined, ada20]);
      assert.deepEqual([(await week(`person=zed&before=${zed.older}`)).sittings.map(row => row.item), zed.older], [['zed-10'], zed10]);
      // A group is its people now: Zed under Zeds. A group with nobody in it: an empty week, nothing older, nothing kept.
      assert.deepEqual((await week('group=zeds')).sittings.map(row => row.person), ['zed']);
      const quiet = await week('group=quiet'); assert.deepEqual([quiet.sittings, quiet.downloads, quiet.signins, 'older' in quiet, 'oldest' in quiet], [[], [], [], false, false]);
      // Moved to Quiet, his lines go with him, earlier ones too.
      sql("UPDATE people SET grp = 'quiet' WHERE id = 'zed'");
      assert.deepEqual([(await week('group=zeds')).sittings, (await week('group=zeds')).older], [[], undefined]);
      const moved = await week('group=quiet'); assert.deepEqual([moved.sittings.map(row => row.item), moved.older], [['zed-now'], zed10]);
      // Ada, signed in as herself, gets her own whatever she asks for.
      assert.ok((await week('person=zed', guest)).sittings.every(row => row.person === 'ada'));
      assert.ok((await week('show=group:quiet,person:zed', guest)).sittings.every(row => row.person === 'ada'));
      // Not of this hub, or both at once: refused.
      assert.equal((await owner('GET', '/api/activity?person=nobody')).status, 404); assert.equal((await owner('GET', '/api/activity?group=nobody')).status, 404);
      assert.equal((await owner('GET', '/api/activity?person=ada&group=zeds')).status, 400);
      // Several at once (owner 9 Dec, learned:D-AC-2): everyone in any group picked, as each is now, and everyone picked, once. Its weeks
      // are theirs together: the next one ends at the newest of either's (Zed's ten days ago), then Ada's twenty.
      const both = await week('show=group:quiet,person:ada'), whose = answer => [...new Set(lines(answer).map(row => row.person))].sort();
      assert.deepEqual(whose(both), ['ada', 'zed']); assert.ok(both.sittings.some(row => row.item === 'zed-now')); assert.ok(!('last' in both), 'People reads the hub unscoped');
      assert.deepEqual(both.signins.filter(row => row.app === 'Nuvio').map(row => row.people), [['zed', 'ada']], 'one sign-in line, both in it');
      assert.equal(both.older, zed10);
      const bothBefore = await week(`show=group:quiet,person:ada&before=${both.older}`); assert.deepEqual([bothBefore.sittings.map(row => row.item), bothBefore.older], [['zed-10'], ada20]);
      // Picked twice over (in a picked group and picked too): once.
      assert.deepEqual((await week('show=group:quiet,person:zed')).sittings.map(row => row.item), ['zed-now']);
      // A picked group is whoever is in it when asked: Zed back under Zeds shows under Zeds, and no longer under Quiet.
      sql("UPDATE people SET grp = 'zeds' WHERE id = 'zed'");
      assert.deepEqual([whose(await week('show=group:zeds,group:quiet')), whose(await week('show=group:quiet'))], [['zed'], []]);
      assert.deepEqual(whose(await week('show=group:zeds,person:ada')), ['ada', 'zed']);
      // One request, and no more asked of the database for four picked than for one person.
      // The hub's own count of requests (for its daily budget) is written when it is due, whichever request it rides on: not Activity's.
      const asked = rows => rows.filter(row => !/^(INSERT INTO requests|DELETE FROM requests|INSERT INTO runs)/.test(row.sql));
      await idle(); await readsLog(); await week('person=ada'); await idle(); const one = asked(await readsLog());
      await week('show=group:zeds,group:quiet,person:ada,person:zed'); await idle(); const many = asked(await readsLog());
      assert.equal(many.length, one.length, JSON.stringify([one.map(row => row.sql.slice(0, 60)), many.map(row => row.sql.slice(0, 60))]));
      // Not of this hub, or not a person or a group: refused.
      for (const [show, status] of [['person:ada,person:nobody', 404], ['group:nobody', 404], ['nobody:ada', 400], ['group:', 400], ['ada', 400]]) assert.equal((await owner('GET', `/api/activity?show=${show}`)).status, status, show);
    } finally {
      sql("DELETE FROM sittings WHERE item IN ('ada-20', 'zed-10', 'zed-now'); DELETE FROM plays WHERE item IN ('ada-20', 'zed-10', 'zed-now'); DELETE FROM devices WHERE id IN ('dz', 'da'); DELETE FROM people WHERE id = 'zed'; DELETE FROM groups WHERE id IN ('zeds', 'quiet')");
    }
  }
  // A fetch from before reads were counted keeps the rule it was made under.
  sql("UPDATE fetches SET reads = 0 WHERE item = 'rpeek'"); assert.deepEqual(await downItems(), ['rasked', 'ropen', 'rpeek']);
  // How far a download got (migration 0047), from the reads' ranges and the size of the version the app was told of (its
  // PlaybackInfo): read to the end, it was downloaded; stopped at 40% and quiet for ten minutes since, it says so; still being
  // read, or with no end to be seen (no size known, or one read to the end of the file), a download was started. Each is read in
  // 8 MB pieces from the start: the first is no peek, so it is a download (learned:D-DL-1).
  const MB8 = 8 * 1048576, offer = async (id, ago) => {
    await stranger('POST', `${at}/Items/${id}/PlaybackInfo`, {}, {...app(first.body.AccessToken), 'x-test-ago': String(ago)});
    for (let i = 0; i < 50 && !sql(`SELECT count(*) AS n FROM versions WHERE item = '${id.replace(/-/g, '')}'`)[0].n; i++) await new Promise(done => setTimeout(done, 100));
  };
  const chunks = async (path, count, ago) => {for (let n = 0; n < count; n++) await read(path, `bytes=${n * MB8}-${(n + 1) * MB8 - 1}`, ago - n);};
  // Each version's size is kept in the version record by its own id (worker/front.ts, offered; learned:D-VR-2): with no aiostreams.id,
  // the server's Id; a title with one version gives that one to a read that names none.
  await offer('r-full', 1700); await offer('r-part', 1700); await offer('r-live', 500); await offer('r-whole', 1700);
  const full = JSON.parse(sql("SELECT items FROM versions WHERE item = 'rfull'")[0].items);
  assert.deepEqual({...full, v: Object.fromEntries(Object.entries(full.v).map(([id, {f, ...known}]) => [id, [known, f > 0]]))}, {v: {srcfull1: [{d: '105 MB', s: 100 * 1048576}, true], srcfull2: [{d: '1 MB', s: 99}, true]}, t: 'r-full'});
  await chunks('/Videos/r-full/stream.mkv?static=true&MediaSourceId=src-full-1', 12, 1600); // 96 of its 100 MiB, 12 reads
  await chunks('/Videos/r-part/stream.mkv?static=true', 5, 1600); // 40 of its 100 MiB, half an hour ago
  await chunks('/Videos/r-live/stream.mkv?static=true', 5, 400); // 40%, still going a few minutes ago
  await read('/Videos/r-whole/stream.mkv?static=true', 'bytes=0-', 1600); // one read to the end of the file
  const reached = () => Object.fromEntries(sql("SELECT item, furthest, open, size FROM fetches WHERE item IN ('rfull', 'rpart', 'rlive', 'rwhole')").map(row => [row.item, [row.furthest, row.open, row.size]]));
  for (let i = 0; i < 50 && !(reached().rfull?.[0] >= 95 * 1048576 && reached().rwhole); i++) await new Promise(done => setTimeout(done, 100));
  await settled(13);
  const ends = async () => Object.fromEntries((await downs()).filter(row => row.item.startsWith('r')).map(row => [row.item, row.stopped !== undefined ? `stopped ${row.stopped}` : row.started ? 'started' : 'downloaded']));
  const size = 100 * 1048576, got = reached();
  assert.ok(got.rfull[0] >= size * 0.95 && got.rfull[0] < size && !got.rfull[1] && got.rfull[2] === size, `the reads after the first are followed too: ${got.rfull}`);
  assert.deepEqual([got.rpart, got.rlive, got.rwhole], [[5 * MB8 - 1, 0, size], [5 * MB8 - 1, 0, size], [0, 1, size]]);
  assert.deepEqual(await ends(), {rfull: 'downloaded', rpart: 'stopped 40', rlive: 'started', rwhole: 'started', ropen: 'started', rasked: 'started', rpeek: 'downloaded'});
  // A fetch from before how far was noted (`furthest` NULL) still says downloaded, its size known or not, as one from before reads
  // were counted does (rpeek, above).
  sql("UPDATE fetches SET furthest = NULL WHERE item IN ('rpart', 'rasked')");
  assert.deepEqual(await ends(), {rfull: 'downloaded', rpart: 'downloaded', rlive: 'started', rwhole: 'started', ropen: 'started', rasked: 'downloaded', rpeek: 'downloaded'});
  // A download says which version it fetched, in brief, as a sitting does (migration 0078); one never offered, nothing.
  const fetchedAs = Object.fromEntries((await downs()).filter(row => row.item.startsWith('r')).map(row => [row.item, row.version ?? null]));
  assert.equal(fetchedAs.rfull, '105 MB'); assert.equal(fetchedAs.rasked, null);
  // Which version each sitting played, in brief (front.ts, versionOf; migration 0076): the resolution from its video track (wide
  // 1920x800 is 1080p, whatever its label says) and its size; nothing of the label (people write their own label formats), never its
  // address. Kept with the sitting from the version its report names, and shown on Activity.
  await offer('film-sized', 300);
  const sizedAs = JSON.parse(sql("SELECT items FROM versions WHERE item = 'filmsized'")[0].items);
  assert.deepEqual(Object.fromEntries(Object.entries(sizedAs.v).map(([id, known]) => [id, known.d ?? null])), {vqown1: '1080p · 12.4 GB', vq2: '1.5 GB', vq3: null});
  // The first version by its own aiostreams.id, and the Id it was shown, which is not that, to it (learned:L-VR-02).
  assert.deepEqual(sizedAs.ids, {vq1: 'vqown1'});
  const sat = async () => {for (let i = 0; i < 50 && !sql("SELECT count(*) AS n FROM sittings WHERE item = 'film-sized'")[0].n; i++) await new Promise(done => setTimeout(done, 100)); return sql("SELECT version FROM sittings WHERE item = 'film-sized'");};
  assert.equal((await say('/Sessions/Playing', {ItemId: 'film-sized', MediaSourceId: 'vq-2', PositionTicks: 0}, 'Ibadan', 290)).status, 204);
  assert.deepEqual(await sat(), [{version: '1.5 GB'}]);
  // A later report naming a version not known keeps it as it was.
  await say('/Sessions/Playing/Progress', {ItemId: 'film-sized', MediaSourceId: 'vq-9', PositionTicks: 600e7}, 'Ibadan', 200); await new Promise(done => setTimeout(done, 300));
  assert.deepEqual(await sat(), [{version: '1.5 GB'}]);
  const playedAs = (await owner('GET', '/api/activity')).body.sittings.find(row => row.item === 'film-sized');
  assert.equal(playedAs.version, '1.5 GB'); assert.ok(!JSON.stringify(playedAs).includes('streams.example') && !JSON.stringify(playedAs).includes('RD+'));
  assert.ok((await owner('GET', '/api/activity')).body.sittings.filter(row => row.item !== 'film-sized').every(row => !('version' in row)), 'none when not known');
  // The first version, named by the Id it was shown or by its own aiostreams.id: the one version either way.
  await say('/Sessions/Playing/Progress', {ItemId: 'film-sized', MediaSourceId: 'vq-own-1', PositionTicks: 900e7}, 'Ibadan', 100); await new Promise(done => setTimeout(done, 300));
  assert.deepEqual(await sat(), [{version: '1080p · 12.4 GB'}]);
  sql("DELETE FROM sittings WHERE item = 'film-sized'"); sql("DELETE FROM plays WHERE item = 'film-sized'");
  // One version record a version (worker/front.ts, offered and versionNamed; learned:D-VR-2): whichever id an app names it by, it is turned
  // to the version's own as the request comes in, and the sitting, the download, Activity and the address kept for it all go by that. Where it
  // comes from is what AIOStreams said as its answer passed through the hub on its way to their server (worker/streams.ts, heardOf),
  // joined by the version's address, of which only a hash is kept.
  const SRC = n => `https://streams.example/src${n}.mkv${n < 3 ? '?key=s3cret-debrid' : ''}`, hubAt = sql('SELECT id FROM hubs')[0].id;
  fake.streamAnswers = {tt9000001: {streams: [
    {name: '⚡ made-up label', description: 'Salt Meridian 2160p', url: SRC(1), behaviorHints: {videoSize: 8.2e9, filename: 'Salt.Meridian.2026.2160p.mkv'}, streamData: {type: 'debrid', service: {id: 'torbox', cached: true}, addon: 'StremThru Store', filename: 'Salt.Meridian.2026.2160p.mkv', parsedFile: {resolution: '2160p'}}},
    {name: 'Pithos', description: 'another made-up label', url: SRC(2), streamData: {type: 'http', addon: 'Pithos', parsedFile: {resolution: '1080p'}}},
    {name: 'Statistics', description: 'not a version', streamData: {type: 'statistic'}}]}};
  const nuvio = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="Nuvio", Device="Living room TV", DeviceId="src-nuvio"'});
  const aio = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="AIOStreams Desktop", Device="Mac", DeviceId="src-aio"'});
  const as = {test: app(first.body.AccessToken), nuvio: {authorization: `MediaBrowser Client="Nuvio", Device="Living room TV", DeviceId="src-nuvio", Token="${nuvio.body.AccessToken}"`}, aio: {authorization: `MediaBrowser Client="AIOStreams Desktop", Device="Mac", DeviceId="src-aio", Token="${aio.body.AccessToken}"`}};
  try {
    // Her AIOMetadata asks her stream address for the title's versions, as it does (its user agent starts "AIO", so AIOStreams says where
    // each comes from): the answer goes back as it came, and the hub keeps, for her, a hash of each address with the service, the addon,
    // the type and the resolution AIOStreams read; never an address, a key, a label or a file's name. A statistic is no version.
    const looked = await fetch(playerOf('Ada L').config.jellyfinStreamUrl.replace(/\/manifest\.json$/, '/stream/movie/tt9000001.json'), {headers: {'user-agent': 'AIOStreams/aiometadata-4.3.2'}});
    assert.equal(looked.status, 200); assert.deepEqual(await looked.json(), fake.streamAnswers.tt9000001);
    const heard = sql("SELECT person, items FROM rows_cache WHERE kind = 'heard'"), told = JSON.parse(heard[0].items);
    assert.deepEqual(heard.map(row => row.person), ['ada']); assert.ok(Object.keys(told).every(key => /^[0-9a-f]{16}$/.test(key)));
    assert.deepEqual(Object.values(told).map(({t, ...one}) => one).sort((a, b) => a.a.localeCompare(b.a)), [{a: 'Pithos', k: 'http', q: '1080p'}, {s: 'torbox', a: 'StremThru Store', k: 'debrid', q: '2160p'}]);
    // An app asks to play it: the first version runs ten minutes of the listed fifty, so it goes down, and the one now first takes the
    // title's id from it (versions.ts, arranged); the AIOStreams app gets the same order without the exchange.
    const shownTo = async who => (await stranger('POST', `${at}/Items/film-src/PlaybackInfo`, {}, as[who])).body.MediaSources.map(source => [source.Id, source.aiostreams.id]);
    assert.deepEqual(await shownTo('test'), [['film-src', 'src-own-2'], ['src-own-3', 'src-own-3'], ['src-own-2', 'src-own-1']]);
    const nuvioSaw = await shownTo('nuvio'); assert.deepEqual(nuvioSaw, [['film-src', 'src-own-2'], ['src-own-3', 'src-own-3'], ['src-own-2', 'src-own-1']]);
    assert.deepEqual(await shownTo('aio'), [['src-own-2', 'src-own-2'], ['src-own-3', 'src-own-3'], ['film-src', 'src-own-1']]);
    // One record for her and the title, each version by its own id, from both answers: its resolution (its video track's, else what AIOStreams
    // read), size, length, its audio tracks' languages ('und': one that names none), and where it comes from in one word. The third
    // AIOStreams said nothing of: its resolution and size all the same.
    for (let i = 0; i < 50 && !sql("SELECT count(*) AS n FROM versions WHERE item = 'filmsrc'")[0].n; i++) await new Promise(done => setTimeout(done, 100));
    const record = JSON.parse(sql("SELECT items FROM versions WHERE item = 'filmsrc'")[0].items);
    assert.deepEqual(Object.fromEntries(Object.entries(record.v).map(([id, {f, ...known}]) => [id, known])), {
      srcown1: {d: '2160p · 8.2 GB', s: 8.2e9, r: 600, l: ['und'], w: 'Library', by: 'torbox', a: 'StremThru Store', k: 'debrid'},
      srcown2: {d: '1080p · 706 MB', s: 706e6, r: 3000, l: ['und'], w: 'Pithos', a: 'Pithos', k: 'http'},
      srcown3: {d: '720p · 1.5 GB', s: 1.5e9, l: ['und']}});
    assert.deepEqual([record.ids, record.t, 'one' in record], [{filmsrc: 'srcown1'}, 'film-src', false]);
    // Each way an app names the first version comes to that one record and the same line on Activity, with where it came from: an
    // AIOStreams app by its aiostreams.id, and by the title's id it was shown on it; another app by the Id the exchange gave it (`test`),
    // and Nuvio by the top-level Id it was shown for it, read from its own answer.
    const playedBy = async (who, MediaSourceId) => {
      sql("DELETE FROM sittings WHERE item = 'film-src'; DELETE FROM plays WHERE item = 'film-src'");
      assert.equal((await stranger('POST', `${at}/Sessions/Playing`, {ItemId: 'film-src', MediaSourceId, PositionTicks: 0}, {...as[who], 'x-test-city': 'Ibadan', 'x-test-country': 'NG', 'x-test-net': 'Example Fibre, Inc.'})).status, 204);
      for (let i = 0; i < 50 && !sql("SELECT count(*) AS n FROM sittings WHERE item = 'film-src'")[0].n; i++) await new Promise(done => setTimeout(done, 100));
      const [kept] = sql("SELECT version_id, version, source FROM sittings WHERE item = 'film-src'"), line = (await owner('GET', '/api/activity')).body.sittings.find(row => row.item === 'film-src');
      return [kept.version_id, kept.version, kept.source, [line.version, line.source].filter(Boolean).join(' · ')];
    };
    // The hub's own library source, as AIOStreams names its copy ("StremThru Store"), is said as Sources says it: Library.
    const FIRST = ['srcown1', '2160p · 8.2 GB', 'Library', '2160p · 8.2 GB · Library'];
    assert.deepEqual(await playedBy('aio', 'src-own-1'), FIRST, 'an AIOStreams app, by aiostreams.id');
    assert.deepEqual(await playedBy('aio', 'film-src'), FIRST, 'an AIOStreams app, by the title’s id it was shown on the first version');
    assert.deepEqual(await playedBy('test', 'src-own-2'), FIRST, 'by the Id the exchange gave it');
    assert.deepEqual(await playedBy('nuvio', nuvioSaw.find(([, own]) => own === 'src-own-1')[0]), FIRST, 'Nuvio, by the top-level Id it was shown');
    // The same ids name other versions as each app was shown them: the title's id is the version moved first for an app given the
    // exchange; the version AIOStreams said nothing of still has its resolution and size, with no word of where it came from.
    assert.deepEqual(await playedBy('test', 'film-src'), ['srcown2', '1080p · 706 MB', 'Pithos', '1080p · 706 MB · Pithos']);
    assert.deepEqual(await playedBy('aio', 'src-own-2'), ['srcown2', '1080p · 706 MB', 'Pithos', '1080p · 706 MB · Pithos']);
    assert.deepEqual(await playedBy('nuvio', 'src-own-3'), ['srcown3', '720p · 1.5 GB', null, '720p · 1.5 GB']);
    // Every version a sitting started, in order (front.ts, note: `tried`; learned:D-VR-3). One version: the one entry, from where it
    // began, and nothing more on Activity. Another started in the same sitting is a switch: the one left gets the position last heard on
    // it, and Activity says them in order, the one it ended on last. A stop naming the version left, come after the next began (an app
    // stops one and starts the next), changes nothing; going back to the first is a third entry.
    {
      const tried = () => {const [row] = sql("SELECT tried, playing, version_id FROM sittings WHERE item = 'film-src'"); return row ? {...row, tried: JSON.parse(row.tried ?? 'null')} : null;};
      const report = async (path, MediaSourceId, seconds, until) => {
        assert.equal((await stranger('POST', `${at}/Sessions/Playing${path}`, {ItemId: 'film-src', MediaSourceId, PositionTicks: seconds * 1e7}, as.aio)).status, 204);
        for (let i = 0; i < 50 && !until(tried()); i++) await new Promise(done => setTimeout(done, 100));
        assert.ok(until(tried()), `${path || 'start'} ${MediaSourceId}`); return tried().tried.map(({t, ...one}) => (assert.ok(t >= 0 && t < 60), one));
      };
      const shown = async () => {const line = (await owner('GET', '/api/activity')).body.sittings.find(row => row.item === 'film-src'); return [line.before, line.version, line.source];};
      sql("DELETE FROM sittings WHERE item = 'film-src'; DELETE FROM plays WHERE item = 'film-src'");
      const LIBRARY = {id: 'srcown1', d: '2160p · 8.2 GB', w: 'Library'}, PITHOS = {id: 'srcown2', d: '1080p · 706 MB', w: 'Pithos'};
      assert.deepEqual(await report('', 'src-own-1', 0, row => row?.tried?.length === 1), [{...LIBRARY, p: 0}]);
      assert.deepEqual(await shown(), [undefined, '2160p · 8.2 GB', 'Library'], 'one version: no before');
      assert.deepEqual(await report('/Stopped', 'src-own-1', 40, row => row?.playing === 0), [{...LIBRARY, p: 0}], 'its own stop changes nothing');
      assert.deepEqual(await report('', 'src-own-2', 0, row => row?.tried?.length === 2), [{...LIBRARY, p: 0, e: 40}, {...PITHOS, p: 0}]);
      assert.deepEqual(await shown(), [[{version: '2160p · 8.2 GB', source: 'Library'}], '1080p · 706 MB', 'Pithos']);
      assert.deepEqual(await report('/Stopped', 'src-own-1', 41, row => row?.playing === 0), [{...LIBRARY, p: 0, e: 40}, {...PITHOS, p: 0}], 'a late stop of the one left');
      assert.equal(tried().version_id, 'srcown2');
      assert.deepEqual(await report('', 'src-own-1', 30, row => row?.tried?.length === 3), [{...LIBRARY, p: 0, e: 40}, {...PITHOS, p: 0, e: 41}, {...LIBRARY, p: 30}], 'back to the first');
      assert.deepEqual(await shown(), [[{version: '2160p · 8.2 GB', source: 'Library'}, {version: '1080p · 706 MB', source: 'Pithos'}], '2160p · 8.2 GB', 'Library']);
      assert.equal(sql("SELECT count(*) AS n FROM sittings WHERE item = 'film-src'")[0].n, 1, 'one sitting throughout');
    }
    // A file asked for by the Id the exchange gave it: the download says the same version.
    assert.ok((await stranger('GET', `${at}/Videos/film-src/stream.mkv?static=true&MediaSourceId=src-own-2`, undefined, {...as.test, range: 'bytes=0-'})).status < 400);
    for (let i = 0; i < 50 && !sql("SELECT count(*) AS n FROM fetches WHERE item = 'filmsrc'")[0].n; i++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(sql("SELECT version, source FROM fetches WHERE item = 'filmsrc'"), [{version: '2160p · 8.2 GB', source: 'Library'}]);
    // Nothing kept holds an address, the debrid key in it, or a file's name: the record, the hashes, the sittings, the download.
    await idle();
    const everything = JSON.stringify([sql(`SELECT * FROM versions WHERE hub = '${hubAt}'`), sql(`SELECT * FROM rows_cache WHERE hub = '${hubAt}' AND kind = 'heard'`), sql(`SELECT * FROM sittings WHERE hub = '${hubAt}'`), sql(`SELECT * FROM fetches WHERE hub = '${hubAt}'`)]);
    for (const secret of ['streams.example/src', 's3cret-debrid', 'Salt.Meridian', 'made-up label']) assert.ok(!everything.includes(secret), secret);
  } finally {
    fake.streamAnswers = undefined;
    sql(`DELETE FROM sittings WHERE item = 'film-src'; DELETE FROM plays WHERE item = 'film-src'; DELETE FROM fetches WHERE item = 'filmsrc'; DELETE FROM versions WHERE hub = '${hubAt}'; DELETE FROM rows_cache WHERE kind IN ('heard', 'first:filmsrc', 'stream:filmsrc'); DELETE FROM devices WHERE device IN ('src-nuvio', 'src-aio')`);
  }
  sql("DELETE FROM fetches WHERE item LIKE 'r%'");
  // A title added to or taken off the watchlist in an app is a line of its own, for everyone, whatever their switches.
  const tap = (id, method, ago, other = false) => stranger(method, `${at}${other ? `/UserFavoriteItems/${id}` : `/Users/${first.body.User.Id}/FavoriteItems/${id}`}`, undefined, {...app(first.body.AccessToken), 'x-test-ago': String(ago), 'x-test-city': 'Lagos', 'x-test-country': 'NG', 'x-test-net': 'Spectranet'});
  const listLines = async (who = owner) => (await who('GET', '/api/activity')).body.watchlist.map(row => [row.person, row.item, row.off, row.title, row.detail, row.device, row.place]);
  const taps = async n => {for (let i = 0; i < 50 && sql('SELECT count(*) AS n FROM watchlist_taps')[0].n < n; i++) await new Promise(done => setTimeout(done, 100));};
  assert.equal((await tap('film-9', 'POST', 3000)).status, 200); await taps(1);
  assert.deepEqual(await listLines(), [['ada', 'film9', 0, 'Paper Kites', 'Movie', 'Test · Living room', 'Lagos, NG']]);
  // Added and taken off again within ten minutes (either address): neither shows. Taken off an hour after it was added: both do.
  // A heart on an episode is nothing: their server keeps no watchlist of episodes, so it is not noted at all.
  const kept = pack('movie', 'tt0000004'), keptItem = kept.replace(/-/g, '');
  await tap('ep-7', 'POST', 2500); await tap(kept, 'POST', 2000); await tap(kept, 'DELETE', 1700, true);
  await tap('show-9', 'POST', 7000, true); await tap('show-9', 'DELETE', 3400);
  await taps(5);
  assert.deepEqual(await listLines(), [['ada', 'film9', 0, 'Paper Kites', 'Movie', 'Test · Living room', 'Lagos, NG'], ['ada', 'show9', 1, 'Salt Roads', 'Show', 'Test · Living room', 'Lagos, NG'], ['ada', 'show9', 0, 'Salt Roads', 'Show', 'Test · Living room', 'Lagos, NG']]);
  assert.equal(sql(`SELECT count(*) AS n FROM watchlist_taps WHERE item = '${keptItem}'`)[0].n, 2, 'both are noted; Activity leaves them out');
  assert.equal(sql("SELECT count(*) AS n FROM watchlist_taps WHERE item = 'ep7'")[0].n, 0, 'an episode’s heart is not noted');
  // Scoped by hub and person: Ben's shows to the manager and not to Ada; another hub's Ada shows to nobody here.
  const t1 = Math.floor(Date.now() / 1000) - 600, hubNow = sql('SELECT id FROM hubs')[0].id;
  sql(`INSERT INTO watchlist_taps (hub, person, item, at, off, title, detail, device) VALUES ('${hubNow}', 'ben', 'film9', ${t1}, 0, 'Paper Kites', 'Movie', 'Ben phone'), ('hub-elsewhere', 'ada', 'film1', ${t1}, 0, 'Not Here', 'Movie', 'Elsewhere')`);
  assert.deepEqual((await listLines()).map(row => `${row[0]}/${row[1]}/${row[2]}`), ['ben/film9/0', 'ada/film9/0', 'ada/show9/1', 'ada/show9/0']);
  assert.deepEqual((await listLines(guest)).map(row => `${row[0]}/${row[1]}/${row[2]}`), ['ada/film9/0', 'ada/show9/1', 'ada/show9/0']);
  sql("DELETE FROM watchlist_taps WHERE person = 'ben' OR hub = 'hub-elsewhere'");
  // Sign-ins on the same app and platform within five minutes are one line (Nuvio Web signing five profiles in at once), in the
  // order they signed in; another app at the same moment is a line of its own, and so is the same app a while later.
  const t2 = Math.floor(Date.now() / 1000) - 3 * 86400, device = (id, person, app, name, at) => `('fold-${id}', 'fold-ref-${id}', '${hubNow}', '${person}', 'fold-${id}', '${app}', '${name}', ${at}, ${at}, '${id === 1 ? '' : 'Lagos, NG'}', '')`;
  sql(`INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, place, net) VALUES ${[device(1, 'ada', 'Nuvio Web', 'Chrome', t2), device(2, 'ben', 'Nuvio Web', 'Chrome', t2 + 30), device(3, 'p3', 'Nuvio Web', 'Chrome', t2 + 60),
    device(4, 'p4', 'Nuvio Web', 'Chrome', t2 + 90), device(5, 'p5', 'Nuvio Web', 'Chrome', t2 + 120), device(6, 'ben', 'Odin', 'Apple TV', t2 + 60), device(7, 'p3', 'Nuvio Web', 'Chrome', t2 + 900)].join(', ')}`);
  const signins = async who => (await who('GET', '/api/activity')).body.signins.filter(row => row.at <= t2 + 900).map(row => [row.people.join(' '), row.app, row.name, row.at, row.place]);
  assert.deepEqual(await signins(owner), [['p3', 'Nuvio Web', 'Chrome', t2 + 900, 'Lagos, NG'], ['ben', 'Odin', 'Apple TV', t2 + 60, 'Lagos, NG'], ['ada ben p3 p4 p5', 'Nuvio Web', 'Chrome', t2 + 120, 'Lagos, NG']]);
  // Ada, seeing her own: only her sign-in, on its own.
  assert.deepEqual(await signins(guest), [['ada', 'Nuvio Web', 'Chrome', t2, '']]);
  sql("DELETE FROM devices WHERE id LIKE 'fold-%'");
  // A player opened again where it was left, paused, playing nothing (an app back from sleep) is no new viewing: Activity folds
  // it into the line before it on that title and device, which says when it was opened again and when it was last heard.
  const hubId = sql('SELECT id FROM hubs')[0].id, t0 = Math.floor(Date.now() / 1000) - 9000;
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated) VALUES ('${hubId}', 'ada', 'fold-1', 'Fold Film', 'Movie', 1486, 3000, 'Test · Living room', 1, ${t0 + 8000})`);
  sql(`INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts) VALUES ('${hubId}', 'ada', 'fold-1', ${t0}, 'Test · Living room', 1486, 1, 1, ${t0 + 1500}, ${t0 + 6000}, '0-1486'),
    ('${hubId}', 'ada', 'fold-1', ${t0 + 7000}, 'Test · Living room', 1487, 1, 1, ${t0 + 7000}, ${t0 + 8000}, '1486-1486')`);
  const folded = (await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === 'fold-1');
  assert.deepEqual(folded.map(row => [row.started, row.updated, row.reopened, row.parts]), [[t0, t0 + 8000, t0 + 7000, '0-1486']]);
  // Played on from there, it is a viewing of its own again.
  sql(`UPDATE sittings SET parts = '1486-2400', position = 2400 WHERE item = 'fold-1' AND started = ${t0 + 7000}`);
  assert.equal((await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === 'fold-1').length, 2);
  sql("DELETE FROM sittings WHERE item = 'fold-1'"); sql("DELETE FROM plays WHERE item = 'fold-1'");
  // Her setup stops accepting the kept sign-in: the hub renews it once and the app never notices.
  playerOf('Ada L').token = 'rotated-away';
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken))).status, 200); assert.equal(fake.signIns, 2);
  // The other app, still holding the old one in memory, picks up the renewed sign-in without making another.
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(second.body.AccessToken, 'd2'))).status, 200); assert.equal(fake.signIns, 2);
  // Her setup refuses everything: the hub passes the refusal on and stops after its allowance (six sign-ins a person in ten
  // minutes on their own setup: mint, worker/front.ts) instead of signing in on every request.
  fake.refuseAll = true;
  for (let i = 0; i < 8; i++) assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken))).status, 401);
  assert.ok(fake.signIns <= 6, `signed in to her setup ${fake.signIns} times`); fake.refuseAll = false; assert.equal(fake.upSignIns, 0);
  // AIOStreams' own user-switching routes: the token route is never passed on, and the user list shows only the caller.
  const mineOnly = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, app('', 'd7'));
  assert.equal((await stranger('POST', `${at}/AIOStreams/Token`, {UserId: 'anyone'}, app(mineOnly.body.AccessToken, 'd7'))).status, 403);
  assert.equal((await stranger('GET', `${at}/AIOStreams/Token`, undefined, app(mineOnly.body.AccessToken, 'd7'))).status, 403);
});
test('paused, a person or their whole group is offered one version that says it is not playing right now, plays a short clip saying the same, and nothing of it is noted or asked of their server', async () => {
  const at = `/h/${hub.code}`, SAYS = 'Not playing right now. Try again later.', CLIP = `${BASE}/api/gate.mp4`, GATE = '6a7e0000000000000000000000000000';
  // The clip is one of the site's files, handed out by the Worker (/api/gate.mp4), which serves a part of it when a part is
  // asked for (Range), as iPhone players expect; the site's file server would send the whole file. It is about 34 KB.
  const file = readFileSync(new URL('../public/gate.mp4', import.meta.url));
  assert.ok(file.length > 10_000 && file.length < 300_000, `${file.length} bytes`); assert.equal(file.subarray(4, 8).toString(), 'ftyp');
  const clip = await fetch(CLIP); assert.equal(clip.status, 200); assert.equal(clip.headers.get('content-type'), 'video/mp4');
  const part = await fetch(CLIP, {headers: {range: 'bytes=0-1023'}}); assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 0-1023/${file.length}`); assert.equal((await part.arrayBuffer()).byteLength, 1024);
  const tail = await fetch(CLIP, {headers: {range: 'bytes=-100'}}); assert.equal(tail.status, 206); assert.equal(Buffer.from(await tail.arrayBuffer()).equals(file.subarray(file.length - 100)), true);
  // Never 416 (learned:L-PL-12): a part past its end, as an app carrying on in the middle of the title's own file asks for, is the clip
  // from its start at the place asked for, the whole length ending there, so the app reads to an end rather than asking again; a part
  // that makes no sense is the whole clip.
  const past = async (range, from, length) => {
    const got = await fetch(CLIP, {headers: {range}}), body = Buffer.from(await got.arrayBuffer());
    assert.deepEqual([got.status, got.headers.get('content-range'), got.headers.get('content-length')], [206, `bytes ${from}-${from + length - 1}/${from + length}`, String(length)], range);
    assert.ok(body.equals(file.subarray(0, length)), `${range}: the clip's own bytes from its start`);
  };
  await past(`bytes=${file.length}-`, file.length, file.length); await past('bytes=69000000-', 69_000_000, file.length); await past('bytes=69000000-69000099', 69_000_000, 100);
  for (const range of ['bytes=500-100', 'bytes=0-1,5-9', 'bytes=-0']) {const got = await fetch(CLIP, {headers: {range}}); assert.equal(got.status, 200, range); assert.ok(Buffer.from(await got.arrayBuffer()).equals(file), range);}
  const head = await fetch(CLIP, {method: 'HEAD', headers: {range: 'bytes=69000000-'}}); assert.deepEqual([head.status, head.headers.get('content-range')], [206, `bytes 69000000-${69_000_000 + file.length - 1}/${69_000_000 + file.length}`]);
  const start = await fetch(CLIP, {headers: {range: 'bytes=0-'}}); assert.deepEqual([start.status, start.headers.get('content-range')], [206, `bytes 0-${file.length - 1}/${file.length}`]); assert.ok(Buffer.from(await start.arrayBuffer()).equals(file));
  assert.ok(Buffer.from(await clip.arrayBuffer()).equals(file), 'the file itself, not the page');
  // Ada's apps, each signed in afresh (a token's person is kept twenty seconds in each running copy, so a new one reads the pause).
  let devices = 0;
  const signIn = async () => {const device = `gate-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const ask = async (app, method, path, body, headers = {}) => {const got = await fetch(`${BASE}${at}${path}`, {method, redirect: 'manual', headers: {'content-type': 'application/json', authorization: app.auth, ...headers}, body: body === undefined ? undefined : JSON.stringify(body)}); const text = await got.text(); let json = null; try {json = JSON.parse(text);} catch {/* not json */} return {status: got.status, body: json, location: got.headers.get('location'), cache: got.headers.get('cache-control')};};
  const person = async paused => {const p = (await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: p.settings, can: p.can, trakt: p.trakt, lists: p.lists, paused, v: p.v})).status, 200);};
  const group = async paused => {const g = (await owner('GET', '/api/state')).body.hub.groups.find(one => one.id === 'family'); assert.equal((await owner('PUT', '/api/groups/family', {name: g.name, rows: g.rows, settings: g.settings, paused, v: g.v})).status, 200);};
  const noted = () => sql("SELECT (SELECT count(*) FROM plays WHERE item LIKE 'film%gate') + (SELECT count(*) FROM sittings WHERE item LIKE 'film%gate') + (SELECT count(*) FROM fetches WHERE item LIKE 'film%gate') + (SELECT count(*) FROM trakt_outbox) AS n")[0].n;
  // What their server is asked (a person's setup, or AIOStreams, as a Jellyfin server), since a given point.
  const served = since => fake.asked.slice(since).filter(call => call.includes(' /jellyfin/'));
  // What a paused person's app is offered, wherever it looks: the one version, named with the message, playing the clip.
  const offered = sources => {
    assert.equal(sources.length, 1); const [gate] = sources;
    assert.deepEqual([gate.Id, gate.Name, gate.Path, gate.DirectStreamUrl, gate.Protocol, gate.IsRemote, gate.Container, gate.SupportsDirectPlay, gate.RunTimeTicks], [GATE, SAYS.replace('. ', '.\n'), CLIP, CLIP, 'Http', true, 'mp4', true, clipsMade.clips.gate.seconds * 1e7]);
    assert.equal(clipsMade.clips.gate.seconds, 6);
    assert.deepEqual(gate.MediaStreams.map(stream => [stream.Type, stream.Codec, stream.Index]), [['Video', 'h264', 0], ['Audio', 'aac', 1]]);
    assert.deepEqual([gate.MediaStreams[0].Width, gate.MediaStreams[0].Height], [1280, 720]);
  };
  const gated = async app => {
    await new Promise(done => setTimeout(done, 500)); const asked = fake.asked.length, before = noted();
    for (const path of ['/Items/film-gate/PlaybackInfo?UserId=x', '/Items/film-gate/MediaSources']) {const got = await ask(app, 'GET', path); assert.equal(got.status, 200, path); offered(got.body.MediaSources); assert.equal(got.cache, 'no-store');}
    const info = await ask(app, 'POST', `/Items/film-gate/PlaybackInfo?UserId=${app.me}`, {DeviceProfile: {}, MediaSourceId: 'src10000000000000000000000000000'}); offered(info.body.MediaSources);
    // Playing it, however the app asks (a whole-file play cannot be told from a download as it is asked for): the clip.
    for (const path of [`/Videos/film-gate/stream?static=true&MediaSourceId=${GATE}&PlaySessionId=${info.body.PlaySessionId}`, '/Videos/film-gate/stream.mp4?Static=true', '/Videos/film-gate/stream']) {const got = await ask(app, 'GET', path); assert.deepEqual([got.status, got.location], [302, CLIP], path);}
    // A download stays a plain refusal, so nobody keeps the clip as the film; so does any other way of playing it.
    for (const path of ['/Items/film-gate/Download', '/Items/film-gate/File', '/Videos/film-gate/master.m3u8', '/Audio/film-gate/stream']) {const got = await ask(app, 'GET', path); assert.deepEqual([got.status, got.body?.Message], [403, SAYS], path);}
    // Its intro times: none. Its reports: answered, and dropped.
    assert.deepEqual((await ask(app, 'GET', '/MediaSegments/film-gate')).body.Items, []);
    for (const [path, ticks] of [['/Sessions/Playing', 0], ['/Sessions/Playing/Progress', 4e7], ['/Sessions/Playing/Stopped', 8e7]]) assert.equal((await ask(app, 'POST', path, {ItemId: 'film-gate', MediaSourceId: GATE, PlaySessionId: info.body.PlaySessionId, PositionTicks: ticks, PlayMethod: 'DirectPlay'})).status, 204, path);
    assert.equal((await ask(app, 'POST', '/Sessions/Playing/Ping?playSessionId=x')).status, 204);
    // A report of something else from a paused app is dropped the same way.
    assert.equal((await ask(app, 'POST', '/Sessions/Playing', {ItemId: 'film-9', PositionTicks: 0})).status, 204);
    await new Promise(done => setTimeout(done, 1500));
    assert.deepEqual(served(asked), [], 'nothing asked of their server'); assert.equal(noted(), before, 'nothing noted');
    // The title's own details come from their server (its name, its art), with the gate as its only version; a show has none.
    const details = await ask(app, 'GET', `/Users/${app.me}/Items/film-gate`); assert.equal(details.body.Name, 'Lantern Road'); offered(details.body.MediaSources);
    assert.deepEqual(details.body.MediaStreams.map(stream => stream.Codec), ['h264', 'aac']);
    assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/film-9`)).body.MediaSources.length, 1, 'a film whose details list no versions is offered the gate too');
    assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/elsewhere`)).body.MediaSources, undefined, 'something that does not play is offered nothing');
    return info.body.PlaySessionId;
  };
  // The person paused.
  await person(true);
  const play = await gated(await signIn()); assert.match(play, /^6a7e00006a7e0000[0-9a-f]{16}$/);
  await idle();
  // Not paused: the versions their server has, played from there.
  await person(false);
  const back = await signIn(), asked = fake.asked.length;
  const versions = await ask(back, 'POST', `/Items/film-gate/PlaybackInfo?UserId=${back.me}`, {DeviceProfile: {}});
  assert.deepEqual(versions.body.MediaSources.map(source => source.Name).sort(), ['1080p', '2160p']);
  assert.deepEqual((await ask(back, 'GET', `/Users/${back.me}/Items/film-gate`)).body.MediaSources.map(source => source.Name).sort(), ['1080p', '2160p']);
  const played = await ask(back, 'GET', '/Videos/film-gate/stream?MediaSourceId=src00000000000000000000000000000'); assert.deepEqual([played.status, played.location], [200, null]);
  assert.ok(served(asked).some(call => call.endsWith('/Items/film-gate/PlaybackInfo')) && served(asked).some(call => call.endsWith('/Videos/film-gate/stream')));
  // An app still on the gate's version after the pause ended: the clip again, and its reports dropped; never their server.
  const still = fake.asked.length;
  const again = await ask(back, 'GET', `/Videos/film-gate/stream?MediaSourceId=${GATE}`); assert.deepEqual([again.status, again.location], [302, CLIP]);
  assert.equal((await ask(back, 'POST', '/Sessions/Playing/Stopped', {ItemId: 'film-gate', MediaSourceId: GATE, PositionTicks: 8e7})).status, 204);
  assert.equal((await ask(back, 'POST', '/Sessions/Playing/Progress', {ItemId: 'film-gate', PlaySessionId: play, PositionTicks: 4e7})).status, 204);
  await new Promise(done => setTimeout(done, 1000));
  assert.deepEqual(served(still), []); assert.equal(sql("SELECT count(*) AS n FROM fetches WHERE item LIKE 'film%gate'")[0].n, 0);
  // The whole group paused behaves the same.
  await group(true);
  await gated(await signIn());
  await group(false);
  assert.equal((await ask(await signIn(), 'POST', '/Items/film-gate/PlaybackInfo', {})).body.MediaSources.length, 2);
  // The apps signed in here leave again, so the tests after see Ada's devices as they were.
  for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE person = 'ada' AND device = 'gate-${n}'`);
  sql("DELETE FROM plays WHERE item = 'film-gate'"); sql("DELETE FROM fetches WHERE item = 'filmgate'"); sql("DELETE FROM sittings WHERE item = 'film-gate'");
});
/* Leaving the hub (worker/api.ts, leave and back; src/graph.ts, `left` and `back`). */
test('leaving: only the member leaves, from their own page; at once their apps are signed out with a new app password and nothing plays, and nothing of theirs is deleted; their page says only that they left; brought back, they play once their apps sign in again; removed after leaving, they are gone as anyone removed', async () => {
  const at = `/h/${hub.code}`, LEFT_SAID = 'You left this hub. The manager can bring you back.';
  const signIn = async (name, pw, device) => {const got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: name, Pw: pw}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); return {status: got.status, auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body?.AccessToken}"`};};
  const asks = async (app, path) => (await fetch(`${BASE}${at}${path}`, {method: 'POST', headers: {'content-type': 'application/json', authorization: app.auth}, body: '{}'})).status;
  // What is kept of hers, which leaving deletes none of: Activity, her history, her sign-in and setups, her rows.
  const kept = () => sql("SELECT (SELECT count(*) FROM plays WHERE person = 'ada') AS plays, (SELECT count(*) FROM sittings WHERE person = 'ada') AS sittings, (SELECT count(*) FROM fetches WHERE person = 'ada') AS fetches, (SELECT count(*) FROM watchlist_taps WHERE person = 'ada') AS taps, (SELECT count(*) FROM rows_cache WHERE person = 'ada') AS rows, (SELECT group_concat(kind) FROM (SELECT kind FROM secrets WHERE owner = 'ada' ORDER BY kind)) AS secrets, (SELECT count(*) FROM person_passkeys WHERE person = 'ada') AS passkeys")[0];
  // (The sign-ins refused below are wrong guesses as far as the brake goes: given back at the end, so the tests after have theirs.)
  const restore = givenBack(), app = await signIn('ada-l', player, 'leave-1'); assert.equal(app.status, 200); assert.equal(await asks(app, '/Items/film-gate/PlaybackInfo'), 200); await idle();
  const before = kept(), had = sql("SELECT * FROM devices WHERE person = 'ada' AND device NOT LIKE 'leave-%'");
  // Only she leaves, from a page of her own: not the manager, for her or anyone.
  for (const [who, id] of [[owner, 'ada'], [owner, 'ben'], [guest, 'ben']]) assert.equal((await who('POST', `/api/people/${id}/leave`, {})).status, 403, id);
  assert.match((await owner('POST', '/api/people/ada/leave', {})).body.message, /^Only Ada L can leave the hub/);
  assert.equal((await guest('POST', '/api/people/ada/leave', {})).status, 200);
  // At once: her app is signed out, the app password it used opens nothing, nor does the new one while she is away (the gate Pause playing
  // goes by, and no sign-in at all).
  assert.equal(await asks(app, '/Items/film-gate/PlaybackInfo'), 401); assert.equal(sql("SELECT count(*) AS n FROM devices WHERE person = 'ada'")[0].n, 0);
  const now = (await owner('GET', '/api/people/ada/signin')).body.password; assert.notEqual(now, player);
  assert.equal((await signIn('ada-l', player, 'leave-2')).status, 401); assert.equal((await signIn('ada-l', now, 'leave-3')).status, 401);
  // Nothing of hers is deleted, and she is noted as away (in a backup too: worker/backup.ts).
  assert.deepEqual(kept(), {...before, secrets: before.secrets}); assert.ok(sql("SELECT left_at FROM people WHERE id = 'ada'")[0].left_at > 0);
  // Her page says only that she left: no group, Home, devices, accounts or the hub's settings, and nothing else answers her.
  const mine = (await guest('GET', '/api/state')).body;
  assert.deepEqual([mine.role, mine.personId, mine.hub.groups, mine.hub.rows, mine.hub.addons, mine.hub.hostUrl], ['person', 'ada', [], [], [], '']);
  assert.deepEqual(mine.hub.people.map(one => [one.id, one.name, one.left > 0, one.devices, one.rows]), [['ada', 'Ada L', true, [], null]]); assert.equal(mine.hub.jobs, undefined);
  for (const [method, path, body] of [['GET', '/api/activity'], ['GET', '/api/previews'], ['GET', '/api/people/ada/signin'], ['PUT', '/api/people/ada', {name: 'Ada L'}], ['POST', '/api/people/ada/rotate', {}], ['POST', '/api/people/ada/leave', {}], ['POST', '/api/people/ada/back', {}], ['POST', '/api/sync', {}], ['POST', '/api/lists', {link: 'x'}]]) {
    const got = await guest(method, path, body); assert.deepEqual([got.status, got.body?.message], [403, LEFT_SAID], `${method} ${path}`);
  }
  // The manager sees her as away; Bring back is theirs alone, and only for someone away.
  assert.ok((await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ada').left > 0);
  assert.equal((await owner('POST', '/api/people/ben/back', {})).status, 409);
  assert.equal((await owner('POST', '/api/people/ada/back', {})).status, 200); await idle();
  assert.equal(sql("SELECT left_at FROM people WHERE id = 'ada'")[0].left_at, 0); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ada').left, undefined);
  assert.equal((await owner('POST', '/api/people/ada/back', {})).status, 409);
  // Back: her page is whole again; her apps sign in with the new app password (the old one stays replaced), and play.
  const whole = (await guest('GET', '/api/state')).body.hub; assert.deepEqual(whole.groups.map(group => group.id), ['family']); assert.equal(whole.people[0].left, undefined);
  assert.equal((await signIn('ada-l', player, 'leave-4')).status, 401);
  const again = await signIn('ada-l', now, 'leave-5'); assert.equal(again.status, 200); assert.equal(await asks(again, '/Items/film-gate/PlaybackInfo'), 200);
  // (Her apps from before back as they were, so the tests after see her devices as they were.)
  const value = one => one === null ? 'NULL' : typeof one === 'number' ? one : `'${String(one).replaceAll("'", "''")}'`;
  for (const row of had) sql(`INSERT OR IGNORE INTO devices (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(value).join(', ')})`);
  player = now; restore(); sql("DELETE FROM attempts WHERE key LIKE 'app:%:ada-l'"); sql("DELETE FROM devices WHERE person = 'ada' AND device LIKE 'leave-%'"); sql("DELETE FROM plays WHERE item = 'film-gate'"); sql("DELETE FROM fetches WHERE item = 'filmgate'"); sql("DELETE FROM sittings WHERE item = 'film-gate'");
  // Removed after leaving: gone as anyone removed is, her page with her.
  const cy = client(), base = {groupId: 'family', rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  assert.equal((await owner('PUT', '/api/people/cy', {...base, name: 'Cy'})).status, 200);
  const token = (await owner('GET', '/api/people/cy/signin')).body.link.split('/join/')[1];
  assert.equal((await cy('POST', '/api/join', {token, password: 'cy own password'})).status, 200); assert.equal((await cy('POST', '/api/people/cy/leave', {})).status, 200);
  assert.equal((await cy('GET', '/api/state')).body.hub.people[0].left > 0, true);
  assert.equal((await owner('DELETE', '/api/people/cy')).status, 200); await idle();
  assert.deepEqual(sql("SELECT count(*) AS n FROM people WHERE id = 'cy'"), [{n: 0}]); assert.equal((await cy('GET', '/api/state')).status, 401);
});
test('a film whose server has no skip markers gets IntroDB’s, asked by its IMDb id alone (read from its own id, nothing else asked) and kept for everyone; a film with its own, an episode, a film known only by TMDB, any other id and a failed or slow ask keep the server’s answer', async () => {
  const at = `/h/${hub.code}`, device = 'skips-1';
  const got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200);
  const token = got.body.AccessToken, auth = `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${token}"`, uuid = [...fake.homes].find(([, home]) => home === playerOf('Ada L'))[0], seen = new Set();
  // Each ask: the answer, how long it took, and what her server (or AIOStreams') was asked: the app's own request and nothing
  // more, as the film is known by its id alone.
  const segments = async (id, query = '') => {
    seen.add(id.toLowerCase().replace(/-/g, '')); await idle(); const asked = fake.asked.length, began = Date.now(), answer = await fetch(`${BASE}${at}/MediaSegments/${id}${query}`, {headers: {authorization: auth}});
    const out = {status: answer.status, body: await answer.json(), took: Date.now() - began}; await idle();
    assert.deepEqual(fake.asked.slice(asked).filter(call => call.includes(' /jellyfin/')), [`GET /jellyfin/${uuid}/MediaSegments/${id}`], 'no other upstream call');
    return out;
  };
  const kept = film => sql(`SELECT marks, result, until - unixepoch() AS left FROM film_skips WHERE film = '${film}'`)[0];
  const days = n => [n * 86400 - 60, n * 86400 + 5];
  const md5 = text => createHash('md5').update(text).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  fake.introdb.length = 0; fake.introdbMode = 'ok'; sql('DELETE FROM film_skips');
  // Iron Man: its server has none; IntroDB's credits become the Outro, shaped as AIOMetadata shapes an episode's (its id the MD5
  // of the title's bare id and the kind, both ids dashed, ticks). IntroDB's stray intro row (inside the credits) is left out.
  const IRON = pack('movie', 'tt0371746'), first = await segments(IRON);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {Items: [{Id: md5(`${IRON.replace(/-/g, '')}|Outro`), ItemId: IRON, Type: 'Outro', StartTicks: 7038000 * 1e4, EndTicks: 7540000 * 1e4}], TotalRecordCount: 1, StartIndex: 0});
  assert.equal(fake.introdb.length, 1);
  // What IntroDB was sent: the film's IMDb id and that it is a film, nothing else. No sign-in, cookie, hub, person or device.
  for (const call of fake.introdb) {
    const sent = new URL(call.url, UP);
    assert.equal(call.method, 'GET'); assert.equal(sent.pathname, '/introdb/segments'); assert.deepEqual([...sent.searchParams], [['imdb_id', 'tt0371746'], ['is_movie', 'true']]);
    assert.equal(call.headers['user-agent'], 'AIOHub/1.0');
    // (Cloudflare adds `cf-worker`, the site's domain, to every request a Worker makes; PRIVACY.md says so.)
    assert.deepEqual(Object.keys(call.headers).filter(name => !['host', 'accept', 'user-agent', 'cf-worker', 'accept-encoding', 'connection'].includes(name)), []);
    const {'cf-worker': _, ...chosen} = call.headers, text = JSON.stringify(chosen).toLowerCase();
    for (const word of [hub.code, 'ada', device, token, IRON, uuid, 'aiom-token', String(PORT)]) assert.ok(!text.includes(String(word).toLowerCase()), `nothing of who asked goes with it (${word})`);
  }
  let row = kept('tt0371746');
  assert.deepEqual([row.result, JSON.parse(row.marks)], ['found', [{type: 'Outro', startMs: 7038000, endMs: 7540000}]]); assert.ok(row.left > days(30)[0] && row.left < days(30)[1], `kept 30 days (${row.left} s)`);
  assert.equal(sql("SELECT count(*) AS n FROM film_skips WHERE film LIKE '%ada%' OR marks LIKE '%ada%'")[0].n, 0);
  // Asked again (by anyone): the kept markers, with no call to IntroDB. Strand's ids come without dashes: the same film.
  assert.deepEqual((await segments(IRON)).body, first.body); assert.equal(fake.introdb.length, 1, 'the second ask is answered from what was kept');
  assert.deepEqual((await segments(IRON.replace(/-/g, ''))).body.Items.map(item => [item.Id, item.ItemId]), [[first.body.Items[0].Id, IRON]]); assert.equal(fake.introdb.length, 1);
  // The Odyssey: an intro row at the start and a credits row give the Outro alone (IntroDB documents only credits for films, and
  // film intro rows are stray). Only the kinds the app asked for when it names them: none, asking for intros.
  const ODYSSEY = pack('movie', 'tt33764258'), odyssey = await segments(ODYSSEY);
  assert.deepEqual(odyssey.body.Items.map(item => [item.Type, item.StartTicks, item.EndTicks, item.ItemId]), [['Outro', 9941182e4, 10355679e4, ODYSSEY]]);
  assert.deepEqual((await segments(ODYSSEY, '?includeSegmentTypes=Outro')).body.Items.map(item => item.Type), ['Outro']);
  assert.deepEqual((await segments(ODYSSEY, '?includeSegmentTypes=Intro,Recap')).body.Items, []);
  // A scene inside the credits: the Outro ends where it starts, so skipping the credits never skips it. Its recap row is left out too.
  assert.deepEqual((await segments(pack('movie', 'tt0000010'))).body.Items.map(item => [item.Type, item.StartTicks, item.EndTicks]), [['Outro', 6000000e4, 6200000e4]]);
  // IntroDB has nothing for a film: the server's empty answer, and "none" kept for 7 days, so the next ask calls nobody.
  let calls = fake.introdb.length;
  assert.deepEqual((await segments(pack('movie', 'tt0000001'))).body, {Items: [], TotalRecordCount: 0, StartIndex: 0}); assert.equal(fake.introdb.length, calls + 1);
  row = kept('tt0000001'); assert.deepEqual([row.result, row.marks], ['none', '[]']); assert.ok(row.left > days(7)[0] && row.left < days(7)[1], `kept 7 days (${row.left} s)`);
  assert.deepEqual((await segments(pack('movie', 'tt0000001'))).body.Items, []); assert.equal(fake.introdb.length, calls + 1, 'none is kept');
  // Left as the server answered, with nothing asked of IntroDB: a film whose server has markers of its own, an episode, a show,
  // a film known only by its TMDB id (IntroDB takes IMDb ids), and an id that is not AIOMetadata's.
  calls = fake.introdb.length;
  assert.deepEqual((await segments(pack('movie', 'tt0000004'))).body, {Items: TITLES[pack('movie', 'tt0000004')].Segments, TotalRecordCount: 1, StartIndex: 0});
  for (const id of [pack('episode', 'tt0000005', 1, 1), pack('series', 'tt0000005'), pack('movie', 424242), 'plain-film']) assert.deepEqual((await segments(id)).body.Items, [], id);
  assert.equal(fake.introdb.length, calls); assert.equal(sql('SELECT count(*) AS n FROM film_skips')[0].n, 4);
  // IntroDB failing, or slower than two seconds: the server's empty answer straight away, and the failure kept for 3 days.
  fake.introdbMode = 'fail';
  const failed = await segments(pack('movie', 'tt0000002')); assert.deepEqual([failed.status, failed.body.Items], [200, []]); assert.equal(fake.introdb.length, calls + 1);
  fake.introdbMode = 'slow';
  const slow = await segments(pack('movie', 'tt0000003')); assert.deepEqual([slow.status, slow.body.Items], [200, []]); assert.ok(slow.took < 3000, `answered in ${slow.took} ms`);
  fake.introdbMode = 'ok';
  for (const film of ['tt0000002', 'tt0000003']) {row = kept(film); assert.deepEqual([row.result, row.marks], ['failed', '[]'], film); assert.ok(row.left > days(3)[0] && row.left < days(3)[1], `kept 3 days (${row.left} s)`);}
  calls = fake.introdb.length; assert.deepEqual((await segments(pack('movie', 'tt0000002'))).body.Items, []); assert.equal(fake.introdb.length, calls, 'a failure is not asked again at once');
  sql(`DELETE FROM devices WHERE person = 'ada' AND device = '${device}'`); sql(`DELETE FROM fetches WHERE item IN (${[...seen].map(item => `'${item}'`).join(', ')})`);
});
test('someone whose own setup AIOMetadata will not make signs in through AIOStreams until it does: one kept sign-in, renewed once when refused, never in a loop', async () => {
  const at = `/h/${hub.code}`, app = (token, device = 'c1') => ({authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`});
  const kinds = () => sql("SELECT kind FROM secrets WHERE owner = 'cy' AND kind LIKE 'upstream%'").map(row => row.kind);
  // Cy is added while AIOMetadata refuses to make anyone a setup. The sync says so, and nothing else is held up.
  fake.refusePlayers = true;
  assert.equal((await owner('PUT', '/api/people/cy', {name: 'Cy', groupId: 'family', rows: null, settings: {}, can: {arrange: true, add: false, playback: false}, trakt: false, lists: false})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'partial', message: 'AIOMetadata refused the Home setup. Check the TMDB and MDBList keys under Hub, Home.'});
  // So the hub's AIOStreams setup keeps a user for him, and only for him: nobody is left unable to sign in. Nothing he plays is recorded there.
  assert.equal(playerOf('Cy'), undefined); assert.deepEqual(kinds(), ['upstream']);
  assert.deepEqual(players().jellyfin.personas.map(user => [user.id, user.name, user.trackers]), [['cy', 'Cy', []]]);
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'cy').ready, true);
  const pass = (await owner('GET', '/api/people/cy/signin')).body.password, before = fake.signIns;
  const first = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'Cy', Pw: pass}, app());
  assert.equal(first.status, 200); assert.equal(first.body.User.Name, 'Cy'); assert.match(first.body.AccessToken, /^hub/); assert.notEqual(first.body.User.Id, 'upstream-user-id'); assert.equal(fake.upSignIns, 1);
  const second = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: ' cy ', Pw: pass}, app('', 'c2'));
  assert.equal(second.status, 200); assert.equal(fake.upSignIns, 1, 'a second app must not sign in to AIOStreams again');
  const me = await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken));
  assert.equal(me.status, 200); assert.equal(me.body.Id, first.body.User.Id); assert.equal(me.body.Via, `${BASE}${at}/thing`);
  // AIOStreams stops accepting the kept sign-in: the hub renews it once and the app never notices.
  fake.upValid = 'rotated-away';
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken))).status, 200); assert.equal(fake.upSignIns, 2);
  // The other app, still holding the old one in memory, picks up the renewed sign-in without making another.
  assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(second.body.AccessToken, 'c2'))).status, 200); assert.equal(fake.upSignIns, 2);
  // AIOStreams refuses everything: the hub passes the refusal on and stops after its allowance instead of signing in on every request.
  fake.refuseAll = true;
  for (let i = 0; i < 8; i++) assert.equal((await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken))).status, 401);
  assert.ok(fake.upSignIns <= 3, `signed in to AIOStreams ${fake.upSignIns} times`); fake.refuseAll = false; assert.equal(fake.signIns, before, 'nobody’s own setup was asked');
  // AIOMetadata makes setups again: the next sync gives him his own, its sign-in replaces the AIOStreams one, and the sync after
  // takes his user out of AIOStreams. His app, signed in before, carries on with the token it has.
  fake.refusePlayers = false;
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(playerOf('Cy').config.jellyfinUserName, 'Cy'); assert.deepEqual(kinds(), ['upstream-aiom']);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.deepEqual(players().jellyfin.personas, []);
  // (The hub remembers which server an app is on for twenty seconds, so the app is asked after once that has passed.)
  let moved; for (let i = 0; i < 60 && fake.signIns === before; i++) {moved = await stranger('GET', `${at}/Users/Me`, undefined, app(first.body.AccessToken)); if (fake.signIns === before) await new Promise(done => setTimeout(done, 500));}
  assert.equal(moved.status, 200); assert.equal(moved.body.Id, first.body.User.Id); assert.equal(fake.signIns, before + 1, 'one sign-in to his own setup'); assert.equal(fake.upSignIns, 2);
  // Removed again, his setup goes with him.
  assert.equal((await owner('DELETE', '/api/people/cy')).status, 200); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(playerOf('Cy'), undefined); assert.equal(fake.homes.size, 3);
});
test('what a group or a person changes for themselves reaches the players as their own short list of changes', async () => {
  const hub = (await owner('GET', '/api/state')).body.hub, group = hub.groups[0], ben = hub.people.find(person => person.id === 'ben');
  // The group prefers smaller files and turns one source off; Ben, in it, wants the best quality and a spare source on.
  assert.equal((await owner('PUT', `/api/groups/${group.id}`, {name: group.name, rows: group.rows, settings: {quality: 'saver', maxSizeGb: 8, sources: ['library', 'comet', 'meteor']}, v: group.v})).status, 200);
  assert.equal((await owner('PUT', '/api/people/ben', {name: ben.name, groupId: ben.groupId, rows: ben.rows, settings: {quality: 'best', sources: ['library', 'comet', 'meteor', 'torz']}, can: ben.can, trakt: false, lists: false, v: ben.v})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  // A person's streams come from one address, and an address names one list of changes: so each person has one, holding everything
  // that differs from the hub for them, their group's changes and their own together. Ada's is the group's; Ben's is the group's
  // with his own on top.
  const setup = players(), of = id => setup.variants.find(item => item.id === id).script.split('\n');
  assert.deepEqual(setup.variants.map(item => item.id).sort(), ['hub-c-ada', 'hub-c-ben']);
  assert.ok(!of('hub-c-ada').some(line => line.startsWith('set excludedResolutions = ["'))); // Data saver lets any resolution through when the file is small.
  assert.ok(of('hub-c-ada').some(line => line.startsWith('set bitrate = ') && line.includes('"2160p":{"movies":[800000,4000000]'))); assert.ok(of('hub-c-ada').includes('set size.global = {"movies":[0,3000000000],"series":[0,1500000000],"anime":[0,1500000000]}'));
  assert.ok(of('hub-c-ada').includes('disable presets[type="torrentio"]')); assert.ok(!of('hub-c-ada').some(line => line.includes('manifestUrl')));
  assert.ok(!of('hub-c-ben').some(line => line.startsWith('set excludedResolutions'))); assert.ok(of('hub-c-ben').includes('enable presets[type="stremthruTorz"]')); assert.ok(of('hub-c-ben').includes('disable presets[type="torrentio"]'), 'the group’s change, in his own list');
  // Best has no size cap of its own, so his files go up to the group's own limit.
  assert.ok(of('hub-c-ben').includes('set size.global = {"movies":[0,8000000000],"series":[0,8000000000],"anime":[0,8000000000]}'));
  // Data saver keeps files in a small bitrate band and prefers HEVC and AV1. Ben is on Best, as the hub is, so for him neither
  // is changed at all: his list is worked out against the hub, never against the group.
  assert.ok(of('hub-c-ada').includes('set preferredEncodes = ["HEVC","AV1"]')); assert.ok(of('hub-c-ada').some(line => line.startsWith('set bitrate = {"useMetadataRuntime":true')));
  assert.ok(!of('hub-c-ben').some(line => line.startsWith('set preferredEncodes') || line.startsWith('set bitrate')));
  // Each person's streams are asked for through the address that names their list; AIOStreams keeps no user to hang one on.
  for (const [name, id] of [['Ada L', 'ada'], ['Benjamin', 'ben']]) assert.deepEqual(await streamedBy(name), [`GET /stremio/cfg-1/${encodeURIComponent('enc+pw/1')}/v/hub-c-${id}/stream/movie/tt0000001.json`]);
  assert.deepEqual(setup.jellyfin.personas, []);
  // The spare source is in the setup, switched off for everyone else; the hub's own defaults are untouched.
  assert.equal(setup.presets.find(item => item.type === 'stremthruTorz').enabled, false); assert.deepEqual(setup.excludedResolutions, []);
  // A content limit, subtitles in another language and a source added by its link also travel. The limit is set on each person's
  // own setup, with the rows for children; the group gets a setup too, used by no app, which is the Home someone in it starts with
  // (one more setup).
  const mid = (await owner('GET', '/api/state')).body.hub, family = mid.groups[0], before = fake.homes.size;
  assert.equal(groupHomes().length, 0);
  assert.equal((await owner('PUT', '/api/hub', {...mid, addons: [...mid.addons, {id: 'custom-9x', name: 'example.org', note: 'Added by link.', custom: true, url: 'http://example.org/manifest.json'}]})).status, 400);
  assert.equal((await stranger('POST', '/api/addon-name', {url: 'https://example.org/manifest.json'})).status, 401);
  assert.equal((await owner('POST', '/api/addon-name', {url: 'http://example.org/manifest.json'})).status, 400);
  assert.equal((await owner('POST', '/api/addon-name', {url: 'https://example.org/not-manifest'})).status, 400);
  assert.equal((await owner('PUT', '/api/hub', {...mid, addons: [...mid.addons, {id: 'custom-9x', name: 'example.org', note: 'Added by link.', custom: true, url: 'https://example.org/manifest.json'}], defaults: {...mid.defaults, sources: [...mid.defaults.sources, 'custom-9x']}})).status, 200);
  assert.equal((await owner('PUT', `/api/groups/${family.id}`, {name: family.name, rows: family.rows, settings: {...family.settings, limit: 'kids', subtitles: ['French', 'Portuguese']}, v: family.v})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(fake.homes.size, before + 1); assert.equal(groupHomes().length, 1);
  const wider = players(), extra = wider.presets.find(item => item.options.manifestUrl === 'https://example.org/manifest.json');
  assert.equal(extra.enabled, true); assert.deepEqual(extra.options.resources, ['stream']); assert.match(extra.instanceId, /^x[a-z0-9]+$/);
  const lines = wider.variants.find(item => item.id === 'hub-c-ada').script.split('\n');
  for (const name of ['Ada L', 'Benjamin']) {assert.equal(playerOf(name).config.ageRating, 'PG', name); assert.equal(playerOf(name).config.allowUnratedContent, false, name);}
  assert.equal(groupHomes()[0].config.ageRating, 'PG'); assert.ok(!lines.some(line => line.includes('contentrating') || line.includes('manifestUrl')));
  assert.ok(lines.includes('set presets[type="opensubtitles-v3-plus"].options.language = ["fr","pt-pt","pt-br"]'));
  // The hub's own Home is under no limit.
  assert.equal(hubHome().config.ageRating, undefined); assert.equal(hubHome().config.allowUnratedContent, undefined);
  // Taking the source away again takes its entry out of the setup.
  const later = (await owner('GET', '/api/state')).body.hub;
  assert.equal((await owner('PUT', '/api/hub', {...later, addons: later.addons.filter(item => item.id !== 'custom-9x'), defaults: {...later.defaults, sources: later.defaults.sources.filter(item => item !== 'custom-9x')}})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.ok(!players().presets.some(item => item.options.manifestUrl === 'https://example.org/manifest.json'));
  // The group switches a row off on its Home: it reaches the group's setup and whoever in the group has not changed that row (Ben, and
  // Ada, whose own changes are of other rows: learned:D-HM-1), with no setup more. Following the defaults again removes the group's setup.
  const rows = hub.rows.map(row => row.id === 'top-movies' ? {...row, on: false} : row), saved = (await owner('GET', '/api/state')).body.hub.groups[0];
  // (A person's is the hub's row, not sent while off; the hub's own setup and a group's, used by no app, keep AIOMetadata's, off in place.)
  const top = home => home.config.catalogs.find(row => /^(tmdb\.top_rated|custom\.aiohub_rows\.movie\.top_rated)$/.test(row.id) && row.type === 'movie')?.enabled ?? false;
  assert.deepEqual([top(groupHomes()[0]), top(playerOf('Benjamin')), top(playerOf('Ada L')), top(hubHome())], [true, true, true, true]);
  assert.equal((await owner('PUT', `/api/groups/${group.id}`, {name: group.name, rows, settings: saved.settings, v: saved.v})).status, 200);
  const homes = fake.homes.size; assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(fake.homes.size, homes);
  assert.deepEqual([top(groupHomes()[0]), top(playerOf('Benjamin')), top(playerOf('Ada L')), top(hubHome())], [false, false, false, true]);
  assert.ok(!players().variants.some(item => item.script.includes('manifestUrl')));
  const again = (await owner('GET', '/api/state')).body.hub.groups[0];
  assert.equal((await owner('PUT', `/api/groups/${group.id}`, {name: group.name, rows: null, settings: {}, v: again.v})).status, 200);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(fake.homes.size, homes - 1, 'the group’s'); assert.equal(groupHomes().length, 0);
  // Ada changes nothing now, so she has no list; Ben's holds his own two sources.
  assert.deepEqual(players().variants.map(item => item.id).sort(), ['hub-c-ben']);
  assert.deepEqual(await streamedBy('Ada L'), [`GET /stremio/cfg-1/${encodeURIComponent('enc+pw/1')}/stream/movie/tt0000001.json`]); assert.equal(playerOf('Ada L').config.ageRating, 'None');
});
/* Each quality as AIOStreams holds it (learned:D-QL-1). Balanced lets 4K in at its own ceiling, after 1080p and 1440p, and its search
   counts only those two toward the five that stop it early, so it never stops on 4K alone before a 1080p from a slower source.
   Data saver and Balanced leave out a Dolby Vision file with no HDR; Best keeps everything as it was. */
test('each quality as AIOStreams holds it: Balanced lets 4K in after 1080p at its own bitrate and waits for its 1080p, Dolby Vision with no HDR left out but on Best', async () => {
  const was = (await owner('GET', '/api/state')).body.hub, ben = () => was.people.find(person => person.id === 'ben');
  assert.equal(was.defaults.search, 'balanced'); assert.equal(was.defaults.maxSizeGb, 25);
  const counts = setup => /count\(cached\(resolution\(totalStreams,([^)]*)\)\)\) >= 5/.exec(setup.dynamicAddonFetching.condition)?.[1];
  const as = async quality => {
    const now = (await owner('GET', '/api/state')).body.hub;
    assert.equal((await owner('PUT', '/api/hub', {...now, defaults: {...now.defaults, quality}})).status, 200);
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); return players();
  };
  try {
    const balanced = await as('balanced');
    assert.deepEqual(balanced.excludedResolutions, [], 'no resolution left out');
    assert.deepEqual(balanced.preferredResolutions, ['1080p', '1440p', '2160p', '720p', '576p', '480p', '360p', '240p', '144p', 'Unknown'], '4K after 1080p and 1440p, before 720p');
    assert.deepEqual(balanced.bitrate.resolution['2160p'], {movies: [1e6, 12e6], series: [0.8e6, 10e6]}, 'Balanced’s own ceiling, its 1080p floors');
    assert.deepEqual(balanced.bitrate.global, {movies: [0.6e6, 12e6], series: [0.5e6, 10e6]}); assert.deepEqual(balanced.bitrate.resolution['1080p'], {movies: [1e6, 10e6], series: [0.8e6, 8e6]});
    assert.deepEqual([balanced.size.global.movies, balanced.size.global.series], [[0, 15e9], [0, 6e9]], 'the same size caps');
    assert.deepEqual(balanced.excludedVisualTags, ['DV Only']);
    assert.equal(counts(balanced), "'1440p','1080p'", 'five cached at 1080p or 1440p, never 4K, stop the search early');
    assert.deepEqual(balanced.sortCriteria.global.map(item => item.key).slice(0, 3), ['library', 'cached', 'resolution']);
    const saver = await as('saver');
    assert.deepEqual(saver.excludedResolutions, []); assert.deepEqual(saver.preferredResolutions.slice(0, 6), ['2160p', '1440p', '1080p', '720p', '576p', '480p']);
    assert.deepEqual(saver.excludedVisualTags, ['DV Only']); assert.equal(counts(saver), "'2160p','1440p','1080p'", 'as before');
    assert.deepEqual(saver.bitrate.resolution['2160p'], {movies: [0.8e6, 4e6], series: [0.8e6, 4e6]});
    const best = await as('best');
    assert.deepEqual(best.excludedResolutions, []); assert.deepEqual(best.preferredResolutions.slice(0, 4), ['2160p', '1440p', '1080p', '720p']);
    assert.deepEqual(best.excludedVisualTags, [], 'Best keeps Dolby Vision files'); assert.equal(counts(best), "'2160p','1440p','1080p'", 'as before');
    assert.deepEqual(best.bitrate.resolution['2160p'], {movies: [1e6, 40e6], series: [1e6, 30e6]});
    // A person's own Balanced, on a hub on Best: their list of changes says each difference.
    const him = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
    assert.equal((await owner('PUT', '/api/people/ben', {name: him.name, groupId: him.groupId, rows: him.rows, settings: {...him.settings, quality: 'balanced'}, can: him.can, trakt: false, lists: false, v: him.v})).status, 200);
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
    const lines = players().variants.find(item => item.id === 'hub-c-ben').script.split('\n');
    assert.ok(lines.includes('set excludedVisualTags = ["DV Only"]'));
    assert.ok(lines.includes('set preferredResolutions = ["1080p","1440p","2160p","720p","576p","480p","360p","240p","144p","Unknown"]'));
    assert.ok(!lines.some(line => line.startsWith('set excludedResolutions')), 'nothing left out on either');
    assert.ok(lines.some(line => line.startsWith('set bitrate = ') && line.includes('"2160p":{"movies":[1000000,12000000],"series":[800000,10000000]}')));
    assert.ok(lines.some(line => line.startsWith('set dynamicAddonFetching = ') && line.includes("resolution(totalStreams,'1440p','1080p')")));
  } finally {
    const now = (await owner('GET', '/api/state')).body.hub, him = now.people.find(person => person.id === 'ben');
    assert.equal((await owner('PUT', '/api/hub', {...now, defaults: {...now.defaults, quality: was.defaults.quality}})).status, 200);
    const after = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
    assert.equal((await owner('PUT', '/api/people/ben', {name: him.name, groupId: him.groupId, rows: him.rows, settings: ben().settings, can: him.can, trakt: false, lists: false, v: after.v})).status, 200);
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  }
});

// A line break inside a condition of its own, true when the line it starts has something in it (below).
const BREAK = /\{([^{}\[\]"]+)\["\n"\|\|""\]\}/g;
/* The stream label (src/labels.json): the three ready-made ones and five streams as each shows them. The examples were rendered
   with AIOStreams' own formatter and copied in; the site has no formatter of its own, so this checks only their shape. (Every
   mix of what a stream has and lacks was run through that formatter too, when the labels were written: no stray separator, no
   blank line, never an empty first line.)
   The symbols Standard and Compact may carry: the three state marks, the five picture marks, 🎬 title, 📁 file name, 📦 size,
   ⏱️ length, 🎧 sound, and, in what an app shows, a flag for each language. Full is the label hubs started with (`fullWas`, to
   the letter), and all three end their first line with the same note on a file that holds two episodes or more. */
/* A stream source added by its link whose manifest says it can be configured (behaviorHints.configurable: true) offers Configure on Hub,
   Sources (src/settings.tsx); its new link, from its own page, replaces the old one through the same checks as adding one. */
test('a source’s manifest is read with its link in the body, never the address, and says whether the addon can be configured; its new link replaces the old one through the same checks, keeping its place and who has it on', async () => {
  const read = url => owner('POST', '/api/addon-name', {url}), one = 'https://tuned.example/setup-one/manifest.json', two = 'https://tuned.example/setup-two/manifest.json';
  assert.equal((await stranger('POST', '/api/addon-name', {url: one})).status, 401);
  assert.equal((await read('http://tuned.example/setup-one/manifest.json')).status, 400); assert.equal((await read('https://tuned.example/setup-one/configure')).status, 400);
  assert.deepEqual((await read(one)).body, {name: 'Tuned Streams', description: 'Made-up streams with a setup page.', configurable: true});
  assert.deepEqual((await read('https://plain.example/manifest.json')).body, {name: 'Plain Streams', description: 'Made-up streams with nothing to set up.', configurable: false}, 'only true is true');
  assert.deepEqual((await read('https://plain.example/gone/manifest.json')).body, {name: '', description: '', configurable: false}, 'not read: nothing said');
  assert.notEqual((await owner('GET', `/api/addon-name?url=${encodeURIComponent(one)}`)).status, 200, 'never by its address, which would be logged');
  assert.ok(fake.addonsAsked.includes('tuned.example/setup-one/manifest.json') && fake.addonsAsked.includes('plain.example/manifest.json'));
  // Added, on for the hub, then its new link in place of the old: the same source (its id), on as it was; a link that is not a manifest's refused.
  const was = (await owner('GET', '/api/state')).body.hub, id = 'custom-tuned';
  try {
    assert.equal((await owner('PUT', '/api/hub', {...was, addons: [...was.addons, {id, name: 'Tuned Streams', note: 'Made-up streams with a setup page.', custom: true, url: one}], defaults: {...was.defaults, sources: [...was.defaults.sources, id]}})).status, 200);
    const mid = (await owner('GET', '/api/state')).body.hub, swap = url => ({...mid, addons: mid.addons.map(addon => addon.id === id ? {...addon, url, note: 'Made-up streams, set up again.'} : addon)});
    assert.equal((await owner('PUT', '/api/hub', swap('https://tuned.example/setup-two/configure'))).status, 400);
    assert.equal((await owner('PUT', '/api/hub', swap(two))).status, 200);
    const after = (await owner('GET', '/api/state')).body.hub;
    assert.deepEqual(after.addons.filter(addon => addon.id === id).map(addon => [addon.url, addon.note]), [[two, 'Made-up streams, set up again.']]); assert.ok(after.defaults.sources.includes(id));
  } finally {const now = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...now, addons: was.addons, defaults: was.defaults});}
});
// A source's trouble (worker/addons.ts; learned:D-AD-2), through the Worker: checked through the stand-in, shown on the manager's state alone.
test('a stream source’s trouble is said to whoever runs the hub alone, by its name and in its own words, never with its link; a member is told nothing of it, nor any source’s link (learned:D-AD-2, D-AD-3)', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, id = 'custom-checked', url = 'https://checked.example/s3cret-token/manifest.json';
  const was = (await owner('GET', '/api/state')).body.hub, at = Math.floor(Date.now() / 1000);
  const stepAt = async time => assert.equal((await fetch(`${BASE}/api/__test/step?name=addons&time=${time * 1000}`, {method: 'POST'})).status, 200);
  try {
    assert.equal((await owner('PUT', '/api/hub', {...was, addons: [...was.addons, {id, name: 'Checked Streams', note: 'Made-up streams.', custom: true, url}], defaults: {...was.defaults, sources: [...was.defaults.sources, id]}})).status, 200);
    // Checked: its manifest, then the film; working, nothing is said anywhere.
    const from = fake.addonsAsked?.length ?? 0; await stepAt(at);
    assert.deepEqual(fake.addonsAsked.slice(from), ['checked.example/s3cret-token/manifest.json', 'checked.example/s3cret-token/stream/movie/tt0111161.json']);
    let mine = (await owner('GET', '/api/state')).body.hub; assert.equal(mine.addonTrouble, undefined); assert.equal(mine.jobs.addonsAt, at);
    // Its streams gone, two checks in a row: on the manager's state, by its id and name, since the first, in its own words.
    fake.addonAnswers = {'checked.example/s3cret-token/stream/movie/tt0111161.json': {streams: [{name: 'Checked', description: 'The film source changed. https://checked.example/s3cret-token/help'}]}};
    await stepAt(at + 900); assert.equal((await owner('GET', '/api/state')).body.hub.addonTrouble, undefined, 'one check is not trouble');
    await stepAt(at + 1800); mine = (await owner('GET', '/api/state')).body.hub;
    assert.deepEqual(mine.addonTrouble, [{id, name: 'Checked Streams', what: 'streams', since: at + 900, reason: 'The film source changed.'}]);
    assert.ok(!/checked\.example|s3cret/.test(JSON.stringify(mine.addonTrouble)), 'never its link');
    // A member: nothing of it, nor of the checks.
    const theirs = (await guest('GET', '/api/state')).body.hub; assert.equal(theirs.addonTrouble, undefined); assert.equal(theirs.jobs, undefined);
    assert.ok(!JSON.stringify(theirs).includes('The film source changed'));
    // Nor any source's link (learned:D-AD-3): each by its id, name and note alone. The manager's state still has it, for Configure.
    assert.deepEqual(theirs.addons.find(addon => addon.id === id), {id, name: 'Checked Streams', note: 'Made-up streams.', custom: true});
    assert.ok(theirs.addons.every(addon => !('url' in addon)) && !/checked\.example|s3cret/.test(JSON.stringify(theirs)), 'no link anywhere in a member’s state');
    assert.equal(mine.addons.find(addon => addon.id === id).url, url);
    // A page save that sends a source back without its link keeps the link it had.
    const bare = (await owner('GET', '/api/state')).body.hub;
    assert.equal((await owner('PUT', '/api/hub', {...bare, addons: bare.addons.map(({url: _, ...rest}) => rest)})).status, 200);
    assert.equal((await owner('GET', '/api/state')).body.hub.addons.find(addon => addon.id === id).url, url);
    // Kept by the hub and the source's id, never its link.
    const kept = sql(`SELECT * FROM addon_checks WHERE hub = '${hubId}'`); assert.deepEqual(kept.map(row => [row.addon, row.state, row.n]), [[id, 'empty', 2]]); assert.ok(!/checked\.example|s3cret/.test(JSON.stringify(kept)));
    // Working again: one good check keeps its line, since the first; the second in a row ends it, with nothing said.
    fake.addonAnswers = {}; await stepAt(at + 2700); assert.deepEqual((await owner('GET', '/api/state')).body.hub.addonTrouble, mine.addonTrouble);
    await stepAt(at + 3600); assert.equal((await owner('GET', '/api/state')).body.hub.addonTrouble, undefined);
  } finally {
    fake.addonAnswers = {}; const now = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...now, addons: was.addons, defaults: was.defaults});
    sql(`DELETE FROM addon_checks WHERE hub = '${hubId}'; DELETE FROM notes_sent WHERE hub = '${hubId}' AND key LIKE '#hub addon %'`);
  }
});
/* What each stream source did for the hub (worker/found.ts; learned:D-AD-4), through the Worker, from rows made up as the hub keeps them: two
   people's version records, their sittings and a download. Found: plays (heard playing, not taken back, not a cut one's carrying on) and
   downloads, by the word Activity keeps (or AIOStreams' own name, from before that word); `plays`, all of them, the share's whole. Only it
   had: of those, the ones whose record holds no other source's version, a version of no known source counting as another's. Counted for
   the whole hub; nobody but the manager is answered. */
test('Sources counts what each stream source found for the hub, and what no other source had, for the manager alone (learned:D-AD-4)', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, was = (await owner('GET', '/api/state')).body.hub, at = Math.floor(Date.now() / 1000), made = sql(`SELECT created FROM hubs WHERE id = '${hubId}'`)[0].created;
  const pithos = {id: 'custom-foundpithos', name: 'Pithos', note: 'MovieBox streams.', custom: true, url: 'https://pithos.example/s3cret/manifest.json'};
  const record = (person, item, v, when = at - 3600) => `('${hubId}', '${person}', '${item}', ${when}, '${JSON.stringify({v, t: item})}')`;
  const sat = (person, item, started, source, more = {}) => `('${hubId}', '${person}', '${item}', ${started}, ${started + 600}, ${more.played ?? started + 300}, ${source ? `'${source}'` : 'NULL'}, ${more.undone ?? 0}, ${more.follows ?? 0})`;
  try {
    assert.equal((await owner('PUT', '/api/hub', {...was, addons: [...was.addons, pithos], defaults: {...was.defaults, sources: [...was.defaults.sources, pithos.id]}})).status, 200);
    sql(`INSERT INTO versions (hub, person, item, at, items) VALUES ${[
      record('found-a', 'foundone', {x1: {a: 'Torrentio', w: 'Torrentio'}, x2: {a: 'Comet', w: 'Comet'}}),
      record('found-a', 'foundtwo', {y1: {a: 'Pithos', w: 'Pithos'}}),
      record('found-b', 'foundone', {z1: {a: 'Torrentio', w: 'Torrentio'}}),
      record('found-b', 'foundthree', {w1: {a: 'StremThru Store', w: 'Library'}, w2: {d: '720p'}}),
      record('found-b', 'foundold', {o1: {a: 'Meteor', w: 'Meteor'}}, at - 40 * 86400)].join(', ')}`);
    sql(`INSERT INTO sittings (hub, person, item, started, updated, played, source, undone, follows) VALUES ${[
      sat('found-a', 'found-one', at - 3000, 'Torrentio'), sat('found-b', 'found-one', at - 2900, 'Torrentio'),
      sat('found-a', 'found-two', at - 2800, 'Pithos'), sat('found-a', 'found-two', at - 2100, 'Pithos', {follows: at - 2800}), sat('found-a', 'found-two', at - 1500, 'Pithos', {undone: 1}),
      sat('found-b', 'found-three', at - 2700, 'Library'), sat('found-b', 'found-three', at - 1400, 'StremThru Store'),
      sat('found-a', 'found-one', at - 1300, 'Comet', {played: 0}), sat('found-b', 'found-old', at - 40 * 86400, 'Meteor'), sat('found-a', 'found-four', at - 1200, null)].join(', ')}`);
    // A download asked for at its address (Activity lists it), and a file read around a play (a play's own read, listed nowhere).
    sql(`INSERT INTO fetches (hub, person, item, device, at, last, title, asked, reads, whole, source) VALUES ('${hubId}', 'found-a', 'foundtwo', 'found-tv', ${at - 7200}, ${at - 7000}, 'Two', 1, 3, 1, 'Pithos'), ('${hubId}', 'found-b', 'foundone', 'found-tv', ${at - 2900}, ${at - 2800}, 'One', 0, 1, 1, 'Torrentio')`);
    const got = await owner('GET', '/api/sources'); assert.equal(got.status, 200);
    assert.deepEqual(Object.fromEntries(Object.entries(got.body.counts).map(([id, {found, only}]) => [id, {found, only}])), {
      library: {found: 2, only: 0}, torrentio: {found: 2, only: 1}, comet: {found: 0, only: 0}, meteor: {found: 0, only: 0}, torz: {found: 0, only: 0}, [pithos.id]: {found: 2, only: 2}});
    assert.equal(got.body.plays, 6);
    // Counting began with the version record (25 Dec), or with the hub when it is newer; "Since" until 30 days of it.
    const BEGAN = Date.UTC(2026, 11, 25) / 1000, within = began => at - began < 30 * 86400 ? began : undefined;
    assert.equal(got.body.since, within(Math.max(BEGAN, made)));
    sql(`UPDATE hubs SET created = ${BEGAN - 86400} WHERE id = '${hubId}'`); assert.equal((await owner('GET', '/api/sources')).body.since, within(BEGAN));
    // Nobody but the manager: the numbers are the whole hub's.
    assert.equal((await guest('GET', '/api/sources')).status, 403);
    assert.ok(!JSON.stringify(got.body).includes('s3cret'));
  } finally {
    sql(`UPDATE hubs SET created = ${made} WHERE id = '${hubId}'; DELETE FROM versions WHERE hub = '${hubId}' AND person LIKE 'found-%'; DELETE FROM sittings WHERE hub = '${hubId}' AND person LIKE 'found-%'; DELETE FROM fetches WHERE hub = '${hubId}' AND person LIKE 'found-%'`);
    const now = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...now, addons: was.addons, defaults: was.defaults});
  }
});
/* What each stream source did on a lookup of a title's versions (worker/streams.ts, SOURCE_COUNTS; learned:D-AD-5), from AIOStreams' answer
   as it passes through the hub: every source on for whoever looked (as their stream record notes it, written as their setup is saved) is
   asked; one with a version in the answer had streams; one an error stream names ("[❌] Torrentio TB") failed, or was late when the
   error says it timed out; a source the answer names is asked even if the list did not hold it. Only those counts are kept: never the
   error's words (a link and a key can be in them). A lookup where every source failed counts, and so does one with nothing at all. */
test('each lookup counts, for each stream source on for whoever looked, whether it had streams, failed or timed out, never the error’s words; a lookup every source failed counts too (learned:D-AD-5)', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, was = (await owner('GET', '/api/state')).body.hub, url = playerOf('Ada L').config.jellyfinStreamUrl;
  const pithos = {id: 'custom-lookedpithos', name: 'Pithos', note: 'MovieBox streams.', custom: true, url: 'https://pithos.example/k3y/manifest.json'};
  // The vault as the hub seals it (tests/local.vars, VAULT_KEY), opened to read what Ada's stream record says is on for her.
  const key = createHash('sha256').update('local-test-vault-key').digest(), unseal = (where, sealed) => {
    const raw = Buffer.from(sealed.slice(3), 'base64url'), open = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12)); open.setAAD(Buffer.from(where)); open.setAuthTag(raw.subarray(raw.length - 16));
    return JSON.parse(Buffer.concat([open.update(raw.subarray(12, raw.length - 16)), open.final()]).toString());
  };
  const counts = () => Object.fromEntries(sql(`SELECT source, asked, had, failed, late FROM source_counts WHERE hub = '${hubId}'`).map(({source, ...rest}) => [source, rest]));
  const asked = () => sql(`SELECT coalesce(sum(asked), 0) AS n FROM source_counts WHERE hub = '${hubId}'`)[0].n;
  const look = async (id, streams) => {
    fake.streamAnswers = {[id]: {streams}}; const before = asked();
    const got = await fetch(url.replace(/\/manifest\.json$/, `/stream/movie/${id}.json`), {headers: {'user-agent': 'AIOStreams/aiometadata-4.3.2'}}); assert.equal(got.status, 200); await got.arrayBuffer();
    // (Written before the answer goes on, at most a second: waited for here all the same.)
    for (let i = 0; i < 50 && asked() === before; i++) await new Promise(done => setTimeout(done, 100));
  };
  const error = (title, description) => ({name: title, description, externalUrl: 'https://github.com/Viren070/AIOStreams', streamData: {type: 'error', error: {title, description}, id: `error.${title}`}});
  const NAMES = {library: 'StremThru Store TB', torrentio: 'Torrentio TB', comet: 'Comet TB', meteor: 'Meteor TB', torz: 'StremThru Torz TB', [pithos.id]: 'Pithos'};
  try {
    assert.equal((await owner('PUT', '/api/hub', {...was, addons: [...was.addons, pithos], defaults: {...was.defaults, sources: [...was.defaults.sources, pithos.id]}})).status, 200);
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
    const sealed = sql(`SELECT value FROM secrets WHERE hub = '${hubId}' AND owner = 'ada' AND kind = 'streams'`)[0].value, on = unseal(`${hubId}/ada/streams`, sealed).on;
    assert.ok(Array.isArray(on) && on[0] === 'library' && on.every(id => id in NAMES), JSON.stringify(on));
    sql(`DELETE FROM source_counts WHERE hub = '${hubId}'`);
    // One lookup: the library found a version; Torrentio failed, saying why with a link and a key in its words; Pithos timed out; a
    // version from a source the hub doesn't list, and a statistic, count for nobody.
    await look('tt9000201', [
      {name: '⚡', url: 'https://streams.example/looked1.mkv', streamData: {type: 'debrid', service: {id: 'torbox'}, addon: 'StremThru Store', parsedFile: {resolution: '1080p'}}},
      {name: '⚡', url: 'https://streams.example/looked2.mkv', streamData: {type: 'http', addon: 'Elsewhere', parsedFile: {resolution: '720p'}}},
      {name: '🟢 [Comet TB] Scrape Summary', description: 'Streams: 4', streamData: {type: 'statistic'}},
      error('[❌] Torrentio TB', 'Failed to fetch https://torrentio.example/s3cret-debrid-key/stream/movie/tt9000201.json: 503'),
      error('[❌] Pithos', 'Request for stream for Pithos timed out after 30000ms')]);
    const first = counts(), each = ids => Object.fromEntries([...new Set(ids)].map(id => [id, {asked: 1, had: 0, failed: 0, late: 0}]));
    const expected = {...each([...on, 'torrentio', pithos.id]), library: {asked: 1, had: 1, failed: 0, late: 0}, torrentio: {asked: 1, had: 0, failed: 1, late: 0}, [pithos.id]: {asked: 1, had: 0, failed: 0, late: 1}};
    assert.deepEqual(first, expected);
    // Every source failed: counted all the same, each asked and failed (a parser's own error, "[❌] Comet" with no suffix, too).
    await look('tt9000202', Object.keys(expected).map(id => error(`[❌] ${id === 'comet' ? 'Comet' : NAMES[id]}`, 'Invalid response')));
    const second = counts(); for (const id of Object.keys(expected)) assert.deepEqual(second[id], {...expected[id], asked: 2, failed: expected[id].failed + 1}, id);
    // Nothing at all: those on were asked, and that is all.
    await look('tt9000203', []);
    const third = counts(); for (const id of Object.keys(expected)) assert.equal(third[id].asked, on.includes(id) ? 3 : 2, id);
    // Counts only: never an error's words, a link or a key, nor a title.
    assert.deepEqual(sql('PRAGMA table_info(source_counts)').map(column => column.name), ['hub', 'day', 'source', 'asked', 'had', 'failed', 'late', 'retried']);
    const kept = JSON.stringify(sql(`SELECT * FROM source_counts WHERE hub = '${hubId}'`)); for (const word of ['s3cret', 'http', 'timed', 'Invalid', 'tt90002', 'Elsewhere']) assert.ok(!kept.includes(word), word);
    // The manager's Sources reads them, for the last 30 days, since today (nothing before was counted).
    const got = (await owner('GET', '/api/sources')).body;
    for (const id of [...was.addons.map(addon => addon.id), pithos.id]) {const {asked = 0, had = 0, failed = 0, late = 0} = third[id] ?? {}; assert.deepEqual([got.counts[id].asked, got.counts[id].had, got.counts[id].failed, got.counts[id].late], [asked, had, failed, late], id);}
    assert.equal(got.looked, Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`) / 1000);
  } finally {
    delete fake.streamAnswers; sql(`DELETE FROM source_counts WHERE hub = '${hubId}'`);
    const now = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...now, addons: was.addons, defaults: was.defaults});
  }
});
/* A stream source's own trouble message (worker/streams.ts, heardOf; learned:D-AD-5, amended 29 Dec): a stream with no address and a page
   to open instead, AIOStreams' type 'external' with the source's name as streamData.addon, as Pithos sends when it can't reach Proteus,
   counts as that source failing, alone or beside real versions; the placeholder AIOMetadata makes of it (its name and title on two lines,
   4.3.2 toNotice) is noted as that source's, by a hash alone; with a version of its own in the same answer it had streams, never failed.
   The same person's lookups of the same title in one attempt (each within a few seconds of the last answer, as an app asks again on
   its own) count once, by its best (failed, then streams: had, and `retried`); a lookup later is another attempt, counted on its own,
   so a failure someone saw stays counted. */
test('a stream source’s own trouble message counts as that source failing, and an app’s own lookups again of the same title count once (learned:D-AD-5, amended 29 Dec)', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, was = (await owner('GET', '/api/state')).body.hub, url = playerOf('Ada L').config.jellyfinStreamUrl;
  const pithos = {id: 'custom-troublepithos', name: 'Pithos', note: 'MovieBox streams.', custom: true, url: 'https://pithos.example/k3y/manifest.json'};
  const {noticeKey} = await bundled("export {noticeKey} from './worker/streams';");
  const counts = () => Object.fromEntries(sql(`SELECT source, sum(asked) AS asked, sum(had) AS had, sum(failed) AS failed, sum(late) AS late FROM source_counts WHERE hub = '${hubId}' GROUP BY source`).map(({source, ...rest}) => [source, rest]));
  const look = async (id, streams, ago = 0) => {
    fake.streamAnswers = {[id]: {streams}};
    const got = await fetch(url.replace(/\/manifest\.json$/, `/stream/movie/${id}.json`), {headers: {'user-agent': 'AIOStreams/aiometadata-4.3.2', ...(ago ? {'x-test-ago': String(ago)} : {})}}); assert.equal(got.status, 200); await got.arrayBuffer();
    // (Written before the answer goes on, at most a second: a moment more all the same.)
    await new Promise(done => setTimeout(done, 300));
  };
  const said = 'Pithos can’t reach your Proteus. Start proteus on its computer, then open this title again.';
  const notice = {name: 'Pithos', title: said, description: said, externalUrl: 'https://pithos.example/k3y/configure', streamData: {type: 'external', addon: 'Pithos'}};
  const version = n => ({name: '⚡', url: `https://streams.example/trouble${n}.mkv`, streamData: {type: 'debrid', service: {id: 'torbox'}, addon: 'StremThru Store', parsedFile: {resolution: '1080p'}}});
  const heard = () => Object.assign({}, ...sql(`SELECT items FROM rows_cache WHERE hub = '${hubId}' AND kind = 'heard'`).map(row => JSON.parse(row.items)));
  try {
    assert.equal((await owner('PUT', '/api/hub', {...was, addons: [...was.addons, pithos], defaults: {...was.defaults, sources: [...was.defaults.sources, pithos.id]}})).status, 200);
    assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
    sql(`DELETE FROM source_counts WHERE hub = '${hubId}'`);
    // Pithos's message alone: Pithos failed, and the placeholder AIOMetadata makes of it is noted as Pithos's.
    await look('tt9000211', [notice]);
    assert.deepEqual(counts()[pithos.id], {asked: 1, had: 0, failed: 1, late: 0});
    const key = await noticeKey(hubId, `Pithos\n${said}`); assert.equal(heard()[key]?.n, pithos.id, JSON.stringify(heard()));
    // Only a hash of it: never the message's words, nor the page's link.
    const kept = JSON.stringify(sql(`SELECT items FROM rows_cache WHERE hub = '${hubId}' AND kind = 'heard'`)); for (const word of ['Proteus', 'k3y', 'configure']) assert.ok(!kept.includes(word), word);
    // Beside a real version: Pithos failed all the same, and the library had it.
    await look('tt9000212', [version(1), notice]);
    assert.deepEqual([counts()[pithos.id], counts().library], [{asked: 2, had: 0, failed: 2, late: 0}, {asked: 2, had: 1, failed: 0, late: 0}]);
    // Asked again at once, as an app does on its own: the same attempt, nothing more is counted.
    await look('tt9000212', [version(1), notice]); await look('tt9000211', [notice]);
    assert.deepEqual([counts()[pithos.id], counts().library.asked], [{asked: 2, had: 0, failed: 2, late: 0}, 2]);
    // Eleven minutes apart: two attempts, twice; and a third at once after the second, still twice.
    await look('tt9000213', [notice], 660); await look('tt9000213', [notice]); await look('tt9000213', [notice]);
    assert.deepEqual(counts()[pithos.id], {asked: 4, had: 0, failed: 4, late: 0});
    // A page from a source the hub doesn't list says nothing of anyone.
    await look('tt9000214', [{...notice, name: 'Elsewhere', streamData: {type: 'external', addon: 'Elsewhere'}}]);
    assert.equal(counts()[pithos.id].failed, 4); assert.ok(!('Elsewhere' in counts()));
    // Its own version and its message in one answer: it had streams, and did not fail.
    const own = n => ({name: 'Pithos', url: `https://pithos.example/file${n}.mp4`, streamData: {type: 'http', addon: 'Pithos', parsedFile: {resolution: '1080p'}}});
    await look('tt9000215', [own(5), notice]); assert.deepEqual(counts()[pithos.id], {asked: 6, had: 1, failed: 4, late: 0});
    // Failed, then streams on the app's own lookup again at once: the one count moves to had, once; failing again after changes nothing.
    await look('tt9000216', [notice]); assert.deepEqual(counts()[pithos.id], {asked: 7, had: 1, failed: 5, late: 0});
    await look('tt9000216', [own(6)]); assert.deepEqual(counts()[pithos.id], {asked: 7, had: 2, failed: 4, late: 0});
    // (Counted as needing another try, beside the move: `retried`, for Pithos only; the library was asked and had nothing either time.)
    const retried = () => Object.fromEntries(sql(`SELECT source, sum(retried) AS n FROM source_counts WHERE hub = '${hubId}' GROUP BY source`).map(row => [row.source, row.n]));
    assert.deepEqual([retried()[pithos.id], retried().library], [1, 0]);
    await look('tt9000216', [own(6)]); await look('tt9000216', [notice]); assert.deepEqual([counts()[pithos.id], retried()[pithos.id]], [{asked: 7, had: 2, failed: 4, late: 0}, 1]);
    // Streams, then failing on the app's lookup again: had, as it was.
    await look('tt9000217', [own(7)]); await look('tt9000217', [notice]); assert.deepEqual(counts()[pithos.id], {asked: 8, had: 3, failed: 4, late: 0});
    // Failed, then streams when the person tried again a minute later: another attempt. Someone saw the failure, so it stays counted,
    // and the streams count too; nothing moves.
    await look('tt9000218', [notice], 60); await look('tt9000218', [own(8)]); assert.deepEqual([counts()[pithos.id], retried()[pithos.id]], [{asked: 10, had: 4, failed: 5, late: 0}, 1]);
  } finally {
    delete fake.streamAnswers; sql(`DELETE FROM source_counts WHERE hub = '${hubId}'`);
    const now = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...now, addons: was.addons, defaults: was.defaults});
  }
});
/* What came back when a title was asked to play (worker/servers.ts, countStreams), as AIOMetadata 4.3.2 answers: placeholders alone that a
   stream source sent (noted as its own as AIOStreams' answer passed through: noticesNamed) are that source's trouble, never the Stream
   server's: asked, and nothing more; placeholders nobody can be named for count as before (none, or failed for a title someone here has
   played); a version beside a source's placeholder is found. Counted once an attempt (the owner, 29 Dec: "did the user see the
   failure? If so then why not count it. Someone saw that"): an app's own asks again, each within ATTEMPT_GAP of the last answer,
   count once with nothing read or written, but the one that finds versions after a failed or none moves that one count to found and
   adds to `retried` (one write); the person trying again later is another attempt, so a failure they saw stays counted; another hub's
   ask is its own. */
test('placeholders alone that a stream source sent are its trouble, not the Stream server’s; each attempt counts once, by its best, and a failure someone saw stays counted (worker/servers.ts, countStreams; learned:D-AD-5, amended 29 Dec)', {skip: !process.features.typescript}, async () => {
  const {env, run, counts} = await memoryDb(), {countStreams, noticesNamed, noticeKey, ATTEMPT_GAP} = await bundled("export {countStreams, ATTEMPT_GAP} from './worker/servers'; export {noticesNamed, noticeKey} from './worker/streams';");
  const T = Date.now(), notice = 'Pithos\nPithos can’t reach your Proteus.', held = name => ({Id: 'n1', Type: 'Placeholder', Path: '/jellyfin/placeholder.mp4', Name: name});
  const of = sources => JSON.stringify({MediaSources: sources}), real = {Id: 'v1', Type: 'Default', Path: 'https://files.test/v.mkv'}, unknown = of([held('💩 Unknown\nSomething else')]);
  run('INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', ['h', 'p', 'g', 'Pat', '{}', 'jf-p', 'inv-p', 1]);
  for (const item of ['played', 'unnamed']) run('INSERT INTO plays (hub, person, item, title, updated) VALUES (?, ?, ?, ?, ?)', ['h', 'p', item, 'Played', 1]);
  run('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?)', ['h', 'p', 'heard', Math.floor(T / 1000), JSON.stringify({[await noticeKey('h', notice)]: {n: 'custom-pithos', t: Math.floor(T / 1000)}})]);
  const ask = (item, text, at = T, hub = 'h') => countStreams(env, hub, 'p', item, text, at, names => noticesNamed(env, hub, 'p', names));
  const total = hub => ({...run('SELECT coalesce(sum(asked), 0) AS asked, coalesce(sum(failed), 0) AS failed, coalesce(sum(none), 0) AS none FROM stream_counts WHERE hub = ?', [hub]).results[0]});
  const retried = hub => run('SELECT coalesce(sum(retried), 0) AS n FROM stream_counts WHERE hub = ?', [hub]).results[0].n;
  // Pithos's notice alone, for a title played here: asked, not failed.
  await ask('played', of([held(notice)])); assert.deepEqual(total('h'), {asked: 1, failed: 0, none: 0});
  // A notice nobody can be named for, for a title played here: AIOStreams' failure, as before.
  await ask('unnamed', unknown); assert.deepEqual(total('h'), {asked: 2, failed: 1, none: 0});
  // A version and Pithos's notice: found.
  await ask('mixed', of([real, held(notice)])); assert.deepEqual(total('h'), {asked: 3, failed: 1, none: 0});
  // The app asking again at once (within ATTEMPT_GAP of the last answer), and again within that of the one before: nothing read,
  // nothing written, nothing counted.
  const before = counts.db; await ask('unnamed', unknown, T + 1000); await ask('unnamed', unknown, T + 1000 + ATTEMPT_GAP); await ask('played', of([held(notice)]), T + ATTEMPT_GAP);
  assert.equal(counts.db, before); assert.deepEqual(total('h'), {asked: 3, failed: 1, none: 0});
  // The person trying again a minute later: another attempt, counted on its own.
  await ask('unnamed', unknown, T + 60_000); assert.deepEqual(total('h'), {asked: 4, failed: 2, none: 0});
  // Another hub's ask of a title by the same ids is its own.
  await ask('mixed', of([real]), T + 60_000, 'other'); assert.deepEqual(total('other'), {asked: 1, failed: 0, none: 0});
  // An attempt counts its best: failed, then found on the app's own ask a second later, is one found and one retried (one write); a
  // third ask in it, found or failed, changes nothing.
  const fresh = () => total('fresh'), failedOnce = unknown, playedHere = item => run('INSERT INTO plays (hub, person, item, title, updated) VALUES (?, ?, ?, ?, ?)', ['fresh', 'p', item, 'Played', 1]);
  run('INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', ['fresh', 'p', 'g', 'Pat', '{}', 'jf-p2', 'inv-p2', 1]);
  for (const item of ['flip', 'keep', 'twice', 'seen']) playedHere(item);
  await ask('flip', failedOnce, T, 'fresh'); assert.deepEqual(fresh(), {asked: 1, failed: 1, none: 0});
  let at = counts.db; await ask('flip', of([real]), T + 1000, 'fresh'); assert.deepEqual([fresh(), retried('fresh'), counts.db - at], [{asked: 1, failed: 0, none: 0}, 1, 1]);
  at = counts.db; await ask('flip', of([real]), T + 2000, 'fresh'); await ask('flip', failedOnce, T + 3000, 'fresh'); assert.deepEqual([fresh(), counts.db - at], [{asked: 1, failed: 0, none: 0}, 0]);
  // Found, then failed on the app's ask again: one found, nothing read or written for it.
  await ask('keep', of([real]), T, 'fresh'); at = counts.db; await ask('keep', failedOnce, T + 1000, 'fresh'); assert.deepEqual([fresh(), counts.db - at], [{asked: 2, failed: 0, none: 0}, 0]);
  // Failed twice in one attempt: one failed.
  await ask('twice', failedOnce, T, 'fresh'); at = counts.db; await ask('twice', failedOnce, T + 1000, 'fresh'); assert.deepEqual([fresh(), counts.db - at], [{asked: 3, failed: 1, none: 0}, 0]);
  // Failed, then found when the person tried again a minute later: they saw the failure, so it stays: one failed and one found.
  await ask('seen', failedOnce, T, 'fresh'); await ask('seen', of([real]), T + 60_000, 'fresh'); assert.deepEqual([fresh(), retried('fresh')], [{asked: 5, failed: 2, none: 0}, 1]);
  // None for a title nobody here has played, then found on the app's ask again: one found.
  await ask('obscure', of([]), T, 'fresh'); assert.deepEqual(fresh(), {asked: 6, failed: 2, none: 1});
  await ask('obscure', of([real]), T + 1000, 'fresh'); assert.deepEqual(fresh(), {asked: 6, failed: 2, none: 0});
});
/* What each person got when they opened a title (worker/servers.ts, OPENS; learned:D-AD-5, amended 29 Dec): an open is their attempts
   at one title within 10 minutes; found in the first attempt (on the app's own ask again too), found only in a later attempt
   (`retried`: they saw a failure, or nothing, and tried again), or never; played when a play began in the open (playOpened, once);
   the waits from the first ask, summed in ms. An error answer (openFailed) is an ask that found none, for the open alone. A repeat in
   an attempt that changes nothing reads and writes nothing; the ask that first finds versions is one batch; each hub and each app its
   own row. */
test('each open is counted by what the person got: found at once, found after trying again, or never; played or not; how long they waited (worker/servers.ts, OPENS; learned:D-AD-5, amended 29 Dec)', {skip: !process.features.typescript}, async () => {
  const {env, run, counts} = await memoryDb(), {countStreams, openFailed, playOpened, ASKED_AGAIN} = await bundled("export {countStreams, openFailed, playOpened, ASKED_AGAIN} from './worker/servers';");
  const T = Date.now(), of = sources => JSON.stringify({MediaSources: sources}), real = of([{Id: 'v1', Type: 'Default', Path: 'https://files.test/v.mkv'}]);
  const down = of([{Id: 'n1', Type: 'Placeholder', Path: '/jellyfin/placeholder.mp4', Name: 'Stream addon not reachable'}]), empty = of([]);
  const ask = (item, text, at = T, took = 0, hub = 'h', app = 'Odin') => countStreams(env, hub, 'p', item, text, at, undefined, app, took);
  const opens = (hub = 'h', app = 'Odin') => ({...run('SELECT opens, found, retried, played, found_ms, play_ms FROM open_counts WHERE hub = ? AND app = ?', [hub, app]).results[0]});
  const streams = hub => ({...run('SELECT asked, failed, none, retried FROM stream_counts WHERE hub = ?', [hub]).results[0]});
  const played = async (item, at, hub = 'h') => {const work = playOpened(env, hub, 'p', item, at); if (work.length) await env.DB.batch(work); return work.length;};
  for (const hub of ['h', 'other']) run('INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [hub, 'p', 'g', 'Pat', '{}', `jf-${hub}`, `inv-${hub}`, 1]);
  // Found on the first ask, which took 1.5 s: one open, found, waited 1,500 ms.
  await ask('first', real, T, 1500);
  assert.deepEqual(opens(), {opens: 1, found: 1, retried: 0, played: 0, found_ms: 1500, play_ms: 0});
  // The app asking again in the same attempt: nothing read, nothing written, nothing counted.
  let at = [counts.db, counts.written]; await ask('first', real, T + 1000, 900); await ask('first', empty, T + 2000);
  assert.deepEqual([[counts.db, counts.written], opens().opens, streams('h').asked], [at, 1, 1]);
  // Opened again half a minute later: another attempt for the Stream server's count, the same open.
  await ask('first', real, T + 30_000); assert.deepEqual([opens().opens, streams('h').asked], [1, 2]);
  // Failed (AIOMetadata said AIOStreams did not answer), and the person tried again a minute later and got versions: found after
  // trying again, waited from the first ask (made 500 ms before its answer) until that answer: 60.5 s. The failure they saw stays
  // counted; the found attempt counts too. One batch.
  await ask('retry', down, T, 500); assert.deepEqual([opens(), streams('h')], [{opens: 2, found: 1, retried: 0, played: 0, found_ms: 1500, play_ms: 0}, {asked: 3, failed: 1, none: 0, retried: 0}]);
  at = counts.db; await ask('retry', real, T + 60_000);
  assert.deepEqual([opens(), streams('h'), counts.db - at], [{opens: 2, found: 1, retried: 1, played: 0, found_ms: 62_000, play_ms: 0}, {asked: 4, failed: 1, none: 0, retried: 0}, 1]);
  // Failed, and the app's own ask a second later found versions: the person saw versions, so the open is found at once, and the
  // Stream server's one count moves to found, with `retried` saying it took the app a second ask. One batch.
  await ask('appfix', down, T); at = counts.db; await ask('appfix', real, T + 1000);
  assert.deepEqual([opens(), streams('h'), counts.db - at], [{opens: 3, found: 2, retried: 1, played: 0, found_ms: 63_000, play_ms: 0}, {asked: 5, failed: 1, none: 0, retried: 1}, 1]);
  // A third ask, found or not, changes nothing and costs nothing.
  at = [counts.db, counts.written]; await ask('appfix', real, T + 2000); await ask('appfix', down, T + 3000); assert.deepEqual([counts.db, counts.written], at);
  // Never: none on every ask. One open, neither found nor retried; the app's ask again costs nothing; the person's try two minutes
  // later counts for the Stream server and leaves the open as it was.
  await ask('never', empty, T); at = counts.db; await ask('never', empty, T + 1000); assert.equal(counts.db, at);
  await ask('never', empty, T + 120_000); assert.deepEqual([opens(), streams('h')], [{opens: 4, found: 2, retried: 1, played: 0, found_ms: 63_000, play_ms: 0}, {asked: 7, failed: 1, none: 2, retried: 1}]);
  // Played 30 s after the first ask (made 1.5 s before its answer): played, 31.5 s; a second start in the open is not another.
  assert.equal(await played('first', T + 30_000), 1); assert.equal(await played('first', T + 40_000), 0);
  assert.deepEqual(opens(), {opens: 4, found: 2, retried: 1, played: 1, found_ms: 63_000, play_ms: 31_500});
  // A play past the open's 10 minutes, or of a title nobody opened here, counts nothing and costs nothing.
  at = counts.db; assert.equal(await played('never', T + ASKED_AGAIN + 1000), 0); assert.equal(await played('unopened', T), 0); assert.equal(counts.db, at);
  // Their server answered an error (5xx): an open with nothing found, and no stream count (that is of answers that came). Tried again
  // 20 s later and found: after trying again, waited from the failed ask (300 ms before its answer); the stream count is that answer's.
  await openFailed(env, 'h', 'p', 'errored', 'Odin', T, 300); assert.deepEqual([opens().opens, opens().found, streams('h').asked], [5, 2, 7]);
  await ask('errored', real, T + 20_000);
  assert.deepEqual([opens(), streams('h')], [{opens: 5, found: 2, retried: 2, played: 1, found_ms: 83_300, play_ms: 31_500}, {asked: 8, failed: 1, none: 2, retried: 1}]);
  at = counts.db; await openFailed(env, 'h', 'p', 'errored', 'Odin', T + 30_000); assert.equal(counts.db, at);
  // An error, then the app's own ask a second later found versions: found at once.
  await openFailed(env, 'h', 'p', 'errorfix', 'Odin', T); await ask('errorfix', real, T + 1000);
  assert.deepEqual([opens(), streams('h')], [{opens: 6, found: 3, retried: 2, played: 1, found_ms: 84_300, play_ms: 31_500}, {asked: 9, failed: 1, none: 2, retried: 1}]);
  // The same person asking from another app in the same open: the same open, in the first app's row. Another title there: that app's.
  await ask('first', real, T + 31_000, 0, 'h', 'Strand'); assert.deepEqual([opens().opens, opens('h', 'Strand')], [6, {}]);
  await ask('elsewhere', real, T, 800, 'h', 'Strand'); assert.deepEqual(opens('h', 'Strand'), {opens: 1, found: 1, retried: 0, played: 0, found_ms: 800, play_ms: 0});
  // Each hub its own, the same person's id and title in another hub included, and a play there is that hub's.
  await ask('first', real, T, 0, 'other'); assert.deepEqual(opens('other'), {opens: 1, found: 1, retried: 0, played: 0, found_ms: 0, play_ms: 0});
  assert.equal(await played('first', T + 5000, 'other'), 1); assert.deepEqual([opens('other').played, opens().played], [1, 1]);
  // Counts only: no title, no person.
  const kept = JSON.stringify(run('SELECT * FROM open_counts', []).results); for (const word of ['first', 'retry', 'never', 'errored', 'Pat', '"p"']) assert.ok(!kept.includes(word), word);
});
/* A lookup asked of two Stream servers (worker/streams.ts, race): when one answers, the other still being asked is called off as OUTRUN,
   and that is no failure for the log (failure); none answering in time, each is 'no answer'; a bad status is said by its class. */
test('a Stream server called off because the other answered first is not logged as no answer; one that never answered in time is', {skip: !process.features.typescript}, async () => {
  const {race, failure, OUTRUN} = await bundled("export {race, failure, OUTRUN} from './worker/streams';");
  const body = new TextEncoder().encode('{"streams":[]}').buffer, good = got => !!got && got.status === 200;
  const asker = signals => (server, signal) => {signals[server.n] = signal; return new Promise(done => {if (server.ms !== null) setTimeout(() => done({status: 200, type: 'application/json', body}), server.ms); signal.addEventListener('abort', () => done(null));});};
  // The one in use answers after the second was asked too (hedged at 30 ms): the second is called off, unlogged.
  let signals = []; let got = await race([{n: 0, ms: 150}, {n: 1, ms: 2000}], asker(signals), good, 30, 3000);
  assert.equal(got.from, 0); assert.equal(signals[1].aborted, true); assert.equal(signals[1].reason, OUTRUN); assert.equal(failure(null, signals[1]), null);
  // The second answers first: the one in use is called off, unlogged.
  signals = []; got = await race([{n: 0, ms: 2000}, {n: 1, ms: 50}], asker(signals), good, 30, 3000);
  assert.equal(got.from, 1); assert.equal(failure(null, signals[0]), null);
  // Neither in time: each is no answer.
  signals = []; got = await race([{n: 0, ms: null}, {n: 1, ms: null}], asker(signals), good, 30, 150);
  assert.equal(got.from, -1); assert.deepEqual(signals.map(signal => failure(null, signal)), ['no answer', 'no answer']);
  // An answer that failed is said by its class whatever happened after; a good one says nothing.
  assert.equal(failure({status: 503, type: 'application/json', body}, signals[0]), '5xx'); assert.equal(failure({status: 200, type: 'application/json', body}, new AbortController().signal), null);
  assert.equal(failure(null, new AbortController().signal), 'no answer');
});
/* The window, by the clock (worker/found.ts, sourcesFound): past 30 days of counting, "Last 30 days" (no `since`), and only the last 30
   days' plays; a hub made after counting began counts from its own start. Lookups (learned:D-AD-5) likewise: the last 30 days, of the 35
   kept, said from their first day counted (`looked`) until that is before the window, and from today while there are none. */
test('Sources counts the last 30 days once counting has run that long, and since the hub began when it began later (learned:D-AD-4, D-AD-5)', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), {sourcesFound, COUNTED_FROM} = await bundled("export {sourcesFound, COUNTED_FROM} from './worker/found';"), DAY = 86400, time = COUNTED_FROM + 45 * DAY;
  const addons = [{id: 'library', name: 'Your library'}, {id: 'torrentio', name: 'Torrentio'}], dayOf = at => new Date(at * 1000).toISOString().slice(0, 10), none = {asked: 0, had: 0, failed: 0, late: 0, retried: 0, switched: 0, early: 0};
  run('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, ?)', ['h', 'c', 'o', '{}', COUNTED_FROM - DAY]);
  run('INSERT INTO versions (hub, person, item, at, items) VALUES (?, ?, ?, ?, ?)', ['h', 'p', 'film', time - DAY, JSON.stringify({v: {a1: {a: 'Torrentio'}}})]);
  for (const started of [time - DAY, time - 31 * DAY]) run('INSERT INTO sittings (hub, person, item, started, updated, played, source) VALUES (?, ?, ?, ?, ?, ?, ?)', ['h', 'p', 'film', started, started + 60, started + 30, 'Torrentio']);
  assert.deepEqual(await sourcesFound(env, 'h', addons, time), {counts: {library: {found: 0, only: 0, ...none}, torrentio: {found: 1, only: 1, ...none}}, plays: 1, looked: Date.parse(`${dayOf(time)}T00:00:00Z`) / 1000});
  run('UPDATE hubs SET created = ?', [COUNTED_FROM + 20 * DAY]);
  assert.equal((await sourcesFound(env, 'h', addons, time)).since, COUNTED_FROM + 20 * DAY);
  assert.equal((await sourcesFound(env, 'h', addons, COUNTED_FROM + 51 * DAY)).since, undefined);
  // Lookups: a day in the window counts, and the first day counted leads; a day kept but before the window counts nothing and says the
  // window is whole; another hub's is its own.
  const counts = (hub, ago, source, asked, had, failed, late) => run('INSERT INTO source_counts (hub, day, source, asked, had, failed, late) VALUES (?, ?, ?, ?, ?, ?, ?)', [hub, dayOf(time - ago * DAY), source, asked, had, failed, late]);
  counts('h', 1, 'torrentio', 10, 7, 2, 1); counts('h', 3, 'torrentio', 5, 5, 0, 0); counts('h', 3, 'library', 15, 4, 0, 0); counts('other', 1, 'torrentio', 99, 99, 99, 99);
  let got = await sourcesFound(env, 'h', addons, time);
  assert.deepEqual([got.counts.torrentio, got.counts.library, got.looked], [{found: 1, only: 1, asked: 15, had: 12, failed: 2, late: 1, retried: 0, switched: 0, early: 0}, {found: 0, only: 0, asked: 15, had: 4, failed: 0, late: 0, retried: 0, switched: 0, early: 0}, Date.parse(`${dayOf(time - 3 * DAY)}T00:00:00Z`) / 1000]);
  counts('h', 32, 'torrentio', 40, 40, 40, 40); got = await sourcesFound(env, 'h', addons, time);
  assert.deepEqual([got.counts.torrentio.asked, 'looked' in got], [15, false]);
});
/* Switched away from (worker/found.ts, sourcesFound; learned:D-VR-3): each version a sitting started and left for another, by the word
   kept with it, counted against its source; `early`, those left before the position last heard on them moved on from where they began.
   The version a sitting ended on is never counted; nor one whose source is no longer listed or not known, a line taken back, another
   hub's, or one before the window. One from before positions were kept counts, never as early. */
test('Sources counts a version a play left for another against its source, and how many were left before they played (learned:D-VR-3)', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), {sourcesFound, COUNTED_FROM} = await bundled("export {sourcesFound, COUNTED_FROM} from './worker/found';"), DAY = 86400, time = COUNTED_FROM + 40 * DAY;
  const addons = [{id: 'library', name: 'Your library'}, {id: 'torrentio', name: 'Torrentio'}, {id: 'comet', name: 'Comet'}];
  run('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, ?)', ['h', 'c', 'o', '{}', COUNTED_FROM]);
  const sat = (hub, person, ago, source, tried, undone = 0) => run('INSERT INTO sittings (hub, person, item, started, updated, played, source, tried, undone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hub, person, 'film', time - ago * DAY, time - ago * DAY + 600, time - ago * DAY + 500, source, JSON.stringify(tried), undone]);
  const one = (id, w, t, p, e) => ({id, d: '1080p · 1 GB', ...(w ? {w} : {}), t, ...(p === undefined ? {} : {p}), ...(e === undefined ? {} : {e})});
  sat('h', 'ada', 1, 'Torrentio', [one('a', 'Torrentio', 0, 0)]);
  sat('h', 'ada', 2, 'Library', [one('c', 'Comet', 0, 0, 0), one('l', 'Library', 9, 0)]);
  sat('h', 'ben', 3, 'Torrentio', [one('a', 'Torrentio', 0, 0, 300), one('c', 'Comet', 320, 300, 300), one('a', 'Torrentio', 340, 300)]);
  sat('h', 'ben', 4, 'Library', [{...one('a', 'Torrentio', 0), d: null, e: 100}, one('l', 'Library', 30, 0)]);
  sat('h', 'ben', 5, 'Library', [one('x', 'Gone', 0, 0, 0), one('y', '', 5, 0, 0), one('l', 'Library', 9, 0)]);
  sat('h', 'cy', 6, 'Library', [one('c', 'Comet', 0, 0, 0), one('l', 'Library', 9, 0)], 1);
  sat('other', 'ada', 1, 'Library', [one('c', 'Comet', 0, 0, 0), one('l', 'Library', 9, 0)]);
  sat('h', 'cy', 35, 'Library', [one('c', 'Comet', 0, 0, 0), one('l', 'Library', 9, 0)]);
  const got = await sourcesFound(env, 'h', addons, time), left = id => [got.counts[id].switched, got.counts[id].early];
  assert.deepEqual([left('torrentio'), left('comet'), left('library')], [[2, 0], [2, 2], [0, 0]]);
});
/* What Sources says of each source and of the hub's plays (src/data.ts, sourceSaid, playsBar, failedSaid; learned:D-AD-5, amended
   28 Dec): the sentence for each case, one play said "once", a share under a half "<1%"; the bar's parts the most first in each source's
   colour by its place in the list, a source with no plays left out, and what is left "Other". */
test('each source’s sentence on Sources says what it did, and the hub’s plays bar splits them by source (learned:D-AD-5)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {sourceSaid, playsBar, failedSaid} = await import('../src/data.ts'); hooks.deregister();
  const count = (found, only, asked, had, failed = 0, late = 0) => ({found, only, asked, had, failed, late});
  assert.equal(sourceSaid(count(49, 2, 42, 36), 65, true), 'Played 49 times, 75% of plays. 2 of them nothing else had.');
  assert.equal(sourceSaid(count(49, 0, 42, 36), 65, true), 'Played 49 times, 75% of plays.');
  assert.equal(sourceSaid(count(1, 1, 42, 36), 300, true), 'Played once, <1% of plays. Nothing else had it.');
  assert.equal(sourceSaid(count(3, 3, 42, 36), 300, true), 'Played 3 times, 1% of plays. Nothing else had any of them.');
  assert.equal(sourceSaid(count(0, 0, 42, 27), 65, true), 'Never played. It had streams on 27 of 42 lookups, but every play came from another source.');
  assert.equal(sourceSaid(count(0, 0, 42, 27), 0, true), 'Never played. It had streams on 27 of 42 lookups.');
  assert.equal(sourceSaid(count(0, 0, 42, 0, 12), 65, true), 'No streams on any of 42 lookups.');
  assert.equal(sourceSaid(count(0, 0, 0, 0), 65, true), 'No lookups counted yet.');
  assert.equal(sourceSaid(count(0, 0, 42, 27), 65, false), 'Off, so nothing is counted for it.');
  assert.equal(sourceSaid(count(4, 0, 42, 27), 65, false), 'Off now. Played 4 times while it was on, 6% of plays.');
  assert.deepEqual([failedSaid(count(0, 0, 42, 30, 12)), failedSaid(count(0, 0, 42, 30, 12, 2)), failedSaid(count(0, 0, 1, 0, 0, 1)), failedSaid(count(0, 0, 42, 30))],
    ['Failed on 12 of 42 lookups', 'Failed on 12 of 42 lookups · no answer in time on at least 2', 'No answer in time on at least 1 of 1 lookup', '']);
  // A version a play left for another (learned:D-VR-3): after what failed on its lookups, or alone; how many before it played, when any.
  const left = (switched, early, failed = 0) => failedSaid({...count(5, 0, 42, 30, failed), switched, early});
  assert.deepEqual([left(3, 2, 12), left(3, 0), left(1, 1), left(1, 0), left(4, 4), left(0, 0)],
    ['Failed on 12 of 42 lookups · switched away from 3 times, 2 before it played', 'Switched away from 3 times', 'Switched away from once, before it played', 'Switched away from once', 'Switched away from 4 times, each before it played', '']);
  const addons = [{id: 'library', name: 'Your library'}, {id: 'torrentio', name: 'Torrentio'}, {id: 'comet', name: 'Comet'}];
  assert.deepEqual(playsBar({plays: 10, counts: {library: count(2, 0, 9, 3), torrentio: count(7, 1, 9, 8), comet: count(0, 0, 9, 4)}}, addons).map(({name, hue, said}) => [name, hue, said]),
    [['Torrentio', 'var(--source-2)', '70%'], ['Your library', 'var(--source-1)', '20%'], ['Other', 'var(--track)', '10%']]);
});
test('the ready-made stream labels are well formed, and their examples are what an app would show', async () => {
  const emoji = /\p{Extended_Pictographic}️?|\p{Regional_Indicator}{2}/gu, flag = /^\p{Regional_Indicator}{2}$/u;
  const {ready, waiting, library} = labels.marks, tiers = ['🔥', '✨', '🚀', '💿', '💩'];
  assert.deepEqual([ready, waiting, library], ['⚡', '⏳', '☁️']);
  const state = `{service.cached::istrue::and::stream.library::isfalse["${ready} "||""]}{service.cached::isfalse["${waiting} "||""]}{stream.library::istrue["${library} "||""]}`;
  const sound = ['🎧', '🎧'], marks = {standard: {first: [ready, waiting, library, ...tiers], rest: ['🎬', '📁', '🎬', '📦', '⏱️', ...sound]}, compact: {first: [ready, waiting, library, ...tiers, '📦'], rest: sound}};
  const shown = {'An episode': [ready, '🚀'], 'A 4K film': [ready, '🔥'], 'Not ready yet': [waiting, '🚀'], 'Already in the library': [library, '🚀'], 'Two episodes in one file': [library, '🚀']};
  const spaced = line => !/\S◆|◆\S/.test(line.replace(emoji, '◆'));
  assert.deepEqual(Object.keys(labels), ['marks', 'standard', 'full', 'compact', 'fullWas', 'examples']); assert.equal(labels.examples.length, 5);
  // A file that holds more than one episode says so at the end of its first line, in plain words, in every ready-made label.
  const NOTE = '{stream.episodes::exists["{stream.episodes::length::=2[" · Episodes {stream.episodes::first} and {stream.episodes::last}"||""]}{stream.episodes::length::>2[" · {stream.episodes::length} episodes"||""]}"||""]}';
  for (const id of ['standard', 'full', 'compact']) assert.ok(labels[id].name.endsWith(NOTE), id);
  for (const example of labels.examples) for (const id of ['standard', 'full', 'compact']) assert.equal(example[id].split('\n')[0].endsWith(' · Episodes 7 and 8'), example.what === 'Two episodes in one file', `${id}, ${example.what}`);
  for (const [id, most] of [['standard', 4], ['compact', 2]]) {
    const label = labels[id];
    for (const part of [label.name, label.description]) {
      for (const [open, close] of ['{}', '[]']) assert.equal(part.split(open).length, part.split(close).length, `${id}: ${open}${close} are balanced`);
      assert.equal(part.split('"').length % 2, 1, `${id}: quotes are paired`);
      assert.equal(part.split('["').length, part.split('"||"').length, `${id}: every choice is ["this"||"that"]`); assert.equal(part.split('["').length, part.split('"]').length);
      // AIOStreams reads a choice inside a choice five deep and no further.
      let deep = 0, deepest = 0; for (const piece of part.split(/(\["|"\])/)) {if (piece === '["') deepest = Math.max(deepest, ++deep); else if (piece === '"]') deep--;} assert.ok(deepest <= 4, `${id}: nothing nested too deep`);
    }
    assert.deepEqual(label.name.match(emoji), marks[id].first, `${id}: the first line carries each state mark and each picture mark once`);
    assert.deepEqual(label.description.match(emoji), marks[id].rest, `${id}: the rest carries only its own marks`);
    assert.ok(label.name.startsWith(state + '{stream.resolution::=2160p["🔥 4K"||""]}'), `${id}: the state mark leads the first line, then the picture`);
    assert.ok(!label.name.includes('\n')); assert.equal(label.description.split('\n').length, most - 1);
    assert.ok(label.name.length < 20_000 && label.description.length < 20_000);
    for (const example of labels.examples) {
      const lines = example[id].split('\n'), found = lines.map(line => line.match(emoji) ?? []);
      assert.equal(lines.length, most, `${id}, ${example.what}`);
      for (const line of lines) {assert.ok(line && line === line.trim() && !/^·|·$|·\s*·|\s\s/.test(line) && spaced(line), `${id}, ${example.what}: no stray separator in “${line}”`); assert.ok(!/[{}\[\]"|]/.test(line), `${id}, ${example.what}: nothing left unfilled`);}
      assert.deepEqual(found[0], [...shown[example.what], ...(id === 'compact' ? ['📦'] : [])], `${id}, ${example.what}: state, then picture`);
      const last = found.at(-1); assert.equal(last[0], '🎧'); assert.ok(last.length > 1 && last.length <= 4 && last.slice(1).every(mark => flag.test(mark)), `${id}, ${example.what}: sound, then up to three flags`);
      if (id === 'standard') {assert.deepEqual(found[1], ['🎬']); assert.deepEqual(found[2], ['📦', '⏱️']); assert.match(lines[1], /^🎬 The (Show \(2023\) · S01 E0(2|7-08)|Film \(2024\))$/); assert.match(lines[2], /^📦 [\d.]+ [MG]B · [\d.]+ Mbps · ⏱️ (\dh )?\d+m$/);}
    }
  }
  assert.ok(labels.standard.description.endsWith(`["\n"||""]}${labels.compact.description}`), 'the sound line is the same in both');
  // The label every hub started with until 2026-11-28 is kept character for character (`fullWas`); Full is that, with the note, and
  // its line breaks each inside the condition of the line they start (below).
  const {createHash} = await import('node:crypto');
  assert.equal(createHash('sha256').update(labels.fullWas.name + '\n\n' + labels.fullWas.description).digest('hex'), 'c19e0b864ac5c8fb8ea77eeeea7a6e890fccdee8a237aa74101d127eca3f3bfa');
  assert.equal(labels.full.name, labels.fullWas.name + NOTE); assert.equal(labels.full.description.replace(BREAK, '\n'), labels.fullWas.description);
  assert.ok(labels.full.name.startsWith('{stream.size::>1073741824["😑 "||""]}')); assert.equal(labels.full.description.split('\n').length, 8);
  for (const example of labels.examples) {
    const lines = example.full.split('\n'); assert.equal(lines.length, 9, `full, ${example.what}`);
    for (const line of lines) assert.ok(line.trim() && !/[{}\[\]"|]/.test(line), `full, ${example.what}: “${line}”`);
    assert.deepEqual((lines[0].match(emoji) ?? []).filter(mark => mark !== '😑'), shown[example.what], `full, ${example.what}`); assert.match(lines.at(-1), /^📁 The\./);
  }
});
/* No empty line (SETUPS_VERSION 20): in every ready-made label each line break sits inside a condition of its own, true exactly when
   the line it starts has something in it (it names every part that line shows), so a stream with nothing for a line ends on the
   line before instead of on an empty one. Only Full's line that always has something (🔍 and the source's name) keeps a plain break. */
test('a ready-made stream label never ends on an empty line: each line break is inside the condition of the line it starts', async () => {
  const parts = line => new Set([...line.matchAll(/\{(stream\.\w+)/g)].map(found => found[1]));
  for (const [id, count] of [['standard', 3], ['full', 8], ['compact', 1]]) {
    // Each line, after what starts it: such a condition, or a plain break.
    const pieces = labels[id].description.split(/(\{[^{}\[\]"]+\["\n"\|\|""\]\}|\n)/);
    assert.equal((pieces.length + 1) / 2, count, `${id}: ${count} lines`);
    for (let at = 1; at < pieces.length; at += 2) {
      const line = pieces[at + 1], asked = /^\{([^{}\[\]"]+)\[/.exec(pieces[at])?.[1];
      if (!asked) {assert.ok(id === 'full' && line.endsWith('🔍{addon.name}'), `${id}: a plain break only before a line that always has something: “${line.slice(0, 50)}”`); continue;}
      assert.deepEqual(new Set(asked.split('::or::').map(one => one.split('::')[0])), parts(line), `${id}: the break before “${line.slice(0, 50)}” asks for what that line shows`);
    }
  }
  // What every setup is sent changed with it (SETUPS_VERSION 20), so every hub's setups are saved again once.
  assert.ok(Number(/export const SETUPS_VERSION = (\d+)/.exec(readFileSync('worker/native.ts', 'utf8'))[1]) >= 20);
});
test('the stream label: Standard unless chosen, the label hubs used to start with now means Standard too, Full is sent when picked, and only the manager writes a custom one', async () => {
  const sent = players, as = text => ({id: 'custom', definitions: {custom: text}}), line = text => `set formatter = ${JSON.stringify(as(text))}`;
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const putHub = async formatter => {const hub = await state(); return (await owner('PUT', '/api/hub', {...hub, defaults: {...hub.defaults, formatter}})).status;};
  const putGroup = async settings => {const group = (await state()).groups[0]; return (await owner('PUT', `/api/groups/${group.id}`, {name: group.name, rows: group.rows, settings, v: group.v})).status;};
  const sync = async () => assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  // A new hub starts on Standard, and that is what its setup holds.
  const start = await state(), group = start.groups[0];
  assert.equal(start.defaults.formatter, 'standard'); await sync(); assert.deepEqual(sent().formatter, as(labels.standard));
  // Only a ready-made label by its name, or two pieces of text.
  for (const wrong of ['long', '', null, 7, [], {name: 'x'}, {name: 1, description: 'y'}, {name: 'x', description: 'y'.repeat(20_001)}]) assert.equal(await putHub(wrong), 400, JSON.stringify(wrong)?.slice(0, 40));
  for (const id of ['compact', 'full', 'standard']) {assert.equal(await putHub(id), 200); assert.equal((await state()).defaults.formatter, id); await sync(); assert.deepEqual(sent().formatter, as(labels[id]), id);}
  // The names the ready-made labels had for a day, 'short' and 'detailed', are no label (no hub holds them).
  for (const was of ['short', 'detailed']) assert.equal(await putHub(was), 400, was);
  // The manager writes one of their own.
  const own = {name: '{stream.resolution}', description: '{stream.filename}', custom: true};
  assert.equal(await putHub(own), 200); assert.deepEqual((await state()).defaults.formatter, own); await sync(); assert.deepEqual(sent().formatter, as({name: own.name, description: own.description}));
  // A hub saved before the ready-made labels holds bare text. Exactly the old starting label, which nobody chose: that means
  // Standard now, so its setup is sent Standard. What the hub has stored is left as it was.
  const old = {name: labels.fullWas.name, description: labels.fullWas.description};
  assert.equal(await putHub('compact'), 200); await sync(); assert.deepEqual(sent().formatter, as(labels.compact));
  assert.equal(await putHub(old), 200); assert.deepEqual((await state()).defaults.formatter, old); await sync(); assert.deepEqual(sent().formatter, as(labels.standard), 'the old starting label means Standard');
  // Full, picked: the old label itself, to the letter, with the note on files that hold more than one episode.
  assert.equal(await putHub('full'), 200); await sync(); assert.deepEqual(sent().formatter, as(labels.full)); assert.deepEqual(sent().formatter.definitions.custom.description.replace(BREAK, '\n'), old.description);
  assert.equal(sent().formatter.definitions.custom.name, labels.full.name); assert.equal(sent().formatter.definitions.custom.description, labels.full.description);
  // The same text saved through the Custom box (marked custom) is the manager's own, and goes as written.
  assert.equal(await putHub({...old, custom: true}), 200); assert.deepEqual((await state()).defaults.formatter, {...old, custom: true}); await sync(); assert.deepEqual(sent().formatter, as(old));
  // Any other bare text is a custom label, as it was.
  assert.equal(await putHub({name: old.name + ' ', description: old.description}), 200); await sync(); assert.deepEqual(sent().formatter, as({name: old.name + ' ', description: old.description}));
  assert.equal(await putHub(old), 200);
  // A group: holding the old starting label, or Standard, is no change from a hub on it (the hub holds the old one here, so it
  // is on Standard); another label, or text of its own, travels as a change for each person in it (Ada here, who changes
  // nothing herself).
  assert.ok(start.people.find(person => person.id === 'ada').groupId === group.id);
  const of = () => sent().variants.find(item => item.id === 'hub-c-ada')?.script.split('\n') ?? [];
  assert.equal(await putGroup({formatter: old}), 200); await sync(); assert.ok(!of().some(text => text.startsWith('set formatter')));
  assert.equal(await putGroup({formatter: 'standard'}), 200); await sync(); assert.ok(!of().some(text => text.startsWith('set formatter')));
  assert.equal(await putGroup({formatter: 'full'}), 200); await sync(); assert.ok(of().includes(line(labels.full)));
  assert.equal(await putGroup({formatter: 'detailed'}), 400);
  assert.equal(await putGroup({formatter: own}), 200); await sync(); assert.ok(of().includes(line({name: own.name, description: own.description})));
  assert.equal(await putGroup({}), 200); assert.equal(await putHub('standard'), 200);
  // A person picks a ready-made label for themselves, never text of their own; one their manager gave them is left alone.
  const ada = async () => (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
  const manage = async (can, settings) => {const p = await ada(); return (await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: settings ?? p.settings, can: {...p.can, ...can}, v: p.v})).status;};
  const mine = async settings => {const p = (await guest('GET', '/api/state')).body.hub.people[0]; return guest('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, ...settings}, can: p.can, trakt: p.trakt, lists: p.lists, v: p.v});};
  const before = await ada(), hers = () => sent().variants.find(item => item.id === 'hub-c-ada').script.split('\n');
  assert.equal(await manage({playback: true}), 200);
  for (const id of ['full', 'compact']) {assert.equal((await mine({formatter: id})).status, 200); await sync(); assert.ok(hers().includes(line(labels[id])), id);}
  const refused = await mine({formatter: own}); assert.equal(refused.status, 403); assert.match(refused.body.message, /Pick Standard, Full or Compact/);
  assert.equal((await mine({formatter: {name: 'x', description: 'y'}})).status, 403); assert.equal((await ada()).settings.formatter, 'compact');
  assert.equal(await manage({}, {...(await ada()).settings, formatter: own}), 200); assert.equal((await mine({quality: 'balanced'})).status, 200, 'the custom label she was given rides along unchanged');
  assert.deepEqual((await ada()).settings.formatter, own); assert.equal((await mine({formatter: {...own, name: 'hers'}})).status, 403); assert.equal((await mine({formatter: 'short'})).status, 400); assert.equal((await mine({formatter: 'standard'})).status, 200); assert.equal((await ada()).settings.formatter, 'standard');
  // As it was, for the tests that follow.
  assert.equal(await manage(before.can, before.settings), 200); await sync();
  assert.deepEqual(sent().formatter, as(labels.standard)); assert.deepEqual(sent().variants.map(item => item.id).sort(), ['hub-c-ben']);
});
test('the hub’s servers: only the manager, only public https addresses, and a page save cannot change them', async () => {
  assert.equal((await guest('PUT', '/api/host', {aiostreams: '', aiometadata: ''})).status, 403);
  for (const bad of ['http://streams.example', 'https://10.0.0.1', 'https://localhost', 'https://user:pw@streams.example', 'not an address']) assert.equal((await owner('PUT', '/api/host', {aiostreams: bad, aiometadata: ''})).status, 400, bad);
  assert.equal((await owner('PUT', '/api/host', {aiostreams: '', aiometadata: ''})).status, 200);
  const hub = (await owner('GET', '/api/state')).body.hub; assert.equal(hub.hostUrl, ''); assert.deepEqual(hub.missing, []);
  // The site's own two servers (its settings) are sent to the manager, for the Servers card and first-time setup; never to a person.
  assert.deepEqual(hub.usual, {aiostreams: UP, aiometadata: UP}); assert.equal('usual' in (await guest('GET', '/api/state')).body.hub, false);
  assert.equal((await owner('PUT', '/api/hub', {...hub, hostUrl: 'https://elsewhere.example', metaUrl: 'https://elsewhere.example'})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.hostUrl, '');
});

test('Trakt: connected to the hub, a person gets their own Trakt rows in their own setup, from the hub; an ordinary save cannot switch it off, only a deliberate disconnect; the older way, a Token ID from AIOMetadata, is gone', async () => {
  const find = async () => (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'), his = () => playerOf('Benjamin')?.config;
  const rowsAt = config => config.catalogs.filter(item => /^custom\.aiohub_rows\./.test(item.id)), ids = config => rowsAt(config).map(item => item.id);
  assert.match((await owner('GET', '/api/state')).body.hub.traktLink, /\/api\/auth\/trakt\/authorize$/);
  // The older way, a Token ID pasted from AIOMetadata's own Trakt page, is no longer taken, nor anything kept of it removed by it.
  for (const [method, body] of [['POST', {tokenId: 'trakt-token-id-0001'}], ['DELETE', undefined]]) assert.equal((await owner(method, '/api/people/ben/trakt', body)).status, 404, method);
  assert.equal(fake.asked.filter(call => call.endsWith('/api/oauth/token/info')).length, 0, 'AIOMetadata is never asked about one');
  // Connected the current way: Trakt's own sign-in, the login handed over by the page. Not for someone else's page.
  const link = {access: 'ben-trakt-access', refresh: 'ben-trakt-refresh', lasts: 7776000, created: Math.floor(Date.now() / 1000), username: 'benwatches', redirect: `${BASE}/api/trakt/callback`};
  assert.equal((await guest('POST', '/api/people/ben/scrobble/link', link)).status, 403); assert.equal((await find()).trakt, false);
  assert.deepEqual((await owner('POST', '/api/people/ben/scrobble/link', link)).body, {state: 'connected'});
  const state = (await owner('GET', '/api/state')).body, ben = state.hub.people.find(person => person.id === 'ben');
  assert.equal(ben.trakt, true); assert.deepEqual(ben.history, {username: 'benwatches', again: false}); assert.equal('aiomTrakt' in ben, false);
  assert.ok(!JSON.stringify(state).includes('ben-trakt-access') && !JSON.stringify(state).includes('ben-trakt-refresh'));
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  // His own setup reads his Trakt rows from the hub, at an address of his own; nothing of Trakt goes to AIOMetadata itself.
  const home = his(); assert.ok(home, 'his own setup');
  for (const id of ['custom.aiohub_rows.all.watchlist', 'custom.aiohub_rows.movie.recommended', 'custom.aiohub_rows.series.recommended']) assert.ok(ids(home).includes(id), `${id}: ${ids(home)}`);
  assert.equal(home.apiKeys.traktTokenId, undefined); assert.equal(home.hideWatchedTrakt, false); assert.ok(!home.catalogs.some(item => item.source === 'trakt' && /^trakt\.(watchlist|recommendations|upnext|unwatched)/.test(item.id)));
  const address = rowsAt(home)[0].sourceUrl.split('/catalog/')[0];
  assert.ok([...fake.homes.values()].filter(item => item.config !== home).every(item => !JSON.stringify(item.config).includes(address)), 'nobody else gets his rows');
  // A row he does not have is not there for someone else, and an invited person only ever gets their own.
  assert.equal((await owner('GET', '/api/previews')).body.rows.watchlist, undefined); assert.equal((await guest('GET', '/api/previews?person=ben')).body.rows.watchlist, undefined);
  // An ordinary save of the person cannot switch the connection off. Hiding what's been watched never goes by Trakt on
  // AIOMetadata, whatever Watched titles says: AIOMetadata holds no Trakt of his (the hub's own rows leave it out instead).
  const was = await find();
  assert.equal((await owner('PUT', '/api/people/ben', {name: was.name, groupId: was.groupId, rows: was.rows, settings: {...was.settings, hideWatched: true}, can: was.can, trakt: false, lists: false, v: was.v})).status, 200);
  assert.equal((await find()).trakt, true); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'}); assert.equal(his().hideWatchedTrakt, false); assert.equal(his().apiKeys.traktTokenId, undefined);
  const again = await find(); assert.equal((await owner('PUT', '/api/people/ben', {name: again.name, groupId: again.groupId, rows: again.rows, settings: {...again.settings, hideWatched: false}, can: again.can, trakt: false, lists: false, v: again.v})).status, 200);
  // Disconnected on purpose: nothing of Trakt's is read for him any more. His Watchlist waits (learned:D-RW-4): it stays in his setup,
  // noted empty at the sync, so it is on none of his apps until he connects Trakt or MDBList again, with no setup saved for it then.
  assert.equal((await owner('DELETE', '/api/people/ben/scrobble')).status, 200); assert.equal((await find()).trakt, false); assert.equal((await find()).history, null);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.ok(ids(his()).includes('custom.aiohub_rows.all.watchlist'), String(ids(his())));
  assert.ok(Object.keys(JSON.parse(sql("SELECT items FROM rows_cache WHERE person = 'ben' AND kind = 'empty'")[0]?.items ?? '{}')).includes('all/watchlist'));
});

/* Your year (worker/year.ts; learned:D-YR-1): a member reads only their own; the manager reads anyone's in the hub, as the rest of that page. */
test('Your year: a member reads only their own year, the manager anyone’s, never another member’s', async () => {
  const mine = await guest('GET', '/api/people/ada/year'), theirs = await guest('GET', '/api/people/ben/year');
  assert.equal(mine.status, 200); assert.equal(typeof mine.body.shown, 'boolean'); assert.ok('year' in mine.body);
  assert.equal(theirs.status, 403); assert.equal(theirs.body.year, undefined);
  assert.equal((await owner('GET', '/api/people/ben/year')).status, 200); assert.equal((await stranger('GET', '/api/people/ben/year')).status, 401);
  // The hub's time zone: its manager's browser's, as their page says it, only a real one; a member's page never sets it.
  const zone = () => sql("SELECT items FROM rows_cache WHERE person = '#hub' AND kind = 'zone'")[0]?.items;
  await owner('GET', '/api/state', undefined, {'x-time-zone': 'Africa/Lagos'}); await idle(); assert.equal(zone(), 'Africa/Lagos');
  for (const wrong of ['Not/AZone', '+01:00', 'x'.repeat(80)]) {await owner('GET', '/api/state', undefined, {'x-time-zone': wrong}); await idle(); assert.equal(zone(), 'Africa/Lagos', wrong);}
  await guest('GET', '/api/state', undefined, {'x-time-zone': 'Asia/Tokyo'}); await idle(); assert.equal(zone(), 'Africa/Lagos');
  await owner('GET', '/api/state', undefined, {'x-time-zone': 'America/Chicago'}); await idle(); assert.equal(zone(), 'America/Chicago');
});
test('MDBList: a person’s own key records only their plays, in their own setup', async () => {
  const mine = () => [...fake.homes.values()].find(home => home.config.apiKeys.mdblist === 'bens-own-mdblist-key');
  assert.equal((await owner('POST', '/api/people/ben/mdblist', {key: 'someone-elses-wrong-key'})).status, 400);
  for (const key of ['busy-mdblist-key', 'down-mdblist-key']) assert.equal((await owner('POST', '/api/people/ben/mdblist', {key})).status, 502);
  assert.deepEqual((await owner('POST', '/api/people/ben/mdblist', {key: 'bens-own-mdblist-key'})).body, {username: 'benlists'});
  const state = (await owner('GET', '/api/state')).body; assert.equal(state.hub.people.find(person => person.id === 'ben').lists, true); assert.ok(!JSON.stringify(state).includes('bens-own-mdblist-key'));
  // The background work counts him for the daily send of what MDBList lacks, and says how often a person's Trakt sync turn comes
  // (never how many people sync across the site).
  assert.equal(state.hub.jobs.listers, 1); assert.equal(state.hub.jobs.listed, null); assert.equal(state.hub.syncEvery, 20); assert.equal(state.hub.jobs.syncAll, undefined);
  // Trakt sync is the person's own to turn on, look at or run: the manager is refused each of them, whatever is sent.
  for (const [method, path] of [['POST', ''], ['GET', ''], ['GET', '/synced'], ['POST', '/pass']]) assert.equal((await owner(method, `/api/people/ben/matching${path}`, method === 'GET' ? undefined : {on: true, earlier: true})).status, 403, `${method} ${path}`);
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.equal(mine().config.playbackReporting, true); assert.equal(mine().config.mdblistWatchTracking, true);
  // It is his own setup, the one his apps sign in to. Everyone else's setups record nothing, and AIOStreams records for nobody:
  // it keeps no user, and no Home to record through.
  assert.equal(mine(), playerOf('Benjamin')); assert.equal(fake.homes.size, 3);
  for (const home of fake.homes.values()) if (home !== mine()) {assert.equal(home.config.playbackReporting, false); assert.equal(home.config.mdblistWatchTracking, false);}
  assert.deepEqual(players().jellyfin.personas, []); assert.equal(players().presets.find(item => item.instanceId === 'h01'), undefined);
  assert.equal((await owner('DELETE', '/api/people/ben/mdblist')).status, 200); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  // Sync switched off, the key stays on his own setup only to read his lists: it records and hides nothing.
  assert.equal(mine(), playerOf('Benjamin')); assert.deepEqual([mine().config.playbackReporting, mine().config.mdblistWatchTracking, mine().config.hideWatchedMdblist], [false, false, false]);
  const kept = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'); assert.deepEqual([kept.lists, kept.listsKept], [false, true]);
  // The key itself removed: nothing of MDBList is left in his setup.
  assert.equal((await owner('DELETE', '/api/people/ben/mdblist/key')).status, 200); assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.equal(mine(), undefined); assert.equal(playerOf('Benjamin').config.apiKeys.mdblist, undefined);
});

test('advanced: the way into the hub’s own setups is for the manager, behind the password, and never in page data', async () => {
  assert.equal((await guest('POST', '/api/hub/advanced', {password: 'my own password'})).status, 403);
  assert.equal((await owner('POST', '/api/hub/advanced', {password: 'not it'})).status, 403);
  const state = JSON.stringify((await owner('GET', '/api/state')).body), setup = [...fake.configs.entries()][0];
  assert.ok(!state.includes(setup[1].password) && !state.includes(`"${setup[0]}"`));
  // Every person's own setup comes with its way in, joined or not: whoever runs the hub keeps it working (PRIVACY.md says so).
  // One whose person is gone (removed, their setup not swept from AIOMetadata yet) is not listed at all.
  const own = () => owner('POST', '/api/hub/advanced', {password: 'correct horse'}).then(answer => answer.body.own.filter(door => !door.group));
  const setups = sql("SELECT s.owner, p.joined FROM secrets s JOIN people p ON p.hub = s.hub AND p.id = s.owner WHERE s.kind IN ('aiom', 'catalogs')");
  const joined = setups.find(row => row.joined), open = setups.find(row => !row.joined), name = id => sql(`SELECT name FROM people WHERE id = '${id}'`)[0].name;
  assert.ok(joined && open, JSON.stringify(setups)); const doors = await own();
  for (const who of [joined, open]) {const door = doors.find(item => item.name === name(who.owner)); assert.ok(door.id && door.password && door.open.includes(door.id) && !('joined' in door), JSON.stringify(Object.keys(door)));}
  const theirs = doors.find(door => door.name === name(open.owner));
  const was = sql(`SELECT * FROM people WHERE id = '${open.owner}'`)[0]; sql(`DELETE FROM people WHERE id = '${open.owner}'`);
  try {const left = await own(); assert.equal(left.length, doors.length - 1); assert.ok(!JSON.stringify(left).includes(theirs.password));}
  finally {sql(`INSERT INTO people (${Object.keys(was).join(', ')}) VALUES (${Object.values(was).map(value => value === null ? 'NULL' : typeof value === 'number' ? value : `'${String(value).replaceAll("'", "''")}'`).join(', ')})`);}
});

test('a passkey signs the manager in with no hub code or password', async () => {
  const {createHash, sign, KeyObject} = await import('node:crypto'), b = bytes => Buffer.from(bytes).toString('base64url');
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']), key = b(await crypto.subtle.exportKey('spki', pair.publicKey));
  const said = (type, challenge, origin = BASE) => Buffer.from(JSON.stringify({type, challenge: b(Buffer.from(challenge)), origin}));
  const start = (await owner('POST', '/api/account/passkeys/options', {})).body, id = 'credential-one-0123456789';
  // Adding needs a signed-in manager, the site's own challenge, and this site as the origin.
  assert.equal((await stranger('POST', '/api/account/passkeys', {})).status, 401); assert.equal((await guest('POST', '/api/account/passkeys/options', {})).status, 403);
  assert.equal((await owner('POST', '/api/account/passkeys', {id, key, alg: -7, clientData: b(said('webauthn.create', start.challenge, 'https://elsewhere.example')), challenge: start.challenge, proof: start.proof})).status, 400);
  assert.equal((await owner('POST', '/api/account/passkeys', {id, key, alg: -7, clientData: b(said('webauthn.create', 'made-up.9999999999')), challenge: 'made-up.9999999999', proof: start.proof})).status, 400);
  assert.equal((await owner('POST', '/api/account/passkeys', {id, key, alg: -7, clientData: b(said('webauthn.create', start.challenge)), challenge: start.challenge, proof: start.proof, name: 'Mac · Safari'})).status, 200);
  const held = (await owner('GET', '/api/state')).body.hub.me.passkeys; assert.equal(held.length, 1); assert.equal(held[0].name, 'Mac · Safari'); assert.ok(!JSON.stringify(held).includes(key));
  // Signing in: the passkey signs the site's challenge. A wrong signature, another site, or a made-up challenge is refused.
  const attempt = async (change = {}) => {
    const fresh = client(), go = (await fresh('GET', '/api/passkey')).body, origin = change.origin ?? BASE;
    const auth = Buffer.concat([createHash('sha256').update(new URL(BASE).hostname).digest(), Buffer.from([change.absent ? 0 : 5, 0, 0, 0, 1])]), clientData = said('webauthn.get', go.challenge, origin);
    const signature = sign('sha256', Buffer.concat([auth, createHash('sha256').update(change.other ? Buffer.from('something else') : clientData).digest()]), {key: KeyObject.from(pair.privateKey), dsaEncoding: 'der'});
    const answer = await fresh('POST', '/api/passkey', {id: change.id ?? id, clientData: b(clientData), authData: b(auth), signature: b(signature), challenge: go.challenge, proof: change.proof ?? go.proof});
    return {status: answer.status, fresh};
  };
  for (const change of [{other: true}, {origin: 'https://elsewhere.example'}, {absent: true}, {id: 'unknown'}, {proof: 'forged'}]) assert.equal((await attempt(change)).status, 403, JSON.stringify(change));
  const into = await attempt(); assert.equal(into.status, 200); assert.equal((await into.fresh('GET', '/api/state')).body.role, 'owner');
  // Removed, it stops working; the password still does.
  assert.equal((await owner('DELETE', `/api/account/passkeys/${held[0].id}`)).status, 200); assert.equal((await attempt()).status, 403);
});

// A passkey as a device would make and use one: a key pair, the public half handed over, and the site's challenge signed.
async function passkey(id) {
  const {createHash, sign, KeyObject} = await import('node:crypto'), b = bytes => Buffer.from(bytes).toString('base64url');
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']), key = b(await crypto.subtle.exportKey('spki', pair.publicKey));
  const said = (type, challenge) => Buffer.from(JSON.stringify({type, challenge: b(Buffer.from(String(challenge))), origin: BASE}));
  let signs = 0;
  return {id, key,
    // Added from a signed-in session `as`, at the manager's address or a person's.
    add: async (as, at, name = 'Phone · Chrome', change = {}) => {const start = (await as('POST', `${at}/options`, {})).body; return as('POST', at, {id: change.id ?? id, key, alg: -7, clientData: b(said('webauthn.create', start.challenge)), challenge: start.challenge, proof: start.proof, name});},
    // Used from a browser nobody is signed in on (or the one given as `change.on`). `token`: on someone's invite link. Its count of
    // signatures goes up by one each time, as a device's does, unless `change.count` says what it is. `sent`: the sign-in as sent.
    use: async (token, change = {}) => {
      const fresh = change.on ?? client(), go = (await fresh('GET', '/api/passkey')).body, clientData = said('webauthn.get', go.challenge), count = Buffer.alloc(4);
      count.writeUInt32BE(change.count ?? ++signs);
      const auth = Buffer.concat([createHash('sha256').update(new URL(BASE).hostname).digest(), Buffer.from([5]), count]);
      const signature = sign('sha256', Buffer.concat([auth, createHash('sha256').update(clientData).digest()]), {key: KeyObject.from(pair.privateKey), dsaEncoding: 'der'});
      const sent = {id: change.id ?? id, clientData: b(clientData), authData: b(auth), signature: b(signature), challenge: go.challenge, proof: go.proof, ...(token === undefined ? {} : {token})};
      const answer = await fresh('POST', '/api/passkey', sent);
      return {status: answer.status, message: answer.body?.message, body: answer.body, state: answer.status === 200 ? (await fresh('GET', '/api/state')).body : null, fresh, sent};
    }};
}
let adaKey;
test('a person’s own passkeys: added, used and removed by them alone, and never anyone else’s way in', async () => {
  const mine = '/api/people/ada/passkeys', one = adaKey = await passkey('ada-passkey-one-0123456789'), managers = await passkey('manager-passkey-two-0123456789');
  // Only they add one, signed in as themselves: not a stranger, not their manager, not another person.
  assert.equal((await stranger('POST', `${mine}/options`, {})).status, 401); assert.equal((await owner('POST', `${mine}/options`, {})).status, 403); assert.equal((await one.add(owner, mine)).status, 403);
  assert.equal((await guest('POST', '/api/people/ben/passkeys/options', {})).status, 403);
  // (A browser that keeps every cookie it is given, as a real one does: the manager's own and the one for the view.)
  const kept = new Map(), browser = async (method, path, body, headers = {}) => {
    const answer = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', cookie: [...kept].map(pair => pair.join('=')).join('; '), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
    for (const set of answer.headers.getSetCookie()) {const [name, value] = set.split(';')[0].split('='); kept.set(name, value);}
    return {status: answer.status, body: await answer.json().catch(() => null)};
  };
  assert.equal((await browser('POST', '/api/signin', {username: hub.code, password: 'correct horse'})).status, 200);
  // Her link there asks for her password like anywhere else. Given it, she is signed in beside the manager (`as`), and that is a
  // sign-in of her own like any other: her passkeys are hers to see, add and remove from it.
  const asked = (await browser('POST', '/api/join', {token: link})).body; assert.equal(asked.ask.joined, true); assert.equal(asked.beside, true); assert.equal(asked.as, undefined); assert.equal(asked.ok, undefined);
  assert.equal((await browser('GET', '/api/state', undefined, {'x-as': 'ada'})).status, 401, 'nothing is held for her until the password is given');
  const viewing = await browser('POST', '/api/join', {token: link, password: 'chosen again'}); assert.deepEqual(viewing.body, {ok: true, who: 'ada', as: 'ada'});
  const view = (method, path, body) => browser(method, path, body, {'x-as': 'ada'});
  assert.equal((await view('GET', '/api/state')).body.role, 'person'); assert.equal((await view('GET', '/api/state')).body.hub.manager, true); assert.equal((await view('POST', `${mine}/options`, {})).status, 200);
  assert.equal((await browser('GET', '/api/state')).body.role, 'owner', 'the manager is still signed in');
  // What the device files it under says nothing of the hub or of them.
  const start = (await guest('POST', `${mine}/options`, {})).body; assert.match(start.user, /^[\w-]{40,64}$/); const user = Buffer.from(start.user, 'base64url'); assert.ok(!user.includes(hub.code) && !user.includes('ada') && !/(^|[^a-z0-9])(ada|ada-[a-z0-9]+)([^a-z0-9]|$)/i.test(start.user), 'random, not their names');
  // (Its text may hold any three letters: 'ada' inside a random one, once a run in eight hundred, is chance, not her name.) assert.deepEqual(start.exclude, []);
  assert.equal((await guest('POST', mine, {id: one.id, key: one.key, alg: -7, clientData: Buffer.from(JSON.stringify({type: 'webauthn.create', challenge: Buffer.from(start.challenge).toString('base64url'), origin: 'https://elsewhere.example'})).toString('base64url'), challenge: start.challenge, proof: start.proof})).status, 400);
  assert.equal((await one.add(guest, mine, 'Phone · Chrome')).status, 200);
  // Theirs to see, by name, wherever they are signed in. Their manager's own view gets how many, and nothing else.
  const own = (await guest('GET', '/api/state')).body.hub; assert.deepEqual(own.me.passkeys.map(key => key.name), ['Phone · Chrome']); assert.equal(own.people[0].passkeys, 1);
  const all = (await owner('GET', '/api/state')).body.hub; assert.equal(all.people.find(person => person.id === 'ada').passkeys, 1); assert.equal(all.people.find(person => person.id === 'ben').passkeys, 0); assert.deepEqual(all.me.passkeys, []);
  for (const seen of [JSON.stringify(all), JSON.stringify((await browser('GET', '/api/state')).body)]) assert.ok(!seen.includes(one.key) && !seen.includes('ada-passkey') && !seen.includes('Phone · Chrome'));
  // Her own list names each by its whole id, which Remove sends (two whose ids began alike were one short id); never the key.
  assert.ok(!JSON.stringify(own).includes(one.key)); assert.equal(own.me.passkeys[0].id, one.id);
  assert.equal((await owner('DELETE', `${mine}/${own.me.passkeys[0].id}`)).status, 403);
  // Signed in beside the manager she sees the same list, adds another and removes it again.
  const besideKey = await passkey('ada-beside-passkey-0123456789'), listed2 = async () => (await view('GET', '/api/state')).body.hub.me.passkeys;
  assert.deepEqual((await listed2()).map(key => key.name), ['Phone · Chrome']); assert.equal((await besideKey.add(view, mine, 'Shared Mac · Chrome')).status, 200);
  assert.deepEqual((await listed2()).map(key => key.name), ['Phone · Chrome', 'Shared Mac · Chrome']); assert.ok(!JSON.stringify((await view('GET', '/api/state')).body).includes(one.key));
  assert.equal((await view('DELETE', `${mine}/${(await listed2())[1].id}`)).status, 200); assert.deepEqual((await listed2()).map(key => key.name), ['Phone · Chrome']); assert.equal((await besideKey.use()).status, 403);
  // Her passkey on her link in that browser does the same as her password there: beside the manager, who stays signed in.
  const keyed = await one.use(link, {on: browser}); assert.equal(keyed.status, 200); assert.deepEqual(keyed.body, {ok: true, who: 'ada', as: 'ada'}); assert.equal(keyed.state.role, 'owner'); assert.equal((await view('GET', '/api/state')).body.personId, 'ada');
  // Sign out from there ends only her sign-in in that browser.
  assert.equal((await view('POST', '/api/signout', {})).status, 200); assert.equal((await view('GET', '/api/state')).status, 401); assert.equal((await browser('GET', '/api/state')).body.role, 'owner');
  // It signs them in, as themselves, with nothing typed: from the site's front page and from their own link.
  const into = await one.use(); assert.equal(into.status, 200); assert.equal(into.state.role, 'person'); assert.equal(into.state.personId, 'ada'); assert.deepEqual(into.state.hub.people.map(person => person.id), ['ada']); assert.equal(into.state.hub.hostUrl, '');
  assert.equal((await into.fresh('PUT', '/api/hub', {})).status, 403); assert.equal((await into.fresh('GET', '/api/people/ben/signin')).status, 403);
  assert.equal((await one.use(link)).status, 200);
  // A session it made is as good as a password's, and no more: it can add another passkey, and ends with the others on a reset.
  // On someone else's link it opens nothing, and nor does the manager's passkey there; the manager's still lands as the manager.
  const bens = (await owner('GET', '/api/people/ben/signin')).body.link.split('/join/')[1];
  assert.equal((await client()('POST', '/api/join', {token: bens, password: 'bens own password'})).status, 200);
  const wrong = await one.use(bens); assert.equal(wrong.status, 403); assert.match(wrong.message, /belongs to someone else/);
  assert.equal((await managers.add(owner, '/api/account/passkeys', 'Mac · Safari')).status, 200);
  assert.equal((await managers.use(link)).status, 403); const boss = await managers.use(); assert.equal(boss.status, 200); assert.equal(boss.state.role, 'owner'); assert.equal(boss.state.hub.people.length > 1, true);
  // One passkey is one person's: Ben cannot take Ada's id or the manager's as his own, nor the manager Ada's; a second try at one's own is refused too.
  const ben = client(); assert.equal((await ben('POST', '/api/join', {token: bens, password: 'bens own password'})).status, 200);
  const thief = await passkey('bens-passkey-three-0123456789');
  assert.equal((await thief.add(ben, '/api/people/ben/passkeys', 'x', {id: one.id})).status, 400); assert.equal((await thief.add(ben, '/api/people/ben/passkeys', 'x', {id: managers.id})).status, 400);
  assert.equal((await thief.add(owner, '/api/account/passkeys', 'x', {id: one.id})).status, 400); assert.equal((await one.add(guest, mine)).status, 400);
  assert.equal((await ben('POST', '/api/people/ada/passkeys/options', {})).status, 403); assert.equal((await ben('DELETE', `/api/people/ada/passkeys/${own.me.passkeys[0].id}`)).status, 403);
  // Ben's own key under Ada's id signs nothing in, and Ben's own passkey lands as Ben.
  assert.equal((await thief.use(undefined, {id: one.id})).status, 403);
  assert.equal((await thief.add(ben, '/api/people/ben/passkeys', 'Ben’s phone')).status, 200); const asBen = await thief.use(); assert.equal(asBen.state.personId, 'ben'); assert.equal((await thief.use(link)).status, 403);
  assert.deepEqual((await ben('GET', '/api/state')).body.hub.me.passkeys.map(key => key.name), ['Ben’s phone']);
  // Another hub on the same site, with someone of the same name: nothing of Ada's is theirs to list, remove or take, and what
  // their device files a passkey under differs.
  const {createHash} = await import('node:crypto'), token = 'sother-hub-session-token', other = '/api/people/ada/passkeys', there = (method, path, body) => client()(method, path, body, {cookie: `hub_s=${token}`});
  sql(`INSERT INTO accounts (id, username, name, pass, created) VALUES ('acct-other', 'othercode', '', 'x', 1); INSERT INTO hubs (id, code, owner, data, created) VALUES ('hub-other', 'othercode', 'acct-other', '{}', 1);
    INSERT INTO people (hub, id, grp, name, data, joined, jf, invite, created) VALUES ('hub-other', 'ada', 'g', 'Ada L', '{}', 1, 'jf-other-ada', 'invite-other-ada', 1);
    INSERT INTO sessions (id, hub, person, expires) VALUES ('${createHash('sha256').update(token).digest('hex')}', 'hub-other', 'ada', ${Math.floor(Date.now() / 1000) + 600})`);
  try {
    const theirs = (await there('POST', `${other}/options`, {})).body; assert.deepEqual(theirs.exclude, []); assert.notEqual(theirs.user, start.user);
    assert.equal((await there('DELETE', `${other}/${own.me.passkeys[0].id}`)).status, 200); assert.equal((await one.use()).status, 200, 'another hub’s Ada removed this one’s passkey');
    assert.equal((await thief.add(there, other, 'x', {id: one.id})).status, 400);
    const far = await passkey('other-hub-passkey-0123456789'); assert.equal((await far.add(there, other, 'Far away')).status, 200);
    const landed = await far.use(); assert.equal(landed.status, 200); assert.equal((await landed.fresh('POST', `${mine}/options`, {})).body.exclude.length, 1, 'their session is for their own hub');
    assert.deepEqual((await landed.fresh('POST', `${other}/options`, {})).body.exclude, [far.id]); assert.equal((await far.use(link)).status, 403);
    assert.equal((await guest('GET', '/api/state')).body.hub.me.passkeys.length, 1);
  } finally {sql("DELETE FROM person_passkeys WHERE hub = 'hub-other'; DELETE FROM sessions WHERE hub = 'hub-other'; DELETE FROM people WHERE hub = 'hub-other'; DELETE FROM hubs WHERE id = 'hub-other'; DELETE FROM accounts WHERE id = 'acct-other'");}
  // Ten is the most.
  const spare = []; for (let n = 0; n < 9; n++) {spare.push(await passkey(`ada-spare-${n}-0123456789abcdef`)); assert.equal((await spare[n].add(guest, mine, `Spare ${n}`)).status, 200);}
  const eleventh = await passkey('ada-eleventh-0123456789abcdef'), full = await eleventh.add(guest, mine); assert.equal(full.status, 400); assert.match(full.body.message, /Ten passkeys/);
  // Removed by them, one stops working and the rest go on.
  const listed = (await guest('GET', '/api/state')).body.hub.me.passkeys; assert.equal(listed.length, 10);
  assert.equal((await guest('DELETE', `${mine}/${listed.find(key => key.name === 'Spare 0').id}`)).status, 200); assert.equal((await spare[0].use()).status, 403); assert.equal((await spare[1].use()).status, 200); assert.equal((await one.use()).status, 200);
  // Ten is counted in the insert itself: at nine, two added at once make ten, not eleven.
  const twins = [await passkey('ada-at-once-a-0123456789abcdef'), await passkey('ada-at-once-b-0123456789abcdef')], both = await Promise.all(twins.map(key => key.add(guest, mine, 'At once')));
  assert.deepEqual(both.map(answer => answer.status).sort(), [200, 400]); assert.match(both.find(answer => answer.status === 400).body.message, /Ten passkeys/);
  assert.equal(sql("SELECT count(*) AS n FROM person_passkeys WHERE person = 'ada'")[0].n, 10);
  assert.equal((await guest('DELETE', `${mine}/${(await guest('GET', '/api/state')).body.hub.me.passkeys.find(key => key.name === 'At once').id}`)).status, 200);
  // "Reset" is the manager's tool for someone who lost their way in: the password, every page they were signed in on, and every
  // passkey of theirs go. Nobody else's do.
  assert.equal((await owner('POST', '/api/people/ben/reset', {})).status, 200); assert.equal((await thief.use()).status, 403); assert.equal((await ben('GET', '/api/state')).status, 401); assert.equal(asBen.fresh && (await asBen.fresh('GET', '/api/state')).status, 401);
  assert.equal(sql("SELECT count(*) AS n FROM person_passkeys WHERE person = 'ben'")[0].n, 0); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben').passkeys, 0);
  assert.equal((await one.use()).status, 200); assert.equal((await managers.use()).status, 200);
  assert.equal((await owner('DELETE', `/api/account/passkeys/${(await owner('GET', '/api/state')).body.hub.me.passkeys[0].id}`)).status, 200);
});

test('a passkey sign-in is good once and its count must go up; Remove names the whole id, and only the whole id', async () => {
  const mine = '/api/people/ada/passkeys', hubId = sql("SELECT hub FROM people WHERE id = 'ada'")[0].hub, listed = async () => (await guest('GET', '/api/state')).body.hub.me.passkeys, giveBack = givenBack();
  // The same sign-in sent again opens nothing: its challenge was used. Noted as hers (her hub and id) until it would have expired.
  const first = await adaKey.use(); assert.equal(first.status, 200);
  const again = await client()('POST', '/api/passkey', first.sent); assert.equal(again.status, 403); assert.match(again.body.message, /already used/);
  assert.deepEqual(sql(`SELECT hub, owner, expires FROM passkey_challenges WHERE challenge = '${first.sent.challenge}'`), [{hub: hubId, owner: 'ada', expires: Number(first.sent.challenge.split('.')[1])}]);
  // Nothing expired stays: it goes as the next is noted, so the table never holds more than five minutes' worth.
  sql(`INSERT INTO passkey_challenges (hub, owner, challenge, expires) VALUES ('${hubId}', 'ada', 'long-gone.1', 1)`);
  assert.equal((await adaKey.use()).status, 200); assert.equal(sql(`SELECT count(*) AS n FROM passkey_challenges WHERE expires < ${Math.floor(Date.now() / 1000)}`)[0].n, 0);
  // Its count is the device's own, up by one each signature. Once above 0, one that is not higher than the last may be a copy
  // signing beside it: refused, and the real one goes on.
  const signs = sql(`SELECT signs FROM person_passkeys WHERE id = '${adaKey.id}'`)[0].signs; assert.ok(signs > 1, String(signs));
  for (const count of [signs, signs - 1, 0]) {const copy = await adaKey.use(undefined, {count}); assert.equal(copy.status, 403, `count ${count}`); assert.match(copy.message, /could not be trusted/);}
  assert.equal((await adaKey.use()).status, 200); assert.ok(sql(`SELECT signs FROM person_passkeys WHERE id = '${adaKey.id}'`)[0].signs > signs);
  // Removed by its whole id: the spares go one by one, and each stops working.
  for (const n of [1, 2, 3, 4]) assert.equal((await guest('DELETE', `${mine}/${encodeURIComponent(`ada-spare-${n}-0123456789abcdef`)}`)).status, 200);
  assert.deepEqual((await listed()).map(key => key.name).filter(name => /^Spare [1-4]$/.test(name)), []);
  // A passkey whose device always says 0 (many do) is taken every time.
  const zero = await passkey('ada-says-zero-0123456789abcdef'); assert.equal((await zero.add(guest, mine, 'Says zero')).status, 200);
  for (let n = 0; n < 2; n++) assert.equal((await zero.use(undefined, {count: 0})).status, 200);
  // Only the whole id names one: its first 16 characters, as the page sent before 26 Dec, remove nothing, even when one alone begins so.
  const twins = [await passkey('ada-twin-start-0-alpha-0123456789'), await passkey('ada-twin-start-0-beta-0123456789')];
  for (const [n, twin] of twins.entries()) assert.equal((await twin.add(guest, mine, `Twin ${n}`)).status, 200);
  assert.equal((await guest('DELETE', `${mine}/ada-twin-start-0`)).status, 200); assert.deepEqual((await listed()).filter(key => key.name.startsWith('Twin')).length, 2);
  assert.equal((await guest('DELETE', `${mine}/${'ada-spare-5-0123456789abcdef'.slice(0, 16)}`)).status, 200); assert.ok((await listed()).some(key => key.name === 'Spare 5'));
  assert.equal((await guest('DELETE', `${mine}/${encodeURIComponent(twins[0].id)}`)).status, 200); assert.deepEqual((await listed()).filter(key => key.name.startsWith('Twin')).map(key => key.name), ['Twin 1']);
  assert.equal((await twins[0].use()).status, 403); assert.equal((await twins[1].use()).status, 200);
  // Adding one is good once too: the same answer sent again adds nothing.
  const late = await passkey('ada-added-once-0123456789abcdef'), start = (await guest('POST', `${mine}/options`, {})).body;
  const made = {id: late.id, key: late.key, alg: -7, clientData: Buffer.from(JSON.stringify({type: 'webauthn.create', challenge: Buffer.from(start.challenge).toString('base64url'), origin: BASE})).toString('base64url'), challenge: start.challenge, proof: start.proof, name: 'Once'};
  assert.equal((await guest('POST', mine, made)).status, 200); assert.equal((await guest('DELETE', `${mine}/${encodeURIComponent(late.id)}`)).status, 200);
  assert.equal((await guest('POST', mine, made)).status, 400); assert.ok(!(await listed()).some(key => key.name === 'Once'));
  giveBack();
});
test('a person’s link asks for that page’s password, their manager included, unless this browser holds their sign-in already; on a link nobody has used, whoever opens it chooses the password', async () => {
  // The manager's browser, keeping every cookie it is given.
  const kept = new Map(), browser = async (method, path, body, headers = {}) => {
    const answer = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', cookie: [...kept].map(pair => pair.join('=')).join('; '), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
    for (const set of answer.headers.getSetCookie()) {const [name, value] = set.split(';')[0].split('='); kept.set(name, value);}
    return {status: answer.status, body: await answer.json().catch(() => null)};
  };
  assert.equal((await browser('POST', '/api/signin', {username: hub.code, password: 'correct horse'})).status, 200);
  // Someone new, whose link nobody has used (made here, and removed at the end).
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  assert.equal((await owner('PUT', '/api/people/cy', {name: 'Cy', groupId: ben.groupId, rows: null, settings: {}, can: ben.can, trakt: false, lists: false})).status, 200);
  const cys = (await owner('GET', '/api/people/cy/signin')).body.link.split('/join/')[1], as = id => (method, path, body) => browser(method, path, body, {'x-as': id});
  // The manager opens it: asked to choose a password like anyone holding the link, with no dead end and nothing opened yet.
  assert.deepEqual((await browser('POST', '/api/join', {token: cys})).body, {ask: {name: 'Cy', username: 'Cy', owner: '', joined: false}, beside: true});
  assert.equal((await as('cy')('GET', '/api/state')).status, 401); assert.equal((await browser('POST', '/api/join', {token: cys, password: 'short'})).status, 400);
  assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'cy').joined, false);
  // Choosing one lands that tab as Cy, with the manager to go back to; the manager's own view is still signed in.
  assert.deepEqual((await browser('POST', '/api/join', {token: cys, password: 'cy first password'})).body, {ok: true, who: 'cy', as: 'cy'});
  const cy = (await as('cy')('GET', '/api/state')).body; assert.equal(cy.role, 'person'); assert.equal(cy.personId, 'cy'); assert.equal(cy.hub.manager, true); assert.deepEqual(cy.hub.people.map(person => person.id), ['cy']);
  assert.equal((await browser('GET', '/api/state')).body.role, 'owner'); assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'cy').joined, true);
  // A tab already signed in as Cy opens the link straight away. So does a new tab of this browser, which holds Cy's sign-in beside the
  // manager's (owner, 10 Dec): it is told to be Cy's, with no password asked, as their password made that sign-in.
  assert.deepEqual((await as('cy')('POST', '/api/join', {token: cys})).body, {ok: true});
  assert.deepEqual((await browser('POST', '/api/join', {token: cys})).body, {ok: true, as: 'cy'});
  // Only a sign-in that still counts: ended (out of date, or deleted), or another person's under Cy's name, and the link asks.
  const asks = async (why) => {const got = (await browser('POST', '/api/join', {token: cys})).body; assert.equal(got.ok, undefined, why); assert.equal(got.as, undefined, why); assert.equal(got.ask.joined, true, why); assert.equal(got.beside, true, why);};
  const cySession = sql("SELECT id, expires FROM sessions WHERE person = 'cy'")[0];
  sql(`UPDATE sessions SET expires = ${Math.floor(Date.now() / 1000) - 1} WHERE id = '${cySession.id}'`); await asks('expired');
  sql(`UPDATE sessions SET expires = ${cySession.expires}, person = 'ada' WHERE id = '${cySession.id}'`); await asks('someone else’s');
  sql(`UPDATE sessions SET person = 'cy' WHERE id = '${cySession.id}'`); assert.deepEqual((await browser('POST', '/api/join', {token: cys})).body, {ok: true, as: 'cy'});
  // From Cy's tab, Ada's link asks too, and says the manager is here.
  const adas = (await as('cy')('POST', '/api/join', {token: link})).body; assert.equal(adas.ask.joined, true); assert.equal(adas.beside, true); assert.equal(adas.ok, undefined);
  // A sign-in beside the manager from before links asked for the password (the manager's browser was once let in without it) no
  // longer counts: that tab is not signed in, the link asks, and the manager's own view is as it was. One made since is fine.
  const since = Date.UTC(2026, 10, 28, 22) / 1000, was = sql("SELECT id, started FROM sessions WHERE person = 'cy'");
  assert.equal(was.length, 1); sql(`UPDATE sessions SET started = ${since - 60} WHERE person = 'cy'`);
  assert.equal((await as('cy')('GET', '/api/state')).status, 401); assert.equal((await as('cy')('POST', '/api/people/cy/passkeys/options', {})).status, 401); assert.equal((await browser('GET', '/api/state')).body.role, 'owner');
  const asked = (await as('cy')('POST', '/api/join', {token: cys})).body; assert.equal(asked.ok, undefined); assert.equal(asked.ask.joined, true); assert.equal(asked.beside, true);
  await asks('made before links asked: maybe by the manager alone');
  sql(`UPDATE sessions SET started = ${was[0].started} WHERE person = 'cy'`); assert.equal((await as('cy')('GET', '/api/state')).body.personId, 'cy');
  // Sign out in Cy's tab ends Cy's sign-in alone.
  const heldCookie = kept.get('hub_p_cy');
  assert.equal((await as('cy')('POST', '/api/signout', {})).status, 200); assert.equal((await as('cy')('GET', '/api/state')).status, 401); assert.equal((await browser('GET', '/api/state')).body.role, 'owner');
  // The manager's sign-in alone opens nothing (the hole closed on 28 Nov), nor does the cookie of a sign-in that ended.
  await asks('the manager alone'); kept.set('hub_p_cy', heldCookie); await asks('deleted'); kept.delete('hub_p_cy');
  // A wrong password is refused for the manager as for anyone, and counted the same way: the link is cut off after a few, for
  // the right password too, and nothing was opened.
  const tries = []; for (let n = 0; n < 9; n++) tries.push((await browser('POST', '/api/join', {token: cys, password: `guess ${n}`})).status);
  const cut = tries.indexOf(429); assert.ok(cut > 0 && cut <= 8, String(tries)); assert.ok(tries.slice(0, cut).every(status => status === 403) && tries.slice(cut).every(status => status === 429), String(tries));
  assert.equal((await browser('POST', '/api/join', {token: cys, password: 'cy first password'})).status, 429); assert.equal((await as('cy')('GET', '/api/state')).status, 401);
  // Without the manager signed in there, the same link signs Cy in as the browser's one sign-in (after the wait, here cleared).
  // (The tries above are also taken back off the count kept for where they came from, which later tests lean on.)
  sql(`DELETE FROM attempts WHERE key LIKE 'join:%'; UPDATE attempts SET count = max(0, count - ${tries.filter(status => status === 403).length}) WHERE key = 'ip:local'`);
  const alone = client(); assert.deepEqual((await alone('POST', '/api/join', {token: cys, password: 'cy first password'})).body, {ok: true, who: 'cy'}); assert.equal((await alone('GET', '/api/state')).body.hub.manager, false);
  // The browser's own sign-in is Cy's: the link opens, from a tab still asking as someone whose sign-in here has ended too.
  assert.deepEqual((await alone('POST', '/api/join', {token: cys})).body, {ok: true}); assert.deepEqual((await alone('POST', '/api/join', {token: cys}, {'x-as': 'gone'})).body, {ok: true});
  // Cy is removed again, and with them every sign-in of theirs.
  assert.equal((await owner('DELETE', '/api/people/cy')).status, 200); assert.equal((await alone('GET', '/api/state')).status, 401);
  assert.equal((await owner('POST', '/api/sync', {})).body.state, 'ok');
});
test('account: password, recovery codes, sign out', async () => {
  assert.equal((await owner('POST', '/api/account/password', {old: 'wrong', password: 'a new password'})).status, 403);
  assert.equal((await owner('POST', '/api/account/password', {old: 'correct horse', password: 'a new password'})).status, 200);
  assert.equal((await owner('GET', '/api/account/recovery')).body.left, 0, 'none until made');
  const codes = (await owner('POST', '/api/account/recovery', {})).body.codes; assert.equal(codes.length, 10); assert.equal((await owner('GET', '/api/account/recovery')).body.left, 10);
  // A passkey of the manager's, working until a recovery code is used.
  const theirs = await passkey('manager-recovered-0123456789abcdef'), giveBack = givenBack(); assert.equal((await theirs.add(owner, '/api/account/passkeys', 'Old phone')).status, 200); const signedIn = await theirs.use(); assert.equal(signedIn.status, 200);
  assert.equal((await owner('POST', '/api/signout', {})).status, 200); assert.equal((await owner('GET', '/api/state')).status, 401);
  assert.equal((await owner('POST', '/api/signin', {username: hub.code, password: 'correct horse'})).status, 403);
  assert.equal((await owner('POST', '/api/signin', {username: hub.code.toUpperCase(), recovery: codes[0], password: 'recovered password'})).status, 200);
  // A recovery code is for a lost way in, maybe a lost device: every other sign-in ends, and every passkey goes, as the password does.
  assert.equal((await signedIn.fresh('GET', '/api/state')).status, 401); assert.equal((await theirs.use()).status, 403);
  assert.deepEqual((await owner('GET', '/api/state')).body.hub.me.passkeys, []); assert.equal(sql(`SELECT count(*) AS n FROM passkeys WHERE id = '${theirs.id}'`)[0].n, 0);
  giveBack();
  assert.equal((await client()('POST', '/api/signin', {username: hub.code.toUpperCase(), recovery: codes[0], password: 'again again'})).status, 403);
  assert.equal((await owner('GET', '/api/account/recovery')).body.left, 9);
  assert.equal((await owner('GET', '/api/state')).body.hub.me.theme, 'auto', 'Match device to start');
  assert.equal((await owner('PUT', '/api/account', {name: 'Sam O', theme: 'light'})).status, 200);
  assert.equal((await owner('GET', '/api/state')).body.hub.me.theme, 'light');
  // The accent: violet to start, one of the few named, and left as it is when a page from before it saves without one.
  assert.equal((await owner('GET', '/api/state')).body.hub.me.accent, 'violet');
  assert.equal((await owner('PUT', '/api/account', {name: 'Sam O', theme: 'light', accent: 'rose'})).status, 200);
  assert.equal((await owner('PUT', '/api/account', {name: 'Sam O', theme: 'light', accent: 'purple'})).status, 400);
  assert.equal((await owner('PUT', '/api/account', {name: 'Sam O', theme: 'dark'})).status, 200);
  assert.deepEqual([(await owner('GET', '/api/state')).body.hub.me.theme, (await owner('GET', '/api/state')).body.hub.me.accent], ['dark', 'rose']);
});

/* ---------- notifications on a device (Web Push: worker/push.ts) and sign-ins to the site (worker/api.ts, signinsOf) ---------- */
/* A device as a browser makes one: its own ECDH key pair and auth secret, and a push service's address (the test run sends there through
   the stand-in: /notify/<host><path>). `json`: what PushSubscription.toJSON() hands the page. */
const deviceFor = path => {const ecdh = createECDH('prime256v1'); ecdh.generateKeys(); const auth = randomBytes(16), endpoint = `https://fcm.googleapis.com/fcm/send/${path}`;
  return {ecdh, auth, endpoint, json: {endpoint, expirationTime: null, keys: {p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url')}}};};
/* A message as the device reads it (RFC 8291, aes128gcm), worked out here on its own from the device's private key: what it says, and
   the record size and sender's key in its header. */
function opened(body, device) {
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), keyid = body.subarray(21, 21 + body[20]), sealed = body.subarray(21 + body[20]);
  const ikm = Buffer.from(hkdfSync('sha256', device.ecdh.computeSecret(keyid), device.auth, Buffer.concat([Buffer.from('WebPush: info\0'), device.ecdh.getPublicKey(), keyid]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)), nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const open = createDecipheriv('aes-128-gcm', cek, nonce); open.setAuthTag(sealed.subarray(sealed.length - 16));
  const plain = Buffer.concat([open.update(sealed.subarray(0, sealed.length - 16)), open.final()]);
  let end = plain.length - 1; while (plain[end] === 0) end--; assert.equal(plain[end], 2, 'the last record ends with its delimiter');
  return {rs, keyid, text: plain.subarray(0, end).toString()};
}
/* A VAPID header (RFC 8292) checked as a push service checks it: its token signed by the key it names (`key`: the site's public key, as the
   page is given it), for that push service. Its claims. */
function vapidOf(header, key, aud) {
  const [, token, named] = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(header) ?? []; assert.ok(token, header); assert.equal(named, key);
  const [head, claims, signature] = token.split('.'), raw = Buffer.from(named, 'base64url');
  const pub = createPublicKey({key: {kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url')}, format: 'jwk'});
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), {key: pub, dsaEncoding: 'ieee-p1363'}, Buffer.from(signature, 'base64url')), 'signed by the site’s key');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), {typ: 'JWT', alg: 'ES256'});
  const said = JSON.parse(Buffer.from(claims, 'base64url')); assert.equal(said.aud, aud); return said;
}
/* A sign-in made straight in the database (as one made a while ago would be), and a client that uses it. */
const madeSignIn = ({account = null, hub: in_ = null, person = null, used, label = '', ua = ''}) => {
  const token = `s${randomBytes(18).toString('base64url')}`, id = createHash('sha256').update(token).digest('hex'), at = Math.floor(Date.now() / 1000);
  sql(`INSERT INTO sessions (id, account, hub, person, expires, started, used, label, app) VALUES ('${id}', ${account ? `'${account}'` : 'NULL'}, ${in_ ? `'${in_}'` : 'NULL'}, ${person ? `'${person}'` : 'NULL'}, ${at + 86400}, ${at - 9 * 86400}, ${used ?? at}, '${label}', 0)`);
  return {id, ask: async (method, path, body, headers = {}) => {const got = await fetch(BASE + path, {method, headers: {origin: BASE, 'content-type': 'application/json', cookie: `hub_s=${token}`, ...(ua ? {'user-agent': ua} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null), cookie: got.headers.get('set-cookie') ?? ''};}, token};
};
const IPHONE_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
test('Web Push as the RFCs say: a message sealed for one device (RFC 8291, its own example to the byte, and read back with the device’s keys), and the site’s token signed for one push service (RFC 8292), kept a while; a browser and device named in short', {skip: !process.features.typescript}, async () => {
  const {encrypt, labelOf, vapid} = await import('../worker/push.ts'), u = text => new Uint8Array(Buffer.from(text, 'base64url')), b = bytes => Buffer.from(bytes).toString('base64url');
  // RFC 8291, Appendix A: the sender's key pair and salt as given there, so the message is the one printed there.
  const asPublic = u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const privateKey = await crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', x: b(asPublic.slice(1, 33)), y: b(asPublic.slice(33))}, {name: 'ECDH', namedCurve: 'P-256'}, false, ['deriveBits']);
  const example = await encrypt(u('V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24'), u('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'), u('BTBZMqHH6r4Tts7J_aSIgg'), {pair: {privateKey}, raw: asPublic}, u('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(b(example), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  // Any message, with a key pair made for it alone: the device reads it back with its own keys, and two are never alike.
  const device = deviceFor('unit'), text = JSON.stringify({title: 'Needs a Look', body: 'Ada left the hub.', open: '#/hub/status'});
  const [one, two] = await Promise.all([1, 2].map(() => encrypt(new TextEncoder().encode(text), device.ecdh.getPublicKey(), device.auth)));
  const read = opened(Buffer.from(one), device); assert.equal(read.text, text); assert.equal(read.rs, 4096); assert.equal(read.keyid.length, 65);
  assert.notEqual(b(one), b(two)); assert.equal(opened(Buffer.from(two), device).text, text);
  assert.throws(() => opened(Buffer.from(one), deviceFor('another')), 'another device cannot read it');
  // The token: ES256, for the push service's origin alone, ending within a day, naming the site; the same one for an hour, then a new one.
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']), raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), at = 1_800_000_000;
  const header = await vapid(pair.privateKey, raw, 'https://hub.example', 'https://fcm.googleapis.com/fcm/send/abc?x=1', at), claims = vapidOf(header, b(raw), 'https://fcm.googleapis.com');
  assert.deepEqual(claims, {aud: 'https://fcm.googleapis.com', exp: at + 12 * 3600, sub: 'https://hub.example'}); assert.ok(claims.exp - at <= 86400);
  assert.equal(await vapid(pair.privateKey, raw, 'https://hub.example', 'https://fcm.googleapis.com/fcm/send/other', at + 3000), header, 'kept for that push service');
  assert.notEqual(await vapid(pair.privateKey, raw, 'https://hub.example', 'https://fcm.googleapis.com/fcm/send/other', at + 3700), header, 'a new one after an hour');
  vapidOf(await vapid(pair.privateKey, raw, 'https://hub.example', 'https://web.push.apple.com/QGx', at), b(raw), 'https://web.push.apple.com');
  // Named in short from the user agent, never kept whole.
  assert.deepEqual([IPHONE_APP, MAC_CHROME, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:132.0) Gecko/20100101 Firefox/132.0', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1', 'curl/8.7.1', ''].map(labelOf),
  ['Safari on iPhone', 'Chrome on Mac', 'Safari on iPhone', 'Chrome on Android', 'Edge on Windows', 'Firefox on Mac', 'Chrome on iPhone', 'A browser', 'A browser']);
});
test('notifications on a device: the site’s key made once and kept sealed; a device kept per sign-in, sealed, only at a push service browsers use; told the manager’s lines (encrypted for it, signed, its TTL and urgency) with the line and a page and nothing else; dropped when its service says it is gone; turned off; the same device under two sign-ins told once; a member’s own kept too', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, account = sql(`SELECT owner FROM hubs WHERE id = '${hubId}'`)[0].owner, pushed = () => fake.pushed ?? [];
  // The site's key pair: made on first need, the same after; only the public half ever leaves, the private kept sealed in the vault.
  // (The devices as the page is told of them, without when the last one was sent and how many it failed: asserted on their own.)
  const pushOf = async ask => {const got = (await ask('GET', '/api/state')).body.hub.push; if (!got) return got; const {last: _, failing: __, ...rest} = got; return rest;};
  const {key} = (await owner('GET', '/api/push/key')).body, raw = Buffer.from(key, 'base64url'); assert.equal(raw.length, 65); assert.equal(raw[0], 4);
  assert.equal((await guest('GET', '/api/push/key')).body.key, key); assert.equal((await stranger('GET', '/api/push/key')).status, 401);
  const kept = sql("SELECT hub, owner, value FROM secrets WHERE kind = 'vapid'"); assert.equal(kept.length, 1); assert.deepEqual([kept[0].hub, kept[0].owner], ['#site', '#site']);
  assert.match(kept[0].value, /^v1\./); assert.ok(!kept[0].value.includes(raw.subarray(1, 33).toString('base64url')), 'sealed whole');
  // Only a push service's address, and a device's keys as they must be.
  const phone = deviceFor('owner-phone');
  for (const bad of [{...phone.json, endpoint: 'https://evil.example/push'}, {...phone.json, endpoint: 'http://fcm.googleapis.com/fcm/send/x'}, {...phone.json, keys: {...phone.json.keys, auth: 'short'}}, {...phone.json, keys: {...phone.json.keys, p256dh: Buffer.alloc(65, 4).toString('base64url')}}, {}])
    assert.equal((await owner('PUT', '/api/push', bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  assert.equal(sql('SELECT count(*) AS n FROM pushes')[0].n, 0);
  // Turned on by a tap (the page says `on`): this device is sent one at once, to show what they look like (sent once the answer is
  // given, so waited for here). Its title short enough for one line on an iPhone.
  const settle = async (from, n) => {for (let i = 0; i < 100 && pushed().length < from + n; i++) await new Promise(done => setTimeout(done, 50)); await new Promise(done => setTimeout(done, 300));};
  let from = pushed().length; assert.equal((await owner('PUT', '/api/push', {...phone.json, on: true})).status, 200); await settle(from, 1);
  const hello = pushed().slice(from); assert.deepEqual(hello.map(one => one.path), ['/notify/fcm.googleapis.com/fcm/send/owner-phone']);
  assert.deepEqual(JSON.parse(opened(hello[0].body, phone).text), {title: 'Notifications Are On', body: 'Your hub can reach you on this device.', open: '#/hub/status'});
  assert.deepEqual([hello[0].headers.ttl, hello[0].headers.urgency], ['300', 'high']);
  // Once for each turning on: the same device sent again by the same sign-in is not told again, tap or not.
  from = pushed().length; for (const again of [{...phone.json, on: true}, phone.json]) assert.equal((await owner('PUT', '/api/push', again)).status, 200);
  await settle(from, 1); assert.equal(pushed().length, from, 'told once');
  const row = sql('SELECT hub, person, ref, value FROM pushes')[0]; assert.deepEqual([row.hub, row.person], [hubId, '#hub']); assert.match(row.value, /^v1\./);
  assert.ok(!row.value.includes('owner-phone') && !row.ref.includes('owner-phone'), 'the address is sealed, and only hashed beside it');
  assert.deepEqual(await pushOf(owner), {devices: 1, here: true});
  // A test, to this device alone: sealed for it, signed for its push service, said to wait five minutes at most and to wake it.
  from = pushed().length; assert.deepEqual((await owner('POST', '/api/push/test', {})).body, {result: 'ok'});
  const test_ = pushed().slice(from); assert.equal(test_.length, 1); assert.equal(test_[0].path, '/notify/fcm.googleapis.com/fcm/send/owner-phone');
  assert.deepEqual([test_[0].headers['content-encoding'], test_[0].headers['content-type'], test_[0].headers.ttl, test_[0].headers.urgency], ['aes128gcm', 'application/octet-stream', '300', 'high']);
  const claims = vapidOf(test_[0].headers.authorization, key, 'https://fcm.googleapis.com'); assert.equal(claims.sub, BASE); assert.ok(claims.exp > Date.now() / 1000 && claims.exp <= Date.now() / 1000 + 86400);
  assert.deepEqual(JSON.parse(opened(test_[0].body, phone).text), {title: 'A Test', body: 'This is how your hub’s notifications look.', open: '#/hub/status'});
  // When the last one was sent, for the card's line ("On · 1 device · Sent 12:04"), and that it went through.
  let shown = (await owner('GET', '/api/state')).body.hub.push; assert.ok(Math.abs(shown.last - Date.now() / 1000) < 60, JSON.stringify(shown)); assert.equal(shown.failing, undefined);
  // The manager's lines go to their devices (worker/failover.ts, send): a new line under Needs a look (worker/needs.ts), as it is said,
  // opening Hub, Status, kept a day by the push service for a device that is off. The first look notes what is there and sends nothing.
  const ada = sql("SELECT name FROM people WHERE id = 'ada'")[0].name, step = async () => assert.equal((await fetch(`${BASE}/api/__test/step?name=needs`, {method: 'POST'})).status, 200);
  // (The phone held twice, as two sign-ins racing could leave it: each kept as made, so each could be read. Told once all the same.)
  const first = sql(`SELECT * FROM pushes WHERE session IN (SELECT session FROM pushes WHERE person = '#hub')`)[0], twice = madeSignIn({account});
  assert.equal((await twice.ask('PUT', '/api/push', phone.json)).status, 200);
  sql(`INSERT INTO pushes (session, hub, person, ref, value, made, off, sent, result) VALUES ('${first.session}', '${first.hub}', '#hub', '${first.ref}', '${first.value}', ${first.made}, '[]', ${first.sent}, ${first.result === null ? 'NULL' : `'${first.result}'`})`);
  assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE ref = '${first.ref}'`)[0].n, 2);
  sql(`DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'`); from = pushed().length; await step(); assert.equal(pushed().length, from, 'the first look sends nothing');
  try {
    sql(`UPDATE people SET left_at = unixepoch() WHERE hub = '${hubId}' AND id = 'ada'; UPDATE rows_cache SET at = at - 1000 WHERE hub = '${hubId}' AND kind = 'needs'`); await step();
    const told = pushed().slice(from).map(one => ({one, said: JSON.parse(opened(one.body, phone).text)})).filter(({said}) => said.body.endsWith('left the hub.'));
    assert.equal(told.length, 1); assert.deepEqual(told[0].said, {title: 'Needs a Look', body: `${ada} left the hub.`, open: '#/hub/status'});
    assert.deepEqual([told[0].one.headers.ttl, told[0].one.headers.urgency], ['86400', 'high']); vapidOf(told[0].one.headers.authorization, key, 'https://fcm.googleapis.com');
  } finally {sql(`UPDATE people SET left_at = 0 WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'; DELETE FROM sessions WHERE id = '${twice.id}'`);}
  // Each of the manager's kinds has its switch on each device (src/data.ts, HUB_KINDS; learned:D-NT-6), all on until one is turned off. Someone
  // left the hub off on the phone: that line is not sent there (nor noted as told, so it goes once the switch is on again). A member's kind
  // is no manager's.
  assert.equal((await owner('PUT', '/api/push/off', {off: ['left', 'near']})).status, 200); assert.deepEqual((await owner('GET', '/api/state')).body.hub.push.off, ['left']);
  const leftLines = since => pushed().slice(since).filter(one => one.path.endsWith('/owner-phone') && JSON.parse(opened(one.body, phone).text).body.endsWith('left the hub.')).length;
  sql(`DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'`); await step(); from = pushed().length;
  try {
    sql(`UPDATE people SET left_at = unixepoch() WHERE hub = '${hubId}' AND id = 'ada'; UPDATE rows_cache SET at = at - 1000 WHERE hub = '${hubId}' AND kind = 'needs'`); await step();
    assert.equal(leftLines(from), 0, 'off on this device');
    assert.equal((await owner('PUT', '/api/push/off', {off: []})).status, 200); sql(`UPDATE rows_cache SET at = at - 1000 WHERE hub = '${hubId}' AND kind = 'needs'`); await step();
    assert.equal(leftLines(from), 1, 'on again: told');
  } finally {sql(`UPDATE people SET left_at = 0 WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'`);}
  // Which kind each line is: by whose it is and its key.
  const {hubKindOf} = await bundled("export {hubKindOf} from './src/data';");
  assert.deepEqual([[true, 'budget'], [true, 'near 2026-12-25'], [true, 'backup'], [true, 'reads 2026-12-25'], [true, 'addon custom-x 1798166700'], [false, 'limit'], [false, 'limit 2026-12-29 14400'], [true, 'budget 2026-12-29 308000'], [true, 'near 2026-12-29 308000'], [false, 'paused Strand · Mac'], [false, 'left'], [false, 'trakt-again'], [false, 'signin'], [false, 'silent Strand · Mac'], [false, 'profile']].map(([hub_, key]) => hubKindOf(hub_, key)),
    ['budget', 'budget', undefined, undefined, 'addons', 'limit', 'limit', 'budget', 'budget', 'paused', 'left', 'hand', 'hand', 'hand', 'hand']);
  // A device its push service no longer has (410, as for one that dropped it) is forgotten at the first send; one busy (429) is kept.
  const tablet = madeSignIn({account}), gone = deviceFor('tablet-gone'), busy = deviceFor('laptop-busy'), laptop = madeSignIn({account});
  assert.equal((await tablet.ask('PUT', '/api/push', gone.json)).status, 200); assert.equal((await laptop.ask('PUT', '/api/push', busy.json)).status, 200);
  assert.deepEqual(await pushOf(owner), {devices: 3, here: true});
  assert.deepEqual((await tablet.ask('POST', '/api/push/test', {})).body, {result: 'gone'}); assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE session = '${tablet.id}'`)[0].n, 0);
  assert.deepEqual((await laptop.ask('POST', '/api/push/test', {})).body, {result: '4xx'}); assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE session = '${laptop.id}'`)[0].n, 1);
  shown = (await owner('GET', '/api/state')).body.hub.push; assert.equal(shown.failing, 1, 'the card opens, saying one device didn’t get the last');
  assert.deepEqual((await tablet.ask('POST', '/api/push/test', {})).body, {result: 'off'});
  // Turned off on the laptop: forgotten there; the phone's stays.
  assert.equal((await laptop.ask('DELETE', '/api/push')).status, 200); assert.deepEqual(await pushOf(owner), {devices: 1, here: true}); assert.equal((await owner('GET', '/api/state')).body.hub.push.failing, undefined);
  // The phone signed in again beside its old sign-in (as after a sign-in ended and a new one began there): one device, told once.
  // Taken up again by itself (the page sends no `on`): nothing is sent to it.
  from = pushed().length; const again = madeSignIn({account}); assert.equal((await again.ask('PUT', '/api/push', phone.json)).status, 200);
  await settle(from, 1); assert.equal(pushed().length, from, 'taken up again: nothing sent');
  assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE hub = '${hubId}' AND person = '#hub'`)[0].n, 1); assert.deepEqual(await pushOf(owner), {devices: 1});
  assert.equal((await owner('PUT', '/api/push', phone.json)).status, 200); assert.deepEqual(await pushOf(again.ask), {devices: 1});
  // A member's own (for their own kinds: src/data.ts, MEMBER_KINDS): kept for their sign-in alone. Turned on, told the same, once,
  // opening their own page; nothing to the manager's.
  const theirs = deviceFor('ada-phone'); from = pushed().length; assert.equal((await guest('PUT', '/api/push', {...theirs.json, on: true})).status, 200); await settle(from, 1);
  const theirHello = pushed().slice(from); assert.deepEqual(theirHello.map(one => one.path), ['/notify/fcm.googleapis.com/fcm/send/ada-phone']);
  assert.deepEqual(JSON.parse(opened(theirHello[0].body, theirs).text), {title: 'Notifications Are On', body: 'Your hub can reach you on this device.', open: '#/me'});
  from = pushed().length; assert.equal((await guest('PUT', '/api/push', {...theirs.json, on: true})).status, 200); await settle(from, 1); assert.equal(pushed().length, from, 'told once');
  assert.deepEqual(sql("SELECT person FROM pushes WHERE person != '#hub'").map(one => one.person), ['ada']);
  assert.deepEqual(await pushOf(guest), {devices: 1, here: true}); assert.deepEqual(await pushOf(owner), {devices: 1, here: true});
  assert.equal((await guest('DELETE', '/api/push')).status, 200); assert.equal(await pushOf(guest), undefined);
  // Its sign-in ended, a device goes with it (migrations/0088's trigger).
  const ended = deviceFor('ended'); assert.equal((await laptop.ask('PUT', '/api/push', ended.json)).status, 200);
  assert.equal((await laptop.ask('POST', '/api/signout', {})).status, 200); assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE session = '${laptop.id}'`)[0].n, 0);
  sql(`DELETE FROM sessions WHERE id IN ('${tablet.id}', '${again.id}')`); assert.equal((await owner('DELETE', '/api/push')).status, 200); assert.equal(sql('SELECT count(*) AS n FROM pushes')[0].n, 0);
});
test('sign-ins to the site recorded: when each began and was last used (written once an hour at most), its browser and device in short and whether it is an installed app, never an address or the whole user agent; listed for the person alone, with whether notifications are on there (their manager told only on how many devices notifications are on); one signed out, or all but this one, takes its notifications along', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, account = sql(`SELECT owner FROM hubs WHERE id = '${hubId}'`)[0].owner, now = () => Math.floor(Date.now() / 1000);
  assert.deepEqual(sql('PRAGMA table_info(sessions)').map(column => column.name), ['id', 'account', 'hub', 'person', 'expires', 'started', 'used', 'label', 'app'], 'nothing more: no address, no user agent');
  // Signing in notes when, the browser and device, and whether the page said it was opened as an installed app.
  const phone = client(), joined = await phone('POST', '/api/join', {token: link, password: 'chosen again'}, {'user-agent': IPHONE_APP, 'x-app': '1'}); assert.equal(joined.status, 200);
  const made = sql(`SELECT id, started, used, label, app FROM sessions WHERE hub = '${hubId}' AND person = 'ada' ORDER BY started DESC, rowid DESC LIMIT 1`)[0];
  assert.deepEqual([made.label, made.app], ['Safari on iPhone', 1]); assert.ok(Math.abs(made.started - now()) < 60 && made.used === made.started);
  // Last used: written when a request comes an hour or more after the last one written, never more often; its label filled then if it had none.
  const old = madeSignIn({hub: hubId, person: 'ada', used: now() - 7200, ua: MAC_CHROME}), usedOf = () => sql(`SELECT used, expires, label, app FROM sessions WHERE id = '${old.id}'`)[0];
  // In the same write it is renewed (owner, 9 Dec): it lasts 30 days from this use, and its cookie is sent again to last as long. Within
  // the hour, neither.
  const renewed = await old.ask('GET', '/api/state'); assert.equal(renewed.status, 200); let got = usedOf();
  assert.ok(Math.abs(got.expires - (now() + 30 * 86400)) < 60, `${got.expires}`); assert.match(renewed.cookie, new RegExp(`^hub_s=${old.token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$`)); assert.ok(Math.abs(got.used - now()) < 60); assert.deepEqual([got.label, got.app], ['Chrome on Mac', 0]);
  sql(`UPDATE sessions SET used = ${now() - 1800}, expires = ${now() + 86400} WHERE id = '${old.id}'`); const quiet = await old.ask('GET', '/api/state', undefined, {'x-app': '1'}); got = usedOf();
  assert.ok(Math.abs(got.used - (now() - 1800)) < 5, 'not within the hour'); assert.equal(got.app, 0); assert.ok(Math.abs(got.expires - (now() + 86400)) < 5, 'nor renewed'); assert.equal(quiet.cookie, '');
  sql(`UPDATE sessions SET used = ${now() - 3601} WHERE id = '${old.id}'`); await old.ask('GET', '/api/state', undefined, {'x-app': '1'}); got = usedOf(); assert.ok(Math.abs(got.used - now()) < 60); assert.deepEqual([got.label, got.app], ['Chrome on Mac', 1]);
  assert.ok(Math.abs(got.expires - (now() + 30 * 86400)) < 60, 'renewed again');
  // A sign-in past its 30 days is over, used or not: nothing renews it.
  sql(`UPDATE sessions SET used = ${now() - 7200}, expires = ${now() - 1} WHERE id = '${old.id}'`); assert.equal((await old.ask('GET', '/api/state')).status, 401); sql(`UPDATE sessions SET expires = ${now() + 86400} WHERE id = '${old.id}'`);
  // Listed for them: each still on, most recently used first, this one said so; whether notifications are on at each is theirs to see.
  assert.equal((await phone('PUT', '/api/push', deviceFor('ada-iphone').json)).status, 200);
  const mine = (await phone('GET', '/api/people/ada/signins')).body.signins, iphone = mine.find(one => one.here);
  assert.deepEqual({...iphone, started: 0, used: 0}, {id: made.id.slice(0, 16), label: 'Safari on iPhone', app: true, started: 0, used: 0, here: true, push: true});
  assert.ok(mine.some(one => one.id === old.id.slice(0, 16) && one.label === 'Chrome on Mac' && one.push === false && !one.here)); assert.ok(mine.every(one => /^[0-9a-f]{16}$/.test(one.id)));
  assert.ok(!JSON.stringify(mine).includes(made.id) && !JSON.stringify(mine).includes(old.id), 'a short handle, never a session’s id');
  // Their sign-ins are theirs alone (docs/vision.md, 7): their manager can neither list nor end them, and is told only on how many devices
  // notifications are on, a count; nobody else is told anything.
  const refused = await owner('GET', '/api/people/ada/signins'); assert.equal(refused.status, 403); assert.ok(!JSON.stringify(refused.body).includes('iPhone') && !JSON.stringify(refused.body).includes('Mac'));
  assert.equal((await owner('DELETE', `/api/people/ada/signins/${old.id.slice(0, 16)}`)).status, 403); assert.equal((await owner('DELETE', '/api/people/ada/signins')).status, 403); assert.equal((await old.ask('GET', '/api/state')).status, 200);
  assert.deepEqual((await owner('GET', '/api/people/ada/notifications')).body, {devices: 1}); assert.deepEqual((await phone('GET', '/api/people/ada/notifications')).body, {devices: 1});
  assert.equal((await phone('GET', '/api/people/ben/notifications')).status, 403); assert.equal((await stranger('GET', '/api/people/ada/notifications')).status, 401);
  assert.equal((await phone('GET', '/api/people/ben/signins')).status, 403); assert.equal((await stranger('GET', '/api/people/ada/signins')).status, 401);
  // The manager's own, with where notifications are on.
  const desk = madeSignIn({account, label: 'Firefox on Windows'}), own = (await owner('GET', '/api/account/signins')).body.signins;
  assert.ok(own.some(one => one.here && one.push === false)); assert.ok(own.some(one => one.id === desk.id.slice(0, 16) && one.label === 'Firefox on Windows' && !one.here));
  assert.equal((await guest('GET', '/api/account/signins')).status, 403);
  // Signed out one at a time (its handle): that one must sign in again, and its notifications went with it. Not this one: Sign out does that.
  assert.equal((await old.ask('DELETE', `/api/people/ada/signins/${made.id.slice(0, 16)}`)).status, 200); assert.equal((await phone('GET', '/api/state')).status, 401);
  assert.equal(sql(`SELECT count(*) AS n FROM pushes WHERE session = '${made.id}'`)[0].n, 0); assert.deepEqual((await owner('GET', '/api/people/ada/notifications')).body, {devices: 0});
  assert.equal((await old.ask('DELETE', `/api/people/ada/signins/${old.id.slice(0, 16)}`)).status, 400); assert.equal((await old.ask('GET', '/api/state')).status, 200);
  assert.equal((await owner('DELETE', `/api/account/signins/${desk.id.slice(0, 16)}`)).status, 200); assert.equal((await desk.ask('GET', '/api/state')).status, 401);
  // All of theirs but this one.
  const other = madeSignIn({hub: hubId, person: 'ada'}); assert.equal((await old.ask('DELETE', '/api/people/ada/signins')).status, 200);
  assert.equal((await other.ask('GET', '/api/state')).status, 401); assert.equal((await guest('GET', '/api/state')).status, 401); assert.equal((await old.ask('GET', '/api/state')).status, 200);
  // (Ada's own sign-in, the guest's, made again for the tests that follow.)
  assert.equal((await guest('POST', '/api/join', {token: link, password: 'chosen again'})).status, 200); sql(`DELETE FROM sessions WHERE id = '${old.id}'`);
});
/* When the day starts again (src/data.ts, inAbout and untilReset): a length of time to the nearest hour, never a clock time, the one way
   the site, the apps' gate and every notification say it. */
test('when the day starts again is said as a length of time: under an hour below 60 minutes, then to the nearest hour, from 00:00 UTC', async () => {
  const {inAbout, untilReset} = await bundled("export {inAbout, untilReset} from './src/data';");
  // Under an hour up to its last second; an hour up to the half past; then the nearest hour, a half rounding up.
  assert.deepEqual([0, 1, 59, 1800, 3599, 3599.9, 3600, 5399, 5400, 9000, 6 * 3600 + 1799, 6 * 3600 + 1800, 23 * 3600 + 1800, 86400].map(inAbout),
    ['in under an hour', 'in under an hour', 'in under an hour', 'in under an hour', 'in under an hour', 'in under an hour', 'in about an hour', 'in about an hour', 'in about 2 hours', 'in about 3 hours',
      'in about 6 hours', 'in about 7 hours', 'in about 24 hours', 'in about 24 hours']);
  // The seconds left to the next 00:00 UTC: a whole day at midnight itself, one at its last second; a part of a second (the site's
  // Date.now() / 1000) leaves a part; a time before 1970 too.
  const midnight = Date.UTC(2026, 11, 9) / 1000;
  assert.deepEqual([midnight, midnight + 1, midnight + 18 * 3600, midnight + 86399, midnight + 86400].map(untilReset), [86400, 86399, 6 * 3600, 1, 86400]);
  assert.equal(untilReset(midnight + 0.25), 86399.75); assert.equal(untilReset(-3600), 3600);
  // As said: at 22:30 UTC "in about 2 hours", at 23:30 "in under an hour", just past midnight a whole day.
  assert.deepEqual([midnight - 5400, midnight - 1800, midnight + 60].map(time => inAbout(untilReset(time))), ['in about 2 hours', 'in under an hour', 'in about 24 hours']);
});
test('a member’s own notifications, in words: nearing the daily limit (the share used), reached it with how long until plays start again (a length of time, never a clock time), Trakt to sign in to again, an app that stopped reporting plays by its name, a player left on one spot; never while paused, their group paused, or after leaving (the seat’s own rule); each kind at most once a day, a limit once a UTC day, a left player once each time it is left, the others once while they stay', {skip: !process.features.typescript}, async () => {
  const {linesOf, pick} = await bundled("export {linesOf, pick} from './worker/members';");
  const midnight = Date.UTC(2026, 11, 9) / 1000;
  const at = midnight + 17 * 3600 + 40 * 60, ada = {id: 'ada', count: 0, limit: 1000, needs: []}, said = lines => lines.map(line => [line.kind, line.key, line.title, line.body, line.open]);
  assert.deepEqual(said(linesOf({...ada, count: 799}, at)), []);
  assert.deepEqual(said(linesOf({...ada, count: 800}, at)), [['near', 'near 2026-12-09 1000', 'Daily Limit', 'You’ve used 80% of today’s limit, with 20% left.', '#/me/you']]);
  assert.equal(linesOf({...ada, count: 999}, at)[0].body, 'You’ve used 99% of today’s limit, with 1% left.', 'the share used, rounded down: never 100% short of the limit');
  assert.deepEqual(said(linesOf({...ada, count: 1000}, at)), [['limit', 'limit 2026-12-09 1000', 'Daily Limit', 'You’ve reached today’s limit. Plays start again in about 6 hours.', '#/me/you']]);
  assert.equal(linesOf({...ada, count: 1000}, midnight + 23.5 * 3600)[0].body, 'You’ve reached today’s limit. Plays start again in under an hour.');
  assert.deepEqual(said(linesOf({...ada, limit: 0, count: 5000}, at)), [], 'no limit, nothing');
  assert.deepEqual(said(linesOf({...ada, needs: ['trakt-again', 'silent Strand · Mac', 'limit', 'owed']}, at)), [['trakt', 'trakt-again', 'Trakt', 'Trakt needs you to sign in again.', '#/me/accounts'], ['silent', 'silent Strand · Mac', 'Your Apps', 'Looks like you’re watching on Strand, but it isn’t sending your progress. Check it’s up to date.', '#/me/connect']]);
  for (const away of [{paused: true}, {left: true}]) assert.deepEqual(linesOf({...ada, ...away, count: 1000, needs: ['trakt-again', 'silent Strand · Mac']}, at), [], JSON.stringify(away));
  // `paused` is the hub's one rule for playing nothing now (worker/util.ts, pausedOf, beside the seat's pausedSql; the page's Needs a look
  // has a copy, src/data.ts, pausedOf): their own pause, their group's, or having left. Each case read all three ways, so none can drift;
  // a group's pause keeps every kind from them, as their own does.
  const {pausedOf, pausedSql, pageOf} = await bundled("export {pausedOf, pausedSql} from './worker/util'; export {pausedOf as pageOf} from './src/data';"), {DatabaseSync} = await import('node:sqlite'), db = new DatabaseSync(':memory:');
  const cases = [[0, 0, null, false], [1, 0, null, true], [0, 1700000000, null, true], [0, 0, {settings: {}}, false], [0, 0, {settings: {}, paused: true}, true], [0, 0, {paused: false}, false], [1, 0, {paused: true}, true]];
  for (const [paused, left_at, group, want] of cases) {
    const read = !!db.prepare(`SELECT ${pausedSql('p', 'g')} AS paused FROM (SELECT ? AS paused, ? AS left_at) p, (SELECT ? AS data) g`).get(paused, left_at, group && JSON.stringify(group)).paused;
    assert.deepEqual([pausedOf({paused, left: left_at}, group), pageOf({paused: !!paused, left: left_at || undefined}, group), read], [want, want, want], JSON.stringify({paused, left_at, group}));
  }
  const player = {device: 'Strand · Mac', since: at - 7200, heard: at - 30, reports: 717}, groupPaused = pausedOf({paused: 0, left: 0}, {settings: {}, paused: true});
  for (const kind of [{count: 850}, {count: 1000}, {needs: ['trakt-again']}, {refused: 423}, {needs: ['silent Strand · Mac']}, {limit: 3000, count: 2000, players: [player]}]) {
    assert.equal(linesOf({...ada, ...kind}, at).length, 1, `told: ${JSON.stringify(kind)}`);
    assert.deepEqual(linesOf({...ada, ...kind, paused: groupPaused}, at), [], `not while their group is paused: ${JSON.stringify(kind)}`);
  }
  // Trakt refusing her own account in the last day (worker/trakt.ts, ACCOUNT_REFUSED): locked, or a list or her watchlist full. Hers alone
  // (learned:D-ST-2); not another refusal, and not while Trakt wants her to sign in again, which says more.
  assert.deepEqual(said(linesOf({...ada, refused: 423}, at)), [['refused', 'refused 423', 'Trakt', 'Trakt isn’t taking your plays: your Trakt account is locked.', '#/me/accounts']]);
  assert.deepEqual(said(linesOf({...ada, refused: 420}, at)).map(line => line[3]), ['Trakt isn’t taking your plays: a list or your watchlist is full on Trakt.']);
  assert.deepEqual(said(linesOf({...ada, refused: 426}, at)), []); assert.deepEqual(said(linesOf({...ada, refused: 423, needs: ['trakt-again']}, at)).map(line => line[0]), ['trakt']);
  assert.ok(linesOf({...ada, count: 1000, needs: ['trakt-again', 'silent Strand · Mac']}, at).every(line => !/\d{1,2}:\d\d|paus|back|episode/i.test(line.body)), 'no clock time, nothing of being paused by the manager, coming back or new episodes');
  // Each kind once a day: told, a line is not sent again while it stays; a kind is not sent within a day of its last; a limit's key is its
  // day and its whole (the limit with what was added today), and the limits keep to their keys alone (learned:D-NT-9).
  let kept = {}; const step = (lines, time) => {const got = pick(lines, kept, time); kept = got.kept; return got.send.map(line => `${line.person} ${line.key}`);};
  const near = linesOf({...ada, count: 850}, at), limit = linesOf({...ada, count: 1000}, at + 600), trakt = linesOf({...ada, needs: ['trakt-again']}, at);
  assert.deepEqual(step([...near, ...trakt], at), ['ada near 2026-12-09 1000', 'ada trakt-again']);
  assert.deepEqual(step([...near, ...trakt], at + 900), [], 'not again while they stay');
  assert.deepEqual(step([...limit, ...trakt], at + 1800), ['ada limit 2026-12-09 1000'], 'the limit, a kind of its own');
  assert.deepEqual(step([...limit, ...trakt], at + 2700), []);
  assert.deepEqual(step([], at + 3600), []); assert.deepEqual(step(trakt, at + 4000), [], 'gone and back within a day: not again');
  const next = midnight + 86400 + 17 * 3600 + 50 * 60, nearNext = linesOf({...ada, count: 850}, next), silentA = linesOf({...ada, needs: ['silent Strand · Mac', 'silent Infuse · iPhone']}, next);
  assert.deepEqual(step([...nearNext, ...silentA], next), ['ada near 2026-12-10 1000', 'ada silent Strand · Mac'], 'the next day; one of a kind a day');
  assert.deepEqual(step(silentA, next + 3600), []); assert.deepEqual(step(silentA, next + 86400 + 1), ['ada silent Infuse · iPhone'], 'the other, a day after');
  // People apart: Ben's lines are his.
  kept = {}; assert.deepEqual(step([...linesOf({...ada, count: 900}, at), ...linesOf({...ada, id: 'ben', count: 900}, at)], at), ['ada near 2026-12-09 1000', 'ben near 2026-12-09 1000']);
  // Run out, raised, and run out again (owner, 29 Dec: "did the user see the failure? If so then why not count it. Someone saw that";
  // learned:D-NT-9). Each whole today gets its own near and its own reached, once each: 80%, then at it; Add 10% today (1,000 to 1,100)
  // leaves her at 90% of the new whole, told at once with what is left; at 1,100, reached again; nothing more without another raise, however
  // long it stays. The words say what was added.
  {
    kept = {}; const morning = midnight + 8 * 3600, raised = {...ada, limit: 1100, extra: 100}, run = [];
    const look = (facts, time) => {const got = pick(linesOf(facts, time), kept, time); kept = got.kept; run.push(...got.send.map(line => [line.key, line.body]));};
    look({...ada, count: 700}, morning); look({...ada, count: 820}, morning + 900); look({...ada, count: 900}, morning + 1800); look({...ada, count: 1000}, morning + 2700); look({...ada, count: 1010}, morning + 3600);
    look({...raised, count: 1010}, morning + 4500); look({...raised, count: 1050}, morning + 5400);
    for (let n = 0; n < 40; n++) look({...raised, count: 1100 + n}, morning + 6300 + n * 900);
    assert.deepEqual(run, [['near 2026-12-09 1000', 'You’ve used 82% of today’s limit, with 18% left.'], ['limit 2026-12-09 1000', 'You’ve reached today’s limit. Plays start again in about 15 hours.'],
      ['near 2026-12-09 1100', 'More was added to today’s limit. You’ve used 91% of it, with 9% left.'], ['limit 2026-12-09 1100', 'You’ve reached today’s limit, with what was added today. Plays start again in about 14 hours.']]);
    // Raised again while still past it (1,100 to 1,210, 1,150 used: 95%): near for the newest whole, then reached for it.
    look({...ada, limit: 1210, extra: 210, count: 1150}, morning + 50000); look({...ada, limit: 1210, extra: 210, count: 1210}, morning + 51000); look({...ada, limit: 1210, extra: 210, count: 1300}, morning + 52000);
    assert.deepEqual(run.slice(4).map(([key]) => key), ['near 2026-12-09 1210', 'limit 2026-12-09 1210']);
    // A raise that leaves her past the new whole too (1,300 used of 1,210 + 100): reached for that whole, said with what was added.
    look({...ada, limit: 1310, extra: 310, count: 1320}, morning + 53000); assert.deepEqual(run.slice(6).map(([key]) => key), ['limit 2026-12-09 1310']);
    // The next morning, under a day after the last near and reached: told again, a new day (the kind's day-long hold is not theirs).
    run.length = 0; look({...ada, count: 850}, morning + 86400); look({...ada, count: 1000}, morning + 86400 + 900);
    assert.deepEqual(run.map(([key]) => key), ['near 2026-12-10 1000', 'limit 2026-12-10 1000']);
  }
  // A player of hers left (api.ts, needsNow, `players`): at one spot for over 30 minutes, paused or saying it plays, and still reporting often.
  // Told, by device, when at the pace it has kept there (its reports over how long) it would use up what is left of her daily limit before
  // it starts again at 00:00 UTC (only with a limit, and not past it), or once it has been left 2 hours, whatever her limit. Its app on her
  // device, how long in whole hours (minutes under one), and to leave the player, not close the app (owner, 12 and 25 Dec: learned:D-NT-2).
  // Never while she is paused or after leaving.
  // Her limit 3,000 with 1,000 used; Strand's player screen reporting every ten seconds, 360 an hour: with 10 hours to go, 3,600 more.
  const ten = midnight + 14 * 3600, twoLeft = midnight + 22 * 3600, her = {...ada, limit: 3000, count: 1000};
  const paused = (time, ago, device = 'Strand · Mac', more = {}, stuck = false) => linesOf({...her, ...more, players: [{device, since: time - ago, heard: time - 30, reports: Math.round((ago - 30) / 10), ...(stuck ? {stuck} : {})}]}, time);
  assert.deepEqual(said(paused(ten, 4 * 3600)), [['paused', `paused Strand · Mac ${ten - 4 * 3600}`, 'Your Apps', 'Strand on your Mac has been paused for 4 hours. Leave the player to save your daily limit; you’ll pick up where you left off.', '#/me/connect']]);
  assert.deepEqual(said(paused(twoLeft, 90 * 60)), [], 'two hours to go: 720 more, short of the 2,000 left; left under 2 hours');
  assert.deepEqual(said(paused(twoLeft, 2 * 3600)).map(line => line[3]), ['Strand on your Mac has been paused for 2 hours. Leave the player to save your daily limit; you’ll pick up where you left off.'], 'left 2 hours: told whatever it would use');
  assert.deepEqual(said(paused(ten, 4 * 3600, 'Strand · Mac', {count: 2800})).map(line => line[0]), ['near', 'paused'], 'with 200 left, sooner');
  assert.deepEqual(said(paused(ten, 30 * 60)), [], 'at one spot 30 minutes: not left yet');
  assert.deepEqual([paused(ten, 3600), paused(ten, 5399), paused(ten, 30 * 3600), paused(ten, 45 * 60), paused(ten, 31 * 60)].map(lines => lines[0].body.split('. ')[0]),
    ['Strand on your Mac has been paused for 1 hour', 'Strand on your Mac has been paused for 1 hour', 'Strand on your Mac has been paused for 30 hours', 'Strand on your Mac has been paused for 45 minutes', 'Strand on your Mac has been paused for 31 minutes']);
  assert.deepEqual([paused(ten, 7200, ''), paused(ten, 7200, 'Strand'), paused(ten, 7200, ' · iPad')].map(lines => lines[0].body.split('. ')[0]), ['One of your apps has been paused for 2 hours', 'Strand has been paused for 2 hours', 'An app on your iPad has been paused for 2 hours']);
  // Saying it plays from one spot (a stuck "playing" report: worker/front.ts, `still`) is left as a paused one is, and said so.
  assert.deepEqual(said(paused(ten, 3 * 3600, 'Strand · Mac', {}, true)).map(line => line[3]), ['Strand on your Mac has been stopped at the same spot for 3 hours. Leave the player to save your daily limit; you’ll pick up where you left off.']);
  assert.deepEqual(said(paused(ten, 30 * 60, 'Strand · Mac', {}, true)), [], 'stuck 30 minutes: not left yet');
  // No daily limit: nothing of hers is used up, so told only once it has been left 2 hours, with no limit to save (never the hub's budget:
  // learned:D-UI-1); past her limit, the same.
  assert.deepEqual(said(paused(ten, 7199, 'Strand · Mac', {limit: 0})), [], 'no daily limit, under 2 hours: nothing');
  assert.deepEqual(said(paused(ten, 7200, 'Strand · Mac', {limit: 0})).map(line => line[3]), ['Strand on your Mac has been paused for 2 hours. Leave the player if you’re done; you’ll pick up where you left off.']);
  assert.deepEqual(said(paused(ten, 7199, 'Strand · Mac', {count: 3000})).map(line => line[0]), ['limit'], 'past it, under 2 hours: the limit says so');
  assert.deepEqual(said(paused(ten, 3 * 3600, 'Strand · Mac', {count: 3000, limit: 0})).map(line => line[3]), ['Strand on your Mac has been paused for 3 hours. Leave the player if you’re done; you’ll pick up where you left off.']);
  assert.deepEqual(said(paused(ten, 7200, 'Strand · Mac', {count: 3000})).map(line => [line[0], line[3]]), [['limit', 'You’ve reached today’s limit. Plays start again in about 10 hours.'], ['paused', 'Strand on your Mac has been paused for 2 hours. Leave the player if you’re done; you’ll pick up where you left off.']]);
  for (const away of [{paused: true}, {left: true}]) assert.deepEqual(paused(ten, 7200, 'Strand · Mac', away), [], JSON.stringify(away));
  // Once for each player each time it is left: not again while it stays; two left at once are each told at once (the day's one of a kind
  // does not hold for them); left again later, told again.
  kept = {}; const both = (time, since) => linesOf({...her, players: [{device: 'Strand · Mac', since: since - 3600, heard: time, reports: Math.round((time - since + 3600) / 10)}, {device: 'Infuse · iPhone', since, heard: time, reports: Math.round((time - since) / 10)}]}, time);
  assert.deepEqual(step(both(ten, ten - 3 * 3600), ten), [`ada paused Strand · Mac ${ten - 4 * 3600}`, `ada paused Infuse · iPhone ${ten - 3 * 3600}`]); assert.deepEqual(step(both(ten + 900, ten - 3 * 3600), ten + 900), [], 'not again while it stays');
  const after = ten + 6 * 3600; assert.deepEqual(step(both(after, after - 3 * 3600), after), [`ada paused Strand · Mac ${after - 4 * 3600}`, `ada paused Infuse · iPhone ${after - 3 * 3600}`], 'left again: each told again');
  assert.deepEqual(step(both(after + 900, after - 3 * 3600), after + 900), []);
  // The case that went untold (23 and 24 Dec, learned:D-NT-2): Strand on a Mac paused at 22:17:39 UTC and reporting about every 11.5 s until
  // 15:55 the next day, against a limit of 12,000 (40% of a 30,000 budget). At that pace a player uses at most about 7,500 a day, so the
  // limit's rule alone waited until the rest of the day's use had brought what was left below that, and then a paused Odin of the same
  // person, told at 13:45, took the day's one paused line, so Strand's was never sent. Looked at every quarter hour, with her count as it
  // went (23 Dec ended at 4,060; 24 Dec at about 0.18 a second until Odin joined at 12:54, about 0.27 after), now: Strand told once, its 2
  // hours passing at 00:17 on 24 Dec, and Odin once, on its own, neither again; near and the limit as ever.
  {
    const dec24 = Date.UTC(2026, 11, 24) / 1000, strandFrom = dec24 - 6141, odinFrom = dec24 + 13 * 3600 + 27 * 60 + 37, end = dec24 + 15 * 3600 + 55 * 60 + 43;
    const countAt = time => time < dec24 ? Math.round(3000 + (time - (dec24 - 6141)) * 0.17) : Math.round(time < dec24 + 12.9 * 3600 ? (time - dec24) * 0.18 : 0.18 * 12.9 * 3600 + (time - dec24 - 12.9 * 3600) * 0.27);
    const owner_ = {id: 'cyrus', limit: 12000, needs: []}, sent = []; let held = {};
    for (let time = dec24 - 5400; time <= end; time += 900) {
      const players = [{device: 'Strand · Mac', since: strandFrom, heard: time - 5, reports: Math.round((time - 5 - strandFrom) / 11.49)}, ...(time > odinFrom ? [{device: 'Odin · MacBook Pro', since: odinFrom, heard: time - 3, reports: Math.round((time - 3 - odinFrom) / 6.5)}] : [])];
      const got = pick(linesOf({...owner_, count: countAt(time), players}, time), held, time); held = got.kept;
      sent.push(...got.send.map(line => [new Date(time * 1000).toISOString().slice(5, 16), line.kind, line.body.split('. ')[0]]));
    }
    assert.deepEqual(sent.filter(one => one[1] === 'paused'), [['12-24T00:30', 'paused', 'Strand on your Mac has been paused for 2 hours'], ['12-24T14:00', 'paused', 'Odin on your MacBook Pro has been paused for 32 minutes']]);
    assert.deepEqual(sent.filter(one => one[1] !== 'paused').map(one => one[1]), ['near'], 'and her 80% as ever (the limit came after 15:55)');
  }
});
test('a member is told on their devices: nearing their limit, then reaching it, each once that day, to the devices with that kind on, never while they or their group are paused; their manager’s lines go only to the manager', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, pushed = () => fake.pushed ?? [], day = new Date().toISOString().slice(0, 10);
  const step = async () => {sql(`UPDATE rows_cache SET at = at - 1000 WHERE hub = '${hubId}' AND kind = 'needs'`); assert.equal((await fetch(`${BASE}/api/__test/step?name=needs`, {method: 'POST'})).status, 200);};
  const was = sql(`SELECT data FROM hubs WHERE id = '${hubId}'`)[0].data, wasAda = sql(`SELECT data FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0].data;
  const {grp, paused: wasPaused} = sql(`SELECT grp, paused FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0], wasGroup = sql(`SELECT data FROM groups WHERE hub = '${hubId}' AND id = '${grp}'`)[0].data;
  // Ada's limit: 10% of a 10,000 budget, so 1,000 requests today; two devices of hers, one with Nearing your daily limit off.
  sql(`UPDATE hubs SET data = json_set(data, '$.budget', 10000), version = version + 1 WHERE id = '${hubId}'; UPDATE people SET data = json_set(data, '$.settings.dailyShare', 10) WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'; DELETE FROM requests_people WHERE hub = '${hubId}'`);
  const phone = deviceFor('ada-member-phone'), laptopDevice = deviceFor('ada-member-laptop'), laptop = madeSignIn({hub: hubId, person: 'ada'});
  try {
    assert.equal((await guest('PUT', '/api/push', phone.json)).status, 200); assert.equal((await laptop.ask('PUT', '/api/push', laptopDevice.json)).status, 200);
    assert.equal((await laptop.ask('PUT', '/api/push/off', {off: ['near', 'not-a-kind']})).status, 200); assert.deepEqual((await laptop.ask('GET', '/api/state')).body.hub.push.off, ['near']);
    assert.equal((await owner('PUT', '/api/push/off', {off: ['near']})).status, 400, 'the manager’s kinds are their own (src/data.ts, HUB_KINDS), and need a device of theirs here');
    const opened_ = (from, device, end) => pushed().slice(from).filter(one => one.path.endsWith(end)).map(one => ({said: JSON.parse(opened(one.body, device).text), ttl: one.headers.ttl}));
    const start = pushed().length; let from = start; sql(`INSERT INTO requests_people (day, hub, person, count, extra) VALUES ('${day}', '${hubId}', 'ada', 820, 0) ON CONFLICT DO UPDATE SET count = 820, extra = 0`);
    // Her group paused (the hub's one rule: worker/util.ts, pausedOf), then she herself: nothing either way, and nothing kept, so she is
    // told once it is over.
    sql(`UPDATE groups SET data = json_set(data, '$.paused', json('true')) WHERE hub = '${hubId}' AND id = '${grp}'`); await step();
    sql(`UPDATE groups SET data = json_remove(data, '$.paused') WHERE hub = '${hubId}' AND id = '${grp}'; UPDATE people SET paused = 1 WHERE hub = '${hubId}' AND id = 'ada'`); await step();
    assert.equal(pushed().length, from, 'not while she or her group is paused'); sql(`UPDATE people SET paused = ${wasPaused} WHERE hub = '${hubId}' AND id = 'ada'`); await step();
    assert.deepEqual(opened_(from, phone, '/ada-member-phone'), [{said: {title: 'Daily Limit', body: 'You’ve used 82% of today’s limit, with 18% left.', open: '#/me/you'}, ttl: '21600'}]);
    assert.deepEqual(opened_(from, laptopDevice, '/ada-member-laptop'), [], 'turned off on the laptop');
    from = pushed().length; await step(); assert.equal(pushed().length, from, 'once that day');
    sql(`UPDATE requests_people SET count = 1000 WHERE hub = '${hubId}' AND person = 'ada' AND day = '${day}'`); await step();
    const reached = [...opened_(from, phone, '/ada-member-phone'), ...opened_(from, laptopDevice, '/ada-member-laptop')];
    assert.equal(reached.length, 2, 'both devices have it on'); for (const one of reached) assert.match(one.said.body, /^You’ve reached today’s limit\. Plays start again in (under an hour|about an hour|about \d{1,2} hours)\.$/);
    from = pushed().length; await step(); assert.equal(pushed().length, from, 'once that day');
    // Add 10% today (1,000 to 1,100): at 90% of the new whole, told at once what is left (the phone alone: near is off on the laptop);
    // at 1,100, reached again on both, with what was added; then nothing more without another raise (learned:D-NT-9).
    assert.deepEqual((await owner('POST', '/api/people/ada/extra', {})).body, {added: 100, extra: 100, limit: 1000, used: 1000}); await step();
    assert.deepEqual([...opened_(from, phone, '/ada-member-phone'), ...opened_(from, laptopDevice, '/ada-member-laptop')].map(one => one.said.body), ['More was added to today’s limit. You’ve used 90% of it, with 10% left.']);
    from = pushed().length; sql(`UPDATE requests_people SET count = 1100 WHERE hub = '${hubId}' AND person = 'ada' AND day = '${day}'`); await step();
    const again = [...opened_(from, phone, '/ada-member-phone'), ...opened_(from, laptopDevice, '/ada-member-laptop')];
    assert.equal(again.length, 2); for (const one of again) assert.match(one.said.body, /^You’ve reached today’s limit, with what was added today\. Plays start again in (under an hour|about an hour|about \d{1,2} hours)\.$/);
    from = pushed().length; await step(); await step(); assert.equal(pushed().length, from, 'once for that whole');
    // Trakt refusing her account (noted by worker/trakt.ts, ACCOUNT_REFUSED, as a call of hers is answered 423): told on her devices,
    // once; never the manager (learned:D-ST-2).
    sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'trakt-refused', unixepoch(), '{"status":423}') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`); await step();
    const locked = {said: {title: 'Trakt', body: 'Trakt isn’t taking your plays: your Trakt account is locked.', open: '#/me/accounts'}, ttl: '86400'};
    assert.deepEqual([...opened_(from, phone, '/ada-member-phone'), ...opened_(from, laptopDevice, '/ada-member-laptop')], [locked, locked]);
    from = pushed().length; await step(); assert.equal(pushed().length, from, 'once');
    // Her lines went to her devices alone; the manager's own lines (with nowhere to go: no device, no address) went nowhere.
    assert.ok(pushed().slice(start).every(one => one.path.includes('/ada-member-')), pushed().slice(start).map(one => one.path).join(' '));
  } finally {
    sql(`UPDATE hubs SET data = '${was.replace(/'/g, "''")}', version = version + 1 WHERE id = '${hubId}'; UPDATE people SET data = '${wasAda.replace(/'/g, "''")}', paused = ${wasPaused} WHERE hub = '${hubId}' AND id = 'ada'; UPDATE groups SET data = '${wasGroup.replace(/'/g, "''")}' WHERE hub = '${hubId}' AND id = '${grp}'; DELETE FROM requests_people WHERE hub = '${hubId}'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind IN ('needs', 'trakt-refused'); DELETE FROM sessions WHERE id = '${laptop.id}'`);
    await guest('DELETE', '/api/push');
  }
});
test('a member is told when a player of theirs sits paused and still reporting often would use up the rest of their daily limit before it starts again: once on each device with that kind on, never while it reports only now and then (a sleeping Mac); one saying it plays from one spot too; each kept as sent', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, pushed = () => fake.pushed ?? [], time = Math.floor(Date.now() / 1000), day = new Date(time * 1000).toISOString().slice(0, 10);
  const step = async () => {sql(`UPDATE rows_cache SET at = at - 1000 WHERE hub = '${hubId}' AND kind = 'needs'`); assert.equal((await fetch(`${BASE}/api/__test/step?name=needs`, {method: 'POST'})).status, 200);};
  const was = sql(`SELECT data FROM hubs WHERE id = '${hubId}'`)[0].data, wasAda = sql(`SELECT data FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0].data;
  const {grp} = sql(`SELECT grp FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0], wasGroup = sql(`SELECT data FROM groups WHERE hub = '${hubId}' AND id = '${grp}'`)[0].data;
  // Ada with a daily limit (10% of a 10,000 budget: 1,000) and 900 used today; two devices of hers, one with A player left paused off.
  sql(`UPDATE hubs SET data = json_set(data, '$.budget', 10000), version = version + 1 WHERE id = '${hubId}'; UPDATE people SET data = json_set(data, '$.settings.dailyShare', 10) WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'; DELETE FROM requests_people WHERE hub = '${hubId}';
    INSERT INTO requests_people (day, hub, person, count, extra) VALUES ('${day}', '${hubId}', 'ada', 900, 0)`);
  const phone = deviceFor('ada-paused-phone'), laptopDevice = deviceFor('ada-paused-laptop'), laptop = madeSignIn({hub: hubId, person: 'ada'});
  // Only this kind's (her 90% has a line of its own).
  const said = (from, device, end) => pushed().slice(from).filter(one => one.path.endsWith(end)).map(one => ({said: JSON.parse(opened(one.body, device).text), ttl: one.headers.ttl})).filter(one => one.said.title === 'Your Apps');
  // Her Mac's player, paused an hour ago, heard a minute ago, a report every ten seconds in this pause (354): asleep, a report a
  // wake (pace 1), then as Strand's player screen does (pace 90: api.ts, sittingsOf, OFTEN). At 360 an hour her last 100 go in under 17
  // minutes: told, unless the day starts again sooner (the test run in its last minutes: nothing, as the rule says; under 2 hours left,
  // nothing tells it regardless yet).
  const fires = 354 / (3600 - 60) * (86400 - time % 86400) >= 100;
  sql(`INSERT INTO plays (hub, person, item, title, duration, device, playing, updated) VALUES ('${hubId}', 'ada', 'paused-film', 'Paused Film', 7200, 'Strand · Mac', 1, ${time - 60});
    INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reports, pace) VALUES ('${hubId}', 'ada', 'paused-film', ${time - 5 * 3600}, 'Strand · Mac', 1800, 1, 1, ${time - 3600}, ${time - 60}, '0-1800', 354, 1)`);
  try {
    assert.equal((await guest('PUT', '/api/push', phone.json)).status, 200); assert.equal((await laptop.ask('PUT', '/api/push', laptopDevice.json)).status, 200);
    assert.equal((await laptop.ask('PUT', '/api/push/off', {off: ['paused']})).status, 200); assert.deepEqual((await laptop.ask('GET', '/api/state')).body.hub.push.off, ['paused']);
    let from = pushed().length; await step();
    assert.deepEqual(said(from, phone, '/ada-paused-phone'), [], 'reporting only now and then: nothing');
    // Her group paused (worker/util.ts, pausedOf): nothing, as for her own pause; told once it is over.
    sql(`UPDATE sittings SET pace = 90 WHERE hub = '${hubId}' AND item = 'paused-film'; UPDATE groups SET data = json_set(data, '$.paused', json('true')) WHERE hub = '${hubId}' AND id = '${grp}'`); from = pushed().length; await step();
    assert.deepEqual(said(from, phone, '/ada-paused-phone'), [], 'not while her group is paused');
    sql(`UPDATE groups SET data = json_remove(data, '$.paused') WHERE hub = '${hubId}' AND id = '${grp}'`); from = pushed().length; await step();
    assert.deepEqual(said(from, phone, '/ada-paused-phone'), fires ? [{said: {title: 'Your Apps', body: 'Strand on your Mac has been paused for 1 hour. Leave the player to save your daily limit; you’ll pick up where you left off.', open: '#/me/connect'}, ttl: '3600'}] : []);
    assert.deepEqual(said(from, laptopDevice, '/ada-paused-laptop'), [], 'turned off on the laptop');
    assert.ok(pushed().slice(from).every(one => one.path.includes('/ada-paused-')), 'hers alone');
    from = pushed().length; await step(); assert.equal(pushed().length, from, 'once while it stays');
    // Kept as sent (worker/push.ts, noteSent; migrations/0112): to her, its kind and key, what it said, and the one device it went to.
    const notes = () => sql(`SELECT person, kind, key, title, body, delivered, failed, at > unixepoch() - 600 AS lately FROM notes_sent WHERE hub = '${hubId}' AND person = 'ada' AND kind = 'paused' ORDER BY at, key`);
    assert.deepEqual(notes(), fires ? [{person: 'ada', kind: 'paused', key: `paused Strand · Mac ${time - 3600}`, title: 'Your Apps', body: 'Strand on your Mac has been paused for 1 hour. Leave the player to save your daily limit; you’ll pick up where you left off.', delivered: 1, failed: 0, lately: 1}] : []);
    // Another of hers saying it plays, stuck three hours at one spot (worker/front.ts, `still`), reporting as often: told too, on its own,
    // whatever the limit (left over 2 hours), in its own words.
    sql(`INSERT INTO plays (hub, person, item, title, duration, device, playing, updated) VALUES ('${hubId}', 'ada', 'stuck-film', 'Stuck Film', 7200, 'Infuse · iPad', 1, ${time - 20});
      INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reports, pace, still) VALUES ('${hubId}', 'ada', 'stuck-film', ${time - 4 * 3600}, 'Infuse · iPad', 600, 1, 0, ${time - 4 * 3600}, ${time - 20}, '0-600', 1080, 60, ${time - 3 * 3600})`);
    from = pushed().length; await step();
    assert.deepEqual(said(from, phone, '/ada-paused-phone'), [{said: {title: 'Your Apps', body: 'Infuse on your iPad has been stopped at the same spot for 3 hours. Leave the player to save your daily limit; you’ll pick up where you left off.', open: '#/me/connect'}, ttl: '3600'}]);
    assert.equal(notes().filter(one => one.key === `paused Infuse · iPad ${time - 3 * 3600}`).length, 1);
    from = pushed().length; await step(); assert.equal(pushed().length, from, 'once while it stays');
  } finally {
    sql(`UPDATE hubs SET data = '${was.replace(/'/g, "''")}', version = version + 1 WHERE id = '${hubId}'; UPDATE people SET data = '${wasAda.replace(/'/g, "''")}' WHERE hub = '${hubId}' AND id = 'ada'; UPDATE groups SET data = '${wasGroup.replace(/'/g, "''")}' WHERE hub = '${hubId}' AND id = '${grp}'; DELETE FROM requests_people WHERE hub = '${hubId}'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'needs'; DELETE FROM sittings WHERE hub = '${hubId}' AND item IN ('paused-film', 'stuck-film'); DELETE FROM plays WHERE hub = '${hubId}' AND item IN ('paused-film', 'stuck-film'); DELETE FROM notes_sent WHERE hub = '${hubId}'; DELETE FROM sessions WHERE id = '${laptop.id}'`);
    await guest('DELETE', '/api/push');
  }
});
/* Their account's safety and their circles (owner, 25 Dec: learned:D-NT-4), each kind with its own switch, each kept as sent. */
test('a member is told of their account and circles: a new app sign-in as them (not one already signed in, nor their first app on their first day), whoever runs the hub changing or taking off their profile PIN (never their own change), being taken out of a circle by someone else (never leaving it), and, managing one, someone joining it; each to the devices with that kind on, and kept as sent', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, pushed = () => fake.pushed ?? [], at = `/h/${hub.code}`;
  const phone = deviceFor('ada-safety-phone'), benPhone = deviceFor('ben-safety-phone'), ben = madeSignIn({hub: hubId, person: 'ben'});
  const saidTo = (from, device, end) => pushed().slice(from).filter(one => one.path.endsWith(end)).map(one => JSON.parse(opened(one.body, device).text));
  const people = (await owner('GET', '/api/state')).body.hub.people, nameOf = id => {const one = people.find(person => person.id === id); return one.alias || one.name;}, adaName = nameOf('ada'), benName = nameOf('ben');
  const wasMade = sql(`SELECT created FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0].created, wasPin = sql(`SELECT pin, updated FROM person_pins WHERE hub = '${hubId}' AND person = 'ada'`)[0];
  const signIn = device => stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Odin", Device="Living Room TV", DeviceId="${device}"`});
  const kept = kind => sql(`SELECT person, key, title, body, delivered, failed FROM notes_sent WHERE hub = '${hubId}' AND kind = '${kind}' ORDER BY rowid`);
  const circle = 'nt-living';
  try {
    assert.equal((await guest('PUT', '/api/push', phone.json)).status, 200); assert.equal((await ben.ask('PUT', '/api/push', benPhone.json)).status, 200);
    // PIN: whoever runs the hub sets it, changes it, takes it off (only when there is one); her own changes say nothing.
    let from = pushed().length; sql(`DELETE FROM person_pins WHERE hub = '${hubId}' AND person = 'ada'`);
    assert.equal((await guest('PUT', '/api/people/ada/pin', {pin: '2468'})).status, 200); assert.equal((await guest('DELETE', '/api/people/ada/pin')).status, 200);
    assert.equal((await owner('DELETE', '/api/people/ada/pin')).status, 200); assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [], 'her own, and nothing to take off');
    assert.equal((await owner('PUT', '/api/people/ada/pin', {pin: '1357'})).status, 200); assert.equal((await owner('PUT', '/api/people/ada/pin', {pin: '9753'})).status, 200); assert.equal((await owner('DELETE', '/api/people/ada/pin')).status, 200);
    const changed = {title: 'Profile PIN Changed', body: 'Your profile PIN was changed. The hub’s manager set a new PIN on your profile; ask them for it, or set your own under Connect.', open: '#/me/connect'};
    assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [changed, changed, {title: 'Profile PIN Removed', body: 'Your profile PIN was removed. The hub’s manager took the PIN off your profile, so anyone at a shared device can now open it. Set a new one under Connect.', open: '#/me/connect'}]);
    assert.deepEqual(kept('pin').map(one => [one.person, one.key, one.delivered, one.failed]), [['ada', 'pin set', 1, 0], ['ada', 'pin set', 1, 0], ['ada', 'pin removed', 1, 0]]);
    // A new sign-in as her: told with the app, the device's name and when (the hub's time zone; none known here: UTC); the same device again
    // while still signed in, nothing; signed out and back, told again.
    sql(`UPDATE people SET created = unixepoch() - 2 * 86400 WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND device LIKE 'nt-%'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'zone'`);
    from = pushed().length; assert.equal((await signIn('nt-tv-1')).status, 200); await idle();
    const told = saidTo(from, phone, '/ada-safety-phone'); assert.equal(told.length, 1);
    assert.match(told[0].body, /^Odin on Living Room TV signed in as you at \d{1,2}:\d\d (AM|PM) UTC\. Not you\? Rotate your app password under Connect\.$/); assert.deepEqual([told[0].title, told[0].open], ['New Sign-In', '#/me/connect']);
    from = pushed().length; assert.equal((await signIn('nt-tv-1')).status, 200); await idle(); assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [], 'signed in there already');
    sql(`DELETE FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND device = 'nt-tv-1'`); from = pushed().length; assert.equal((await signIn('nt-tv-1')).status, 200); await idle();
    assert.equal(saidTo(from, phone, '/ada-safety-phone').length, 1, 'signed out, then in again');
    // In the hub's time zone once its manager's page has said one.
    // (Lagos is an hour ahead of UTC all year; the minute either side of the sign-in.)
    const lagos = ms => {const there = new Date(ms + 3600_000); return `${there.getUTCHours() % 12 || 12}:${String(there.getUTCMinutes()).padStart(2, '0')} ${there.getUTCHours() < 12 ? 'AM' : 'PM'}`;}, before = Date.now();
    sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', '#hub', 'zone', unixepoch(), 'Africa/Lagos')`); from = pushed().length; assert.equal((await signIn('nt-tv-2')).status, 200); await idle();
    const there = saidTo(from, phone, '/ada-safety-phone')[0].body;
    assert.ok([lagos(before), lagos(Date.now())].some(clock => there === `Odin on Living Room TV signed in as you at ${clock}. Not you? Rotate your app password under Connect.`), there);
    // Her first app on her profile's first day is her setting up: nothing (her other apps set aside for the moment).
    sql(`UPDATE devices SET hub = 'nt-aside' WHERE hub = '${hubId}' AND person = 'ada'; UPDATE people SET created = unixepoch() - 3600 WHERE hub = '${hubId}' AND id = 'ada'`);
    try {from = pushed().length; assert.equal((await signIn('nt-tv-3')).status, 200); await idle(); assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [], 'her first app, her first day');}
    finally {sql(`DELETE FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND device = 'nt-tv-3'; UPDATE devices SET hub = '${hubId}' WHERE hub = 'nt-aside'`);}
    assert.deepEqual(kept('signin').map(one => [one.person, one.key, one.delivered]), Array(3).fill(['ada', 'signin Odin · Living Room TV', 1]));
    // A circle Ada manages: Ben invited and accepting, told to her; Ada taking him out, told to him, by her name; whoever runs the hub adding
    // him, told to her; Ben leaving himself, nobody; whoever runs the hub taking him out, told to him so.
    sql(`INSERT INTO circles (hub, id, name, login, pass, owner, created) VALUES ('${hubId}', '${circle}', 'Living Room', 'nt-living-room', 'x', 'ada', unixepoch());
      INSERT INTO circle_members (hub, circle, person, joined) VALUES ('${hubId}', '${circle}', 'ada', unixepoch()); INSERT INTO circle_managers (hub, circle, person, added) VALUES ('${hubId}', '${circle}', 'ada', unixepoch())`);
    from = pushed().length; assert.equal((await owner('POST', `/api/circles/${circle}/invites`, {person: 'ben'})).status, 200); assert.equal((await ben.ask('POST', `/api/circles/${circle}/join`, {})).status, 200);
    assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [{title: 'New in Your Circle', body: `${benName} joined Living Room. ${benName} accepted the invitation and can now pick their profile on the circle’s devices.`, open: '#/me/connect'}]);
    assert.deepEqual(saidTo(from, benPhone, '/ben-safety-phone').map(one => one.title), ['Circle Invitation'], 'the joiner hears nothing of their own joining');
    from = pushed().length; assert.equal((await guest('DELETE', `/api/circles/${circle}/members/ben`)).status, 200);
    assert.deepEqual(saidTo(from, benPhone, '/ben-safety-phone'), [{title: 'Removed From a Circle', body: `You’re no longer in Living Room. ${adaName} removed you from the circle, so your profile isn’t offered on its devices any more.`, open: '#/me/connect'}]);
    from = pushed().length; assert.equal((await owner('POST', `/api/circles/${circle}/members`, {person: 'ben'})).status, 200);
    assert.deepEqual(saidTo(from, phone, '/ada-safety-phone'), [{title: 'New in Your Circle', body: `${benName} was added to Living Room.`, open: '#/me/connect'}]);
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/circles/${circle}/leave`, {})).status, 200); assert.deepEqual(pushed().slice(from), [], 'leaving: nobody told');
    assert.equal((await owner('POST', `/api/circles/${circle}/members`, {person: 'ben'})).status, 200); from = pushed().length; assert.equal((await owner('DELETE', `/api/circles/${circle}/members/ben`)).status, 200);
    assert.deepEqual(saidTo(from, benPhone, '/ben-safety-phone').map(one => one.body), ['You’re no longer in Living Room. The hub’s manager removed you from the circle, so your profile isn’t offered on its devices any more.']);
    assert.deepEqual(kept('circle-out').map(one => [one.person, one.key]), [['ben', `circle-out ${circle}`], ['ben', `circle-out ${circle}`]]); assert.deepEqual(kept('circle-in').map(one => [one.person, one.key]), [['ada', `circle-in ${circle} ben`], ['ada', `circle-in ${circle} ben`], ['ada', `circle-in ${circle} ben`]]);
    // Each kind off on a device: not sent there.
    assert.equal((await ben.ask('PUT', '/api/push/off', {off: ['circle-out']})).status, 200); assert.equal((await owner('POST', `/api/circles/${circle}/members`, {person: 'ben'})).status, 200);
    from = pushed().length; assert.equal((await owner('DELETE', `/api/circles/${circle}/members/ben`)).status, 200); assert.deepEqual(saidTo(from, benPhone, '/ben-safety-phone'), [], 'turned off');
  } finally {
    sql(`UPDATE people SET created = ${wasMade} WHERE hub = '${hubId}' AND id = 'ada'; DELETE FROM person_pins WHERE hub = '${hubId}' AND person = 'ada'; ${wasPin ? `INSERT INTO person_pins (hub, person, pin, updated) VALUES ('${hubId}', 'ada', '${wasPin.pin}', ${wasPin.updated});` : ''}
      DELETE FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND device LIKE 'nt-%'; DELETE FROM rows_cache WHERE hub = '${hubId}' AND kind = 'zone'; DELETE FROM circles WHERE hub = '${hubId}' AND id = '${circle}'; DELETE FROM circle_members WHERE hub = '${hubId}' AND circle = '${circle}';
      DELETE FROM circle_managers WHERE hub = '${hubId}' AND circle = '${circle}'; DELETE FROM circle_invites WHERE hub = '${hubId}' AND circle = '${circle}'; DELETE FROM notes_sent WHERE hub = '${hubId}'; DELETE FROM sessions WHERE id = '${ben.id}'`);
    await guest('DELETE', '/api/push');
  }
});
/* The Recent list (owner, 25 Dec: learned:D-NT-7): what the hub sent, read back only by whoever it was sent to. */
test('what the hub sent is read back by whoever it went to alone: a member their own, the manager the hub’s own, never another’s; newest first, a page at a time, from the last 30 days, each with its kind and whether it reached nowhere, and nothing else of the record', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, ben = madeSignIn({hub: hubId, person: 'ben'}), t = Math.floor(Date.now() / 1000), DAY = 86400;
  const put = (person, kind, key, title, body, ago, delivered = 1, failed = 0, where = hubId) => `INSERT INTO notes_sent (hub, person, kind, key, title, body, at, delivered, failed) VALUES ('${where}', '${person}', '${kind}', '${key}', '${title}', '${body}', ${t - ago}, ${delivered}, ${failed})`;
  const read = async (who, query = '', headers) => {const got = await who('GET', `/api/push/sent${query}`, undefined, headers); assert.equal(got.status, 200, JSON.stringify(got.body)); return got.body;};
  try {
    sql(`DELETE FROM notes_sent WHERE hub = '${hubId}'; ${[
      // The manager's: each kind as its switch names it, a server's line by its key, the hub's own line with no switch as About the hub.
      put('#hub', 'needs', 'ada limit', 'Needs a Look', 'Ada: Reached today’s limit.', 600),
      put('#hub', 'acted', 'moved https://meta-two.example', 'Switched Servers', 'meta-two.example is now in use for Home: meta-one.example stopped answering.', 1200, 1, 1),
      put('#hub', 'needs', 'nowhere home https://meta-one.example', 'Needs a Look', 'No other server passed its check.', 1800, 0, 2),
      put('#hub', 'needs', '#hub budget', 'Needs a Look', 'The hub reached today’s budget.', 2400),
      put('#hub', 'needs', '#hub backup', 'Needs a Look', 'No backup downloaded in 7 days.', 3000),
      put('#hub', 'needs', 'ben paused Strand · Mac 1700000000', 'Needs a Look', 'Ben: Strand on Mac has been paused for 2 hours.', 3600),
      put('#hub', 'needs', 'ben trakt-again', 'Needs a Look', 'Ben: Trakt needs them to sign in again.', 4200),
      put('#hub', 'test', '', 'A Test', 'This is how your hub’s notifications look.', 4800),
      put('#hub', 'needs', 'ada limit', 'Needs a Look', 'Too old to show.', 31 * DAY),
      // Ben's one, which reached none of his devices.
      put('ben', 'circle-out', 'circle-out nt-room', 'Removed From a Circle', 'You’re no longer in Living Room.', 900, 0, 1),
      // Ada's twelve, two in the same second; one past 30 days; one in another hub.
      ...Array.from({length: 12}, (_, n) => put('ada', n % 2 ? 'near' : 'on', '', 'Daily Limit', `n${n}`, n === 5 ? 400 : 100 * (n + 1))),
      put('ada', 'near', '', 'Daily Limit', 'too old', 30 * DAY + 60), put('ada', 'near', '', 'Daily Limit', 'another hub', 60, 1, 0, 'nt-elsewhere'),
    ].join('; ')}`);
    // The manager: the hub's own lines, newest first, with nothing of the record's key or counts.
    const mine = await read(owner);
    assert.deepEqual(mine, {notes: [
      {at: t - 600, title: 'Needs a Look', body: 'Ada: Reached today’s limit.', kind: 'limit'},
      {at: t - 1200, title: 'Switched Servers', body: 'meta-two.example is now in use for Home: meta-one.example stopped answering.', kind: 'servers'},
      {at: t - 1800, title: 'Needs a Look', body: 'No other server passed its check.', kind: 'servers', missed: true},
      {at: t - 2400, title: 'Needs a Look', body: 'The hub reached today’s budget.', kind: 'budget'},
      {at: t - 3000, title: 'Needs a Look', body: 'No backup downloaded in 7 days.', kind: 'hub'},
      {at: t - 3600, title: 'Needs a Look', body: 'Ben: Strand on Mac has been paused for 2 hours.', kind: 'paused'},
      {at: t - 4200, title: 'Needs a Look', body: 'Ben: Trakt needs them to sign in again.', kind: 'hand'},
      {at: t - 4800, title: 'A Test', body: 'This is how your hub’s notifications look.', kind: 'test'},
    ]});
    // A member: their own, ten at a time, the next page from where the last ended (the two in one second, the later written first).
    const all = sql(`SELECT body FROM notes_sent WHERE hub = '${hubId}' AND person = 'ada' AND at >= ${t - 30 * DAY} ORDER BY at DESC, rowid DESC`).map(row => row.body);
    assert.deepEqual(all.slice(2, 6), ['n2', 'n5', 'n3', 'n4']);
    const first = await read(guest);
    assert.equal(first.notes.length, 10); assert.ok(first.more);
    assert.deepEqual(first.notes[0], {at: t - 100, title: 'Daily Limit', body: 'n0', kind: 'on'}); assert.equal(first.notes[1].kind, 'near');
    const second = await read(guest, `?before=${encodeURIComponent(first.more)}`);
    assert.equal(second.more, undefined); assert.deepEqual([...first.notes, ...second.notes].map(note => note.body), all); assert.equal(all.length, 12);
    // Nothing names anyone else's: no question of a person or a path reaches the manager's or another member's.
    for (const query of ['?person=%23hub', '?person=ben', '?hub=nt-elsewhere&person=ada', '?before=garbage']) assert.deepEqual(await read(guest, query), first, query);
    assert.equal((await guest('GET', '/api/push/sent/ben')).status, 404); assert.equal((await guest('GET', '/api/push/sent/%23hub')).status, 404);
    assert.deepEqual(await read(owner, '?person=ada'), mine, 'the manager names a member: still the hub’s own');
    const bens = await ben.ask('GET', '/api/push/sent');
    assert.deepEqual(bens.body, {notes: [{at: t - 900, title: 'Removed From a Circle', body: 'You’re no longer in Living Room.', kind: 'circle-out', missed: true}]});
    // The manager can't take a member's view to read theirs without the member's own sign-in held (learned:D-PE-3); signed out, nothing.
    assert.equal((await owner('GET', '/api/push/sent', undefined, {'x-as': 'ada'})).status, 401);
    assert.equal((await fetch(`${BASE}/api/push/sent`, {headers: {origin: BASE}})).status, 401);
  } finally {sql(`DELETE FROM notes_sent WHERE hub IN ('${hubId}', 'nt-elsewhere'); DELETE FROM sessions WHERE id = '${ben.id}'`);}
});
/* One order for people on every page (learned:D-PE-6): the groups as the manager put them (one not in the hub's order after the rest,
   oldest first), and people A to Z by name within each, case and accents aside, ties by id. The hub sorts once, in the state it sends;
   Watch with has the same order with no group in it, and Advanced's setups go by it too. */
const collated = new Intl.Collator('en', {sensitivity: 'base'});
test('one order for people: groups as the manager put them, then A to Z by name within each (case and accents aside, ties by id), in the state, Watch with and Advanced’s setups alike', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, t = Math.floor(Date.now() / 1000), was = (await owner('GET', '/api/state')).body.hub;
  const reorder = async order => {const h = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...h, order, v: h.v})).status, 200);};
  // Added in this order, each name out of it: Late made before First, and First put first; Late left out of the order, so after the rest.
  const added = [['po-priya', 'po-late', 'Priya'], ['po-theo', 'po-first', 'Théo'], ['po-keji', 'po-late', 'keji'], ['po-jonah-b', 'po-late', 'Jónah'], ['po-nora', 'po-first', 'Nora'], ['po-jonah-a', 'po-late', 'jonah']];
  const nora = madeSignIn({hub: hubId, person: 'po-nora'});
  try {
    sql(`INSERT INTO groups (hub, id, name, data, created) VALUES ('${hubId}', 'po-late', 'Late', '{}', ${t}), ('${hubId}', 'po-first', 'First', '{}', ${t + 1});
      INSERT INTO people (hub, id, login, grp, name, data, joined, jf, invite, created, findable) VALUES ${added.map(([id, grp, name], n) => `('${hubId}', '${id}', '${id}', '${grp}', '${name}', '{}', 1, 'jf-${id}', 'inv-${id}', ${t + n}, 1)`).join(', ')}`);
    await reorder(['po-first', ...was.groups.map(group => group.id)]);
    const state = (await owner('GET', '/api/state')).body.hub, rank = new Map(state.groups.map((group, at) => [group.id, at]));
    assert.deepEqual(state.groups.map(group => group.id), ['po-first', ...was.groups.map(group => group.id), 'po-late']);
    // Every person in their group's place, A to Z within it; ours exactly so (jonah and Jónah are one name to the order: by id).
    assert.deepEqual(state.people.map(person => person.id), [...state.people].sort((a, b) => rank.get(a.groupId) - rank.get(b.groupId) || collated.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)).map(person => person.id));
    assert.deepEqual(state.people.filter(person => person.id.startsWith('po-')).map(person => person.name), ['Nora', 'Théo', 'jonah', 'Jónah', 'keji', 'Priya']);
    // Watch with, on Nora's own page: the others who let anyone find them, in that order, names only (none shares a circle with her).
    const together = (await nora.ask('GET', '/api/state')).body.hub.together;
    assert.deepEqual(together.people.filter(person => person.id.startsWith('po-')).map(person => person.name), ['Théo', 'jonah', 'Jónah', 'keji', 'Priya']);
    assert.ok(together.people.every(person => Object.keys(person).join() === 'id,name'), JSON.stringify(together.people));
    // The groups reordered: the people follow at once.
    await reorder(['po-late', 'po-first', ...was.groups.map(group => group.id)]);
    assert.deepEqual((await owner('GET', '/api/state')).body.hub.people.filter(person => person.id.startsWith('po-')).map(person => person.name), ['jonah', 'Jónah', 'keji', 'Priya', 'Nora', 'Théo']);
  } finally {
    sql(`DELETE FROM people WHERE hub = '${hubId}' AND id LIKE 'po-%'; DELETE FROM groups WHERE hub = '${hubId}' AND id LIKE 'po-%'; DELETE FROM sessions WHERE id = '${nora.id}'`);
    await reorder(was.groups.map(group => group.id));
  }
});
test('Advanced’s setups in the one order: the people’s by their group as the manager put the groups, A to Z within each', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, was = (await owner('GET', '/api/state')).body.hub;
  const reorder = async order => {const h = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...h, order, v: h.v})).status, 200);};
  // (The manager's password as the account test left it.)
  const doors = async () => (await owner('POST', '/api/hub/advanced', {password: 'recovered password'})).body.own;
  // The first two people with a setup, by when they were added: the older named Theo in Family, the newer Nora in Friends.
  const [older, newer] = sql(`SELECT DISTINCT p.id, p.name, p.grp FROM secrets s JOIN people p ON p.hub = s.hub AND p.id = s.owner WHERE s.hub = '${hubId}' AND s.kind IN ('aiom', 'catalogs') ORDER BY p.created, p.id LIMIT 2`);
  assert.ok(older && newer, 'two people with a setup');
  try {
    sql(`UPDATE people SET name = 'Theo', grp = 'family' WHERE hub = '${hubId}' AND id = '${older.id}'; UPDATE people SET name = 'Nora', grp = 'friends' WHERE hub = '${hubId}' AND id = '${newer.id}'`);
    const people = async () => (await doors()).filter(door => !door.group && ['Theo', 'Nora'].includes(door.name)).map(door => door.name);
    await reorder(['family', 'friends']); assert.deepEqual([...new Set(await people())], ['Theo', 'Nora'], 'Family first: its people first, whatever the names');
    await reorder(['friends', 'family']); assert.deepEqual([...new Set(await people())], ['Nora', 'Theo'], 'Friends first');
    sql(`UPDATE people SET grp = 'family' WHERE hub = '${hubId}' AND id = '${newer.id}'`);
    assert.deepEqual([...new Set(await people())], ['Nora', 'Theo'], 'one group: A to Z, not as added');
    // The groups' own setups, any there are, in the groups' order.
    const groups = (await doors()).filter(door => door.group).map(door => door.name), shown = (await owner('GET', '/api/state')).body.hub.groups.map(group => group.name);
    assert.deepEqual(groups, shown.filter(name => groups.includes(name)));
  } finally {
    for (const one of [older, newer]) sql(`UPDATE people SET name = '${one.name.replaceAll("'", "''")}', grp = '${one.grp}' WHERE hub = '${hubId}' AND id = '${one.id}'`);
    await reorder(was.groups.map(group => group.id));
  }
});

test('watching together: who can be picked is the circles pattern (learned:D-PE-16): with no circle shared, only those who let anyone in the hub find them (off to start with) are listed, named or asked, and anyone may start one or join one they were asked into; started from someone’s page with people of their hub, each asked once on their own devices; Join tells the starter, Not now nothing; one session a person (another invite offers to switch); Leave ends it for one and tells the starter alone (left with only the starter, it is over, telling nobody more), End for all and tells everyone else in it; a notification’s Leave leaves the one they are in, never a later one, and an invite’s Join or Not now answers that invite alone; 45 minutes with nothing moving, or 8 hours, end it, telling nobody; the manager is never in one', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, pushed = () => fake.pushed ?? [];
  const ada = madeSignIn({hub: hubId, person: 'ada'}), ben = madeSignIn({hub: hubId, person: 'ben'}), adaPhone = deviceFor('together-ada'), benPhone = deviceFor('together-ben');
  const said = (from, device, end) => pushed().slice(from).filter(one => one.path.endsWith(end)).map(one => JSON.parse(opened(one.body, device).text));
  const mine = async who => (await who.ask('GET', '/api/state')).body.hub.together;
  try {
    assert.equal((await ada.ask('PUT', '/api/push', adaPhone.json)).status, 200); assert.equal((await ben.ask('PUT', '/api/push', benPhone.json)).status, 200);
    // Off for everyone to start with (those already here too), and no circle shared: nobody is listed, and nobody can be asked.
    const nameOf = id => sql(`SELECT name FROM people WHERE hub = '${hubId}' AND id = '${id}'`)[0].name, adaName = nameOf('ada'), benName = nameOf('ben');
    assert.deepEqual(sql(`SELECT count(*) AS n FROM people WHERE hub = '${hubId}' AND findable != 0`), [{n: 0}]);
    const off = await mine(ada); assert.equal(off.findable, false); assert.deepEqual(off.people, []); assert.deepEqual(off.last, []); assert.deepEqual(off.asks, []);
    assert.equal((await ada.ask('POST', '/api/together', {people: ['ben']})).status, 403, 'Ben can’t be found by her');
    // Her own switch: on or off, nothing else; the manager has none.
    for (const body of [{}, {on: 1}, {on: 'yes'}]) assert.equal((await ada.ask('PUT', '/api/together/open', body)).status, 400, JSON.stringify(body));
    assert.equal((await owner('PUT', '/api/together/open', {on: true})).status, 403);
    // The manager sees each one's switch on their page, and changes none (above): only theirs turns it on.
    const shownOpen = async () => Object.fromEntries((await owner('GET', '/api/state')).body.hub.people.filter(person => ['ada', 'ben'].includes(person.id)).map(person => [person.id, person.findable]));
    assert.deepEqual(await shownOpen(), {ada: false, ben: false});
    assert.equal((await ada.ask('PUT', '/api/together/findable', {on: true})).status, 200); assert.equal((await mine(ada)).findable, true);
    assert.deepEqual(await shownOpen(), {ada: true, ben: false}); assert.equal('findable' in (await ada.ask('GET', '/api/state')).body.hub.people[0], false, 'her own page has its switch, not this');
    // On for her alone: Ben is in the hub but not listed, his name not on her page, and asking him is refused; he can ask her (her switch
    // needs none of his), and the switch at its address of before still answers.
    assert.deepEqual((await mine(ada)).people, []); assert.equal((await mine(ben)).people.some(person => person.id === 'ada'), true, 'hers is on: her name shows to Ben');
    assert.equal((await ada.ask('POST', '/api/together', {people: ['ben']})).status, 403, 'Ben has not turned it on');
    assert.equal(JSON.stringify(await mine(ada)).includes(benName), false, 'his name never reaches her page');
    assert.equal((await ben.ask('PUT', '/api/together/open', {on: true})).status, 200);
    // Her page lists those who turned it on by name, and nothing more of them; the manager's has no card at all.
    const first = await mine(ada); assert.deepEqual(first.people, [{id: 'ben', name: benName, guest: true}]); assert.ok(first.people.every(person => person.id !== 'ada' && Object.keys(person).join() === 'id,name,guest'), 'Ben is nobody’s own sign-in here, so he shows as a guest'); assert.deepEqual(first.invites, []); assert.equal(first.now, undefined);
    assert.equal((await owner('GET', '/api/state')).body.hub.together, undefined); assert.equal((await owner('POST', '/api/together', {people: ['ada']})).status, 403);
    // Only people of this hub, and someone at least.
    for (const people of [[], ['nobody'], ['ada'], 'ben']) assert.equal((await ada.ask('POST', '/api/together', {people})).status, 400, JSON.stringify(people));
    let from = pushed().length;
    const started = await ada.ask('POST', '/api/together', {people: ['ben']}); assert.equal(started.status, 200); const id = started.body.id;
    assert.deepEqual(said(from, benPhone, '/together-ben'), [{title: 'Watch Together', body: `${adaName} wants to watch together. Join?`, open: '#/me/you', act: 'invite', who: adaName}]); assert.deepEqual(said(from, adaPhone, '/together-ada'), []);
    assert.equal((await ada.ask('POST', '/api/together', {people: ['ben']})).status, 409, 'one at a time');
    assert.deepEqual((await mine(ada)).now, {id, starter: 'ada', started: (await mine(ada)).now.started, people: [{id: 'ada', name: adaName, joined: true}, {id: 'ben', name: benName}]});
    const asked = await mine(ben); assert.deepEqual(asked.invites.map(one => [one.id, one.starter, one.name]), [[id, 'ada', adaName]]); assert.equal(asked.now, undefined);
    // Someone not asked cannot join; Join tells the starter, once.
    assert.equal((await owner('POST', `/api/together/${id}/join`, {})).status, 403);
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/together/${id}/join`, {})).status, 200);
    assert.deepEqual(said(from, adaPhone, '/together-ada'), [{title: 'Watch Together', body: `${benName} joined.`, open: '#/me/you'}]); assert.deepEqual(said(from, benPhone, '/together-ben'), []);
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/together/${id}/join`, {})).status, 200); assert.equal(pushed().length, from, 'joined already: nothing more');
    assert.deepEqual((await mine(ben)).now.people, [{id: 'ada', name: adaName, joined: true}, {id: 'ben', name: benName, joined: true}]); assert.deepEqual((await mine(ben)).invites, []);
    // Turned off in a session: they stay in it, named to those in it; no new invites, and not listed to pick.
    assert.equal((await ben.ask('PUT', '/api/together/open', {on: false})).status, 200);
    assert.deepEqual((await mine(ada)).now.people, [{id: 'ada', name: adaName, joined: true}, {id: 'ben', name: benName, joined: true}]); assert.deepEqual((await mine(ada)).people, []);
    assert.equal((await ben.ask('PUT', '/api/together/open', {on: true})).status, 200);
    // Only the starter ends it; Leave ends it for Ben alone, and Ada, who started it, is told (he is not); once. Left with only Ada, it is
    // over by itself then (why 'alone'), telling nobody more: she was just told he left.
    assert.equal((await ben.ask('POST', `/api/together/${id}/end`, {})).status, 403);
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/together/${id}/leave`, {})).status, 200); assert.equal((await mine(ben)).now, undefined); assert.equal((await mine(ada)).now, undefined, 'only the starter left: over');
    assert.deepEqual(said(from, adaPhone, '/together-ada'), [{title: 'Watch Together', body: `${benName} left.`, open: '#/me/you'}]); assert.deepEqual(said(from, benPhone, '/together-ben'), []);
    assert.deepEqual(sql(`SELECT why, ended > 0 AS over FROM together WHERE id = '${id}'`)[0], {why: 'alone', over: 1});
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/together/${id}/leave`, {})).status, 200); assert.equal(pushed().length, from, 'left already: nothing more');
    // Over already: her End changes nothing and tells nobody.
    assert.equal((await ada.ask('POST', `/api/together/${id}/end`, {})).status, 200); assert.equal((await mine(ada)).now, undefined); assert.equal(pushed().length, from);
    assert.deepEqual(sql(`SELECT why FROM together WHERE id = '${id}'`)[0], {why: 'alone'});
    assert.equal((await ben.ask('POST', `/api/together/${id}/join`, {})).status, 410, 'over');
    // Not now: nothing is told, and the invite goes from her page. One never answered goes when the session does.
    const two = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id; from = pushed().length;
    assert.equal((await ada.ask('POST', `/api/together/${two}/no`, {})).status, 200); assert.equal(pushed().length, from); assert.deepEqual((await mine(ada)).invites, []);
    assert.deepEqual((await mine(ben)).now.people, [{id: 'ben', name: benName, joined: true}], 'only those who joined or have not answered');
    // The last people asked are picked to start with next time.
    assert.deepEqual((await mine(ben)).last, ['ada']);
    // 45 minutes with nothing moving: over, said as idle, once read.
    sql(`UPDATE together SET started = started - 2701 WHERE id = '${two}'`); assert.equal((await mine(ben)).now, undefined); assert.deepEqual(sql(`SELECT why, ended - started AS ran FROM together WHERE id = '${two}'`)[0], {why: 'idle', ran: 2700});
    // Eight hours at most, however much moved.
    const three = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id; sql(`UPDATE together SET started = started - 28801, moved = unixepoch() - 60 WHERE id = '${three}'`);
    assert.deepEqual((await mine(ada)).invites, [], 'an invite never answered expires with it'); assert.equal((await mine(ben)).now, undefined); assert.equal(sql(`SELECT why FROM together WHERE id = '${three}'`)[0].why, 'longest');
    // Asked while in one: the invite offers to switch; joining leaves the one they were in (ends it, for its starter).
    const hers = (await ada.ask('POST', '/api/together', {people: ['ben']})).body.id, his = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id;
    assert.deepEqual((await mine(ada)).invites.map(one => one.id), [his]); assert.equal((await mine(ada)).now.id, hers);
    assert.equal((await ada.ask('POST', `/api/together/${his}/join`, {})).status, 200); assert.equal((await mine(ada)).now.id, his); assert.equal(sql(`SELECT why FROM together WHERE id = '${hers}'`)[0].why, 'end');
    // Leave from a notification's button (public/sw.js, which holds no id): the one she is in now, only if it began before the notification
    // was shown, so an old one never leaves a later session. Ben, who started it, is told; she is not.
    const begun = sql(`SELECT started FROM together WHERE id = '${his}'`)[0].started;
    assert.equal((await ada.ask('POST', '/api/together/now/leave', {})).status, 400);
    assert.equal((await ada.ask('POST', '/api/together/now/leave', {before: begun - 1})).status, 404, 'a later one is never left'); assert.equal((await mine(ada)).now.id, his);
    from = pushed().length; assert.equal((await ada.ask('POST', '/api/together/now/leave', {before: begun})).status, 200); assert.equal((await mine(ada)).now, undefined);
    assert.deepEqual(said(from, benPhone, '/together-ben'), [{title: 'Watch Together', body: `${adaName} left.`, open: '#/me/you'}]); assert.deepEqual(said(from, adaPhone, '/together-ada'), []);
    assert.equal((await ada.ask('POST', '/api/together/now/leave', {before: begun})).status, 404, 'in none now'); assert.equal((await owner('POST', '/api/together/now/leave', {before: begun})).status, 403);
    assert.equal((await ben.ask('POST', `/api/together/${his}/end`, {})).status, 200);
    // End tells everyone else still in it, never the starter. An end by itself (45 minutes with nothing moving) tells nobody, and nor does
    // End on one already over so.
    const five = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id; assert.equal((await ada.ask('POST', `/api/together/${five}/join`, {})).status, 200);
    from = pushed().length; assert.equal((await ben.ask('POST', `/api/together/${five}/end`, {})).status, 200);
    assert.deepEqual(said(from, adaPhone, '/together-ada'), [{title: 'Watch Together', body: `${benName} ended the watch session.`, open: '#/me/you'}]); assert.deepEqual(said(from, benPhone, '/together-ben'), []);
    const six = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id; assert.equal((await ada.ask('POST', `/api/together/${six}/join`, {})).status, 200);
    sql(`UPDATE together SET started = started - 2701 WHERE id = '${six}'`); from = pushed().length;
    assert.equal((await ben.ask('POST', `/api/together/${six}/end`, {})).status, 200); assert.equal(sql(`SELECT why FROM together WHERE id = '${six}'`)[0].why, 'idle'); assert.equal((await mine(ada)).now, undefined); assert.equal(pushed().length, from, 'over by itself: nobody told');
    // Join or Not now from an invite's buttons (public/sw.js, which holds no id: the name its line says, and when it was shown): the invite
    // not answered yet from whoever has that name, begun before it was shown (a minute's leeway for the device's clock). That one alone:
    // never Cy's beside it, nor a later one of Ben's. Join tells Ben, as on her page; Not now tells nobody. Answered already, over, or the
    // manager's sign-in (a person's page open beside the manager's): refused, so the notification opens her page.
    sql(`INSERT INTO people (hub, id, grp, name, data, jf, invite, created, findable) SELECT hub, 'tg-cy', grp, 'Cy Tg', '{}', 'jf-tg-cy', 'inv-tg-cy', unixepoch(), 1 FROM people WHERE hub = '${hubId}' AND id = 'ada'`);
    from = pushed().length; const seven = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id, shown = sql(`SELECT started FROM together WHERE id = '${seven}'`)[0].started;
    assert.deepEqual(said(from, adaPhone, '/together-ada'), [{title: 'Watch Together', body: `${benName} wants to watch together. Join?`, open: '#/me/you', act: 'invite', who: benName}]);
    sql(`INSERT INTO together (id, hub, starter, started, moved) VALUES ('tg-cy-1', '${hubId}', 'tg-cy', ${shown + 1}, ${shown + 1});
      INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('tg-cy-1', '${hubId}', 'tg-cy', ${shown + 1}, ${shown + 1}, ${shown + 1}), ('tg-cy-1', '${hubId}', 'ada', ${shown + 1}, 0, 0)`);
    for (const body of [{}, {from: benName}, {before: shown}, {from: '', before: shown}, {from: 1, before: shown}]) assert.equal((await ada.ask('POST', '/api/together/invite/join', body)).status, 400, JSON.stringify(body));
    assert.equal((await ada.ask('POST', '/api/together/invite/join', {from: 'Nobody', before: shown})).status, 404, 'nobody of that name asked her');
    assert.equal((await ada.ask('POST', '/api/together/invite/join', {from: benName, before: shown - 61})).status, 404, 'shown before it began: a later one is never answered');
    assert.equal((await owner('POST', '/api/together/invite/join', {from: benName, before: shown})).status, 403); assert.equal((await ben.ask('POST', '/api/together/invite/join', {from: benName, before: shown})).status, 404, 'not asked');
    assert.deepEqual((await mine(ada)).invites.map(one => one.id), ['tg-cy-1', seven], 'nothing answered yet');
    from = pushed().length; assert.equal((await ada.ask('POST', '/api/together/invite/join', {from: benName, before: shown})).status, 200);
    assert.equal((await mine(ada)).now.id, seven); assert.deepEqual((await mine(ada)).invites.map(one => one.id), ['tg-cy-1'], 'Cy’s still waits');
    assert.deepEqual(said(from, benPhone, '/together-ben'), [{title: 'Watch Together', body: `${adaName} joined.`, open: '#/me/you'}]);
    assert.equal((await ada.ask('POST', '/api/together/invite/join', {from: benName, before: shown})).status, 404, 'answered already');
    from = pushed().length; assert.equal((await ada.ask('POST', '/api/together/invite/no', {from: 'Cy Tg', before: shown + 1})).status, 200); assert.equal(pushed().length, from, 'Not now: nobody told');
    assert.deepEqual((await mine(ada)).invites, []); assert.equal((await mine(ada)).now.id, seven, 'still in Ben’s');
    assert.deepEqual(sql(`SELECT joined, answered > 0 AS answered FROM together_people WHERE together = 'tg-cy-1' AND person = 'ada'`)[0], {joined: 0, answered: 1});
    assert.equal((await ada.ask('POST', '/api/together/invite/no', {from: 'Cy Tg', before: shown + 1})).status, 404, 'answered already');
    assert.equal((await ben.ask('POST', `/api/together/${seven}/end`, {})).status, 200); sql("UPDATE together SET ended = unixepoch(), why = 'end' WHERE id = 'tg-cy-1'");
    // Over: refused. Two asking her by one name (never so, as names are each one's: written here as if it were): neither is answered.
    const eight = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id, again = sql(`SELECT started FROM together WHERE id = '${eight}'`)[0].started;
    assert.equal((await ada.ask('POST', '/api/together/invite/no', {from: 'Cy Tg', before: shown + 1})).status, 404, 'over');
    sql(`UPDATE people SET name = '${benName.replaceAll("'", "''")}' WHERE hub = '${hubId}' AND id = 'tg-cy'; INSERT INTO together (id, hub, starter, started, moved) VALUES ('tg-cy-2', '${hubId}', 'tg-cy', ${again}, ${again});
      INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('tg-cy-2', '${hubId}', 'tg-cy', ${again}, ${again}, ${again}), ('tg-cy-2', '${hubId}', 'ada', ${again}, 0, 0)`);
    assert.equal((await ada.ask('POST', '/api/together/invite/join', {from: benName, before: again})).status, 409); assert.equal((await mine(ada)).now, undefined);
    sql("UPDATE together SET ended = unixepoch(), why = 'end' WHERE id = 'tg-cy-2'"); assert.equal((await ben.ask('POST', `/api/together/${eight}/end`, {})).status, 200);
    // Off: an invite not answered yet from someone she shares no circle with is answered Not now, and nobody else can ask her; the last
    // people asked are those still to be found.
    const four = (await ben.ask('POST', '/api/together', {people: ['ada']})).body.id;
    assert.equal((await ada.ask('PUT', '/api/together/findable', {on: false})).status, 200); assert.deepEqual((await mine(ada)).invites, []);
    assert.deepEqual((await mine(ben)).last, []);
    assert.equal((await ben.ask('POST', `/api/together/${four}/end`, {})).status, 200); assert.equal((await ben.ask('POST', '/api/together', {people: ['ada']})).status, 403);
  } finally {
    await ada.ask('DELETE', '/api/push'); await ben.ask('DELETE', '/api/push');
    sql(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM sessions WHERE id IN ('${ada.id}', '${ben.id}'); DELETE FROM people WHERE hub = '${hubId}' AND id = 'tg-cy'; UPDATE people SET findable = 0 WHERE hub = '${hubId}'`);
  }
});
test('watching together on Activity: a shared play says whom it was with, the starter first; the one counted for someone says so (their Not me)', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, at = Math.floor(Date.now() / 1000) - 3000, ben = madeSignIn({hub: hubId, person: 'ben'});
  try {
    sql(`INSERT INTO together (id, hub, starter, started, ended, why) VALUES ('tg-1', '${hubId}', 'ben', ${at - 60}, ${at + 2000}, 'end');
      INSERT INTO plays (hub, person, item, title, detail, position, duration, updated, art) VALUES ('${hubId}', 'ada', 'tg-film', 'Together Film', 'Movie', 2900, 3000, ${at + 1500}, ''), ('${hubId}', 'ben', 'tg-film', 'Together Film', 'Movie', 2900, 3000, ${at + 1500}, '');
      INSERT INTO sittings (hub, person, item, started, device, position, updated, parts) VALUES ('${hubId}', 'ada', 'tg-film', ${at}, 'Odin · Living room', 2900, ${at + 1500}, '0-2900'), ('${hubId}', 'ben', 'tg-film', ${at + 5}, 'Odin · Living room', 2900, ${at + 1500}, '0-2900');
      INSERT INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES ('${hubId}', 'ada', 'tg-film', ${at}, 'tg-1', 'ada', ${at}), ('${hubId}', 'ben', 'tg-film', ${at + 5}, 'tg-1', 'ada', ${at})`);
    const lines = (await owner('GET', '/api/activity')).body.sittings.filter(row => row.item === 'tg-film').map(row => ({person: row.person, together: row.together, with: row.with, counted: row.counted})).sort((a, b) => a.person.localeCompare(b.person));
    assert.deepEqual(lines, [{person: 'ada', together: `tg-1/ada/tg-film/${at}`, with: ['ben', 'ada'], counted: undefined}, {person: 'ben', together: `tg-1/ada/tg-film/${at}`, with: ['ben', 'ada'], counted: 1}]);
    const his = (await ben.ask('GET', '/api/activity')).body.sittings.filter(row => row.item === 'tg-film'); assert.deepEqual(his.map(row => [row.person, row.with, row.counted]), [['ben', ['ben', 'ada'], 1]]);
    // Not me takes only a play counted for them: never Ada's own, which she played.
    assert.equal((await guest('POST', '/api/together/notme', {item: 'tg-film', started: at})).status, 404);
    assert.equal((await ben.ask('POST', '/api/together/notme', {item: 'tg-film', started: at + 5})).status, 200);
    assert.deepEqual(sql(`SELECT person FROM sittings WHERE item = 'tg-film'`), [{person: 'ada'}]); assert.deepEqual(sql(`SELECT person FROM plays WHERE item = 'tg-film'`), [{person: 'ada'}]); assert.deepEqual(sql(`SELECT person FROM together_plays WHERE item = 'tg-film'`), [{person: 'ada'}]);
  } finally {
    sql(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM together_plays WHERE hub = '${hubId}'; DELETE FROM sittings WHERE item = 'tg-film'; DELETE FROM plays WHERE item = 'tg-film'; DELETE FROM sessions WHERE id = '${ben.id}'`);
  }
});
test('Watched with (owner, 26 Dec: learned:D-WT-2, D-PE-16, D-PE-17): an entry of her own she finished or ticked offers it; she picks from her circles’ people and anyone who lets the whole hub find them, each with the circles shared; each is asked on their devices, “Watched With Wynne”, and nothing is written for them until Yes, I did, then it is theirs with “with”; a guest nobody uses as their own is added at once and can be unticked; someone over their content limit is never asked; a No, an ask run out after 7 days and a limit all read the same to her; one ask a person an entry, No final, 5 waiting at most; a name already used in a shared circle is refused; nobody learns more of anyone than before', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, time = Math.floor(Date.now() / 1000), t = time - 120, pushed = () => fake.pushed ?? [];
  // The cast, all made up: Wynne asks; Bram, Cass, a kid with a Kids limit and two profiles called Guest that nobody opened as their own
  // share her circles (Den; Living room for the second Guest); Otto lets the whole hub find him; Farah shares nothing and doesn't.
  const cast = [['ww-ada', 'Wynne', 1, '{}', 0], ['ww-ben', 'Bram', 1, '{"avatar":"https://pictures.example/bram.png"}', 0], ['ww-cy', 'Cass', 1, '{}', 0], ['ww-g1', 'Guest', 0, '{}', 0], ['ww-g2', 'Guest', 0, '{}', 0],
    ['ww-kid', 'Kit', 1, '{"settings":{"limit":"kids"}}', 0], ['ww-open', 'Otto', 1, '{"avatar":"https://pictures.example/otto.png"}', 1], ['ww-far', 'Farah', 1, '{}', 0]];
  sql(`INSERT INTO groups (hub, id, name, data, created) VALUES ('${hubId}', 'ww-grp', 'Watched with', '{"settings":{}}', ${t});
    INSERT INTO people (hub, id, login, grp, name, data, joined, jf, invite, created, findable) VALUES ${cast.map(([id, name, joined, data, findable], n) => `('${hubId}', '${id}', '${id}', 'ww-grp', '${name}', '${data}', ${joined}, 'jf-${id}', 'inv-${id}', ${t + n}, ${findable})`).join(', ')};
    INSERT INTO circles (hub, id, name, login, pass, owner, created) VALUES ('${hubId}', 'ww-den', 'Den', 'ww-den', 'x', '#hub', ${t}), ('${hubId}', 'ww-room', 'Living room', 'ww-room', 'x', '#hub', ${t + 1});
    INSERT INTO circle_members (hub, circle, person, joined, position) VALUES ${[['ww-den', ['ww-ada', 'ww-ben', 'ww-cy', 'ww-g1', 'ww-kid']], ['ww-room', ['ww-ada', 'ww-g2']]].flatMap(([circle, people]) => people.map((one, n) => `('${hubId}', '${circle}', '${one}', ${t}, ${n})`)).join(', ')}`);
  // Her entries: a film ticked as watched in an app (a cinema watch, marked afterwards), six more ticked, one stopped halfway, one 3 days ago.
  const entry = (item, title, at, marked = true) => `INSERT INTO plays (hub, person, item, title, detail, position, duration, device, updated, art) VALUES ('${hubId}', 'ww-ada', '${item}', '${title}', 'Movie', ${marked ? 6000 : 2000}, 6000, 'Strand · iPhone', ${at}, '');
    INSERT INTO sittings (hub, person, item, started, device, position, updated, parts) VALUES ('${hubId}', 'ww-ada', '${item}', ${at}, 'Strand · iPhone', ${marked ? 6000 : 2000}, ${at}, '${marked ? 'marked' : '0-2000'}');`;
  sql([entry('ww-film', 'Glass Harbour', t), ...[1, 2, 3, 4, 5, 6].map(n => entry(`ww-f${n}`, `Paper Lantern ${n}`, t - n)), entry('ww-part', 'Halfway House', t - 10, false), entry('ww-old', 'Old Pier', time - 3 * 86400)].join('\n'));
  const as = Object.fromEntries(['ww-ada', 'ww-ben', 'ww-cy', 'ww-kid', 'ww-open', 'ww-far'].map(id => [id, madeSignIn({hub: hubId, person: id})]));
  const phones = Object.fromEntries(['ww-ben', 'ww-cy', 'ww-open', 'ww-kid'].map(id => [id, deviceFor(`ww-${id}`)]));
  const said = (from, id) => pushed().slice(from).filter(one => one.path.endsWith(`/ww-${id}`)).map(one => JSON.parse(opened(one.body, phones[id]).text));
  const state = async id => (await as[id].ask('GET', '/api/state')).body.hub.together;
  const share = (people, item = 'ww-film', started = t, who = 'ww-ada') => as[who].ask('POST', '/api/together/with', {item, started, people});
  const line = async (item = 'ww-film') => (await as['ww-ada'].ask('GET', '/api/activity')).body.sittings.find(row => row.item === item && row.person === 'ww-ada');
  const copies = (person, item = 'ww-film') => sql(`SELECT person, started, device, parts FROM sittings WHERE hub = '${hubId}' AND person = '${person}' AND item = '${item}'`);
  try {
    for (const id of Object.keys(phones)) assert.equal((await as[id].ask('PUT', '/api/push', phones[id].json)).status, 200);
    // Whom she can pick (D-PE-16): her circles' people with the circles they share (the two Guests told apart by them), Otto by his switch,
    // never Farah. A circle-mate's own picture; Otto's is drawn from his name, as nowhere else showed her his. Guests marked so.
    const mine = (await state('ww-ada')).people.filter(one => one.id.startsWith('ww-'));
    assert.deepEqual(mine, [{id: 'ww-ben', name: 'Bram', circles: ['Den'], avatar: 'https://pictures.example/bram.png'}, {id: 'ww-cy', name: 'Cass', circles: ['Den']}, {id: 'ww-g1', name: 'Guest', circles: ['Den'], guest: true},
      {id: 'ww-g2', name: 'Guest', circles: ['Living room'], guest: true}, {id: 'ww-kid', name: 'Kit', circles: ['Den']}, {id: 'ww-open', name: 'Otto'}]);
    // Farah's page: only Otto; none of the others' names reach it.
    const hers = await state('ww-far'); assert.deepEqual(hers.people.filter(one => one.id.startsWith('ww-')).map(one => one.id), ['ww-open']);
    for (const name of ['Wynne', 'Bram', 'Cass', 'Kit', 'Guest']) assert.equal(JSON.stringify((await as['ww-far'].ask('GET', '/api/state')).body).includes(name), false, name);
    // A watch session the same way: no switch needed to start, a circle's people always, anyone else only found.
    const live = await as['ww-ada'].ask('POST', '/api/together', {people: ['ww-ben']}); assert.equal(live.status, 200);
    assert.equal((await as['ww-ada'].ask('POST', `/api/together/${live.body.id}/end`, {})).status, 200);
    assert.equal((await as['ww-far'].ask('POST', '/api/together', {people: ['ww-ada']})).status, 403);
    // Only her own entry, finished or ticked, never one a watch session counted; only people she can pick, of this hub.
    assert.equal((await share(['ww-ben'], 'ww-part', t - 10)).status, 409, 'stopped halfway');
    assert.equal((await share(['ww-ben'], 'ww-film', t + 1)).status, 404);
    for (const people of [['nobody'], ['ww-ada'], 'ww-ben']) assert.equal((await share(people)).status, 400, JSON.stringify(people));
    assert.equal((await share(['ww-far'])).status, 403, 'not hers to find');
    assert.equal((await owner('POST', '/api/together/with', {item: 'ww-film', started: t, people: ['ww-ben']})).status, 403);
    // Asked: Bram and Otto on their devices, in the owner's words; Guest in Den added at once; Kit, over his limit, never asked and nothing kept.
    let from = pushed().length;
    assert.equal((await share(['ww-ben', 'ww-g1', 'ww-kid', 'ww-open'])).status, 200);
    const note = {title: 'Watched With Wynne', body: 'Wynne says you watched Glass Harbour with them today.', open: '#/me/activity', act: 'with', who: 'Wynne', what: 'Glass Harbour'};
    assert.deepEqual(said(from, 'ww-ben'), [note]); assert.deepEqual(said(from, 'ww-open'), [note]); assert.deepEqual(said(from, 'ww-kid'), []);
    assert.deepEqual(sql(`SELECT person, joined > 0 AS yes FROM together_people WHERE hub = '${hubId}' AND together = (SELECT together FROM together_plays WHERE hub = '${hubId}' AND person = 'ww-ada' AND item = 'ww-film') ORDER BY person`),
      [{person: 'ww-ada', yes: 1}, {person: 'ww-ben', yes: 0}, {person: 'ww-g1', yes: 1}, {person: 'ww-open', yes: 0}]);
    assert.deepEqual(sql(`SELECT why, starter, lead_item FROM together WHERE hub = '${hubId}' AND why = 'with'`), [{why: 'with', starter: 'ww-ada', lead_item: 'ww-film'}]);
    assert.deepEqual(copies('ww-g1'), [{person: 'ww-g1', started: t, device: 'Strand · iPhone', parts: 'marked'}]); assert.deepEqual(copies('ww-ben'), [], 'nothing until he says yes'); assert.deepEqual(copies('ww-kid'), []);
    // Her line: with Guest, waiting on Bram and Otto; the entry still offers Watched with.
    assert.deepEqual(await line().then(row => [row.with, row.asked, row.askable]), [['ww-ada', 'ww-g1'], ['ww-ben', 'ww-open'], 1]);
    assert.equal((await line('ww-part')).askable, undefined, 'stopped halfway: nothing to offer');
    // His page: the ask, naming her and the title; his Activity has nothing yet.
    const asked = (await state('ww-ben')).asks; assert.deepEqual(asked.map(one => [one.from, one.name, one.title, one.at]), [['ww-ada', 'Wynne', 'Glass Harbour', t]]);
    // Asked again (ticked as before): nothing more is sent.
    from = pushed().length; assert.equal((await share(['ww-ben', 'ww-g1', 'ww-open'])).status, 200); assert.equal(pushed().length, from);
    // Yes, I did from the notification (public/sw.js: by her name, the title it said and when it was shown, no id); his copy is his, with her.
    for (const body of [{}, {from: 'Wynne', what: 'Glass Harbour'}, {from: 'Wynne', before: time + 5}, {what: 'Glass Harbour', before: time + 5}]) assert.equal((await as['ww-ben'].ask('POST', '/api/together/with/ask/yes', body)).status, 400, JSON.stringify(body));
    assert.equal((await as['ww-ben'].ask('POST', '/api/together/with/ask/yes', {from: 'Wynne', what: 'Another Title', before: time + 5})).status, 404);
    assert.equal((await as['ww-ben'].ask('POST', '/api/together/with/ask/yes', {from: 'Wynne', what: 'Glass Harbour', before: t - 120})).status, 404, 'shown before she asked');
    assert.deepEqual((await as['ww-ben'].ask('POST', '/api/together/with/ask/yes', {from: 'Wynne', what: 'Glass Harbour', before: time + 5})).body, {added: true});
    assert.deepEqual(copies('ww-ben'), [{person: 'ww-ben', started: t, device: 'Strand · iPhone', parts: 'marked'}]);
    assert.deepEqual((await as['ww-ben'].ask('GET', '/api/activity')).body.sittings.filter(row => row.item === 'ww-film').map(row => [row.with, row.counted, row.asked, row.askable]), [[['ww-ada', 'ww-ben', 'ww-g1'], 1, undefined, undefined]]);
    assert.deepEqual((await state('ww-ben')).asks, []);
    assert.deepEqual((await as['ww-ben'].ask('POST', `/api/together/with/${asked[0].id}/yes`, {})).body, {added: false}, 'said already'); assert.equal((await as['ww-ben'].ask('POST', `/api/together/with/${asked[0].id}/no`, {})).status, 410);
    // Otto says No, I didn't: final, and to her it reads as nothing at all; ticked again, nothing is asked.
    const ottos = (await state('ww-open')).asks[0].id; assert.equal((await as['ww-open'].ask('POST', `/api/together/with/${ottos}/no`, {})).status, 200);
    assert.equal((await as['ww-open'].ask('POST', `/api/together/with/${ottos}/yes`, {})).status, 410); assert.deepEqual(copies('ww-open'), []);
    assert.deepEqual(await line().then(row => [row.with, row.asked]), [['ww-ada', 'ww-ben', 'ww-g1'], undefined]);
    from = pushed().length; assert.equal((await share(['ww-ben', 'ww-g1', 'ww-open'])).status, 200); assert.equal(pushed().length, from); assert.deepEqual((await state('ww-open')).asks, []);
    // Only those who said yes or were added are named, and the words never say anything else of anyone.
    assert.equal(JSON.stringify(await line()).match(/count/i), null);
    // Unticked: Guest's copy goes (as Not me takes it); Bram's stays, his to take back.
    assert.equal((await share(['ww-ben'])).status, 200); assert.deepEqual(copies('ww-g1'), []); assert.deepEqual((await line()).with, ['ww-ada', 'ww-ben']);
    assert.equal((await share([])).status, 200); assert.deepEqual(copies('ww-ben').length, 1); assert.deepEqual((await line()).with, ['ww-ada', 'ww-ben']);
    assert.equal((await share(['ww-g1'])).status, 200); assert.equal(copies('ww-g1').length, 1, 'ticked again: added again');
    // Whoever runs the hub has Not me on the guest's copy, and on nobody else's.
    assert.equal((await owner('POST', '/api/together/notme', {person: 'ww-ben', item: 'ww-film', started: t})).status, 403);
    assert.equal((await owner('POST', '/api/together/notme', {person: 'ww-g1', item: 'ww-film', started: t})).status, 200); assert.deepEqual(copies('ww-g1'), []);
    // Bram's own Not me takes his back, and her line no longer names him.
    assert.equal((await as['ww-ben'].ask('POST', '/api/together/notme', {item: 'ww-film', started: t})).status, 200); assert.deepEqual(copies('ww-ben'), []); assert.equal((await line()).with, undefined);
    // An ask taken back while it waits, ticked again, is kept again and never sent twice.
    from = pushed().length; assert.equal((await share(['ww-cy'], 'ww-f1', t - 1)).status, 200); assert.equal(said(from, 'ww-cy').length, 1);
    assert.equal((await share([], 'ww-f1', t - 1)).status, 200); assert.deepEqual((await state('ww-cy')).asks, []); assert.equal((await line('ww-f1')).asked, undefined);
    from = pushed().length; assert.equal((await share(['ww-cy'], 'ww-f1', t - 1)).status, 200); assert.equal(said(from, 'ww-cy').length, 0); assert.equal((await state('ww-cy')).asks.length, 1);
    // Five waiting on Cass at most; once she answers one, the next goes.
    for (const n of [2, 3, 4, 5]) assert.equal((await share(['ww-cy'], `ww-f${n}`, t - n)).status, 200);
    const sixth = await share(['ww-cy'], 'ww-f6', t - 6); assert.equal(sixth.status, 429); assert.equal(sixth.body.message, 'Cass hasn’t answered your last 5 yet. Once they answer one, you can ask again.');
    assert.equal((await as['ww-cy'].ask('POST', `/api/together/with/${(await state('ww-cy')).asks.find(one => one.title === 'Paper Lantern 3').id}/no`, {})).status, 200);
    assert.equal((await share(['ww-cy'], 'ww-f6', t - 6)).status, 200);
    // After 7 days an ask is gone by itself: off her page, never answered, and her line names nobody.
    sql(`UPDATE together_people SET invited = invited - 7 * 86400 WHERE hub = '${hubId}' AND person = 'ww-cy' AND together = (SELECT together FROM together_plays WHERE hub = '${hubId}' AND person = 'ww-ada' AND item = 'ww-f2')`);
    const left = (await state('ww-cy')).asks; assert.equal(left.length, 4); assert.equal(left.some(one => one.title === 'Paper Lantern 2'), false);
    assert.equal((await line('ww-f2')).asked, undefined);
    const gone = sql(`SELECT together FROM together_plays WHERE hub = '${hubId}' AND person = 'ww-ada' AND item = 'ww-f2'`)[0].together;
    assert.equal((await as['ww-cy'].ask('POST', `/api/together/with/${gone}/yes`, {})).status, 410); assert.equal((await as['ww-far'].ask('POST', `/api/together/with/${gone}/yes`, {})).status, 404, 'never asked');
    // Days said as the site says them, in the hub's time zone: three days ago is its weekday.
    const zone = sql(`SELECT items FROM rows_cache WHERE hub = '${hubId}' AND person = '#hub' AND kind = 'zone'`)[0]?.items || 'UTC';
    from = pushed().length; assert.equal((await share(['ww-cy'], 'ww-old', time - 3 * 86400)).status, 200);
    assert.equal(said(from, 'ww-cy')[0].body, `Wynne says you watched Old Pier with them on ${new Date((time - 3 * 86400) * 1000).toLocaleDateString('en-US', {weekday: 'long', timeZone: zone})}.`);
    // A name someone in a shared circle goes by is refused (D-PE-17), hers or the one whoever runs the hub gives; anyone else may have it.
    const named = await as['ww-cy'].ask('PUT', '/api/people/ww-cy/alias', {name: 'bram'}); assert.equal(named.status, 409); assert.equal(named.body.message, 'Someone in Den is called Bram already. Pick another name, so the two can be told apart.');
    assert.equal((await as['ww-far'].ask('PUT', '/api/people/ww-far/alias', {name: 'Bram'})).status, 200); assert.equal((await as['ww-far'].ask('PUT', '/api/people/ww-far/alias', {name: ''})).status, 200);
    const g2 = (await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ww-g2');
    const renamed = await owner('PUT', '/api/people/ww-g2', {...g2, name: 'Wynne'}); assert.equal(renamed.status, 409); assert.match(renamed.body.message, /^Someone in Living room is called Wynne already\./);
    // Her switch (D-PE-16): Farah turns it on and Wynne can find her, with no circle shared; whoever had the old one on has the new one on.
    assert.equal((await as['ww-far'].ask('PUT', '/api/together/findable', {on: true})).status, 200); assert.deepEqual((await state('ww-ada')).people.find(one => one.id === 'ww-far'), {id: 'ww-far', name: 'Farah'});
    assert.match(readFileSync(new URL('../migrations/0120_hub_findable.sql', import.meta.url), 'utf8'), /^ALTER TABLE people ADD COLUMN findable INTEGER NOT NULL DEFAULT 0;\nUPDATE people SET findable = together_open;$/m);
  } finally {
    for (const id of Object.keys(phones)) await as[id].ask('DELETE', '/api/push');
    sql(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM together_plays WHERE hub = '${hubId}'; DELETE FROM sittings WHERE hub = '${hubId}' AND person LIKE 'ww-%'; DELETE FROM plays WHERE hub = '${hubId}' AND person LIKE 'ww-%';
      DELETE FROM circle_members WHERE hub = '${hubId}' AND circle LIKE 'ww-%'; DELETE FROM circles WHERE hub = '${hubId}' AND id LIKE 'ww-%'; DELETE FROM people WHERE hub = '${hubId}' AND id LIKE 'ww-%'; DELETE FROM groups WHERE hub = '${hubId}' AND id = 'ww-grp';
      DELETE FROM sessions WHERE id IN (${Object.values(as).map(one => `'${one.id}'`).join(', ')})`);
  }
});
test('Watched with, one entry (owner, 26 Dec: learned:D-WT-2, D-PE-17): a season ticked in one go, and ticks each within ten minutes of the last, are one ask, one notification and one answer, “Salt Flats, Seasons 1 and 2”, and a yes puts every episode of it in his history; an episode ticked later or one played through is its own; joining a circle, by invitation or put in it by whoever runs the hub, and a circle made with its people, is refused where a name is taken', async () => {
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, time = Math.floor(Date.now() / 1000), t = time - 4000, pushed = () => fake.pushed ?? [];
  // The cast, made up: Nell ticks a season of Salt Flats in an app; Rufus shares her circle, Loft; Neve goes by “nell” too, in no circle of hers.
  sql(`INSERT INTO groups (hub, id, name, data, created) VALUES ('${hubId}', 'ws-grp', 'Season', '{"settings":{}}', ${t});
    INSERT INTO people (hub, id, login, grp, name, data, joined, jf, invite, created) VALUES ('${hubId}', 'ws-ada', 'ws-ada', 'ws-grp', 'Nell', '{}', 1, 'jf-ws-ada', 'inv-ws-ada', ${t}), ('${hubId}', 'ws-ben', 'ws-ben', 'ws-grp', 'Rufus', '{}', 1, 'jf-ws-ben', 'inv-ws-ben', ${t + 1}), ('${hubId}', 'ws-dup', 'ws-dup', 'ws-grp', 'nell', '{}', 1, 'jf-ws-dup', 'inv-ws-dup', ${t + 2});
    INSERT INTO circles (hub, id, name, login, pass, owner, created) VALUES ('${hubId}', 'ws-den', 'Loft', 'ws-den', 'x', '#hub', ${t});
    INSERT INTO circle_members (hub, circle, person, joined, position) VALUES ('${hubId}', 'ws-den', 'ws-ada', ${t}, 0), ('${hubId}', 'ws-den', 'ws-ben', ${t}, 1)`);
  // Season 1 ticked whole (every episode at one time, as front.ts notes it), then Season 2's first ticked five minutes on: one run of
  // ticks. Its third episode played through (a play, its own entry), and its second ticked an hour on (its own).
  const episode = (item, season, number, at, parts = 'marked', position = 3000) => `INSERT INTO plays (hub, person, item, title, detail, position, duration, device, updated, art) VALUES ('${hubId}', 'ws-ada', '${item}', 'Salt Flats', 'Season ${season} · Episode ${number}', ${position}, 3000, 'Strand · iPhone', ${at}, '');
    INSERT INTO sittings (hub, person, item, started, device, position, updated, parts) VALUES ('${hubId}', 'ws-ada', '${item}', ${at}, 'Strand · iPhone', ${position}, ${at}, '${parts}');`;
  const run = ['ws-s1e1', 'ws-s1e2', 'ws-s1e3', 'ws-s1e4', 'ws-s2e1'];
  sql([...[1, 2, 3, 4].map(n => episode(`ws-s1e${n}`, 1, n, t)), episode('ws-s2e1', 2, 1, t + 300), episode('ws-s2e3', 2, 3, t + 1500, '0-2950', 2950), episode('ws-s2e2', 2, 2, t + 3600)].join('\n'));
  const nell = madeSignIn({hub: hubId, person: 'ws-ada'}), rufus = madeSignIn({hub: hubId, person: 'ws-ben'}), neve = madeSignIn({hub: hubId, person: 'ws-dup'}), phone = deviceFor('ws-ws-ben');
  const lines = async () => Object.fromEntries((await nell.ask('GET', '/api/activity')).body.sittings.filter(row => row.person === 'ws-ada' && row.item.startsWith('ws-')).map(row => [row.item, [row.asking, row.asked, row.with]]));
  const told = from => pushed().slice(from).filter(one => one.path.endsWith('/ws-ws-ben')).map(one => JSON.parse(opened(one.body, phone).text));
  const share = (item, started, people = ['ws-ben']) => nell.ask('POST', '/api/together/with', {item, started, people});
  const his = () => sql(`SELECT item FROM sittings WHERE hub = '${hubId}' AND person = 'ws-ben' AND undone = 0 ORDER BY item`).map(row => row.item);
  try {
    assert.equal((await rufus.ask('PUT', '/api/push', phone.json)).status, 200);
    // Each line says the entry it is in as its ask will.
    const SAID = 'Salt Flats, Seasons 1 and 2';
    assert.deepEqual(await lines(), {...Object.fromEntries(run.map(item => [item, [SAID, undefined, undefined]])), 'ws-s2e3': ['Salt Flats S2 E3', undefined, undefined], 'ws-s2e2': ['Salt Flats S2 E2', undefined, undefined]});
    // Asked from any one of it: one ask, one notification, the whole run.
    let from = pushed().length; assert.equal((await share('ws-s1e3', t)).status, 200);
    assert.deepEqual(told(from).map(one => [one.title, one.body.replace(/ (today|yesterday)\.$/, ' <day>.'), one.what]), [['Watched With Nell', `Nell says you watched ${SAID} with them <day>.`, SAID]]);
    const asks = (await rufus.ask('GET', '/api/state')).body.hub.together.asks; assert.deepEqual(asks.map(one => [one.from, one.title]), [['ws-ada', SAID]]);
    assert.equal(sql(`SELECT count(*) AS n FROM together_people WHERE hub = '${hubId}' AND person = 'ws-ben' AND joined = 0`)[0].n, 1, 'one ask, against the five that may wait');
    const asked = await lines(); for (const item of run) assert.deepEqual(asked[item], [SAID, ['ws-ben'], undefined], item);
    assert.deepEqual(asked['ws-s2e2'], ['Salt Flats S2 E2', undefined, undefined]); assert.deepEqual(asked['ws-s2e3'], ['Salt Flats S2 E3', undefined, undefined]);
    // The same pick from another line of it is the same ask: nothing sent again.
    from = pushed().length; assert.equal((await share('ws-s2e1', t + 300)).status, 200); assert.deepEqual(told(from), []);
    assert.deepEqual(his(), [], 'nothing for him until he says yes');
    // Yes, from his notification's button (by her name and its title): every episode of it is his, and nothing else.
    assert.equal((await rufus.ask('POST', '/api/together/with/ask/yes', {from: 'Nell', what: SAID, before: time + 60})).status, 200);
    for (let n = 0; n < 40 && his().length < run.length; n++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(his(), [...run].sort());
    const after = await lines(); for (const item of run) assert.deepEqual(after[item], [SAID, undefined, ['ws-ada', 'ws-ben']], item);
    // His Not me on one episode takes that one alone.
    assert.equal((await rufus.ask('POST', '/api/together/notme', {item: 'ws-s1e2', started: t})).status, 200); assert.deepEqual(his(), run.filter(item => item !== 'ws-s1e2').sort());
    // An episode ticked an hour on is an ask of its own, said as itself.
    from = pushed().length; assert.equal((await share('ws-s2e2', t + 3600)).status, 200); assert.deepEqual(told(from).map(one => one.what), ['Salt Flats S2 E2']);
    // Coming into a circle where someone goes by your name (D-PE-17): put there by whoever runs the hub, or by an invitation, or a
    // circle made with both: refused, with the same words.
    const added = await owner('POST', '/api/circles/ws-den/members', {person: 'ws-dup'}); assert.equal(added.status, 409); assert.equal(added.body.message, 'Someone in Loft is called Nell already. Pick another name, so the two can be told apart.');
    sql(`INSERT INTO circle_invites (id, hub, circle, person, by, created, expires) VALUES ('ws-inv', '${hubId}', 'ws-den', 'ws-dup', 'ws-ada', ${time}, ${time + 86400})`);
    const joined = await neve.ask('POST', '/api/circles/ws-den/join', {}); assert.equal(joined.status, 409); assert.equal(joined.body.message, 'Someone in Loft is called Nell already. Pick another name, so the two can be told apart.');
    assert.deepEqual(sql(`SELECT person FROM circle_members WHERE hub = '${hubId}' AND circle = 'ws-den' ORDER BY person`).map(row => row.person), ['ws-ada', 'ws-ben']);
    const made = await owner('POST', '/api/circles', {name: 'Attic', members: ['ws-ada', 'ws-dup']}); assert.equal(made.status, 409); assert.match(made.body.message, /^Someone in Attic is called (Nell|nell) already\./);
    // Renamed, she comes in.
    assert.equal((await neve.ask('PUT', '/api/people/ws-dup/alias', {name: 'Neve'})).status, 200); assert.equal((await neve.ask('POST', '/api/circles/ws-den/join', {})).status, 200);
  } finally {
    await rufus.ask('DELETE', '/api/push');
    sql(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM together_plays WHERE hub = '${hubId}'; DELETE FROM sittings WHERE hub = '${hubId}' AND person LIKE 'ws-%'; DELETE FROM plays WHERE hub = '${hubId}' AND person LIKE 'ws-%';
      DELETE FROM circle_invites WHERE hub = '${hubId}' AND circle LIKE 'ws-%'; DELETE FROM circle_members WHERE hub = '${hubId}' AND circle LIKE 'ws-%'; DELETE FROM circles WHERE hub = '${hubId}' AND name = 'Attic'; DELETE FROM circles WHERE hub = '${hubId}' AND id LIKE 'ws-%'; DELETE FROM people WHERE hub = '${hubId}' AND id LIKE 'ws-%'; DELETE FROM groups WHERE hub = '${hubId}' AND id = 'ws-grp';
      DELETE FROM sessions WHERE id IN ('${nell.id}', '${rufus.id}', '${neve.id}')`);
  }
});
test('the web app manifest: named after the hub of whoever is signed in here, else the site’s; it opens on its own, with the site’s icons', async () => {
  const ask = async headers => {const got = await fetch(`${BASE}/api/manifest`, {headers}); return {type: got.headers.get('content-type'), body: await got.json()};};
  const plain = await ask({}); assert.equal(plain.type, 'application/manifest+json');
  assert.deepEqual({...plain.body, icons: plain.body.icons.map(icon => icon.src)}, {id: '/', name: 'AIOHub', short_name: 'AIOHub', start_url: '/', scope: '/', display: 'standalone', background_color: '#0d0e12', theme_color: '#0d0e12', icons: ['/apple-touch-icon.png', '/favicon.svg']});
  const state = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...state, serverName: 'Our place'})).status, 200);
  try {
    const named = await owner('GET', '/api/manifest'); assert.equal(named.body.name, 'Our place'); assert.equal(named.body.short_name, 'Our place');
    assert.equal((await stranger('GET', '/api/manifest')).body.name, 'AIOHub', 'nobody signed in: the site’s own name');
  } finally {const again = (await owner('GET', '/api/state')).body.hub; await owner('PUT', '/api/hub', {...again, serverName: ''});}
});
test('a person served by their own AIOMetadata setup never sees its id, its address or its private routes', async () => {
  const cfg = [...fake.homes.entries()].find(([, made]) => made === playerOf('Benjamin'))[0], {jf} = sql("SELECT jf FROM people WHERE id = 'ben'")[0], before = fake.upSignIns;
  const at = `/h/${hub.code}`, app = token => ({authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="aiom-1"${token ? `, Token="${token}"` : ''}`});
  const pass = (await owner('GET', '/api/people/ben/signin')).body.password, {name} = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  const raw = async (path, token) => {const answer = await fetch(BASE + at + path, {headers: app(token), redirect: 'manual'}); return {status: answer.status, text: await answer.text(), location: answer.headers.get('location')};};
  const signed = await fetch(BASE + at + '/Users/AuthenticateByName', {method: 'POST', headers: {'content-type': 'application/json', ...app()}, body: JSON.stringify({Username: name, Pw: pass})});
  const text = await signed.text(), answer = signed.status === 200 ? JSON.parse(text) : {};
  assert.equal(signed.status, 200, text); assert.equal(answer.User.Id, jf); assert.equal(answer.ServerId, 'aiosserverid'); assert.equal(answer.User.ServerId, 'aiosserverid'); assert.equal(answer.User.Name, name);
  assert.ok(!text.includes(cfg) && !text.includes(cfg.replace(/-/g, '')) && !text.includes('aiom-token') && !text.includes('/jellyfin/'));
  const token = answer.AccessToken, info = await raw('/System/Info', token), item = await raw(`/Users/${jf}/Items/${AIOM_ITEM}`, token);
  assert.equal(JSON.parse(info.text).Id, 'aiosserverid'); assert.ok(!info.text.includes(cfg) && !info.text.includes('/jellyfin/') && !info.text.includes(`127.0.0.1:${STANDIN}`));
  const shown = JSON.parse(item.text); assert.equal(item.status, 200); assert.equal(shown.ServerId, 'aiosserverid'); assert.equal(shown.UserData.Key, jf); assert.equal(shown.Poster, `${BASE}${at}/Items/${AIOM_ITEM}/Images/Primary`);
  for (const path of ['/AIOStreams/Users', '/AIOStreams/Activity', '/AIOStreams/History/Export', '/AIOStreams/Token']) assert.equal((await raw(path, token)).status, 403, path);
  // Before anyone signs in the app asks the hub's AIOStreams server, which is whose id every server answer carries. It signed nobody in.
  assert.equal((await raw('/System/Info/Public')).text.includes('aiosserverid'), true); assert.equal(fake.upSignIns, before);
});
test('a device id two people sign in from (Nuvio sends one from every install): each sign-in is a line of its own, the earlier ones stay signed in with their names and each is removed alone; an app with an id of its own replaces its line (learned:D-PE-4)', async () => {
  const at = `/h/${hub.code}`, as = (app, name, id) => token => ({authorization: `MediaBrowser Client="${app}", Device="${name}", DeviceId="${id}"${token ? `, Token="${token}"` : ''}`});
  const nuvio = as('Nuvio', 'Web', 'one-for-all'), odin = as('Odin', 'Phone', 'odin-own');
  const benPass = (await owner('GET', '/api/people/ben/signin')).body.password, benName = (await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ben').name;
  const signIn = async (name, pw, auth) => {const got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: name, Pw: pw}, auth()); assert.equal(got.status, 200); return got.body.AccessToken;};
  const lines = id => sql(`SELECT ref, person, name FROM devices WHERE device = '${id}' ORDER BY person, ref`), refOf = token => sql(`SELECT ref FROM devices WHERE id = '${createHash('sha256').update(token).digest('hex')}'`)[0]?.ref;
  const shown = async () => (await guest('GET', '/api/state')).body.hub.people.find(one => one.id === 'ada').devices.filter(one => one.app === 'Nuvio').map(one => [one.id, one.name]).sort();
  const me = async (token, auth) => (await stranger('GET', `${at}/Users/Me`, undefined, auth(token))).status;
  try {
    // Ada's first Nuvio, the only one with that id: a line, which she renames.
    const living = await signIn('ada-l', player, nuvio), livingRef = refOf(living);
    assert.equal((await guest('PUT', `/api/people/ada/devices/${livingRef}`, {name: 'Living room'})).status, 200);
    // Ben signs in from a Nuvio of his own: the same id, so it is shared now.
    await signIn(benName, benPass, nuvio);
    // Her second Nuvio signs in: a line of its own, under the app's name. The first stays, with its token and the name she gave it.
    const bedroom = await signIn('ada-l', player, nuvio), bedroomRef = refOf(bedroom);
    assert.notEqual(bedroomRef, livingRef); assert.deepEqual(lines('one-for-all').map(one => one.person), ['ada', 'ada', 'ben']);
    assert.deepEqual(await shown(), [[livingRef, 'Living room'], [bedroomRef, 'Web']].sort());
    assert.equal(await me(living, nuvio), 200); assert.equal(await me(bedroom, nuvio), 200);
    // Each is renamed on its own, and the names stick.
    assert.equal((await guest('PUT', `/api/people/ada/devices/${bedroomRef}`, {name: 'Bedroom'})).status, 200);
    assert.deepEqual(await shown(), [[livingRef, 'Living room'], [bedroomRef, 'Bedroom']].sort());
    // Each is removed on its own: the other stays, and still plays.
    assert.equal((await guest('DELETE', `/api/people/ada/devices/${livingRef}`)).status, 200);
    assert.deepEqual(await shown(), [[bedroomRef, 'Bedroom']]); assert.equal(await me(bedroom, nuvio), 200);
    // Shared no more (Ben's line gone): her next sign-in with the id replaces her line with it, as any app's.
    sql("DELETE FROM devices WHERE person = 'ben' AND device = 'one-for-all'");
    const again = await signIn('ada-l', player, nuvio);
    assert.deepEqual(lines('one-for-all').map(one => [one.person, one.ref]), [['ada', refOf(again)]]);
    // An app with an id of its own (Odin) signing in again replaces its line, and its earlier token is signed out.
    const before = await signIn('ada-l', player, odin), was = refOf(before), after = await signIn('ada-l', player, odin);
    assert.deepEqual(lines('odin-own').map(one => one.ref), [refOf(after)]); assert.notEqual(refOf(after), was);
    assert.equal(await me(before, odin), 401); assert.equal(await me(after, odin), 200);
  } finally {sql("DELETE FROM devices WHERE device IN ('one-for-all', 'odin-own')");}
});
/* Opens a socket at the hub as an app does (`headers`: its own), and reads the first thing said on it: {status: 101, said} once it opens,
   else {status} as answered. */
const socketTo = (path, headers = {}) => new Promise((done, failed) => {
  const asked = http.request(BASE + path, {headers: {connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': randomBytes(16).toString('base64'), ...headers}});
  const timer = setTimeout(() => {asked.destroy(); failed(new Error(`no answer for ${path}`));}, 15_000);
  asked.on('upgrade', (answer, socket, head) => {
    let got = Buffer.from(head);
    const read = more => {got = Buffer.concat([got, more]); if (got.length < 2 || got.length < 2 + (got[1] & 0x7f)) return; clearTimeout(timer); socket.destroy(); done({status: answer.statusCode, said: JSON.parse(got.subarray(2, 2 + (got[1] & 0x7f)).toString())});};
    socket.on('data', read); socket.on('error', () => {}); read(Buffer.alloc(0));
  });
  asked.on('response', answer => {clearTimeout(timer); answer.resume(); done({status: answer.statusCode});});
  asked.on('error', error => {clearTimeout(timer); failed(error);}); asked.end();
});
test('a socket reaches the person’s own server signed in as them, by a header alone (Odin 1.2026.308) or in its address, and carries nothing else of the app’s; a sign-in the hub does not know is refused', async () => {
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'), pass = (await owner('GET', '/api/people/ben/signin')).body.password;
  const uuid = [...fake.homes.entries()].find(([, made]) => made === playerOf('Benjamin'))[0], at = `/h/${hub.code}`;
  const odin = token => ({'x-emby-authorization': `MediaBrowser Client="Odin", Device="Phone", DeviceId="odin-ws", Version="1.2026.308"${token ? `, Token="${token}"` : ''}`});
  const signed = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: ben.name, Pw: pass}, odin()); assert.equal(signed.status, 200);
  // (Its first request, which has the hub sign in at their server, by Authorization: the stand-in reads only that one outside a socket.)
  const token = signed.body.AccessToken; assert.equal((await stranger('GET', `${at}/System/Info`, undefined, {authorization: odin(token)['x-emby-authorization']})).status, 200);
  const signIns = fake.signIns, theirs = playerOf('Benjamin').token; fake.sockets = [];
  // By the header alone, as Odin 1.2026.308 signs its socket in; then by the address, as later Odin does. Either reaches their server
  // signed in with its own token, and opens: what it says comes through.
  const byHeader = await socketTo(`${at}/socket`, {...odin(token), cookie: 'kept=1', origin: 'https://app.example', 'accept-language': 'it'});
  assert.equal(byHeader.status, 101); assert.equal(byHeader.said.MessageType, 'ForceKeepAlive');
  const byAddress = await socketTo(`${at}/socket?api_key=${token}&deviceId=odin-ws`);
  assert.equal(byAddress.status, 101); assert.equal(byAddress.said.MessageType, 'ForceKeepAlive');
  assert.deepEqual(fake.sockets.map(socket => [socket.path, socket.by, socket.token === theirs]), [[`/jellyfin/${uuid}/socket`, 'header', true], [`/jellyfin/${uuid}/socket`, 'address', true]]);
  // The hub's own token never reaches their server, nor anything of the app's but its sign-in; and nobody was signed in anew there.
  assert.ok(!JSON.stringify(fake.sockets).includes(token));
  for (const name of ['cookie', 'origin', 'accept-language']) assert.equal(fake.sockets[0].headers[name], undefined, name);
  assert.equal(fake.signIns, signIns);
  // A sign-in the hub does not know: refused by the hub, in a header or in the address, and their server is not asked.
  assert.equal((await socketTo(`${at}/socket`, odin('not-a-hub-token'))).status, 401);
  assert.equal((await socketTo(`${at}/socket?api_key=not-a-hub-token`)).status, 401);
  assert.equal(fake.sockets.length, 2); assert.equal(fake.signIns, signIns);
});
test('requests are counted per day, hub and app, and per person, never what; the manager’s state has this hub’s counts alone and no busy day, however busy the site (learned:D-CO-1, 29 Dec)', async () => {
  // The test run counts every request, as one (worker/requests.ts); a real site counts one in twenty, as twenty.
  sql('DELETE FROM requests; DELETE FROM requests_people'); await vars({});
  const day = new Date().toISOString().slice(0, 10), daysAgo = n => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const counts = () => Object.fromEntries(sql(`SELECT hub, app, count FROM requests WHERE day = '${day}'`).map(row => [`${row.hub}/${row.app}`, row.count]));
  const at = `/h/${hub.code}`, odin = token => ({authorization: `MediaBrowser Client="Odin", Device="Phone", DeviceId="odin-1"${token ? `, Token="${token}"` : ''}`});
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  const ben = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben'), pass = (await owner('GET', '/api/people/ben/signin')).body.password;
  const signed = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: ben.name, Pw: pass}, odin()); assert.equal(signed.status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await stranger('GET', `${at}/System/Info`, undefined, odin(signed.body.AccessToken))).status, 200);
  await stranger('GET', '/api/open'); await stranger('GET', '/h/zzzzzz/System/Info/Public');
  await idle();
  // The site's own pages as 'site', the app by the signed-in device's own app (Odin), a sign-in not yet anyone's as 'other', and
  // what no hub was known for under no hub. Four columns and nothing else: no person, title, address or device.
  const got = counts(), {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0];
  assert.equal(got[`${id}/Odin`], 3); assert.equal(got[`${id}/other`], 1); assert.ok(got[`${id}/site`] >= 3, JSON.stringify(got));
  assert.ok(got['/site'] >= 1 && got['/other'] >= 1, JSON.stringify(got));
  // (And how much of the count came in each UTC hour, h0 to h23, for Today's pace: learned:D-CO-4. Counts, never what.)
  assert.deepEqual(Object.keys(sql('SELECT * FROM requests LIMIT 1')[0]).sort(), ['app', 'count', 'day', ...Array.from({length: 24}, (_, hour) => `h${hour}`), 'hub'].sort());
  // Each person's apps on a row of their own, for the daily limits: the day, the hub, the person and a count, with what the manager
  // added to their limit that day, nothing else. The sign-in itself is nobody's yet.
  assert.deepEqual(sql(`SELECT person, count FROM requests_people WHERE day = '${day}'`), [{person: 'ben', count: 3}]);
  assert.deepEqual(Object.keys(sql('SELECT * FROM requests_people LIMIT 1')[0]).sort(), ['count', 'day', 'extra', 'hub', 'person']);
  // A count deletes nothing: days older than a week go in the day's clear-out (worker/forget.ts, REQUESTS_KEEP; its own test).
  sql(`INSERT INTO requests (day, hub, app, count) VALUES ('${daysAgo(8)}', '${id}', 'Odin', 5), ('${daysAgo(7)}', '${id}', 'Odin', 5); INSERT INTO requests_people (day, hub, person, count) VALUES ('${daysAgo(8)}', '${id}', 'ben', 5), ('${daysAgo(7)}', '${id}', 'ben', 5)`);
  await owner('GET', '/api/state'); await idle();
  assert.deepEqual(sql(`SELECT day FROM requests WHERE day < '${day}' ORDER BY day`).map(row => row.day), [daysAgo(8), daysAgo(7)]);
  assert.deepEqual(sql(`SELECT day FROM requests_people WHERE day < '${day}' ORDER BY day`).map(row => row.day), [daysAgo(8), daysAgo(7)]);
  sql(`DELETE FROM requests WHERE day < '${day}'; DELETE FROM requests_people WHERE day < '${day}'`);
  // A count that cannot be written never fails or holds up the request it is for.
  sql('ALTER TABLE requests RENAME TO requests_away');
  try {assert.equal((await owner('GET', '/api/activity')).status, 200); assert.equal((await stranger('GET', `${at}/System/Info`, undefined, odin(signed.body.AccessToken))).status, 200); await idle();} finally {sql('ALTER TABLE requests_away RENAME TO requests');}
  // The busy day is gone (owner, 29 Dec: "the 100k is irrelevant"): however busy the site, unset, at 0 or at the Free plan's 100,000,
  // the manager's state has no `busy`; the hub's own budget says it instead (src/data.ts, hubNear). A person's never had it.
  for (const set of [{}, {DAILY_REQUESTS: '0'}, {DAILY_REQUESTS: '100000'}]) {
    await vars(set); sql(`UPDATE requests SET count = 90000 WHERE day = '${day}' AND hub = '${id}' AND app = 'Odin'`);
    const shown = (await owner('GET', '/api/state')).body.hub; assert.equal(shown.busy, undefined, JSON.stringify(set)); assert.equal(shown.allowance, set.DAILY_REQUESTS === '100000' ? 100000 : 0);
  }
  const theirs = await guest('GET', '/api/state'); assert.equal(theirs.status, 200); assert.equal(theirs.body.role, 'person'); assert.equal(theirs.body.hub.busy, undefined); assert.equal(theirs.body.hub.today, undefined);
  // Other hubs on the same copy are not this hub's: never in its Today, never named.
  sql(`INSERT INTO requests (day, hub, app, count) VALUES ('${day}', 'another-hub', 'Infuse', 12000), ('${day}', 'another-hub', 'Odin', 400)`);
  const mine = (await owner('GET', '/api/state')).body.hub; assert.ok(!JSON.stringify(mine).includes('another-hub') && !JSON.stringify(mine).includes('Infuse'));
  assert.equal(mine.today.apps.find(app => app.app === 'Odin').count, 90000, 'this hub’s Odin alone');
  // A daily limit on the hub is each person's own: the people past it are named on People (the next test). Here everyone's share is
  // all of a budget of 1,000 the hub set itself.
  await vars({}); sql('DELETE FROM requests');
  const everyone = async (dailyShare, budget) => {const h = (await owner('GET', '/api/state')).body.hub; assert.equal((await owner('PUT', '/api/hub', {...h, budget, defaults: {...h.defaults, dailyShare}, order: h.groups.map(group => group.id), v: h.v})).status, 200);};
  await everyone(100, 1000);
  sql(`DELETE FROM requests_people; INSERT INTO requests_people (day, hub, person, count) VALUES ('${day}', '${id}', 'ben', 900), ('${day}', '${id}', 'ada', 2000)`);
  const limited = (await owner('GET', '/api/state')).body.hub;
  assert.deepEqual(limited.people.filter(one => one.over).map(one => one.id), ['ada'], 'each against their own count');
  await everyone(0, 0);
  sql('DELETE FROM requests; DELETE FROM requests_people');
});
/* The hub near its daily budget (owner, 29 Dec: learned:D-CO-1): past 80% of the budget as the manager sees it, with what was added for
   today, and not at it; said with the count as Today says it (about, two figures) and how long until it starts again. */
test('the hub near its daily budget: from 80% of the budget with what was added today, not below it, not once at it; said as about, with when it resets; its switch is the budget’s', async () => {
  const {hubNear, hubNearSaid, HUB_NEAR, hubKindOf, HUB_KINDS} = await bundled("export {hubNear, hubNearSaid, HUB_NEAR, hubKindOf, HUB_KINDS} from './src/data';");
  assert.equal(HUB_NEAR, 0.8);
  // 40,000 a day: under 32,000 nothing, from it until 40,000, then the reached line's. With 4,000 added for today, 44,000 is the whole.
  assert.deepEqual([31_999, 32_000, 39_999, 40_000, 52_000].map(count => hubNear(count, 40_000)), [false, true, true, false, false]);
  assert.deepEqual([34_000, 35_200, 43_999, 44_000].map(count => hubNear(count, 44_000)), [false, true, true, false]);
  // No budget, nothing.
  assert.deepEqual([hubNear(0, 0), hubNear(500, 0)], [false, false]);
  assert.equal(hubNearSaid(32_417, 40_000, 'in about 6 hours'), 'The hub has used about 32,000 of today’s 40,000, with about 7,600 left. It resets in about 6 hours.');
  assert.equal(hubNearSaid(85, 100, 'in under an hour'), 'The hub has used about 85 of today’s 100, with about 15 left. It resets in under an hour.');
  // Its key, by the day, is the budget's kind; the switch's title says both.
  assert.equal(hubKindOf(true, 'near 2026-12-29'), 'budget'); assert.equal(HUB_KINDS.find(kind => kind.id === 'budget').title, 'The hub near or at its daily budget');
});
/* The notification address's line on the Notifications card (api.ts, failoverShown: `notify.result` and `at`) is how the latest line sent
   there went, whatever it was (a server switch, Needs a look, a test): written as it is sent (failover.ts, sentKept), by hub. Seen 29 Dec:
   "Refused (4xx)" from a test two weeks before, while every line since had gone through. */
test('the notification address’s status is how its latest send went, whatever line: a Needs a look line after a refused test says it went through; by hub; the rest kept there stays', async () => {
  const {env, run} = await memoryDb(), work = await bundled("export {send, sendAddress, keptOf} from './worker/failover'; export {putSecret} from './worker/util';");
  const was = globalThis.fetch, posted = []; let status = 400;
  globalThis.fetch = async (input, init = {}) => {const url = new URL(String(input)); if (url.hostname !== 'ntfy.sh') throw new Error(`asked ${url.hostname}`); posted.push(`${url.pathname} ${init.body}`); return new Response('', {status});};
  const kept = hub => work.keptOf(run("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = 'failover'", [hub]).results[0]?.items);
  const notes = hub => run('SELECT kind, key, delivered, failed FROM notes_sent WHERE hub = ? ORDER BY rowid', [hub]).results.map(one => ({...one}));
  try {
    for (const hub of ['h', 'g']) {run("INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, '{}', 1)", [hub, `c${hub}`, `o${hub}`]); await (await work.putSecret(env, hub, '#hub', 'key:notify', `https://ntfy.sh/aiohub-test-${hub}`)).run();}
    // A test the address refused: the card says so.
    assert.equal(await work.sendAddress(env, 'h', 'test', 'A test from your hub. Its notifications come here.'), '4xx'); assert.equal(kept('h').sent.result, '4xx');
    // A Needs a look line since, through: the card says that, with its time; kept as sent too, beside it.
    status = 200; const before = kept('h').sent.at;
    assert.equal(await work.send(env, 'h', 'needs', 'The hub has used about 32,000 of today’s 40,000. It resets in about 6 hours.', '#hub near 2026-12-29', 'budget'), 'ok');
    assert.equal(kept('h').sent.result, 'ok'); assert.ok(kept('h').sent.at >= before);
    assert.deepEqual(notes('h'), [{kind: 'test', key: '', delivered: 0, failed: 1}, {kind: 'needs', key: '#hub near 2026-12-29', delivered: 1, failed: 0}]);
    // Another hub's address is its own: nothing of it there until it sends, and then only its own.
    assert.equal(kept('g').sent, undefined);
    status = 503; assert.equal(await work.send(env, 'g', 'needs', 'No backup downloaded in 7 days.', '#hub backup', null), '5xx');
    assert.equal(kept('g').sent.result, '5xx'); assert.equal(kept('h').sent.result, 'ok');
    // What else the hub's row keeps (a move, for the Servers card) stays as it was.
    run(`UPDATE rows_cache SET items = json_set(items, '$.moved', json('{"at":1,"from":"a","to":"b","people":2}')) WHERE hub = 'h' AND kind = 'failover'`, []);
    status = 200; assert.equal(await work.send(env, 'h', 'acted', 'Home moved to b.', 'moved b'), 'ok');
    assert.deepEqual([kept('h').moved, kept('h').sent.result], [{at: 1, from: 'a', to: 'b', people: 2}, 'ok']);
    assert.deepEqual(posted.map(one => one.split(' ')[0]), ['/aiohub-test-h', '/aiohub-test-h', '/aiohub-test-g', '/aiohub-test-h']);
  } finally {globalThis.fetch = was;}
});
/* The AIOMetadata server picker's uptime (worker/uptime.ts), from a stand-in of the tracker's public file: the real one is never asked. */
/* The database's own day (worker/reads.ts): every statement's answer says how many rows it read, as the plan counts them, and the Worker
   adds them to the day's row for this copy (runs, `reads:<day>`). `first()` is counted as `all()` is. */
const readsLog = async () => (await fetch(`${BASE}/api/__test/reads`)).json();
test('every answer of the database is counted as the plan counts it: the day’s row grows by what the Worker’s statements read', async () => {
  const day = new Date().toISOString().slice(0, 10), row = () => sql(`SELECT count, since FROM runs WHERE job = 'reads:${day}'`)[0] ?? {count: 0, since: 0};
  await idle(); await readsLog(); const before = row().count;
  assert.equal((await owner('GET', '/api/state')).status, 200); await idle();
  const log = await readsLog(), read = log.reduce((sum, one) => sum + one.read, 0);
  assert.ok(log.length > 10 && read > 0, JSON.stringify(log.slice(0, 3)));
  assert.ok(log.some(one => /^SELECT \(SELECT at FROM runs WHERE job = 'cron'\)/.test(one.sql)), 'a batch’s statements are each in it');
  // Written to the day's row now and then (here when the test asks): what the page read is on it, with whatever was counted before.
  assert.equal((await fetch(`${BASE}/api/__test/reads`, {method: 'POST'})).status, 200);
  assert.ok(row().count - before >= read, JSON.stringify([row(), before, read]));
  // Pages read through first() (the sign-in, here) answer as before.
  assert.equal((await owner('GET', '/api/state')).body.role, 'owner');
});
/* Whether a fetch is interest (worker/rows.ts, interestRule) is read by the indexes of migration 0081: the sittings of that title alone,
   the same device's opens around it alone, the fetches since a time alone. A person with many sittings and fetches costs the
   Activity page and Needs a look a few dozen rows, not every row of theirs for each fetch (7 Dec 2026: the day's largest reads). What
   is interest is as before: a file read with its play heard is not; a whole read with no play is a download; a long read with no
   report a play the app did not report. And an app that never sent a report, with plays it did not report on three days of the week
   (Needs a look's "isn't sending your progress"), is asked when it last sent one by its own sittings (migration 0123): the hub's
   newest first read every sitting of the hub for it, twice a look (27 Dec 2026, a quarter of prod's reads: learned:L-CO-05). */
test('whether a fetch is interest is read by index: a few dozen rows for someone with hundreds of sittings and fetches, the same answers', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, now_ = Math.floor(Date.now() / 1000), guid = n => `${String(n).padStart(8, '0')}-aaaa-bbbb-cccc-ddddeeeeffff`, bare = n => guid(n).replace(/-/g, '');
  const sittings = Array.from({length: 300}, (_, n) => `('${hubId}', 'ada', '${guid(1000 + n % 40)}', ${now_ - 86400 * (n % 150) - 5000}, 'Test · Den', 1200, 0, 0, 0, ${now_ - 86400 * (n % 150) - 3000}, '0-1200')`);
  const fetches = Array.from({length: 120}, (_, n) => `('${hubId}', 'ada', '${bare(2000 + n)}', 'Test · Den', ${now_ - 86400 * (n % 170) - 9000}, ${now_ - 86400 * (n % 170) - 9000 + 30}, NULL, '', 0, 0, 2, 0)`);
  // Heard: a sitting of that title (as a sitting names it, dashed and in capitals) ten minutes after the file was read. A download: read
  // whole, nothing heard. Not reported: read 12 times over 20 minutes, nothing heard.
  const at = now_ - 3 * 86400, row = (n, title, reads, whole, span) => `('${hubId}', 'ada', '${bare(n)}', 'Test · Den', ${at - n}, ${at - n + span}, '${title}', 'Movie', 0, 0, ${reads}, ${whole})`;
  // The app that never sent a report: a play on each of three days of the week, each read 12 times over 20 minutes.
  const unsaid = [1, 2, 4].map(day => `('${hubId}', 'ada', '${bare(3000 + day)}', 'Test · Attic', ${now_ - day * 86400 - 5000}, ${now_ - day * 86400 - 3800}, 'Attic ${day}', 'Movie', 0, 0, 12, 0)`);
  sql(`INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts) VALUES ${sittings.join(', ')}, ('${hubId}', 'ada', '${guid(1).toUpperCase()}', ${at - 1 + 600}, 'Test · Den', 1200, 0, 0, 0, ${at + 1800}, '0-1200');
    INSERT INTO fetches (hub, person, item, device, at, last, title, detail, asked, opened, reads, whole) VALUES ${fetches.join(', ')}, ${row(1, 'Heard Here', 1, 1, 5)}, ${row(2, 'Taken Whole', 1, 1, 5)}, ${row(3, 'Played Unsaid', 12, 0, 1200)}, ${unsaid.join(', ')}`);
  try {
    await idle(); await readsLog();
    const seen = (await owner('GET', '/api/activity')).body, mine = list => (list ?? []).filter(one => one.person === 'ada' && ['Heard Here', 'Taken Whole', 'Played Unsaid'].includes(one.title)).map(one => one.title);
    assert.deepEqual([mine(seen.downloads), mine(seen.unreported)], [['Taken Whole'], ['Played Unsaid']]);
    const state = await owner('GET', '/api/state'); assert.equal(state.status, 200); await idle();
    assert.deepEqual(state.body.hub.people.find(one => one.id === 'ada').silent?.find(one => one.device === 'Test · Attic'), {device: 'Test · Attic', since: null});
    const log = await readsLog(), of = start => log.filter(one => one.sql.startsWith(start));
    const activity = of('SELECT f.person, f.item, f.at, f.last, f.reads'), silent = of('SELECT f.person, f.device, (SELECT max(+s.updated)');
    assert.ok(activity.length && silent.length, JSON.stringify(log.map(one => one.sql.slice(0, 60))));
    for (const one of [...activity, ...silent]) assert.ok(one.read < 80, `${one.read} rows: ${one.sql.slice(0, 120)}`);
  } finally {sql(`DELETE FROM sittings WHERE hub = '${hubId}' AND person = 'ada' AND lower(item) LIKE '%-aaaa-bbbb-cccc-ddddeeeeffff'; DELETE FROM fetches WHERE hub = '${hubId}' AND person = 'ada' AND item LIKE '%aaaabbbbccccddddeeeeffff'`);}
});
/* Who played anything, and who fetched a title's file, as the setups are sent (worker/native.ts, WHO_PLAYED): asked of each person with
   the people, by their own plays and their own named fetches (migration 0087), a row each at most. It read every play of the hub
   (SELECT DISTINCT person FROM plays), the background work's largest read at 100 people (learned:L-CO-03). Here 400 plays of one person,
   and 200 titles opened and never fetched (no title) by everyone. */
test('who played or fetched is read a row a person, not every play of the hub, as the setups are sent', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, people = sql(`SELECT id FROM people WHERE hub = '${hubId}'`).map(row => row.id);
  sql(`INSERT INTO plays (hub, person, item, title, updated) SELECT '${hubId}', 'ada', 'who-' || j.value, 'Who ' || j.value, 1700000000 + j.value FROM json_each('[${Array.from({length: 400}, (_, n) => n)}]') j;
    INSERT INTO fetches (hub, person, item, device, at, last, opened) SELECT '${hubId}', p.id, 'who' || j.value, 'Test · Den', 0, 1700000000, 1700000000 FROM people p, json_each('[${Array.from({length: 200}, (_, n) => n)}]') j WHERE p.hub = '${hubId}'`);
  try {
    await idle(); await readsLog();
    assert.equal((await owner('POST', '/api/sync', {})).body.state, 'ok'); await idle();
    const log = await readsLog(), asked = log.filter(one => one.sql.startsWith('SELECT id, grp, name, data, jf, left_at'));
    assert.ok(asked.length && asked.every(one => one.read <= 4 * people.length), JSON.stringify([people.length, asked]));
    // And nothing else of the sync reads the hub's plays or fetches whole.
    const whole = log.filter(one => /FROM (plays|fetches)\b/.test(one.sql) && one.read >= 200);
    assert.deepEqual(whole, []);
  } finally {sql(`DELETE FROM plays WHERE hub = '${hubId}' AND person = 'ada' AND item LIKE 'who-%'; DELETE FROM fetches WHERE hub = '${hubId}' AND item LIKE 'who%' AND title IS NULL`);}
});
/* When each person last played (GET /api/activity, `last`, for the People page, Hub's Health and Activity): asked of each person with the
   people, their newest play by their own plays (plays_person_recent), a row a person. It read every play of the hub (`max(updated) ...
   GROUP BY person`, learned:L-CO-03). Only the answer that carries it asks: not a person's or a group's Activity of the manager's, nor an
   earlier week. Here 400 plays of one person, the newest of them the newest of anyone's. */
test('when each person last played is read a row a person, not every play of the hub, and only for the answer that carries it', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, people = sql(`SELECT id FROM people WHERE hub = '${hubId}'`).map(row => row.id), ahead = Math.floor(Date.now() / 1000) + 86400;
  sql(`INSERT INTO plays (hub, person, item, title, updated) SELECT '${hubId}', 'ada', 'last-' || j.value, 'Last ' || j.value, ${ahead} + j.value FROM json_each('[${Array.from({length: 400}, (_, n) => n)}]') j`);
  try {
    const lasts = sql(`SELECT person, max(updated) AS at FROM plays WHERE hub = '${hubId}' AND person IN (SELECT id FROM people WHERE hub = '${hubId}') GROUP BY person`);
    await idle(); await readsLog();
    const {last} = (await owner('GET', '/api/activity')).body; await idle();
    assert.equal(last.ada, ahead + 399);
    // Everyone with a play has their newest (or a later play the app did not report); nobody without one has a line from the plays.
    for (const row of lasts) assert.ok(last[row.person] >= row.at, row.person);
    const asked = (await readsLog()).filter(one => one.sql.startsWith('SELECT p.id AS person, (SELECT updated FROM plays'));
    assert.ok(asked.length === 1 && asked[0].read <= 2 * people.length, JSON.stringify([people.length, asked]));
    // A person's Activity of the manager's, and an earlier week: no `last`, and not asked.
    for (const path of ['/api/activity?person=ada', `/api/activity?before=${ahead - 86400 - 3600}`]) {
      const body = (await owner('GET', path)).body; await idle();
      assert.equal(body.last, undefined, path);
      const log = await readsLog();
      assert.deepEqual(log.filter(one => one.sql.startsWith('SELECT p.id AS person, (SELECT updated FROM plays')), [], path);
      assert.deepEqual(log.filter(one => /FROM plays\b/.test(one.sql) && one.read >= 400), [], path);
    }
  } finally {sql(`DELETE FROM plays WHERE hub = '${hubId}' AND person = 'ada' AND item LIKE 'last-%'`);}
});
/* A kept page of someone's history has what each title is beside it (migration 0083, `ids`), made from the page as it is written, with the
   expression what they have seen was read by before (worker/seen.ts): the same text, so the same set; made again only when the page's
   titles change. */
test('a kept history page carries each title’s ids beside it, made as it is written and only when its titles change: the same text the page gives', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, P = "(SELECT json_group_array(json_array(json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.tmdb'), json_extract(value, '$.at'))) FROM json_each(CASE WHEN json_valid(items) THEN items ELSE '[]' END))";
  const page = n => JSON.stringify(Array.from({length: n}, (_, i) => ({id: `tt${1000 + i}`, type: i % 2 ? 'movie' : 'series', tmdb: i % 3 ? 500 + i : undefined, name: `T${i}`, at: 1_700_000_000 + i, poster: 'p'})));
  const both = () => sql(`SELECT kind, ids, ${P} AS made FROM rows_cache WHERE person = 'ben' AND kind IN ('history', 'history.2', 'mdb_history', 'watchlist') ORDER BY kind`);
  const put = (kind, items) => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ben', '${kind}', 1, '${items}') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
  try {
    put('history', page(5)); put('history.2', page(3)); put('mdb_history', 'not json'); put('watchlist', page(2));
    for (const row of both()) if (row.kind === 'watchlist') assert.equal(row.ids, null); else assert.equal(row.ids, row.made, row.kind);
    // Written again the same: left as it was. With other titles: made again.
    sql(`UPDATE rows_cache SET ids = 'kept' WHERE person = 'ben' AND kind = 'history'`); put('history', page(5)); assert.equal(both().find(row => row.kind === 'history').ids, 'kept');
    put('history', page(7)); const now = both().find(row => row.kind === 'history'); assert.equal(now.ids, now.made); assert.equal(JSON.parse(now.ids).length, 7);
  } finally {sql("DELETE FROM rows_cache WHERE person = 'ben' AND kind IN ('history', 'history.2', 'mdb_history', 'watchlist')");}
});
/* The hub's secrets read by kind (secrets_kind), never every secret of the hub for a few of them: Background work's lines on the manager's
   page, and the setups a server check opens. Here two hundred more secrets of the hub that none of them asks for. */
test('a few kinds of the hub’s secrets are read by kind, not by reading every secret of the hub', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id;
  sql(`INSERT INTO secrets (hub, owner, kind, value) SELECT '${hubId}', 'filler', 'filler.' || j.value, 'x' FROM json_each('[${Array.from({length: 200}, (_, n) => n)}]') j`);
  try {
    await idle(); await readsLog();
    assert.equal((await owner('GET', '/api/state')).status, 200); await idle();
    const status = (await readsLog()).filter(one => one.sql.startsWith("SELECT (SELECT at FROM runs WHERE job = 'cron')"));
    assert.ok(status.length === 1 && status[0].read < 200, JSON.stringify(status));
    const step = await fetch(`${BASE}/api/__test/step?name=failover`, {method: 'POST'}); assert.equal(step.status, 200); await idle();
    const vault = (await readsLog()).filter(one => one.sql.startsWith('SELECT owner, kind, value FROM secrets WHERE +hub'));
    assert.ok(vault.every(one => one.read < 60), JSON.stringify(vault));
  } finally {sql(`DELETE FROM secrets WHERE hub = '${hubId}' AND owner = 'filler'`);}
});
test('a server’s own name: the manager names any server on the lists (the one in use too), kept by host, shown over the tracker’s name and the address in everything that names it; cleared, the tracker’s name again, else the address; a hub kept before names reads as before', async () => {
  const host = new URL(UP).host, hubId = sql('SELECT id FROM hubs')[0].id, state = async () => (await owner('GET', '/api/state')).body.hub;
  const moved = at => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', '#hub', 'failover', ${at}, '${JSON.stringify({moved: {at, from: 'gone.example', to: host, people: 1}})}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`);
  const tracked = list => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', '#hub', 'uptime', ${Math.floor(Date.now() / 1000)}, '${JSON.stringify(list)}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`);
  try {
    // As a hub kept before names: none in its data, none sent, and the move under the list names each server by its host.
    sql(`UPDATE hubs SET data = json_remove(data, '$.hostNames') WHERE id = '${hubId}'`); moved(Math.floor(Date.now() / 1000) - 60);
    let hub_ = await state(); assert.equal('hostNames' in hub_, false); assert.deepEqual([hub_.failover.moved.from, hub_.failover.moved.to], ['gone.example', host]);
    // The tracker's names, when it lists them.
    tracked([{host: 'gone.example', name: 'Gone', d30: 99}, {host, name: 'Tracked', d30: 99.5}]);
    hub_ = await state(); assert.deepEqual([hub_.failover.moved.from, hub_.failover.moved.to], ['Gone', 'Tracked']);
    // Only the manager, only a server on the lists.
    assert.equal((await guest('PUT', '/api/host/name', {url: UP, name: 'Harbor'})).status, 403);
    let got = await owner('PUT', '/api/host/name', {url: 'https://elsewhere.example', name: 'Harbor'}); assert.equal(got.status, 400); assert.equal(got.body.message, 'That server isn’t on your lists.');
    assert.equal((await owner('PUT', '/api/host/name', {url: 'not an address', name: 'Harbor'})).status, 400);
    // Named: the one name, by host, tidied (spaces, nothing that could be markup, 40 characters at most), over the tracker's.
    got = await owner('PUT', '/api/host/name', {url: UP, name: '  Home   <box>\n '}); assert.equal(got.status, 200); assert.equal(got.body.name, 'Home box');
    hub_ = await state(); assert.deepEqual(hub_.hostNames, {[host]: 'Home box'}); assert.deepEqual([hub_.failover.moved.from, hub_.failover.moved.to], ['Gone', 'Home box']);
    assert.equal((await owner('PUT', '/api/host/name', {url: UP, name: 'x'.repeat(60)})).body.name, 'x'.repeat(40));
    assert.equal((await owner('PUT', '/api/host/name', {url: UP, name: 'Harbor'})).status, 200);
    // Never a member's to see.
    assert.equal('hostNames' in (await guest('GET', '/api/state')).body.hub, false);
    // A page save keeps it (the servers are never a page save's), and a name of a server on neither list goes when one is saved.
    hub_ = await state(); assert.equal((await owner('PUT', '/api/hub', {...hub_, hostNames: {}})).status, 200); assert.deepEqual((await state()).hostNames, {[host]: 'Harbor'});
    sql(`UPDATE hubs SET data = json_set(data, '$.hostNames."old.example"', 'Old') WHERE id = '${hubId}'`); assert.deepEqual((await state()).hostNames, {[host]: 'Harbor', 'old.example': 'Old'});
    assert.equal((await owner('PUT', '/api/host/name', {url: UP, name: 'Harbor'})).status, 200); assert.deepEqual((await state()).hostNames, {[host]: 'Harbor'});
    // Cleared: the tracker's name again; with the tracker silent, the address.
    got = await owner('PUT', '/api/host/name', {url: UP, name: ''}); assert.equal(got.status, 200); assert.equal(got.body.name, '');
    hub_ = await state(); assert.equal('hostNames' in hub_, false); assert.equal(hub_.failover.moved.to, 'Tracked');
    tracked([]); assert.equal((await state()).failover.moved.to, host);
  } finally {sql(`DELETE FROM rows_cache WHERE kind IN ('uptime', 'failover'); UPDATE hubs SET data = json_remove(data, '$.hostNames')`);}
});
/* The names everything that names a server goes by (worker/failover.ts, namer): the manager's, then the tracker's, then the host. */
test('a server is named as the manager named it, else as the tracker does, else by its host; a name of only spaces is none', {skip: !process.features.typescript}, async () => {
  const {namer} = await bundled("export {namer} from './worker/failover';");
  const items = JSON.stringify([{host: 'a.example', name: 'Lighthouse', d30: 99}, {host: 'b.example', name: 'Harbour', d30: 98}]);
  const name = namer(items, {'b.example': 'Harbor', 'c.example': 'Home box', 'a.example': '  '});
  assert.deepEqual(['https://a.example', 'https://b.example', 'https://c.example', 'https://d.example'].map(name), ['Lighthouse', 'Harbor', 'Home box', 'd.example']);
  assert.deepEqual(['https://a.example', 'https://d.example'].map(namer(items)), ['Lighthouse', 'd.example'], 'a hub with no names of its own');
});

test('the servers’ uptime: asked of the tracker only when the card or picker opens, with whether each AIOMetadata server has player apps on (once, with it), by a plain GET that says nothing of the hub, kept a day as host, name and 30-day figure for its AIOMetadata and AIOStreams groups alone, each by its exact host; the manager’s alone; nothing shown while it does not answer, asked again later; switched off, never asked', async () => {
  const service = (host, group, d30, hoster, scheme = 'https') => ({id: `x-${host}`, name: `${group} (${hoster})`, url: `${scheme}://${host}/configure/`, group, hoster, last: {state: 'UP'}, uptimeWindows: {h24: 100, d7: 100, d30}, days: [{date: '2026-12-01', uptime: d30}]});
  fake.uptime = {generatedAt: '2026-12-05T00:00:00Z', source: {name: 'IbbyLabs Uptime Tracker', url: 'https://elsewhere.example'}, services: [
    service('aiometadata.fortheweak.cloud', 'AIOMetadata', 98.93, 'Yeb'), service('AIOMetadata.ElfHosted.com', 'AIOMetadata', 100, 'ElfHosted'),
    // AIOStreams' group too, named as the tracker names it in brackets; another group, a plain http address, a figure that is none, and
    // the same host again: left out.
    {...service('aiostreams.fortheweak.cloud', 'AIOStreams', 99.5, 'Yeb'), name: 'AIOStreams (Yeb Nightly)'}, service('debrid.example', 'Debrid Services', 99, 'Deb'), service('plain.example', 'AIOMetadata', 99, 'Plain', 'http'), service('odd.example', 'AIOMetadata', 'x', 'Odd'), service('aiometadata.fortheweak.cloud', 'AIOMetadata', 10, 'Again'),
    // A host that only ends like a known one is its own server, never taken for it.
    service('aiometadata.fortheweak.cloud.elsewhere.example', 'AIOMetadata', 50.123, 'Else')]};
  sql("DELETE FROM rows_cache WHERE kind = 'uptime'"); fake.uptimeAsked = 0; fake.configAsked = [];
  // Each server's own AIOMetadata asked whether player apps are on there: one says Jellyfin is off, one on, one nothing.
  fake.serverConfigs = {'aiometadata.fortheweak.cloud': {addonVersion: '4.2.3', jellyfinEnabled: false}, 'aiometadata.elfhosted.com': {addonVersion: '4.2.3', jellyfinEnabled: true}};
  const shown = {servers: [{host: 'aiometadata.fortheweak.cloud', name: 'Yeb', d30: 98.93, players: false}, {host: 'aiometadata.elfhosted.com', name: 'ElfHosted', d30: 100}, {host: 'aiometadata.fortheweak.cloud.elsewhere.example', name: 'Else', d30: 50.12}], streams: [{host: 'aiostreams.fortheweak.cloud', name: 'Yeb Nightly', d30: 99.5}], from: {name: 'IbbyLabs Uptime Tracker', url: UP}};
  try {
    assert.equal(fake.uptimeAsked, 0, 'not asked before the picker opens');
    assert.deepEqual((await owner('GET', '/api/uptime')).body, shown); assert.equal(fake.uptimeAsked, 1);
    // Each listed server asked once, with the file, by a plain GET of its public settings.
    assert.deepEqual([...fake.configAsked].sort(), ['GET aiometadata.elfhosted.com /api/config', 'GET aiometadata.fortheweak.cloud /api/config', 'GET aiometadata.fortheweak.cloud.elsewhere.example /api/config']);
    // A plain GET of the file: no hub, code, cookie or sign-in sent.
    assert.deepEqual(fake.uptimeHeard, {method: 'GET', url: '/uptime', body: '', cookie: '', auth: ''});
    // Kept a day, by hub, as those figures alone: opened again, not asked.
    assert.deepEqual((await owner('GET', '/api/uptime')).body, shown); assert.equal(fake.uptimeAsked, 1); assert.equal(fake.configAsked.length, 3, 'the servers not asked again either');
    assert.deepEqual(sql("SELECT person, items FROM rows_cache WHERE kind = 'uptime'").map(row => [row.person, JSON.parse(row.items)]), [['#hub', [shown.servers[0], shown.servers[1], {...shown.streams[0], streams: true}, shown.servers[2]]]]);
    // The manager's alone.
    assert.equal((await guest('GET', '/api/uptime')).status, 403);
    // A day on, asked again. Not answering: nothing shown, and not asked again for a while; then it is.
    sql("UPDATE rows_cache SET at = at - 86400 WHERE kind = 'uptime'"); fake.uptime = 500;
    assert.deepEqual((await owner('GET', '/api/uptime')).body, {servers: []}); assert.equal(fake.uptimeAsked, 2);
    assert.deepEqual((await owner('GET', '/api/uptime')).body, {servers: []}); assert.equal(fake.uptimeAsked, 2);
    sql("UPDATE rows_cache SET at = at - 900 WHERE kind = 'uptime'"); fake.uptime = {services: []};
    assert.deepEqual((await owner('GET', '/api/uptime')).body, {servers: []}); assert.equal(fake.uptimeAsked, 3, 'asked again after a quarter of an hour');
    // Switched off by whoever runs the site: never asked, nothing shown.
    sql("DELETE FROM rows_cache WHERE kind = 'uptime'"); await vars({SERVER_UPTIME: 'off'});
    assert.deepEqual((await owner('GET', '/api/uptime')).body, {servers: []}); assert.equal(fake.uptimeAsked, 3);
  } finally {await vars({}); fake.uptime = undefined; fake.serverConfigs = undefined; sql("DELETE FROM rows_cache WHERE kind = 'uptime'");}
});
test('a daily limit: a share of the hub’s daily budget, set by the manager for a person, a group or the hub, the nearest one gives each person their own; past it browsing goes on and plays meet the gate in words of their own, counted exactly under a small limit; no budget, no limit', async () => {
  sql('DELETE FROM requests; DELETE FROM requests_people'); await vars({});
  const at = `/h/${hub.code}`, CLIP = `${BASE}/api/gate.mp4`, LIMIT = `${BASE}/api/limit.mp4`, GATE = '6a7e0000000000000000000000000000', day = new Date().toISOString().slice(0, 10);
  // Past the limit: that, and how long until the day starts again (src/data.ts, inAbout), worked out as the answer comes.
  const {inAbout, untilReset} = await bundled("export {inAbout, untilReset} from './src/data';");
  const back = () => ['Today’s limit is reached.', `Back ${inAbout(untilReset(Date.now() / 1000))}.`], PAUSED = ['Not playing right now.', 'Try again later.'];
  const benPass = (await owner('GET', '/api/people/ben/signin')).body.password, benName = (await owner('GET', '/api/state')).body.hub.people.find(one => one.id === 'ben').name;
  let devices = 0;
  const signIn = async (name, pw, client = 'Test') => {const device = `limit-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: name, Pw: pw}, {authorization: `MediaBrowser Client="${client}", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="${client}", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const ada = () => signIn('ada-l', player), ben = () => signIn(benName, benPass);
  const ask = async (app, method, path, body, headers = {}) => {const got = await fetch(`${BASE}${at}${path}`, {method, redirect: 'manual', headers: {'content-type': 'application/json', authorization: app.auth, ...headers}, body: body === undefined ? undefined : JSON.stringify(body)}); const text = await got.text(); let json = null; try {json = JSON.parse(text);} catch {/* not json */} return {status: got.status, body: json, location: got.headers.get('location')};};
  const browse = async (app, times, headers = () => ({})) => {for (let i = 0; i < times; i++) assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/film-9`, undefined, headers(i))).status, 200);};
  const versions = async (app, headers) => (await ask(app, 'POST', `/Items/film-gate/PlaybackInfo?UserId=${app.me}`, {DeviceProfile: {}}, headers)).body.MediaSources;
  const gate = (sources, lines) => {
    assert.equal(sources.length, 1); const [one] = sources;
    // (Past the limit, a clip of its own; paused, the neutral one.)
    assert.deepEqual([one.Id, one.Name, one.Path], [GATE, lines.join('\n'), lines === PAUSED ? CLIP : LIMIT]);
    assert.deepEqual(one.MediaStreams.map(stream => [stream.Title, stream.DisplayTitle]), lines.map(line => line.replace(/\.$/, '')).map(line => [line, line]));
  };
  const plays = async app => assert.deepEqual((await versions(app)).map(source => source.Name).sort(), ['1080p', '2160p']);
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const person = async (id, change, extra = {}) => {const p = (await state()).people.find(one => one.id === id); assert.equal((await owner('PUT', `/api/people/${id}`, {name: p.name, groupId: p.groupId, rows: p.rows, settings: change(p.settings), can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v, ...extra})).status, 200);};
  const group = async (id, change) => {const g = (await state()).groups.find(one => one.id === id); assert.equal((await owner('PUT', `/api/groups/${id}`, {name: g.name, rows: g.rows, settings: change(g.settings), paused: !!g.paused, v: g.v})).status, 200);};
  const everyone = async dailyShare => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, defaults: {...h.defaults, dailyShare}, order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  // The hub's own daily budget (Hub, General): what every share is of.
  const budget = async n => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, budget: n, order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const without = settings => {const rest = {...settings}; delete rest.dailyShare; return rest;};
  const mine = () => sql(`SELECT coalesce(sum(count), 0) AS n FROM requests_people WHERE day = '${day}' AND person = 'ada'`)[0].n;
  const noted = () => sql("SELECT (SELECT count(*) FROM plays WHERE item LIKE 'film%gate') + (SELECT count(*) FROM sittings WHERE item LIKE 'film%gate') + (SELECT count(*) FROM fetches WHERE item LIKE 'film%gate') AS n")[0].n;
  const served = since => fake.asked.slice(since).filter(call => call.includes(' /jellyfin/'));

  // No limit anywhere and no allowance set: nothing gated, nothing said.
  let app = await ada(); await browse(app, 6); await plays(app);
  // The hub asks AIOMetadata not to hide versions that carry RequiredHttpHeaders only for Odin, the one app that sends them; any
  // other app (Strand here, or the test app) is left without, so such a version stays hidden rather than listed and failing.
  assert.equal(fake.playbackBodies.at(-1)?.body, undefined, 'POST PlaybackInfo from another app has no EnableRequiredHttpHeaders');
  const odin = await signIn('ada-l', player, 'Odin'), strand = await signIn('ada-l', player, 'Strand');
  await versions(odin); assert.equal(fake.playbackBodies.at(-1)?.body, true, 'POST PlaybackInfo from Odin carries EnableRequiredHttpHeaders');
  assert.equal((await ask(odin, 'GET', '/Items/film-gate/PlaybackInfo?UserId=x')).status, 200);
  assert.equal(fake.playbackBodies.at(-1)?.query, 'true', 'GET PlaybackInfo from Odin carries EnableRequiredHttpHeaders');
  await versions(strand); assert.equal(fake.playbackBodies.at(-1)?.body, undefined, 'POST PlaybackInfo from Strand has no EnableRequiredHttpHeaders');
  assert.equal((await ask(strand, 'GET', '/Items/film-gate/PlaybackInfo?UserId=x')).status, 200);
  assert.equal(fake.playbackBodies.at(-1)?.query, null, 'GET PlaybackInfo from Strand has no EnableRequiredHttpHeaders');
  const before = await state(); assert.equal(before.busy, undefined); assert.ok(before.people.every(one => !one.over)); assert.deepEqual([before.budget, before.allowance, before.dailyBudget], [0, 0, 0]);
  // A share is a whole percent in steps of 5, up to 100; a budget a whole number of requests.
  for (const bad of [3, 105, -5, 12.5, '40']) assert.equal((await owner('PUT', '/api/hub', {...before, defaults: {...before.defaults, dailyShare: bad}, order: before.groups.map(one => one.id), v: before.v})).status, 400, String(bad));
  for (const bad of [-1, 2.5, 'lots']) assert.equal((await owner('PUT', '/api/hub', {...before, budget: bad, order: before.groups.map(one => one.id), v: before.v})).status, 400, String(bad));

  // A budget of 100 a day, and Ada's own share of 5%: 5 requests. Under 2,000, every request of hers is counted, as one, whatever
  // the one-in-twenty coin says.
  await budget(100); assert.deepEqual([(await state()).budget, (await state()).dailyBudget], [100, 100]);
  await person('ada', settings => ({...settings, dailyShare: 5})); sql('DELETE FROM requests; DELETE FROM requests_people');
  app = await ada(); await browse(app, 5, () => ({'x-test-every': '20', 'x-test-toss': '0.9'})); await idle();
  assert.equal(mine(), 5, 'counted exactly');
  // The sixth: her apps are offered the gate, saying so, and how long until it starts again, the same wherever the app is.
  const asked = fake.asked.length, was = noted();
  gate(await versions(app), back());
  gate((await ask(app, 'GET', '/Items/film-gate/PlaybackInfo?UserId=x')).body.MediaSources, back());
  gate((await ask(app, 'GET', '/Items/film-gate/MediaSources')).body.MediaSources, back());
  // Playing it: the clip. A download: refused, in the same words. Its reports: answered and dropped. Nothing asked of her server.
  const clip = await ask(app, 'GET', `/Videos/film-gate/stream?static=true&MediaSourceId=${GATE}`); assert.deepEqual([clip.status, clip.location], [302, LIMIT]);
  // The limit's clip is one of the site's files, handed out whole and in parts as the paused one is: "Today's limit is reached. Try again later."
  const file = readFileSync(new URL('../public/limit.mp4', import.meta.url)), whole = await fetch(LIMIT), part = await fetch(LIMIT, {headers: {range: 'bytes=0-99'}});
  assert.deepEqual([whole.status, whole.headers.get('content-type'), Buffer.compare(Buffer.from(await whole.arrayBuffer()), file)], [200, 'video/mp4', 0]);
  assert.deepEqual([part.status, part.headers.get('content-range'), (await part.arrayBuffer()).byteLength], [206, `bytes 0-99/${file.length}`, 100]);
  const refused = await ask(app, 'GET', '/Items/film-gate/Download'); assert.deepEqual([refused.status, refused.body.Message], [403, back().join(' ')]);
  for (const path of ['/Sessions/Playing', '/Sessions/Playing/Progress', '/Sessions/Playing/Stopped']) assert.equal((await ask(app, 'POST', path, {ItemId: 'film-gate', MediaSourceId: GATE, PositionTicks: 4e7})).status, 204, path);
  // An app paused partway into a play carries on past the limit (learned:L-PL-12): its read from the middle goes to the clip, which
  // answers at the place asked for, and it is asked no more.
  for (let n = 0; n < 3; n++) {
    const resumed = await ask(app, 'GET', '/Videos/film-gate/stream.mkv?static=true', undefined, {range: 'bytes=69000000-'}); assert.deepEqual([resumed.status, resumed.location], [302, LIMIT]);
    const read = await fetch(resumed.location, {headers: {range: 'bytes=69000000-'}}); assert.deepEqual([read.status, read.headers.get('content-range')], [206, `bytes 69000000-${69_000_000 + file.length - 1}/${69_000_000 + file.length}`]); await read.arrayBuffer();
  }
  await idle(); assert.deepEqual(served(asked), [], 'nothing asked of her server'); assert.equal(noted(), was, 'nothing noted');
  // Browsing answers as before; a title's own details come from her server with the gate as its only version.
  const browsing = await ask(app, 'GET', `/Users/${app.me}/Items/film-9`); assert.equal(browsing.status, 200); assert.equal(browsing.body.Name, 'Paper Kites');
  const details = await ask(app, 'GET', `/Users/${app.me}/Items/film-gate`); assert.equal(details.body.Name, 'Lantern Road'); gate(details.body.MediaSources, back());
  // Another person is unaffected. The manager sees who is past their limit; Ada's own page does not say it.
  await plays(await ben()); await idle();
  const now = await state(); assert.equal(now.people.find(one => one.id === 'ada').over, true); assert.equal(now.people.find(one => one.id === 'ben').over, undefined);
  assert.equal((await guest('GET', '/api/state')).body.hub.people[0].over, undefined);
  // Add 10% today, the manager's alone: a tenth of her limit more, for today only, as often as asked. Yesterday's added counts for nothing
  // today. With it she plays until that is used too, at once (the running copy that added it holds her to it).
  sql(`UPDATE requests_people SET count = 5 WHERE day = '${day}' AND person = 'ada'; INSERT INTO requests_people (day, hub, person, count, extra) SELECT '${new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)}', hub, 'ada', 0, 100 FROM requests_people WHERE day = '${day}' AND person = 'ada'`);
  gate(await versions(app), back()); await idle(); sql(`UPDATE requests_people SET count = 5 WHERE day = '${day}' AND person = 'ada'`);
  const denied = await guest('POST', '/api/people/ada/extra', {}); assert.equal(denied.status, 403); assert.match(denied.body.message, /the manager/);
  const none = await owner('POST', '/api/people/ben/extra', {}); assert.equal(none.status, 400); assert.match(none.body.message, /No daily limit applies/);
  assert.deepEqual((await owner('POST', '/api/people/ada/extra', {})).body, {added: 1, extra: 1, limit: 5, used: 5}, 'with what she used, to say it in place');
  assert.equal((await state()).people.find(one => one.id === 'ada').over, undefined, 'no longer past it, for the manager too');
  await plays(app); await idle(); gate(await versions(app), back()); await idle();
  assert.deepEqual((await owner('POST', '/api/people/ada/extra', {})).body.extra, 2);
  const added = (await state()).today.people.find(one => one.id === 'ada'); assert.equal(added.extra, 2);
  sql(`UPDATE requests_people SET count = 5, extra = 0 WHERE day = '${day}' AND person = 'ada'; DELETE FROM requests_people WHERE day != '${day}'`);
  // Her limit is the manager's alone: with playback hers to change, the rest changes, the daily limit does not.
  await person('ada', settings => settings, {can: {...now.people.find(one => one.id === 'ada').can, playback: true}});
  const own = async settings => {const p = (await guest('GET', '/api/state')).body.hub.people[0]; return guest('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, ...settings}, can: p.can, trakt: p.trakt, lists: p.lists, v: p.v});};
  const raised = await own({dailyShare: 50}); assert.equal(raised.status, 403); assert.equal(raised.body.message, 'Your daily limit is set for you');
  assert.equal((await own({dailyShare: 0})).status, 403);
  // Nor their name, whatever else they may change: it is their sign-in name too. Sent as it is, nothing is refused.
  {const p = (await guest('GET', '/api/state')).body.hub.people[0], renamed = await guest('PUT', '/api/people/ada', {name: `${p.name} Renamed`, groupId: p.groupId, rows: p.rows, settings: p.settings, can: p.can, trakt: p.trakt, lists: p.lists, v: p.v});
    assert.equal(renamed.status, 403); assert.equal(renamed.body.message, 'Your name is set by the manager'); assert.equal((await guest('GET', '/api/state')).body.hub.people[0].name, p.name);}
  // What she sees of it: her share and the budget it is of, never the manager's own numbers or anyone's counts.
  const hers = (await guest('GET', '/api/state')).body.hub; assert.deepEqual([hers.people[0].settings.dailyShare, hers.dailyBudget, hers.budget, hers.allowance, hers.today], [5, 100, undefined, undefined, undefined]); assert.equal((await own({quality: 'saver'})).status, 200);
  await person('ada', settings => ({...settings, quality: undefined}), {can: {...now.people.find(one => one.id === 'ada').can, playback: false}});
  // Paused as well: the pause says its own words.
  await person('ada', settings => settings, {paused: true}); gate(await versions(await ada()), PAUSED);
  await person('ada', settings => settings, {paused: false});
  // Over 2,000 (all of a budget of 5,000), her requests are estimated from one in twenty, as twenty, like everyone's.
  await budget(5000); await person('ada', settings => ({...settings, dailyShare: 100})); sql('DELETE FROM requests; DELETE FROM requests_people');
  app = await ada(); await browse(app, 10, n => ({'x-test-every': '20', 'x-test-toss': n % 2 ? '0.9' : '0'})); await idle();
  assert.equal(mine(), 100, 'five of ten picked, each as twenty'); await plays(app);

  // Inheritance, as for any setting: a group's share gives each person in it that much, each against their own count. With a budget
  // of 60, 5% is 3: Ada uses her 3; Ben, in the same group, still has all of his.
  await budget(60); await person('ada', without); await group('family', settings => ({...settings, dailyShare: 5})); sql('DELETE FROM requests; DELETE FROM requests_people');
  app = await ada(); await browse(app, 3); gate(await versions(app), back());
  const benny = await ben(); await plays(benny); await browse(benny, 2); gate(await versions(benny), back());
  // Another group's limit is not theirs.
  await group('family', without); await group('friends', settings => ({...settings, dailyShare: 5})); await plays(await ada());
  await group('friends', without); await group('family', settings => ({...settings, dailyShare: 5}));
  // A person's own wins over their group's: none (0), or more (35%: 21).
  await person('ada', settings => ({...settings, dailyShare: 0})); await plays(await ada()); gate(await versions(await ben()), back());
  await person('ada', settings => ({...settings, dailyShare: 35})); await plays(await ada());
  // The hub's applies to each person without one nearer, each against their own count: 5% of 40 is 2.
  await budget(40); await person('ada', without); await group('family', without); await everyone(5); sql('DELETE FROM requests; DELETE FROM requests_people');
  app = await ada(); await browse(app, 2); gate(await versions(app), back());
  const other = await ben(); await plays(other); await browse(other, 1); gate(await versions(other), back());
  await idle(); assert.deepEqual((await state()).people.filter(one => one.over).map(one => one.id).sort(), ['ada', 'ben']);
  // Shares may add up to more than 100%: everyone's 100% is each person's whole budget, against their own count, inside the hub's own
  // cap (the next test). (Each count started again above, the hub's with it, so only the shares are tried here.)
  await everyone(100); await plays(await ada()); await plays(await ben()); assert.ok((await state()).people.every(one => !one.over));
  await everyone(5);
  // No budget (none set here, no allowance for the site): shares stay as set, and limit nobody.
  await budget(0); await plays(await ada()); await plays(await ben());
  const unbudgeted = await state(); assert.deepEqual([unbudgeted.budget, unbudgeted.dailyBudget, unbudgeted.defaults.dailyShare], [0, 0, 5]); assert.ok(unbudgeted.people.every(one => !one.over));
  // The site's allowance (DAILY_REQUESTS) is the budget too, and a smaller one set here counts instead: 5% of 40, then of 20.
  await vars({DAILY_REQUESTS: '40'}); gate(await versions(await ada()), back()); assert.deepEqual([(await state()).allowance, (await state()).dailyBudget], [40, 40]);
  await budget(1000); gate(await versions(await ada()), back()); assert.equal((await state()).dailyBudget, 40);
  await budget(20); assert.equal((await state()).dailyBudget, 20); await vars({});
  await everyone(0); await budget(0); await plays(await ada());

  for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE device = 'limit-${n}'`);
  sql('DELETE FROM requests; DELETE FROM requests_people');
});
test('finish what’s playing (owner, 30 Dec; learned:D-CO-5): past the limit, a film already under way on that device reads, seeks and reports on to its end, each request counted; another title, another device, another version, a long pause carried on and the same film reopened hours later meet the gate', async () => {
  sql('DELETE FROM requests; DELETE FROM requests_people'); await vars({});
  const at = `/h/${hub.code}`, LIMIT = `${BASE}/api/limit.mp4`, GATE = '6a7e0000000000000000000000000000', day = new Date().toISOString().slice(0, 10);
  const ONE = `src0${'0'.repeat(28)}`, TWO = `src1${'0'.repeat(28)}`;
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const budget = async n => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, budget: n, order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const share = async dailyShare => {const p = (await state()).people.find(one => one.id === 'ada'), settings = {...p.settings, dailyShare}; if (dailyShare === undefined) delete settings.dailyShare; assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);};
  const signIn = async device => {const head = `MediaBrowser Client="Strand", Device="${device}", DeviceId="finish-${device}"`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: head}); assert.equal(got.status, 200); return {auth: `${head}, Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const ask = async (app, method, path, body, headers = {}) => {const got = await fetch(`${BASE}${at}${path}`, {method, redirect: 'manual', headers: {'content-type': 'application/json', authorization: app.auth, ...headers}, body: body === undefined ? undefined : JSON.stringify(body)}); const text = await got.text(); let json = null; try {json = JSON.parse(text);} catch {/* not json */} return {status: got.status, body: json, location: got.headers.get('location')};};
  const mine = () => sql(`SELECT coalesce(sum(count), 0) AS n FROM requests_people WHERE day = '${day}' AND person = 'ada'`)[0].n;
  const served = since => fake.asked.slice(since).filter(call => call.includes(' /jellyfin/'));
  const versions = async (app, item = 'film-gate') => (await ask(app, 'POST', `/Items/${item}/PlaybackInfo?UserId=${app.me}`, {DeviceProfile: {}})).body.MediaSources.map(source => source.Id);
  // A read mid-file, as Strand reconnects (learned:L-DL-04): her server's file, or the limit's clip.
  const read = async (app, version = ONE, item = 'film-gate') => {const got = await ask(app, 'GET', `/Videos/${item}/stream.mkv?static=true&MediaSourceId=${version}`, undefined, {range: 'bytes=400000000-'}); return got.status === 302 && got.location === LIMIT ? 'clip' : 'film';};
  const report = (app, path, ticks, extra = {}) => ask(app, 'POST', path, {ItemId: 'film-gate', MediaSourceId: ONE, PositionTicks: ticks * 1e7, PlayMethod: 'DirectPlay', ...extra});
  const film = device => sql(`SELECT started, position, playing, paused, updated, played FROM sittings WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · ${device}' ORDER BY started DESC LIMIT 1`)[0];
  try {
    // A limit of 5 (5% of 100), counted to the request. The Mac starts Lantern Road and plays 40 minutes in; its count passes 5.
    await budget(100); await share(5); sql('DELETE FROM requests; DELETE FROM requests_people; DELETE FROM sittings WHERE item = \'film-gate\'; DELETE FROM plays WHERE item = \'film-gate\'');
    const mac = await signIn('Mac'), phone = await signIn('Phone');
    assert.deepEqual((await versions(mac)).sort(), [ONE, TWO]);
    assert.equal(await read(mac), 'film');
    assert.equal((await report(mac, '/Sessions/Playing', 0)).status, 204); await idle();
    assert.equal((await report(mac, '/Sessions/Playing/Progress', 2400, {IsPaused: true})).status, 204);
    assert.equal((await report(mac, '/Sessions/Playing/Progress', 2400)).status, 204); await idle();
    assert.deepEqual([film('Mac').playing, film('Mac').position], [1, 2400]);
    for (let i = 0; i < 3; i++) await ask(mac, 'GET', `/Users/${mac.me}/Items/film-9`);
    await idle(); const crossed = mine(); assert.ok(crossed >= 5, `${crossed} counted`);
    // Past it: another title meets the gate at once, its versions and its file alike.
    assert.deepEqual(await versions(mac, 'film-9'), [GATE]); assert.equal(await read(mac, ONE, 'film-9'), 'clip');
    // The film under way reads on from her server, mid-file, and its reports reach it, with what it opens it with (a seek far in
    // Strand is a stop and a start again, its versions asked anew).
    let since = fake.asked.length;
    assert.equal(await read(mac), 'film');
    assert.equal((await report(mac, '/Sessions/Playing/Progress', 2460, {IsPaused: true})).status, 204);
    assert.equal((await report(mac, '/Sessions/Playing/Stopped', 2460)).status, 204);
    assert.deepEqual((await versions(mac)).sort(), [ONE, TWO]);
    assert.equal((await report(mac, '/Sessions/Playing', 4000)).status, 204);
    assert.equal(await read(mac), 'film');
    assert.deepEqual((await ask(mac, 'GET', '/MediaSegments/film-gate')).status, 200);
    await idle();
    const reached = served(since).map(call => call.replace(/\/jellyfin\/[^/]+/, ''));
    for (const path of ['GET /Videos/film-gate/stream.mkv', 'POST /Sessions/Playing/Progress', 'POST /Sessions/Playing/Stopped', 'POST /Items/film-gate/PlaybackInfo', 'POST /Sessions/Playing']) assert.ok(reached.includes(path), `${path} reached her server: ${reached}`);
    assert.deepEqual([film('Mac').playing, film('Mac').position], [1, 4000], 'noted as her play');
    // Every one of them counted.
    const after = mine(); assert.ok(after >= crossed + 8, `${crossed} then ${after}`);
    // Not under way: another version of it (a switch), the same film on her phone, and another title's reports (dropped).
    assert.equal(await read(mac, TWO), 'clip');
    assert.deepEqual(await versions(phone), [GATE]); assert.equal(await read(phone), 'clip');
    since = fake.asked.length;
    assert.equal((await ask(mac, 'POST', '/Sessions/Playing', {ItemId: 'film-9', PositionTicks: 0})).status, 204);
    await idle(); assert.deepEqual(served(since), [], 'another title’s report goes nowhere');
    // Still under way after a short pause (5 minutes, still reporting it is paused).
    const playedAt = Math.floor(Date.now() / 1000);
    sql(`UPDATE sittings SET paused = 1, played = ${playedAt - 300}, updated = ${playedAt} WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · Mac'`);
    assert.equal(await read(mac), 'film');
    // A pause of 40 minutes carried on: a new play. So is the film stopped a minute and a half ago, and opened again.
    sql(`UPDATE sittings SET paused = 1, played = ${playedAt - 2400}, updated = ${playedAt} WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · Mac'`);
    assert.equal(await read(mac), 'clip');
    sql(`UPDATE sittings SET playing = 0, paused = 0, played = ${playedAt - 90}, updated = ${playedAt - 90} WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · Mac'`);
    assert.equal(await read(mac), 'clip');
    // Stopped 30 seconds ago (a seek far): it carries on.
    sql(`UPDATE sittings SET played = ${playedAt - 30}, updated = ${playedAt - 30} WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · Mac'`);
    assert.equal(await read(mac), 'film');
    // Reopened three hours later: the gate.
    sql(`UPDATE sittings SET playing = 1, started = started - 10800, played = ${playedAt - 10800}, updated = ${playedAt - 10800} WHERE person = 'ada' AND item = 'film-gate' AND device = 'Strand · Mac'`);
    assert.deepEqual(await versions(mac), [GATE]); assert.equal(await read(mac), 'clip');
    assert.ok(mine() > after, 'the gate’s requests count too');
  } finally {
    await budget(0); await share(undefined);
    sql("DELETE FROM devices WHERE device LIKE 'finish-%'; DELETE FROM sittings WHERE item IN ('film-gate', 'film-9'); DELETE FROM plays WHERE item IN ('film-gate', 'film-9'); DELETE FROM fetches WHERE item IN ('filmgate', 'film9'); DELETE FROM clips WHERE person = 'ada'; DELETE FROM requests; DELETE FROM requests_people");
  }
});
test('subtitles, per person and inherited: the user every app reads (signing in, Users/Me, Users/{id}) says when subtitles come on and in which language, and each version starts with the subtitle that says; a change reaches the apps; As the file says leaves it to the file', async () => {
  const at = `/h/${hub.code}`;
  let devices = 0;
  const signIn = async () => {const device = `subs-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id, user: got.body.User};};
  const ask = async (app, path, method = 'GET', body) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: app.auth}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
  const said = user => [user.Configuration.SubtitleMode, user.Configuration.SubtitleLanguagePreference];
  const everywhere = async app => {const me = await ask(app, '/Users/Me'), byId = await ask(app, `/Users/${app.me}`); assert.equal(me.status, 200); assert.deepEqual(said(byId.body), said(me.body)); assert.equal(me.body.Configuration.PlayDefaultAudioTrack, false, 'the hub audio mode owns this too'); return said(me.body);};
  const starts = async (app, item = 'film-subs') => Object.fromEntries((await ask(app, `/Items/${item}/PlaybackInfo?UserId=${app.me}`, 'POST', {DeviceProfile: {}})).body.MediaSources.map(source => [source.Name, source.DefaultSubtitleStreamIndex]));
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const person = async change => {const p = (await state()).people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: change(p.settings), can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);};
  const group = async change => {const p = (await state()).people.find(one => one.id === 'ada'), g = (await state()).groups.find(one => one.id === p.groupId); assert.equal((await owner('PUT', `/api/groups/${g.id}`, {name: g.name, rows: g.rows, settings: change(g.settings), paused: !!g.paused, v: g.v})).status, 200);};
  const everyone = async change => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, defaults: change(h.defaults), order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const without = (...keys) => settings => {const rest = {...settings}; for (const key of keys) delete rest[key]; return rest;};
  // (As the tests before left them, put back at the end.)
  const had = await state(), hers = had.people.find(one => one.id === 'ada'), hersGroup = had.groups.find(one => one.id === hers.groupId);
  const back = {person: hers.settings, group: hersGroup.settings, hub: had.defaults};
  await person(without('subtitleMode', 'subtitles', 'languages')); await group(without('subtitleMode', 'subtitles', 'languages'));
  await everyone(defaults => ({...without('subtitleMode')(defaults), subtitles: ['English'], languages: ['English']}));

  // Nothing set anywhere: when the audio isn't in her language (Smart), in her first subtitle language. In the sign-in's user too.
  let app = await signIn(); assert.deepEqual(said(app.user), ['Smart', 'eng']); assert.deepEqual(await everywhere(app), ['Smart', 'eng']);
  // Each version starts with it: the Japanese one with full English subtitles, the English one with only its forced lines.
  assert.deepEqual(await starts(app), {JP: 2, EN: 1});
  // A track's name says what it holds before its flag does: in Japanese the full lines (named Full, flagged forced), dubbed the signs and
  // songs (named so, not flagged).
  assert.deepEqual(await starts(app, 'film-anime'), {JPN: 1, ENG: 2});
  // A title asked for by one of its versions' Ids, which their server does not know (8 Dec, Odin on Home refreshes): answered as the
  // title it belongs to, and said as a version's (front.ts, asTitle). An Id the hub has not offered stays not found, said as unknown.
  let byVersion; for (let i = 0; i < 30; i++) {byVersion = await fetch(`${BASE}${at}/Items/anime-eng?userId=${app.me}`, {headers: {authorization: app.auth}}); if (byVersion.status === 200) break; await new Promise(done => setTimeout(done, 100));}
  assert.deepEqual([byVersion.status, (await byVersion.json()).Name, byVersion.headers.get('x-hub-item')], [200, 'Blue Lantern', 'version']);
  const unknown = await fetch(`${BASE}${at}/Items/vq-1?userId=${app.me}`, {headers: {authorization: app.auth}}); await unknown.body?.cancel();
  assert.deepEqual([unknown.status, unknown.headers.get('x-hub-item')], [404, 'unknown']);
  // A setting the page can choose and nothing else.
  {const p = (await state()).people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, subtitleMode: 'sometimes'}, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 400);}
  // The hub's choice for everyone, then her group's, then her own: the nearest wins, as for any setting. Each reaches the app she is
  // already signed in on, with no new sign-in.
  await everyone(defaults => ({...defaults, subtitleMode: 'always'})); assert.deepEqual(await everywhere(app), ['Always', 'eng']); assert.deepEqual(await starts(app), {JP: 2, EN: 2});
  // Always is the full lines, never the signs and songs (8 Dec: picked for Always while the full lines were flagged forced).
  assert.deepEqual(await starts(app, 'film-anime'), {JPN: 1, ENG: 1});
  // The choice is kept on the sitting that plays it and shown in Activity's details: the track, and why.
  assert.equal((await ask(app, '/Sessions/Playing', 'POST', {ItemId: 'film-anime', MediaSourceId: 'anime-eng', PositionTicks: 0})).status, 204);
  const subsOf = async () => {for (let i = 0; i < 50 && !sql("SELECT count(*) AS n FROM sittings WHERE item = 'film-anime'")[0].n; i++) await new Promise(done => setTimeout(done, 100)); return sql("SELECT subtitles FROM sittings WHERE item = 'film-anime'").map(row => row.subtitles);};
  assert.deepEqual(await subsOf(), ['English · Full (Always)']);
  assert.equal((await owner('GET', '/api/activity')).body.sittings.find(row => row.item === 'film-anime')?.subtitles, 'English · Full (Always)');
  // A sitting begun before the choice was known takes it from its next report noted (a stop is, always).
  sql("UPDATE sittings SET subtitles = NULL WHERE item = 'film-anime'");
  assert.equal((await ask(app, '/Sessions/Playing/Stopped', 'POST', {ItemId: 'film-anime', MediaSourceId: 'anime-eng', PositionTicks: 600e7})).status, 204);
  for (let i = 0; i < 30 && !sql("SELECT subtitles FROM sittings WHERE item = 'film-anime'")[0]?.subtitles; i++) await new Promise(done => setTimeout(done, 100));
  assert.deepEqual(await subsOf(), ['English · Full (Always)'], 'from the next report');
  sql("DELETE FROM sittings WHERE item = 'film-anime'; DELETE FROM plays WHERE item = 'film-anime'");
  await group(settings => ({...settings, subtitleMode: 'forced', subtitles: ['French', 'English']})); assert.deepEqual(await everywhere(app), ['OnlyForced', 'fre']); assert.deepEqual(await starts(app), {JP: 1, EN: 1});
  assert.deepEqual(await starts(app, 'film-anime'), {JPN: 2, ENG: 2});
  await person(settings => ({...settings, subtitleMode: 'never'})); assert.deepEqual(await everywhere(app), ['None', 'fre']); assert.deepEqual(await starts(app), {JP: -1, EN: -1});
  await person(settings => ({...settings, subtitleMode: 'always'})); assert.deepEqual(await starts(app), {JP: 3, EN: 2}, 'French first, then English where there is no French');
  await person(settings => ({...settings, subtitleMode: 'file'})); assert.deepEqual(await everywhere(app), ['Default', 'fre']); assert.deepEqual(await starts(app), {JP: null, EN: null}, 'as the file and their server say');
  // No subtitle languages: her first audio one.
  await person(settings => ({...settings, subtitleMode: 'smart', subtitles: [], languages: ['Japanese', 'English']})); assert.deepEqual(await everywhere(app), ['Smart', 'jpn']);
  assert.deepEqual(said((await signIn()).user), ['Smart', 'jpn'], 'a new sign-in says the same');

  await person(() => back.person); await group(() => back.group); await everyone(() => back.hub);
  for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE device = 'subs-${n}'`);
});
test('audio, per person and inherited: each version starts on the title’s original language (the default), on theirs when the file has it, or on the file’s own; the subtitle follows the audio chosen; versions stay in their order', async () => {
  const at = `/h/${hub.code}`;
  let devices = 0;
  const signIn = async () => {const device = `audio-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const ask = async (app, path, method = 'GET', body) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: app.auth}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
  // Each version: [the audio it starts with, the subtitle it starts with], and the order they came in.
  const starts = async (app, item = 'film-audio') => {const got = await ask(app, `/Items/${item}/PlaybackInfo?UserId=${app.me}`, 'POST', {DeviceProfile: {}}); assert.equal(got.status, 200); assert.deepEqual(got.body.MediaSources.map(source => source.Name), ['DUAL', 'DUB', 'OTHER', 'JA'], 'never moved'); return Object.fromEntries(got.body.MediaSources.map(source => [source.Name, [source.DefaultAudioStreamIndex, source.DefaultSubtitleStreamIndex]]));};
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const person = async change => {const p = (await state()).people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: change(p.settings), can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);};
  const group = async change => {const p = (await state()).people.find(one => one.id === 'ada'), g = (await state()).groups.find(one => one.id === p.groupId); assert.equal((await owner('PUT', `/api/groups/${g.id}`, {name: g.name, rows: g.rows, settings: change(g.settings), paused: !!g.paused, v: g.v})).status, 200);};
  const everyone = async change => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, defaults: change(h.defaults), order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const without = (...keys) => settings => {const rest = {...settings}; for (const key of keys) delete rest[key]; return rest;};
  // (As the tests before left them, put back at the end.)
  const had = await state(), hers = had.people.find(one => one.id === 'ada'), hersGroup = had.groups.find(one => one.id === hers.groupId);
  const back = {person: hers.settings, group: hersGroup.settings, hub: had.defaults};
  await person(without('audioMode', 'subtitleMode', 'subtitles', 'languages')); await group(without('audioMode', 'subtitleMode', 'subtitles', 'languages'));
  await everyone(defaults => ({...without('audioMode', 'subtitleMode')(defaults), subtitles: ['English'], languages: ['English']}));
  const app = await signIn();

  // Nothing set anywhere: the original language, Japanese ("ja" said, "jpn" and "ja" on the tracks). Subtitles on When the audio isn't in
  // your language: Japanese audio gets the full English lines; the English dub, with no Japanese track, keeps its own and gets none (it has
  // no forced lines); Italian and French, with no Japanese, keep the file's French and get English lines.
  assert.deepEqual(await starts(app), {DUAL: [2, 4], DUB: [1, -1], OTHER: [2, 3], JA: [2, null]});
  // The file's own default mark moves with it, so an app that starts on the marked track (Odin, on No Preference) starts on the same
  // one: the chosen track alone is marked. A version with one track, or with none in the language, is left as it came.
  {const got = await ask(app, `/Items/film-audio/PlaybackInfo?UserId=${app.me}`, 'POST', {DeviceProfile: {}});
    assert.deepEqual(got.body.MediaSources.map(source => source.MediaStreams.filter(track => track.Type === 'Audio').map(track => [track.Index, track.IsDefault ?? null])),
      [[[1, false], [2, true]], [[1, null]], [[1, null], [2, null]], [[1, false], [2, true]]]);}
  // A title's details carry its versions too: the same choice there.
  const details = await ask(app, `/Users/${app.me}/Items/film-audio`); assert.equal(details.status, 200);
  assert.deepEqual(details.body.MediaSources.map(source => source.DefaultAudioStreamIndex), [2, 1, 2, 2]);
  // No original language said anywhere (their server, TMDB): every version as the file has it, and its subtitle by that audio.
  assert.deepEqual(await starts(app, 'film-audio-unsaid'), {DUAL: [1, 3], DUB: [1, -1], OTHER: [2, 3], JA: [1, null]});
  // A choice the page offers and nothing else.
  {const p = (await state()).people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: {...p.settings, audioMode: 'dubbed'}, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 400);}

  // The hub's choice, then her group's, then her own: the nearest wins, and reaches the app she is signed in on.
  // My language when there is one: English where the file has it, and the subtitles go by English audio (the signs and songs, else none);
  // where it has no English, the original's choice (no Japanese either: the file's French).
  await everyone(defaults => ({...defaults, audioMode: 'mine'})); assert.deepEqual(await starts(app), {DUAL: [1, 3], DUB: [1, -1], OTHER: [2, 3], JA: [1, null]});
  // Her languages in her order: Japanese first, then English.
  await person(settings => ({...settings, languages: ['Japanese', 'English']})); assert.deepEqual(await starts(app), {DUAL: [2, 4], DUB: [1, -1], OTHER: [2, 3], JA: [2, null]});
  // With no audio languages of hers or above, the original's choice.
  await person(settings => ({...settings, languages: []})); await everyone(defaults => ({...defaults, languages: []}));
  assert.deepEqual((await starts(app)).DUAL, [2, 4]);
  await person(settings => without('languages')(settings)); await everyone(defaults => ({...defaults, languages: ['English']}));
  // The file's default, set on her group: as their server gave it.
  await group(settings => ({...settings, audioMode: 'file'})); assert.deepEqual(await starts(app), {DUAL: [1, 3], DUB: [1, -1], OTHER: [2, 3], JA: [1, null]});
  // Her own: the original language again, over her group's.
  await person(settings => ({...settings, audioMode: 'original'})); assert.deepEqual(await starts(app), {DUAL: [2, 4], DUB: [1, -1], OTHER: [2, 3], JA: [2, null]});
  // And the subtitle mode still decides on its own: Always gives the full lines on English audio too.
  await person(settings => ({...settings, audioMode: 'mine', subtitleMode: 'always'})); assert.deepEqual(await starts(app), {DUAL: [1, 4], DUB: [1, 2], OTHER: [2, 3], JA: [1, null]});

  await person(() => back.person); await group(() => back.group); await everyone(() => back.hub);
  for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE device = 'audio-${n}'`);
});
test('forced lines only in your languages, and anime in its original language first: no other language’s forced lines on an English film; audio that names no language is the original’s when that isn’t yours; a version with a Japanese track first for an English speaker on Original language, never one to be fetched, no change on My language; each version’s audio languages kept', async () => {
  const at = `/h/${hub.code}`;
  let devices = 0;
  const signIn = async () => {const device = `orig-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const info = async (app, item) => {const got = await fetch(`${BASE}${at}/Items/${item}/PlaybackInfo?UserId=${app.me}`, {method: 'POST', headers: {'content-type': 'application/json', authorization: app.auth}, body: JSON.stringify({DeviceProfile: {}})}); assert.equal(got.status, 200); return (await got.json()).MediaSources;};
  const subs = async (app, item) => Object.fromEntries((await info(app, item)).map(source => [source.Name, source.DefaultSubtitleStreamIndex]));
  const order = async (app, item) => (await info(app, item)).map(source => source.Name.split(' ').pop());
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const person = async change => {const p = (await state()).people.find(one => one.id === 'ada'); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: change(p.settings), can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);};
  const group = async change => {const p = (await state()).people.find(one => one.id === 'ada'), g = (await state()).groups.find(one => one.id === p.groupId); assert.equal((await owner('PUT', `/api/groups/${g.id}`, {name: g.name, rows: g.rows, settings: change(g.settings), paused: !!g.paused, v: g.v})).status, 200);};
  const everyone = async change => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, defaults: change(h.defaults), order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const without = (...keys) => settings => {const rest = {...settings}; for (const key of keys) delete rest[key]; return rest;};
  const had = await state(), hers = had.people.find(one => one.id === 'ada'), hersGroup = had.groups.find(one => one.id === hers.groupId);
  const back = {person: hers.settings, group: hersGroup.settings, hub: had.defaults};
  try {
    await person(without('audioMode', 'subtitleMode', 'subtitles', 'languages')); await group(without('audioMode', 'subtitleMode', 'subtitles', 'languages'));
    await everyone(defaults => ({...without('audioMode', 'subtitleMode')(defaults), subtitles: ['English'], languages: ['English']}));
    const app = await signIn();

    // When the audio isn't in your language (the default), on an English film: never the French forced lines (FR: none, -1); English
    // forced lines over French ones (BOTH); forced lines that name no language over Italian ones (UND); audio that names no language is
    // English, as the film is: the signs and songs, not the full lines (BARE).
    assert.deepEqual(await subs(app, 'film-forced'), {FR: -1, BOTH: 2, UND: 2, BARE: 2});
    // The same film made in Japanese: audio that names no language is taken as Japanese, so the full English lines (BARE).
    assert.deepEqual(await subs(app, 'film-forced-ja'), {FR: -1, BOTH: 2, UND: 2, BARE: 1});
    // Said as such on the sitting that plays it, with why.
    assert.equal((await fetch(`${BASE}${at}/Sessions/Playing`, {method: 'POST', headers: {'content-type': 'application/json', authorization: app.auth}, body: JSON.stringify({ItemId: 'film-forced-ja', MediaSourceId: 'fj-bare', PositionTicks: 0})})).status, 204);
    let said; for (let i = 0; i < 50 && !(said = sql("SELECT subtitles FROM sittings WHERE item = 'film-forced-ja'")[0]?.subtitles); i++) await new Promise(done => setTimeout(done, 100));
    assert.equal(said, 'English · Full (the audio names no language, the title’s isn’t yours)');
    // Only forced lines: the same rule, theirs or ones that name no language, never another language's.
    await person(settings => ({...settings, subtitleMode: 'forced'})); assert.deepEqual(await subs(app, 'film-forced'), {FR: -1, BOTH: 2, UND: 2, BARE: 2});
    await person(without('subtitleMode'));

    // Anime, for an English speaker on Original language (the default): the Japanese release ready to play goes ahead of the one-track
    // dub in the library (both play at once), the rest in AIOStreams' order; it starts on Japanese with the full English lines.
    assert.deepEqual(await order(app, 'film-dub'), ['JP', 'DUB', 'DUB2', 'DUAL']);
    {const first = (await info(app, 'film-dub'))[0]; assert.deepEqual([first.DefaultAudioStreamIndex, first.DefaultSubtitleStreamIndex], [1, 2]);}
    // Never one still to be fetched ahead of one that plays now.
    assert.deepEqual(await order(app, 'film-dub-wait'), ['DUB', 'DUB2', 'DUAL']);
    // Each version's audio languages are kept in its record: the dub's one English track is there to be seen.
    let record; for (let i = 0; i < 50 && !(record = sql("SELECT items FROM versions WHERE item = 'filmdub'")[0]?.items); i++) await new Promise(done => setTimeout(done, 100));
    assert.deepEqual(Object.fromEntries(Object.entries(JSON.parse(record).v).map(([id, known]) => [id, known.l])), {dudub: ['eng'], dudub2: ['eng'], dujp: ['jpn'], dudual: ['eng', 'jpn']});
    // My language: no change, the dub stays first. Nor for someone who speaks the original (Japanese among their languages).
    await person(settings => ({...settings, audioMode: 'mine'})); assert.deepEqual(await order(app, 'film-dub'), ['DUB', 'DUB2', 'JP', 'DUAL']);
    await person(settings => ({...settings, audioMode: 'original', languages: ['English', 'Japanese']})); assert.deepEqual(await order(app, 'film-dub'), ['DUB', 'DUB2', 'JP', 'DUAL']);
  } finally {
    await person(() => back.person); await group(() => back.group); await everyone(() => back.hub);
    sql("DELETE FROM sittings WHERE item LIKE 'film-forced%'; DELETE FROM plays WHERE item LIKE 'film-forced%'");
    for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE device = 'orig-${n}'`);
  }
});
test('profile circles: a gate credential lists only its people, a person PIN is asked when picking or switching, tokens move the same device line, and members, invites, rotation and cleanup are user-owned', async () => {
  const at = `/h/${hub.code}`, restoreAttempts = givenBack(), kids = sql(`SELECT grp FROM people WHERE hub = (SELECT id FROM hubs) AND id = 'ada'`)[0].grp;
  const adav = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), benn = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben');
  const hubId = sql('SELECT id FROM hubs')[0].id, benJf = sql(`SELECT jf FROM people WHERE hub = '${hubId}' AND id = 'ben'`)[0].jf, adaJf = sql(`SELECT jf FROM people WHERE hub = '${hubId}' AND id = 'ada'`)[0].jf;
  // A real site session for Ben (he was reset by an earlier test, so join him through his link).
  let benLink = (await owner('GET', '/api/people/ben/signin')).body.link.split('/join/')[1], benSite = client();
  if (benn.joined) {assert.equal((await owner('POST', '/api/people/ben/reset', {})).status, 200); benLink = (await owner('GET', '/api/people/ben/signin')).body.link.split('/join/')[1];}
  assert.equal((await benSite('POST', '/api/join', {token: benLink, password: 'ben circle pass'})).status, 200);
  if (!(await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ben').ready) for (let n = 0; n < 5; n++) if ((await owner('POST', '/api/sync', {})).body.state !== 'partial') break;
  const auth = (token, device = 'circle-tv') => ({authorization: `MediaBrowser Client="AIOStreams", Device="TV", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`});
  const call = async (method, path, body, token, device) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', ...auth(token, device)}, body: body === undefined ? undefined : JSON.stringify(body)}); const text = await got.text(); let json = null; try {json = JSON.parse(text);} catch {/* none */} return {status: got.status, body: json, text};};
  const circles = []; let c1, c1Pass, c1User, c2;
  try {
    // PINs are optional, set and removed by that person or the manager, never shown in plain text; the manager sees only whether one is set.
    assert.equal((await guest('PUT', '/api/people/ada/pin', {pin: '123'})).status, 400);
    assert.equal((await guest('PUT', '/api/people/ada/pin', {pin: '1234'})).status, 200);
    assert.equal((await guest('PUT', '/api/people/ben/pin', {pin: '123456'})).status, 403);
    const managerSaw = (await owner('GET', '/api/state')).body.hub.people;
    assert.equal(managerSaw.find(person => person.id === 'ada').pin, true);
    assert.equal('pin' in managerSaw.find(person => person.id === 'ben'), false);
    const hashBefore = sql(`SELECT pin FROM person_pins WHERE person = 'ada'`)[0].pin;
    assert.equal((await owner('PUT', '/api/people/ada/pin', {pin: '123456'})).status, 200);
    assert.notEqual(sql(`SELECT pin FROM person_pins WHERE person = 'ada'`)[0].pin, hashBefore);
    assert.equal((await owner('DELETE', '/api/people/ada/pin')).status, 200);
    assert.equal('pin' in (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada'), false);
    assert.equal((await owner('PUT', '/api/people/ada/pin', {pin: '123456'})).status, 200);
    assert.deepEqual((await guest('PUT', '/api/people/ada/pin', {pin: '123456'})).body, {pin: true});
    const ownAda = (await guest('GET', '/api/state')).body.hub.people[0], allAda = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
    assert.equal(ownAda.pin, true); assert.equal(allAda.pin, true); assert.match(sql(`SELECT pin FROM person_pins WHERE person = 'ada'`)[0].pin, /^pbkdf2\./); assert.ok(!JSON.stringify(ownAda).includes('123456') && !JSON.stringify(allAda).includes('123456'));
    assert.equal((await guest('GET', '/api/state')).body.hub.circles, undefined);
    // A hub person creates a circle they own; the manager creates circles they run (owner '#hub'), adding people directly. The
    // manager still never sees a person-owned circle's credentials. A manager-created circle's credentials are theirs to manage.
    assert.equal((await owner('POST', '/api/circles', {})).status, 400);
    assert.equal((await owner('POST', '/api/circles', {name: 'Managed circle', members: ['no-such-person']})).status, 404);
    const managedMade = await owner('POST', '/api/circles', {name: 'Managed circle'}); assert.equal(managedMade.status, 200, JSON.stringify(managedMade.body));
    const cm = managedMade.body.circle; circles.push(cm.id); assert.equal(cm.canManage, true); assert.equal(cm.owner, '#hub'); assert.equal(cm.mine, true); assert.match(cm.username, /^circle-/); assert.match(managedMade.body.password, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/);
    assert.deepEqual(cm.members, []);
    const managedView = (await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === cm.id); assert.equal(managedView.username, cm.username); assert.equal(managedView.canManage, true); assert.equal(managedView.mine, true);
    assert.deepEqual((await owner('GET', `/api/circles/${cm.id}/credentials`)).body, {username: cm.username, password: managedMade.body.password});
    assert.equal((await owner('POST', `/api/circles/${cm.id}/members`, {person: benn.id})).status, 200);
    assert.equal((await owner('POST', `/api/circles/${cm.id}/members`, {person: benn.id})).status, 409);
    assert.deepEqual((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === cm.id).members.map(member => member.id), [benn.id]);
    assert.deepEqual((await benSite('GET', '/api/state')).body.hub.circles.map(circle => circle.id), [cm.id]);
    assert.equal((await guest('POST', `/api/circles/${cm.id}/rotate`, {})).status, 403);
    assert.equal((await guest('POST', `/api/circles/${cm.id}/members`, {person: adav.id})).status, 403);
    assert.equal((await guest('DELETE', `/api/circles/${cm.id}`)).status, 403);
    const made = await guest('POST', '/api/circles', {name: 'Test Circle'}); assert.equal(made.status, 200, JSON.stringify(made.body));
    c1 = made.body.circle; c1Pass = made.body.password; c1User = made.body.username; circles.push(c1.id);
    assert.match(c1User, /^circle-[a-z0-9-]+$/); assert.match(c1Pass, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/); assert.equal(c1.name, 'Test Circle');
    const stored = sql(`SELECT login, pass, shown FROM circles WHERE id = '${c1.id}'`)[0]; assert.equal(stored.login, c1User); assert.match(stored.pass, /^pbkdf2\./); assert.match(stored.shown, /^v1\./); assert.ok(!stored.pass.includes(c1Pass) && !stored.shown.includes(c1Pass));
    assert.ok(!JSON.stringify((await owner('GET', '/api/state')).body).includes(c1Pass));
    const adminView = (await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id); assert.equal(adminView.username, c1User); assert.equal(adminView.canManage, true); assert.equal(adminView.mine, false);
    const ownView = (await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id); assert.equal(ownView.username, c1User); assert.equal(ownView.canManage, true); assert.equal(ownView.mine, true); assert.deepEqual(ownView.members.map(member => [member.id, member.manager]), [['ada', true]]);
    assert.equal((await benSite('GET', `/api/circles/${c1.id}/credentials`)).status, 403);
    // The manager administers every circle: it sees and rotates a person's circle, and can share, invite and add people directly.
    assert.deepEqual((await owner('GET', `/api/circles/${c1.id}/credentials`)).body, {username: c1User, password: c1Pass});
    assert.equal((await owner('GET', `/api/circles/${c1.id}/link`)).status, 200);
    // Circle list order is the manager's, drag-reordered; a person cannot reorder the hub's circles.
    assert.equal((await guest('PUT', '/api/circle-order', {order: [c1.id, cm.id]})).status, 403);
    assert.equal((await owner('PUT', '/api/circle-order', {order: [c1.id, cm.id]})).status, 200);
    assert.deepEqual((await owner('GET', '/api/state')).body.hub.circles.map(circle => circle.id), [c1.id, cm.id]);
    assert.equal((await owner('PUT', '/api/circle-order', {order: [cm.id, c1.id]})).status, 200);
    // Members can reveal the app credentials again later; the clear password is never in page state, only the sealed row in the vault.
    assert.deepEqual((await guest('GET', `/api/circles/${c1.id}/credentials`)).body, {username: c1User, password: c1Pass});
    // Invite an existing hub person; they decline, are invited again, and accept. The manager can invite too, but cannot join.
    assert.equal((await owner('POST', `/api/circles/${c1.id}/invites`, {name: 'Nobody Here'})).status, 404);
    assert.equal((await guest('POST', `/api/circles/${c1.id}/invites`, {name: 'Nobody Here'})).status, 404);
    const benPhone = deviceFor('ben-circle'); assert.equal((await benSite('PUT', '/api/push', benPhone.json)).status, 200);
    const ownerInvite = await owner('POST', `/api/circles/${c1.id}/invites`, {name: benn.name}); assert.equal(ownerInvite.status, 200); assert.ok(ownerInvite.body.id);
    const invitePushed = () => (fake.pushed ?? []).filter(one => one.path.endsWith('/ben-circle'));
    assert.equal(invitePushed().length, 1); assert.match(JSON.parse(opened(invitePushed()[0].body, benPhone).text).body, / invited you to join the circle Test Circle\. Open your page to join or decline\.$/);
    assert.ok((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).invites.some(invite => invite.name === benn.name));
    const invite1 = await guest('POST', `/api/circles/${c1.id}/invites`, {name: benn.name}); assert.equal(invite1.status, 200); assert.ok(invite1.body.id); assert.equal(invitePushed().length, 1, 'waiting already: not sent again');
    assert.equal((await benSite('GET', '/api/state')).body.hub.circleInvites[0].circle.name, 'Test Circle');
    assert.equal((await benSite('GET', '/api/state')).body.hub.circleInvites[0].by, adav.name);
    assert.deepEqual((await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).invites.map(invite => [invite.name, invite.by]), [[benn.name, adav.name]]);
    assert.equal((await benSite('POST', `/api/circles/${c1.id}/decline`, {})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circleInvites, undefined);
    const invite2 = await guest('POST', `/api/circles/${c1.id}/invites`, {name: benn.name}); assert.equal(invite2.status, 200);
    assert.equal(invitePushed().length, 2); assert.match(JSON.parse(opened(invitePushed()[1].body, benPhone).text).body, / invited you to join the circle Test Circle\. Open your page to join or decline\.$/);
    assert.equal((await owner('POST', `/api/circles/${c1.id}/join`, {})).status, 403);
    assert.equal((await benSite('POST', `/api/circles/${c1.id}/join`, {})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circleInvites, undefined);
    assert.deepEqual((await benSite('GET', '/api/state')).body.hub.circles.map(circle => circle.id).filter(id => id !== cm.id), [c1.id]);
    assert.deepEqual((await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.map(member => member.id).sort(), ['ada', 'ben']);
    assert.deepEqual((await benSite('GET', `/api/circles/${c1.id}/credentials`)).body, {username: c1User, password: c1Pass});
    // A person's chosen display name shows to everyone; only the manager sees the given name beside it.
    assert.equal((await benSite('PUT', '/api/people/ben/alias', {name: 'Benny'})).status, 200);
    assert.equal((await guest('PUT', '/api/people/ben/alias', {name: 'Nope'})).status, 403);
    assert.equal((await owner('PUT', '/api/people/ben/alias', {name: 'Bennie'})).status, 200);
    assert.equal((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.find(member => member.id === 'ben').name, `${benn.name} (Bennie)`);
    assert.equal((await benSite('PUT', '/api/people/ben/alias', {name: 'Benny'})).status, 200);
    // A chosen picture is theirs or the manager's to set and clear; it comes back as the app's Primary image.
    assert.equal((await benSite('PUT', '/api/people/ben/avatar', {avatar: 'https://images.example/ben.png'})).status, 200);
    assert.equal((await benSite('PUT', '/api/people/ben/avatar', {avatar: 'not-a-picture'})).status, 400);
    assert.equal((await benSite('PUT', '/api/people/ben/avatar', {avatar: 'open-peeps-ada'})).status, 400);
    assert.equal((await guest('PUT', '/api/people/ben/avatar', {avatar: 'https://images.example/guest.png'})).status, 403);
    const externalAvatar = await fetch(`${BASE}${at}/Users/${benJf}/Images/Primary`, {redirect: 'manual'});
    assert.equal(externalAvatar.status, 302); assert.equal(externalAvatar.headers.get('location'), 'https://images.example/ben.png');
    assert.equal((await owner('PUT', '/api/people/ben/avatar', {avatar: 'https://images.example/manager.png'})).status, 200);
    const managerAvatar = await fetch(`${BASE}${at}/Users/${benJf}/Images/Primary`, {redirect: 'manual'});
    assert.equal(managerAvatar.status, 302); assert.equal(managerAvatar.headers.get('location'), 'https://images.example/manager.png');
    assert.equal((await benSite('PUT', '/api/people/ben/avatar', {avatar: ''})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.people.find(one => one.id === 'ben').avatar, undefined);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.find(member => member.id === 'ben').name, 'Benny');
    assert.equal((await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.find(member => member.id === 'ben').name, 'Benny');
    assert.equal((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.find(member => member.id === 'ben').name, `${benn.name} (Benny)`);
    // Owners and the manager drag people into order; the app roster follows it. Other members cannot reorder.
    assert.equal((await benSite('POST', `/api/circles/${c1.id}/order`, {members: ['ada', 'ben']})).status, 403);
    assert.equal((await guest('POST', `/api/circles/${c1.id}/order`, {members: ['ben', 'ada']})).status, 200);
    assert.deepEqual((await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.map(member => member.id), ['ben', 'ada']);
    assert.equal((await owner('POST', `/api/circles/${c1.id}/order`, {members: ['ada', 'ben']})).status, 200);
    assert.deepEqual((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.map(member => member.id), ['ada', 'ben']);
    // A share link lets any signed-in hub person join without exposing the hub's people; rotating the link retires the old one.
    const firstLink = await guest('GET', `/api/circles/${c1.id}/link`); assert.equal(firstLink.status, 200); assert.match(firstLink.body.link, /#\/circle\/ci[\w-]+$/); assert.match(firstLink.body.code, /^\d{6}$/);
    const firstToken = firstLink.body.link.split('/circle/')[1];
    // Its first link was made with the circle; reading it makes or replaces nothing, and a circle with none reads as none until New link.
    assert.deepEqual((await guest('GET', `/api/circles/${c1.id}/link`)).body, firstLink.body, 'read again: the same');
    const kept = sql(`SELECT id, hub, circle, created, code, code_expires FROM circle_links WHERE circle = '${c1.id}'`)[0];
    sql(`DELETE FROM circle_links WHERE circle = '${c1.id}'`);
    assert.deepEqual((await guest('GET', `/api/circles/${c1.id}/link`)).body, {link: '', code: '', expires: 0}); assert.equal(sql(`SELECT count(*) AS n FROM circle_links WHERE circle = '${c1.id}'`)[0].n, 0, 'none made on a read');
    sql(`INSERT INTO circle_links (id, hub, circle, created, code, code_expires) VALUES ('${kept.id}', '${kept.hub}', '${kept.circle}', ${kept.created}, '${kept.code}', ${kept.code_expires})`);
    assert.deepEqual((await benSite('POST', '/api/circles/link', {token: firstToken})).body, {circle: {id: c1.id, name: 'Test Circle'}, member: true});
    // A short-lived 6-digit join code works the same way from Connect, and a new link rotates both it and the link.
    assert.equal((await benSite('POST', '/api/circles/code', {code: 'zzzzzz'})).status, 404);
    assert.deepEqual((await benSite('POST', '/api/circles/code', {code: firstLink.body.code})).body, {circle: {id: c1.id, name: 'Test Circle'}, joined: true, already: true});
    assert.equal((await owner('POST', '/api/circles/code', {code: firstLink.body.code})).status, 403);
    const secondLink = await guest('POST', `/api/circles/${c1.id}/link`, {}); assert.equal(secondLink.status, 200); assert.notEqual(secondLink.body.link, firstLink.body.link); assert.match(secondLink.body.code, /^\d{6}$/); assert.notEqual(secondLink.body.code, firstLink.body.code);
    assert.equal((await benSite('POST', '/api/circles/code', {code: firstLink.body.code})).status, 404);
    // The code expires after ten minutes (circle_links.code_expires); reading the link shows it expired, and only New code makes a fresh one while the link stays.
    assert.ok(secondLink.body.expires > Math.floor(Date.now() / 1000));
    sql(`UPDATE circle_links SET code_expires = 0 WHERE circle = '${c1.id}'`);
    assert.equal((await benSite('POST', '/api/circles/code', {code: secondLink.body.code})).status, 404, 'an expired code does not let anyone in');
    const refreshed = await guest('GET', `/api/circles/${c1.id}/link`); assert.equal(refreshed.status, 200); assert.equal(refreshed.body.link, secondLink.body.link); assert.equal(refreshed.body.code, secondLink.body.code); assert.equal(refreshed.body.expires, 0);
    const freshCode = await guest('POST', `/api/circles/${c1.id}/code`, {}); assert.equal(freshCode.status, 200); assert.equal(freshCode.body.link, secondLink.body.link); assert.match(freshCode.body.code, /^\d{6}$/); assert.notEqual(freshCode.body.code, refreshed.body.code); assert.ok(freshCode.body.expires > Math.floor(Date.now() / 1000));
    assert.deepEqual((await benSite('POST', '/api/circles/code', {code: freshCode.body.code})).body, {circle: {id: c1.id, name: 'Test Circle'}, joined: true, already: true});
    const linkToken = secondLink.body.link.split('/circle/')[1];
    assert.equal((await benSite('POST', '/api/circles/link', {token: firstToken})).status, 404);
    assert.equal((await owner('POST', '/api/circles/link', {token: linkToken})).status, 403);
    // A circle is a gate only: it signs in as a placeholder, not a person; the gate token cannot play or read a person, and the public roster stays empty.
    assert.equal((await call('POST', '/Users/AuthenticateByName', {Username: c1User, Pw: 'wrong'})).status, 401);
    const gate = await call('POST', '/Users/AuthenticateByName', {Username: c1User, Pw: c1Pass}); assert.equal(gate.status, 200, JSON.stringify(gate.body));
    const gateToken = gate.body.AccessToken; assert.match(gateToken, /^cg/);
    assert.ok(gate.body.User.Id.startsWith('circle-') && gate.body.User.Id !== adaJf && gate.body.User.Id !== benJf);
    assert.notEqual(gate.body.User.Name.toLowerCase(), c1User.toLowerCase()); assert.equal(gate.body.User.EnableAutoLogin, false);
    const gateMe = await call('GET', '/Users/Me', undefined, gateToken); assert.equal(gateMe.status, 200); assert.match(gateMe.body.Id, /^circle-/);
    assert.equal((await call('GET', '/Users/Public')).status, 200); assert.deepEqual((await call('GET', '/Users/Public')).body, []);
    const roster = await call('GET', '/AIOStreams/Users', undefined, gateToken); assert.equal(roster.status, 200);
    assert.deepEqual(roster.body.map(entry => entry.user.Name), [adav.name, 'Benny']); assert.deepEqual(roster.body.map(entry => entry.user.Id), [adaJf, benJf]);
    assert.deepEqual(roster.body.map(entry => entry.needs), ['pin', null]);
    for (const entry of roster.body) {
      assert.equal(entry.hidden, false); assert.equal(typeof entry.user.PrimaryImageTag, 'string'); assert.match(entry.avatar, new RegExp(`/Users/${entry.user.Id}/Images/Primary\\?tag=`));
      assert.equal(entry.user.Configuration.RememberAudioSelections, false); assert.equal(entry.user.Configuration.RememberSubtitleSelections, false); assert.deepEqual(entry.user.Configuration.AudioTypes, ['main', 'description', 'commentary']); assert.deepEqual(entry.user.Configuration.SubtitleTypes, ['normal', 'sdh', 'forced', 'signs']);
      const picture = await fetch(entry.avatar); assert.equal(picture.status, 200); assert.equal(picture.headers.get('content-type'), 'image/png'); assert.ok((await picture.arrayBuffer()).byteLength > 100);
    }
    // Profile pictures are served by the hub for apps that show them, without a sign-in needed for the image itself.
    assert.equal(typeof gate.body.User.PrimaryImageTag, 'string');
    for (const path of [`/Users/${adaJf}/Images/Primary`, `/Users/${adaJf}/Images/Primary/0`, `/UserImage?userId=${adaJf}`]) {const picture = await fetch(`${BASE}${at}${path}`); assert.equal(picture.status, 200, path); assert.equal(picture.headers.get('content-type'), 'image/png');}
    assert.equal((await fetch(`${BASE}${at}/Users/not-a-user/Images/Primary`)).status, 404);
    assert.ok(!roster.text.includes('up-token') && !roster.text.includes('aiom-token') && !roster.text.includes('enc+pw') && !roster.text.includes('jellyfin/'));
    // Picking a PIN-protected person needs the PIN; a wrong one changes nothing; the right one mints a normal person token.
    assert.equal((await call('POST', '/AIOStreams/Token', {UserId: adaJf}, gateToken)).status, 401);
    assert.equal((await call('POST', '/AIOStreams/Token', {UserId: adaJf, Pw: '000000'}, gateToken)).status, 401);
    assert.equal(sql("SELECT count(*) AS n FROM devices WHERE device = 'circle-tv'")[0].n, 0);
    const picked = await call('POST', '/AIOStreams/Token', {UserId: adaJf, Pw: '123456'}, gateToken); assert.equal(picked.status, 200, JSON.stringify(picked.body));
    let adaToken = picked.body.AccessToken; assert.match(adaToken, /^hub/); assert.notEqual(adaToken, gateToken); assert.equal(picked.body.User.Id, adaJf); assert.equal(picked.body.User.Name, 'Ada L');
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, gateToken)).status, 401, 'the gate is used once');
    const meAsAda = await call('GET', '/Users/Me', undefined, adaToken); assert.equal(meAsAda.status, 200, 'the person token plays as Ada'); assert.equal(typeof meAsAda.body.PrimaryImageTag, 'string'); assert.equal(picked.body.User.PrimaryImageTag, meAsAda.body.PrimaryImageTag);
    let line = sql("SELECT id, ref, person, device, app, name, circle, created FROM devices WHERE device = 'circle-tv'"); assert.equal(line.length, 1);
    const {ref, created} = line[0]; assert.deepEqual([line[0].person, line[0].app, line[0].name, line[0].circle, line[0].id], ['ada', 'AIOStreams', 'TV', c1.id, createHash('sha256').update(adaToken).digest('hex')]);
    // Switching inside the circle keeps the same device session token and moves the active profile on the same device line; PIN when protected.
    assert.equal((await call('POST', '/AIOStreams/Token', {UserId: adaJf}, adaToken)).status, 401, 'even re-entering the same protected person needs the PIN');
    const toBen = await call('POST', '/AIOStreams/Token', {UserId: benJf}, adaToken); assert.equal(toBen.status, 200, JSON.stringify(toBen.body));
    const benToken = toBen.body.AccessToken; assert.equal(benToken, adaToken, 'profile switch reuses the device session token'); assert.equal(toBen.body.User.Id, benJf);
    assert.equal((await call('GET', '/Users/Me', undefined, benToken)).body.Id, benJf, 'the same token now acts as the newly active profile');
    line = sql("SELECT id, ref, person, circle, created FROM devices WHERE device = 'circle-tv'"); assert.equal(line.length, 1);
    assert.deepEqual([line[0].person, line[0].ref, line[0].created, line[0].circle, line[0].id], ['ben', ref, created, c1.id, createHash('sha256').update(benToken).digest('hex')]);
    const backToAda = await call('POST', '/AIOStreams/Token', {UserId: adaJf, Pw: '123456'}, benToken); assert.equal(backToAda.status, 200);
    adaToken = backToAda.body.AccessToken; assert.equal(adaToken, benToken, 'switching back keeps the same token'); assert.equal(sql("SELECT count(*) AS n FROM devices WHERE device = 'circle-tv'")[0].n, 1); assert.equal(sql("SELECT person FROM devices WHERE device = 'circle-tv'")[0].person, 'ada');
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, adaToken)).body.length, 2, 'a circle-scoped person token keeps its circle for switching');
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, adaToken)).body[0].needs, 'pin');
    assert.equal((await call('POST', '/AIOStreams/Token', {UserId: 'no-such-user'}, adaToken)).status, 404);
    // Quick Connect through a circle approves one profile in it; the site session approved it, so no profile PIN is asked here.
    const quickStart = await fetch(`${BASE}${at}/QuickConnect/Initiate`, {method: 'POST', headers: auth('', 'quick-tv')}), quick = await quickStart.json();
    assert.equal(quickStart.status, 200); assert.match(quick.Code, /^\d{6}$/);
    assert.equal((await owner('POST', '/api/people/ada/quick', {code: '000000', circle: c1.id})).status, 404);
    assert.equal((await owner('POST', '/api/people/ada/quick', {code: quick.Code, circle: c1.id})).status, 200);
    const tvSigned = await fetch(`${BASE}${at}/Users/AuthenticateWithQuickConnect`, {method: 'POST', headers: {'content-type': 'application/json', ...auth('', 'quick-tv')}, body: JSON.stringify({Secret: quick.Secret})});
    assert.equal(tvSigned.status, 200); const tvAuth = await tvSigned.json(); assert.match(tvAuth.AccessToken, /^hub/); assert.equal(tvAuth.User.Id, adaJf);
    assert.equal(sql("SELECT circle FROM devices WHERE device = 'quick-tv'")[0]?.circle, c1.id);
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, tvAuth.AccessToken, 'quick-tv')).body.length, 2);
    // Another circle, owned by Ben and overlapping through Ada; the two rosters are each their own.
    const made2 = await benSite('POST', '/api/circles', {name: 'Ben Circle'}); assert.equal(made2.status, 200); c2 = made2.body.circle; circles.push(c2.id);
    assert.equal((await benSite('POST', `/api/circles/${c2.id}/invites`, {name: adav.name})).status, 200);
    assert.equal((await guest('POST', `/api/circles/${c2.id}/join`, {})).status, 200);
    assert.deepEqual((await guest('GET', '/api/state')).body.hub.circles.map(circle => circle.id).sort(), [c1.id, c2.id].sort());
    const gate2 = await call('POST', '/Users/AuthenticateByName', {Username: made2.body.username, Pw: made2.body.password}, undefined, 'circle-tv-2'); assert.equal(gate2.status, 200);
    const roster2 = await call('GET', '/AIOStreams/Users', undefined, gate2.body.AccessToken, 'circle-tv-2'); assert.deepEqual(roster2.body.map(entry => entry.user.Name), ['Benny', adav.name]);
    // Rotation by the owner changes only the password, revokes that circle's gates and person tokens, and leaves the username and other circles alone.
    const rotate1 = await guest('POST', `/api/circles/${c1.id}/rotate`, {}); assert.equal(rotate1.status, 200); assert.equal(rotate1.body.username, c1User); assert.notEqual(rotate1.body.password, c1Pass);
    assert.equal((await call('POST', '/Users/AuthenticateByName', {Username: c1User, Pw: c1Pass})).status, 401);
    assert.equal((await call('GET', '/Users/Me', undefined, adaToken)).status, 401, 'circle person token revoked by rotation');
    assert.equal(sql(`SELECT count(*) AS n FROM devices WHERE circle = '${c1.id}'`)[0].n, 0);
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, gate2.body.AccessToken, 'circle-tv-2')).status, 200, 'a different circle is not affected');
    const gateNew = await call('POST', '/Users/AuthenticateByName', {Username: rotate1.body.username, Pw: rotate1.body.password}); assert.equal(gateNew.status, 200);
    c1Pass = rotate1.body.password; assert.deepEqual((await guest('GET', `/api/circles/${c1.id}/credentials`)).body, {username: c1User, password: c1Pass});
    // The manager rotates a person-owned circle too, seeing and replacing its login like its owner; owners add people directly as well.
    const adminRotate = await owner('POST', `/api/circles/${c1.id}/rotate`, {}); assert.equal(adminRotate.status, 200); assert.equal(adminRotate.body.username, c1User); assert.notEqual(adminRotate.body.password, c1Pass);
    c1Pass = adminRotate.body.password; assert.deepEqual((await owner('GET', `/api/circles/${c1.id}/credentials`)).body, {username: c1User, password: c1Pass});
    assert.equal((await guest('PUT', `/api/circles/${c1.id}`, {name: 'Renamed Circle'})).status, 200);
    assert.equal((await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).name, 'Renamed Circle');
    assert.equal((await owner('PUT', `/api/circles/${c1.id}`, {name: 'Test Circle'})).status, 200);
    // A person's app username is their given name slugified; circle- is kept for circles.
    const reserved = await owner('PUT', '/api/people/reserved', {name: 'Circle Test', groupId: 'family', rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false});
    assert.equal(reserved.status, 400); assert.match(reserved.body.message, /circle-/);
    // Removing a member likewise keeps their device as a picker gate for the remaining people.
    const rmGate = await call('POST', '/Users/AuthenticateByName', {Username: c1User, Pw: c1Pass}, undefined, 'circle-rm'); assert.equal(rmGate.status, 200);
    const rmPick = await call('POST', '/AIOStreams/Token', {UserId: benJf}, rmGate.body.AccessToken, 'circle-rm'); assert.equal(rmPick.status, 200);
    assert.equal((await owner('DELETE', `/api/circles/${c1.id}/members/ben`)).status, 200);
    const rmRoster = await call('GET', '/AIOStreams/Users', undefined, rmPick.body.AccessToken, 'circle-rm'); assert.equal(rmRoster.status, 200); assert.deepEqual(rmRoster.body.map(entry => entry.user.Id), [adaJf]);
    assert.match((await call('GET', '/Users/Me', undefined, rmPick.body.AccessToken, 'circle-rm')).body.Id, /^circle-/);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), false);
    assert.equal((await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c1.id).members.length, 1);
    assert.equal((await benSite('GET', `/api/circles/${c1.id}/credentials`)).status, 403);
    assert.equal((await owner('POST', `/api/circles/${c1.id}/members`, {person: benn.id})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), true);
    assert.equal((await owner('DELETE', `/api/circles/${c1.id}/members/ben`)).status, 200);
    // A member who manages a circle cannot put someone in it without their say: anyone can make a circle, and a profile in one can be
    // picked on its TV, so that would open any profile in the hub. They invite instead; the hub manager still adds directly.
    const memberAdd = await guest('POST', `/api/circles/${c1.id}/members`, {person: benn.id}); assert.equal(memberAdd.status, 403); assert.match(memberAdd.body.message, /invitation/);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), false);
    assert.equal((await owner('POST', `/api/circles/${c1.id}/members`, {person: benn.id})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), true);
    assert.equal((await guest('DELETE', `/api/circles/${c1.id}/members/ben`)).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), false);
    // A removed person can join again through the circle's current share link.
    assert.deepEqual((await benSite('POST', '/api/circles/link', {token: linkToken})).body, {circle: {id: c1.id, name: 'Test Circle'}, member: false});
    assert.equal((await benSite('POST', '/api/circles/link/join', {token: linkToken})).status, 200);
    assert.equal((await benSite('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c1.id), true);
    // Managers are a set: the last manager cannot leave or be demoted; promoting another member lets one leave, keeping gates and devices of others.
    assert.equal((await benSite('DELETE', `/api/circles/${c2.id}/managers/ben`, {})).status, 409);
    assert.equal((await owner('DELETE', `/api/circles/${c2.id}/managers/ben`, {})).status, 409);
    assert.equal((await benSite('POST', `/api/circles/${c2.id}/leave`, {})).status, 409);
    assert.equal((await owner('POST', `/api/circles/${c2.id}/managers`, {person: 'ada'})).status, 200);
    const twoManagers = (await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c2.id);
    assert.equal(twoManagers.canManage, true); assert.deepEqual(twoManagers.members.map(member => [member.id, member.manager]).sort(), [['ada', true], ['ben', true]]);
    const gateC2 = await call('POST', '/Users/AuthenticateByName', {Username: made2.body.username, Pw: made2.body.password}, undefined, 'circle-tv-2b'); assert.equal(gateC2.status, 200);
    const gateBen = await call('POST', '/Users/AuthenticateByName', {Username: made2.body.username, Pw: made2.body.password}, undefined, 'circle-tv-2b-ben'); assert.equal(gateBen.status, 200);
    const pickedBen = await call('POST', '/AIOStreams/Token', {UserId: benJf}, gateBen.body.AccessToken, 'circle-tv-2b-ben'); assert.equal(pickedBen.status, 200);
    const benCircleToken = pickedBen.body.AccessToken;
    const gatesBeforeLeave = sql(`SELECT count(*) AS n FROM circle_gates WHERE circle = '${c2.id}'`)[0].n;
    assert.equal((await benSite('POST', `/api/circles/${c2.id}/leave`, {})).status, 200);
    const afterLeave = (await guest('GET', '/api/state')).body.hub.circles.find(circle => circle.id === c2.id); assert.equal(afterLeave.members.length, 1); assert.equal(afterLeave.members[0].id, 'ada'); assert.equal(afterLeave.members[0].manager, true);
    assert.equal(sql(`SELECT count(*) AS n FROM circle_gates WHERE circle = '${c2.id}'`)[0].n, gatesBeforeLeave + 1, 'the leaving device becomes a picker gate and other gates stay');
    const leavesRoster = await call('GET', '/AIOStreams/Users', undefined, benCircleToken, 'circle-tv-2b-ben'); assert.equal(leavesRoster.status, 200); assert.deepEqual(leavesRoster.body.map(entry => entry.user.Id), [adaJf]);
    const leavesMe = await call('GET', '/Users/Me', undefined, benCircleToken, 'circle-tv-2b-ben'); assert.equal(leavesMe.status, 200); assert.match(leavesMe.body.Id, /^circle-/);
    const leavesItems = await call('GET', '/Items', undefined, benCircleToken, 'circle-tv-2b-ben'); assert.equal(leavesItems.status, 200); assert.deepEqual(leavesItems.body.Items, []);
    const pickedOther = await call('POST', '/AIOStreams/Token', {UserId: adaJf, Pw: '123456'}, benCircleToken, 'circle-tv-2b-ben'); assert.equal(pickedOther.status, 200); assert.notEqual(pickedOther.body.AccessToken, benCircleToken);
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, gateC2.body.AccessToken, 'circle-tv-2b')).status, 200, 'the other gate still works');
    assert.equal((await owner('DELETE', `/api/circles/${c2.id}`)).status, 200); circles.splice(circles.indexOf(c2.id), 1);
    assert.equal((await guest('GET', '/api/state')).body.hub.circles.some(circle => circle.id === c2.id), false);
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, gate2.body.AccessToken, 'circle-tv-2')).status, 401);
  } finally {
    await benSite('PUT', '/api/people/ben/alias', {name: ''}).catch(() => {});
    await guest('DELETE', '/api/people/ada/pin').catch(() => {});
    for (const id of circles) await owner('DELETE', `/api/circles/${id}`).catch(() => {});
    restoreAttempts(); sql("DELETE FROM attempts WHERE key LIKE 'circle-pin:%' OR key LIKE 'quick-pin:%' OR key LIKE 'quick-circle:%' OR key LIKE 'circle-code:%'"); sql("DELETE FROM circle_gates WHERE device LIKE 'circle-tv%' OR device = 'quick-tv' OR device = 'circle-rm'"); sql("DELETE FROM devices WHERE device LIKE 'circle-tv%' OR device = 'quick-tv' OR device = 'circle-rm'");
  }
});
/* Names and ids (owner, 26 Dec: learned:D-PE-14): a circle's app username follows its name, as a person's does, and the one it had
   stops working at once; TVs signed in hold tokens, which a rename never touches; and a new circle's id is a short code. */
test('a circle’s app username follows its name: its new one signs a TV in, the old one at once no more, its TVs stay signed in, a name taken gets a code after it, and its id is opaque', async () => {
  const at = `/h/${hub.code}`, adaJf = sql("SELECT jf FROM people WHERE id = 'ada'")[0].jf, made = [];
  const call = async (method, path, body, token, device) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: `MediaBrowser Client="AIOStreams", Device="TV", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
  const circleOf = async id => (await owner('GET', '/api/state')).body.hub.circles.find(circle => circle.id === id);
  try {
    const first = await owner('POST', '/api/circles', {name: 'Lantern Room', members: ['ada']}); assert.equal(first.status, 200, JSON.stringify(first.body));
    const circle = first.body.circle, password = first.body.password; made.push(circle.id);
    assert.match(circle.id, /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/, 'a short code: it says nothing of the name'); assert.equal(first.body.username, 'circle-lantern-room');
    // One TV signs in and picks a profile; another waits at the picker.
    const gate = await call('POST', '/Users/AuthenticateByName', {Username: 'circle-lantern-room', Pw: password}, undefined, 'names-tv-1'); assert.equal(gate.status, 200);
    const picked = await call('POST', '/AIOStreams/Token', {UserId: adaJf}, gate.body.AccessToken, 'names-tv-1'); assert.equal(picked.status, 200, JSON.stringify(picked.body));
    // Its login in any case signs in; its name, spaces and all, does not (learned:D-PE-18).
    {const restore = givenBack(); assert.equal((await call('POST', '/Users/AuthenticateByName', {Username: 'Circle Lantern Room', Pw: password}, undefined, 'names-tv-2')).status, 401); restore();}
    const waiting = await call('POST', '/Users/AuthenticateByName', {Username: 'Circle-Lantern-Room', Pw: password}, undefined, 'names-tv-2'); assert.equal(waiting.status, 200);
    // Renamed: the new username, said back and on the circle.
    const renamed = await owner('PUT', `/api/circles/${circle.id}`, {name: 'Harbour Room'}); assert.equal(renamed.status, 200); assert.deepEqual(renamed.body, {username: 'circle-harbour-room'});
    const after = await circleOf(circle.id); assert.equal(after.username, 'circle-harbour-room'); assert.equal('was' in after, false);
    assert.deepEqual((await owner('GET', `/api/circles/${circle.id}/credentials`)).body, {username: 'circle-harbour-room', password});
    // Its TVs stay signed in: the one on a profile plays on, the one at the picker still lists the circle's people.
    const me = await call('GET', '/Users/Me', undefined, picked.body.AccessToken, 'names-tv-1'); assert.equal(me.status, 200); assert.equal(me.body.Id, adaJf);
    assert.equal((await call('GET', '/AIOStreams/Users', undefined, waiting.body.AccessToken, 'names-tv-2')).status, 200);
    // A new sign-in gets in with the new username, and with the old one no more.
    assert.equal((await call('POST', '/Users/AuthenticateByName', {Username: 'circle-harbour-room', Pw: password}, undefined, 'names-tv-3')).status, 200);
    assert.equal((await call('POST', '/Users/AuthenticateByName', {Username: 'circle-lantern-room', Pw: password}, undefined, 'names-tv-4')).status, 401);
    // Another circle given a name whose username is taken gets a code after it, kept through a rename to a name that is still taken.
    const other = await owner('POST', '/api/circles', {name: 'Harbour Room!'}); assert.equal(other.status, 200, JSON.stringify(other.body)); made.push(other.body.circle.id);
    assert.match(other.body.username, /^circle-harbour-room-[a-z0-9]+$/);
    assert.deepEqual((await owner('PUT', `/api/circles/${other.body.circle.id}`, {name: 'Harbour  Room'})).body, {username: other.body.username});
    assert.equal((await owner('DELETE', `/api/circles/${other.body.circle.id}`)).status, 200); made.pop();
    // Renamed back: its old username is free, so it is its again.
    assert.deepEqual((await owner('PUT', `/api/circles/${circle.id}`, {name: 'Lantern Room'})).body, {username: 'circle-lantern-room'});
    assert.deepEqual((await owner('PUT', `/api/circles/${circle.id}`, {name: 'Harbour Room'})).body, {username: 'circle-harbour-room'});
    assert.equal((await call('GET', '/Users/Me', undefined, picked.body.AccessToken, 'names-tv-1')).status, 200, 'still signed in');
    assert.equal((await owner('DELETE', `/api/circles/${circle.id}`)).status, 200); made.pop();
  } finally {
    for (const id of made) await owner('DELETE', `/api/circles/${id}`).catch(() => {});
    sql("DELETE FROM circle_gates WHERE device LIKE 'names-tv%'"); sql("DELETE FROM devices WHERE device LIKE 'names-tv%'"); sql("DELETE FROM attempts WHERE key LIKE 'app:%lantern%'");
  }
});
/* Logins (owner, 27 Dec: learned:D-PE-18): what Connect shows is what works. Made clean when made (src/data.ts, loginOf). */
test('a login is made clean from a name: apostrophes dropped, accents plain, any other run one dash, 30 at most, person when nothing is left; circles keep circle-', async () => {
  const {loginOf, circleBase} = await bundled("export {loginOf, circleBase} from './src/data';");
  const CASES = [['Ada’s TV', 'adas-tv'], ["Ada's TV", 'adas-tv'], ['Ada‘s TV', 'adas-tv'], ['ADA’S TV', 'adas-tv'], ['José', 'jose'], ['Zoë Ångström', 'zoe-angstrom'], ['Chloé & Noël', 'chloe-noel'],
    ['Family TV', 'family-tv'], ['Family   TV', 'family-tv'], ['  --Den!!  TV--  ', 'den-tv'], ['Ben.O', 'ben-o'], ['Ada L', 'ada-l'], ['Room 2', 'room-2'],
    ['The Very Long Name Of A Living Room', 'the-very-long-name-of-a-living'], ['abcdefghij abcdefghij abcdefg xy', 'abcdefghij-abcdefghij-abcdefg'],
    ['', 'person'], ['’’’', 'person'], ['!!!', 'person'], ['Мария', 'person']];
  for (const [name, login] of CASES) {
    assert.equal(loginOf(name), login, name); assert.ok(login.length <= 30, login);
    // A login made by it comes back as it is: the login Connect shows, made again, is itself.
    assert.equal(loginOf(login), login, `${login} again`);
  }
  assert.deepEqual(['Den', 'Ada’s Den', '', 'The Very Long Name Of A Living Room', 'abcdefghij abcdefghijk xy'].map(circleBase), ['circle-den', 'circle-adas-den', 'circle-person', 'circle-the-very-long-name-of-a', 'circle-abcdefghij-abcdefghijk']);
});
test('a login is made clean when its name is given: a person added or renamed and a circle made, and Connect is given it', async () => {
  const made = [], circlesMade = [];
  const base = {groupId: 'family', rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false};
  const login = id => sql(`SELECT login FROM people WHERE id = '${id}'`)[0].login, them = async id => (await owner('GET', '/api/state')).body.hub.people.find(one => one.id === id);
  try {
    for (const [id, name] of [['lgx', 'Zoë’s TV'], ['lgy', 'Noël’s Room']]) {assert.equal((await owner('PUT', `/api/people/${id}`, {...base, name})).status, 200); made.push(id);}
    assert.deepEqual([login('lgx'), login('lgy')], ['zoes-tv', 'noels-room']); assert.equal((await owner('GET', '/api/people/lgy/signin')).body.username, 'noels-room');
    // A rename makes the new name's login.
    {const y = await them('lgy'); assert.equal((await owner('PUT', '/api/people/lgy', {...base, name: 'Noël’s Lounge', groupId: y.groupId, rows: y.rows, settings: y.settings, can: y.can, v: y.v})).status, 200);}
    assert.equal(login('lgy'), 'noels-lounge'); assert.equal((await owner('GET', '/api/people/lgy/signin')).body.username, 'noels-lounge');
    // A save that keeps the name keeps the login.
    {const x = await them('lgx'); assert.equal((await owner('PUT', '/api/people/lgx', {...base, name: x.name, groupId: x.groupId, rows: x.rows, settings: x.settings, can: x.can, v: x.v})).status, 200); assert.equal(login('lgx'), 'zoes-tv');}
    const den = await owner('POST', '/api/circles', {name: 'Noël’s Den'}); assert.equal(den.status, 200, JSON.stringify(den.body)); circlesMade.push(den.body.circle.id); assert.equal(den.body.username, 'circle-noels-den');
  } finally {
    for (const id of circlesMade) await owner('DELETE', `/api/circles/${id}`).catch(() => {});
    await idle(); for (const id of made) await owner('DELETE', `/api/people/${id}`).catch(() => {});
    await idle();
  }
});
/* Ids (learned:D-PE-14): a new person's and a new circle's is a short code, 6 letters and digits with no look-alikes, as a hub's code is
   (worker/keys.ts, newKey, given by worker/util.ts), never one taken; a new person's is their page's address, and a rename changes it not. */
test('a new person’s or circle’s id is a short code with no look-alikes, never one taken, and a person renamed keeps theirs', async () => {
  const {newKey, newCode, CODE_SHAPE} = await bundled("export {newKey, newCode, CODE_SHAPE} from './worker/util';");
  const {newPerson} = await bundled("export {newPerson} from './src/data';");
  const codes = new Set(Array.from({length: 300}, () => newKey())); assert.ok(codes.size > 295);
  for (const code of [...codes, newCode()]) {assert.match(code, CODE_SHAPE); assert.match(code, /^[a-z2-9]{6}$/); assert.ok(!/[01oil]/.test(code), code);}
  assert.equal(newKey(code => !code.startsWith('a')).startsWith('a'), true, 'never one already taken');
  const hub = {people: [{id: 'river-s-tv', name: 'Juno'}]}, made = newPerson(hub, 'Juno Reyes', 'family');
  assert.match(made.id, CODE_SHAPE, 'nothing of the name'); assert.equal(made.name, 'Juno Reyes');
  // Renamed through the API: the id, and so the page's address, stays; the app login follows the name.
  const groupId = (await owner('GET', '/api/state')).body.hub.groups[0].id, body = {name: 'Juno Reyes', groupId, rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false};
  try {
    assert.equal((await owner('PUT', `/api/people/${made.id}`, body)).status, 200);
    assert.equal((await owner('PUT', `/api/people/${made.id}`, {...body, name: 'Juno Park', v: 1})).status, 200);
    assert.deepEqual(sql(`SELECT id, name, login FROM people WHERE id = '${made.id}'`), [{id: made.id, name: 'Juno Park', login: 'juno-park'}]);
  } finally {await owner('DELETE', `/api/people/${made.id}`).catch(() => {});}
});
/* A circle's TVs and PINs (owner, 25 Dec: learned:D-PE-9, D-PE-10, D-PE-11, D-PE-12; D-NT-4). */
test('circle PINs: five wrong ones free, then waits longer each time, counted across the circle’s TVs, cleared by the right PIN, a quiet day, a new PIN or Clear it (hers or whoever runs the hub’s), never a lock, and she is told once at the 9th; each member’s Connect lists the circle’s TVs as on them now, last on them or not yet, and nothing of anyone else; their own sign-outs send a TV on them back to its picker and leave one on someone else, while a manager signs one out of the circle; the hub’s circles stay the hub’s, a member’s passes to whoever has been in it longest; manager notices go once', async () => {
  const at = `/h/${hub.code}`, hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, restoreAttempts = givenBack(), pushed = () => fake.pushed ?? [];
  const jf = id => sql(`SELECT jf FROM people WHERE hub = '${hubId}' AND id = '${id}'`)[0].jf, adaJf = jf('ada'), benJf = jf('ben');
  const auth = (token, device, name) => ({authorization: `MediaBrowser Client="AIOStreams", Device="${name}", DeviceId="${device}"${token ? `, Token="${token}"` : ''}`});
  const call = async (method, path, body, token, device, name = 'TV') => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', ...auth(token, device, name)}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
  const phone = deviceFor('tvs-ada-phone'), ben = madeSignIn({hub: hubId, person: 'ben'});
  const saidTo = (from, title) => pushed().slice(from).filter(one => one.path.endsWith('/tvs-ada-phone')).map(one => JSON.parse(opened(one.body, phone).text)).filter(one => !title || one.title === title);
  const adaPin = sql(`SELECT pin, updated FROM person_pins WHERE hub = '${hubId}' AND person = 'ada'`)[0], benPin = sql(`SELECT pin, updated FROM person_pins WHERE hub = '${hubId}' AND person = 'ben'`)[0];
  const had = sql("SELECT * FROM devices WHERE person = 'ada' AND circle = '' AND device NOT LIKE 'tvs-%'");
  const base = {groupId: 'family', rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, trakt: false, lists: false};
  const circles = [], people = [];
  try {
    sql(`DELETE FROM attempts WHERE key LIKE 'ip:%'; DELETE FROM person_pins WHERE hub = '${hubId}' AND person = 'ben'`);
    assert.equal((await guest('PUT', '/api/push', phone.json)).status, 200);
    assert.equal((await guest('PUT', '/api/people/ada/pin', {pin: '246810'})).status, 200);
    const made = await owner('POST', '/api/circles', {name: 'Den', members: ['ada', 'ben']}); assert.equal(made.status, 200);
    const den = made.body.circle; circles.push(den.id); const pinKey = `circle-pin:${hubId}:${den.id}:ada`, count = () => sql(`SELECT count FROM attempts WHERE key = '${pinKey}'`)[0]?.count ?? 0;
    const gate = async (device, name) => {const got = await call('POST', '/Users/AuthenticateByName', {Username: made.body.username, Pw: made.body.password}, undefined, device, name); assert.equal(got.status, 200); return got.body.AccessToken;};
    const tv1 = await gate('tvs-1', 'Den TV'), tv2 = await gate('tvs-2', 'Attic TV');
    const pick = (token, device, user, pw) => call('POST', '/AIOStreams/Token', {UserId: user, ...(pw ? {Pw: pw} : {})}, token, device);
    const later = seconds => sql(`UPDATE attempts SET reset = reset - ${seconds} WHERE key = '${pinKey}'`);
    const said = async (token, device, pw) => {const got = await pick(token, device, adaJf, pw); return [got.status, got.body?.Message];};
    // 1. Five wrong PINs go by with only the answer; the 6th makes the next try wait a minute, the right PIN too, on any of the circle's TVs.
    for (let n = 1; n <= 5; n++) assert.deepEqual(await said(tv1, 'tvs-1', '000000'), [401, 'Invalid password'], `wrong ${n}`);
    assert.deepEqual(await said(tv1, 'tvs-1', '000000'), [429, 'That PIN isn’t right. Try again in a minute.']);
    assert.deepEqual(await said(tv1, 'tvs-1', '246810'), [429, 'Too many wrong PINs. Try again in a minute.'], 'waiting: not even the right PIN is checked');
    assert.deepEqual(await said(tv2, 'tvs-2', '246810'), [429, 'Too many wrong PINs. Try again in a minute.'], 'another TV of the circle waits the same');
    assert.equal(count(), 6);
    // Each wrong one after: 5 minutes, 15, then an hour after the 9th and every one after. The 9th tells her once, naming the TV.
    let from = pushed().length;
    later(61); assert.deepEqual(await said(tv2, 'tvs-2', '111111'), [429, 'That PIN isn’t right. Try again in 5 minutes.']);
    later(240); assert.deepEqual(await said(tv2, 'tvs-2', '246810'), [429, 'Too many wrong PINs. Try again in a minute.'], 'what is left of it');
    later(61); assert.deepEqual(await said(tv2, 'tvs-2', '111111'), [429, 'That PIN isn’t right. Try again in 15 minutes.']);
    later(901); assert.deepEqual(saidTo(from, 'Someone Got Your PIN Wrong'), []);
    assert.deepEqual(await said(tv2, 'tvs-2', '111111'), [429, 'That PIN isn’t right. Try again in an hour.']);
    const tellsHer = {title: 'Someone Got Your PIN Wrong', body: '9 wrong tries on Attic TV, so it waits an hour between tries now. Was it you? Clear it in Connect.', open: '#/me/connect'};
    assert.deepEqual(saidTo(from, 'Someone Got Your PIN Wrong'), [tellsHer]);
    later(3601); assert.deepEqual(await said(tv2, 'tvs-2', '111111'), [429, 'That PIN isn’t right. Try again in an hour.']); assert.equal(count(), 10);
    assert.deepEqual(saidTo(from, 'Someone Got Your PIN Wrong'), [tellsHer], 'told once');
    assert.deepEqual(sql(`SELECT person, key FROM notes_sent WHERE hub = '${hubId}' AND kind = 'pin-tries'`), [{person: 'ada', key: `pin-tries ${den.id}`}]);
    // Her Connect shows the wait beside the circle (hers alone: Ben's shows none); whoever runs the hub sees it on her page too.
    const waitOf = async ask => (await ask('GET', '/api/state')).body.hub.circles.find(circle => circle.id === den.id).pinWaits;
    const until = (await waitOf(guest))?.ada; assert.ok(until > Math.floor(Date.now() / 1000) + 3500 && until <= Math.floor(Date.now() / 1000) + 3600, String(until));
    assert.deepEqual(Object.keys(await waitOf(guest)), ['ada']); assert.equal(await waitOf(ben.ask), undefined); assert.deepEqual(await waitOf(owner), {ada: until});
    // ... and at the top of her own page, in her own Needs a look (learned:D-NT-8), with the TV the last one was typed on; never in the
    // manager's view, nor Ben's. With it, the lines her notifications say that are hers to put right: Trakt refusing her account here.
    const ownOf = async ask => (await ask('GET', '/api/state')).body.hub.ownNeeds;
    assert.deepEqual((await ownOf(guest)).filter(one => one.kind === 'pin'), [{kind: 'pin', key: `pin ${den.id}`, circle: den.id, until, wrong: 10, tv: 'Attic TV'}]);
    assert.equal(await ownOf(owner), undefined); assert.ok(!((await ownOf(ben.ask)) ?? []).some(one => one.kind === 'pin'));
    sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'trakt-refused', unixepoch(), '{"status":423}') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
    try {
      const again = (await guest('GET', '/api/state')).body.hub.people[0].history?.again;
      assert.deepEqual((await ownOf(guest)).filter(one => one.kind === 'trakt' || one.kind === 'refused'), [again ? {kind: 'trakt', key: 'trakt-again', text: 'Trakt needs you to sign in again.', open: '#/me/accounts'} : {kind: 'refused', key: 'refused 423', text: 'Trakt isn’t taking your plays: your Trakt account is locked.', open: '#/me/accounts'}]);
    } finally {sql(`DELETE FROM rows_cache WHERE hub = '${hubId}' AND person = 'ada' AND kind = 'trakt-refused'`);}
    assert.ok(!((await ownOf(guest)) ?? []).some(one => one.kind === 'refused'), 'put right: gone');
    // Clear it: hers, or whoever runs the hub's; never another member's. The count is gone and her PIN opens at once.
    assert.equal((await ben.ask('DELETE', `/api/people/ada/pin-tries/${den.id}`)).status, 403); assert.equal(count(), 10);
    assert.equal((await guest('DELETE', `/api/people/ada/pin-tries/${den.id}`)).status, 200); assert.equal(count(), 0); assert.equal(await waitOf(guest), undefined);
    assert.ok(!((await ownOf(guest)) ?? []).some(one => one.kind === 'pin'), 'cleared: gone from her Needs a look');
    for (let n = 0; n < 6; n++) await said(tv1, 'tvs-1', '000000');
    assert.equal((await owner('DELETE', `/api/people/ada/pin-tries/${den.id}`)).status, 200); assert.equal(count(), 0, 'whoever runs the hub clears it too');
    // A new PIN clears it as well.
    for (let n = 0; n < 6; n++) await said(tv1, 'tvs-1', '000000');
    assert.equal(count(), 6); assert.equal((await guest('PUT', '/api/people/ada/pin', {pin: '246810'})).status, 200); assert.equal(count(), 0, 'a new PIN');
    // A day with no wrong one, and the count starts again: free.
    for (let n = 0; n < 6; n++) await said(tv1, 'tvs-1', '000000');
    sql(`UPDATE attempts SET reset = unixepoch() WHERE key = '${pinKey}'`); assert.deepEqual(await said(tv1, 'tvs-1', '000000'), [401, 'Invalid password']); assert.equal(count(), 1);
    // The address's own fence holds as before, as a second limit.
    const ipKey = sql("SELECT key FROM attempts WHERE key LIKE 'ip:%'")[0].key.replaceAll("'", "''");
    sql(`UPDATE attempts SET count = 40, reset = unixepoch() + 300 WHERE key = '${ipKey}'`); const fenced = await said(tv1, 'tvs-1', '246810');
    sql("DELETE FROM attempts WHERE key LIKE 'ip:%'"); assert.equal(fenced[0], 429); assert.match(fenced[1], /^Too many wrong PINs\. Try again in (5|4) minutes\.$/);
    // Never a lock: the right PIN opens now, and clears the count.
    const gateRef = sql("SELECT ref FROM circle_gates WHERE device = 'tvs-2'")[0].ref; assert.match(gateRef, /^[0-9a-f]{16}$/);
    // "Your profile opened on a circle TV" is off on every device until turned on there (learned:D-NT-4, amended 25 Dec).
    const opens = () => saidTo(from, 'Your Profile Was Opened');
    from = pushed().length; const on1 = await pick(tv1, 'tvs-1', adaJf, '246810'); assert.equal(on1.status, 200, JSON.stringify(on1.body)); assert.equal(count(), 0);
    await idle(); assert.deepEqual(opens(), [], 'off until she turns it on');
    assert.equal((await guest('PUT', '/api/push/off', {off: ['+opened']})).status, 200); assert.deepEqual((await guest('GET', '/api/state')).body.hub.push.off, ['+opened']);
    const on2 = await pick(tv2, 'tvs-2', adaJf, '246810'); assert.equal(on2.status, 200); await idle();
    assert.deepEqual(opens(), [{title: 'Your Profile Was Opened', body: 'On Attic TV, in Den. Wasn’t you? Change your PIN in Connect.', open: '#/me/connect'}]);
    from = pushed().length; assert.equal((await pick(on1.body.AccessToken, 'tvs-1', adaJf, '246810')).status, 200); await idle(); assert.deepEqual(opens(), [], 'on her already: nothing');
    let adaTv1 = on1.body.AccessToken, tv2Token = on2.body.AccessToken;
    assert.equal((await pick(tv2Token, 'tvs-2', benJf)).status, 200, 'Ben, with no PIN, picked on the same TV');
    const line = device => sql(`SELECT id, ref, person, circle FROM devices WHERE device = '${device}'`), ref1 = line('tvs-1')[0].ref, ref2 = line('tvs-2')[0].ref;
    assert.equal(ref2, gateRef, 'a TV picked from its picker keeps the handle it signed in to the circle with');
    // 2. Connect: each member sees the circle's TVs, apart from their own sign-ins, as on them now, last on them, or not yet; nothing of anyone else.
    // Whoever runs the hub sees who is on each now, by the name they chose (Ben goes by Benny here).
    assert.equal((await ben.ask('PUT', '/api/people/ben/alias', {name: 'Benny'})).status, 200);
    const denOf = async ask => (await ask('GET', '/api/state')).body.hub.circles.find(circle => circle.id === den.id);
    // (By name: two used within the same second come in either order.)
    const shape = tvs => tvs.map(tv => ({...tv, ...(tv.last ? {last: Object.keys(tv.last)} : {}), ...(tv.seen ? {seen: 'yes'} : {})})).sort((a, b) => a.name.localeCompare(b.name));
    assert.deepEqual(shape((await denOf(guest)).tvs), [{id: ref2, name: 'Attic TV', app: 'AIOStreams', last: ['ada']}, {id: ref1, name: 'Den TV', app: 'AIOStreams', on: 'ada'}]);
    assert.deepEqual(shape((await denOf(ben.ask)).tvs), [{id: ref2, name: 'Attic TV', app: 'AIOStreams', on: 'ben'}, {id: ref1, name: 'Den TV', app: 'AIOStreams'}]);
    assert.ok(!JSON.stringify((await denOf(ben.ask)).tvs).includes('ada'), 'never who else is on a TV, or when');
    assert.deepEqual(shape((await denOf(owner)).tvs), [{id: ref2, name: 'Attic TV', app: 'AIOStreams', on: 'ben', onName: 'Benny', last: ['ada'], seen: 'yes'}, {id: ref1, name: 'Den TV', app: 'AIOStreams', on: 'ada', onName: 'Ada L', seen: 'yes'}]);
    assert.ok(Math.abs((await denOf(guest)).tvs[0].last.ada - Math.floor(Date.now() / 1000)) < 30);
    assert.deepEqual((await guest('GET', '/api/state')).body.hub.people[0].devices.filter(device => device.circle).map(device => [device.id, device.circle]), [[ref1, den.id]]);
    // 3. Her own sign-outs reach only her: Sign out on the TV that is on Ben changes nothing; on the one on her, it goes back to the picker.
    assert.equal((await guest('DELETE', `/api/people/ada/devices/${ref2}`)).status, 200); assert.deepEqual(line('tvs-2').map(one => one.person), ['ben']);
    assert.equal((await guest('DELETE', `/api/people/ada/devices/${ref1}`)).status, 200); assert.deepEqual(line('tvs-1'), []);
    const atPicker = async token => {const gateLine = sql(`SELECT circle, ref FROM circle_gates WHERE id = '${createHash('sha256').update(token).digest('hex')}'`); assert.deepEqual(gateLine, [{circle: den.id, ref: ref1}]);
      const roster = await call('GET', '/AIOStreams/Users', undefined, token, 'tvs-1'); assert.equal(roster.status, 200); assert.equal(roster.body.length, 2); assert.match((await call('GET', '/Users/Me', undefined, token, 'tvs-1')).body.Id, /^circle-/);};
    await atPicker(adaTv1); assert.deepEqual(shape((await denOf(guest)).tvs).find(tv => tv.id === ref1), {id: ref1, name: 'Den TV', app: 'AIOStreams', last: ['ada']}, 'the same TV, at its picker');
    const managed = (await denOf(owner)).tvs.find(tv => tv.id === ref1); assert.equal(managed.picker, true); assert.equal(managed.on, undefined, 'whoever runs the hub sees it waits at its picker');
    const again = async () => {const got = await pick(adaTv1, 'tvs-1', adaJf, '246810'); assert.equal(got.status, 200); adaTv1 = got.body.AccessToken; assert.deepEqual(line('tvs-1').map(one => [one.ref, one.person]), [[ref1, 'ada']]);};
    await again();
    const ownApp = async () => {const got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="Test", Device="Phone", DeviceId="tvs-phone"'}); assert.equal(got.status, 200); assert.equal(line('tvs-phone').length, 1);};
    // Sign out everywhere: her own apps go, the TV on her goes back to the picker, the one on Ben stays.
    await ownApp(); const benLine = line('tvs-2');
    assert.equal((await guest('POST', '/api/people/ada/signout', {})).status, 200); assert.deepEqual(line('tvs-phone'), []); assert.deepEqual(line('tvs-1'), []); await atPicker(adaTv1); assert.deepEqual(line('tvs-2'), benLine);
    // A new app password: the same.
    await again(); await ownApp();
    const rotated = await guest('POST', '/api/people/ada/rotate', {}); assert.equal(rotated.status, 200); player = rotated.body.password;
    assert.deepEqual(line('tvs-phone'), []); assert.deepEqual(line('tvs-1'), []); await atPicker(adaTv1); assert.deepEqual(line('tvs-2'), benLine);
    // Picked from the picker with no PIN set: told to set one; each pick its own notification.
    assert.equal((await guest('DELETE', '/api/people/ada/pin')).status, 200);
    from = pushed().length; const noPin = await pick(adaTv1, 'tvs-1', adaJf); assert.equal(noPin.status, 200); adaTv1 = noPin.body.AccessToken; await idle();
    assert.deepEqual(opens(), [{title: 'Your Profile Was Opened', body: 'On Den TV, in Den. Wasn’t you? Set a PIN in Connect.', open: '#/me/connect'}]);
    const openedKeys = sql(`SELECT key FROM notes_sent WHERE hub = '${hubId}' AND kind = 'opened'`).map(one => one.key); assert.ok(openedKeys.length >= 3 && new Set(openedKeys).size === openedKeys.length, openedKeys.join(', '));
    // 5. Signing a TV out of the circle altogether is whoever manages it: Ben (not a manager here) is refused; Ada, made a manager by whoever
    // runs the hub, is told once and may.
    assert.equal((await ben.ask('DELETE', `/api/circles/${den.id}/tvs/${ref2}`)).status, 403);
    from = pushed().length; assert.equal((await owner('POST', `/api/circles/${den.id}/managers`, {person: 'ada'})).status, 200); assert.equal((await owner('POST', `/api/circles/${den.id}/managers`, {person: 'ada'})).status, 200);
    assert.deepEqual(saidTo(from, 'Circle Manager'), [{title: 'Circle Manager', body: 'The hub’s manager made you a manager of Den. Open it under Connect to invite people or sign its devices out.', open: '#/me/connect'}], 'once');
    assert.deepEqual(shape((await denOf(guest)).tvs), [{id: ref2, name: 'Attic TV', app: 'AIOStreams', on: 'ben', onName: 'Benny', last: ['ada'], seen: 'yes'}, {id: ref1, name: 'Den TV', app: 'AIOStreams', on: 'ada', onName: 'Ada L', last: ['ada'], seen: 'yes'}], 'managing: when each was used, and who is on each now, by their chosen name');
    assert.ok(!JSON.stringify((await denOf(ben.ask)).tvs).includes('ada'), 'a member still never sees who else is on a TV');
    // Switch profile on a circle TV (learned:D-PE-11): whoever manages the circle, or whoever runs the hub, sends it back to its picker, as
    // their own Sign out on it would: still signed in to the circle, so they pick again without its password, and signed in everywhere else.
    // Ben, a member, may not; nor is he told.
    const benOwn = () => sql("SELECT id FROM devices WHERE person = 'ben' AND circle = '' ORDER BY id"), benHad = benOwn(), notes = () => sql(`SELECT count(*) AS n FROM notes_sent WHERE hub = '${hubId}'`);
    assert.equal((await ben.ask('POST', `/api/circles/${den.id}/picker/${ref2}`, {})).status, 403); assert.deepEqual(line('tvs-2').map(one => one.person), ['ben']);
    const backAt = async (ask, by) => {
      const notesHad = notes(); from = pushed().length;
      assert.equal((await ask('POST', `/api/circles/${den.id}/picker/${ref2}`, {})).status, 200, by); assert.deepEqual(line('tvs-2'), [], by);
      assert.deepEqual(sql(`SELECT circle, ref FROM circle_gates WHERE id = '${createHash('sha256').update(tv2Token).digest('hex')}'`), [{circle: den.id, ref: ref2}], by);
      const roster = await call('GET', '/AIOStreams/Users', undefined, tv2Token, 'tvs-2'); assert.equal(roster.status, 200, by); assert.match((await call('GET', '/Users/Me', undefined, tv2Token, 'tvs-2')).body.Id, /^circle-/, by);
      assert.equal((await ask('POST', `/api/circles/${den.id}/picker/${ref2}`, {})).status, 409, `${by}: at the picker already`);
      await idle(); assert.deepEqual(notes(), notesHad, `${by}: nobody is told`); assert.equal(pushed().length, from, `${by}: nothing is sent`);
      assert.equal(shape((await denOf(ask)).tvs).find(tv => tv.id === ref2).picker, true, by); assert.ok(Object.keys((await denOf(owner)).tvs.find(tv => tv.id === ref2).last).includes('ben'), `${by}: when it was last on him is kept`);
      const got = await pick(tv2Token, 'tvs-2', benJf); assert.equal(got.status, 200, `${by}: picked again with no circle password`); tv2Token = got.body.AccessToken;
      assert.deepEqual(line('tvs-2').map(one => [one.ref, one.person]), [[ref2, 'ben']], by);
    };
    await backAt(guest, 'a circle manager'); await backAt(owner, 'whoever runs the hub');
    assert.deepEqual(benOwn(), benHad, 'his own apps stay signed in');
    assert.equal((await guest('POST', `/api/circles/${den.id}/picker/nope`, {})).status, 404);
    assert.equal((await guest('DELETE', `/api/circles/${den.id}/tvs/${ref2}`)).status, 200); assert.deepEqual(line('tvs-2'), []);
    assert.equal((await call('GET', '/Users/Me', undefined, tv2Token, 'tvs-2')).status, 401, 'signed out of the circle'); assert.equal((await guest('DELETE', `/api/circles/${den.id}/tvs/${ref2}`)).status, 404);
    assert.deepEqual(sql(`SELECT count(*) AS n FROM circle_seen WHERE hub = '${hubId}' AND tv = '${ref2}'`), [{n: 0}]);
    // Rotate still signs every TV out.
    assert.equal((await guest('POST', `/api/circles/${den.id}/rotate`, {})).status, 200);
    assert.deepEqual(sql(`SELECT (SELECT count(*) FROM devices WHERE circle = '${den.id}') + (SELECT count(*) FROM circle_gates WHERE circle = '${den.id}') + (SELECT count(*) FROM circle_seen WHERE circle = '${den.id}') AS n`), [{n: 0}]);
    // 4. Removed from the hub: a circle the hub made stays the hub's (nothing handed down: Eli in it is not made its manager), and the TV on
    // Dee goes back to its picker; a circle Dee made passes to whoever has been in it longest (Ada, though Eli is first in its picker), told so.
    for (const [id, name] of [['dee', 'Dee'], ['eli', 'Eli']]) {assert.equal((await owner('PUT', `/api/people/${id}`, {...base, name})).status, 200); people.push(id);}
    const porch = (await owner('POST', '/api/circles', {name: 'Porch', members: ['dee', 'eli']})).body.circle; circles.push(porch.id); assert.equal(porch.owner, '#hub');
    assert.equal((await owner('POST', `/api/circles/${porch.id}/managers`, {person: 'dee'})).status, 200);
    const loft = 'tvs-loft'; circles.push(loft);
    sql(`INSERT INTO circles (hub, id, name, login, pass, owner, created) VALUES ('${hubId}', '${loft}', 'Loft', 'tvs-loft-login', 'x', 'dee', unixepoch());
      INSERT INTO circle_members (hub, circle, person, joined, position) VALUES ('${hubId}', '${loft}', 'dee', unixepoch() - 300, 1), ('${hubId}', '${loft}', 'ada', unixepoch() - 200, 2), ('${hubId}', '${loft}', 'eli', unixepoch() - 100, 0);
      INSERT INTO circle_managers (hub, circle, person, added) VALUES ('${hubId}', '${loft}', 'dee', unixepoch());
      INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, circle) VALUES ('tvs-dee-token', 'tvsdee0000000001', '${hubId}', 'dee', 'tvs-dee', 'AIOStreams', 'Porch TV', unixepoch(), unixepoch(), '${porch.id}')`);
    from = pushed().length; assert.equal((await owner('DELETE', '/api/people/dee')).status, 200); people.splice(people.indexOf('dee'), 1);
    assert.deepEqual(sql(`SELECT owner FROM circles WHERE hub = '${hubId}' AND id = '${porch.id}'`), [{owner: '#hub'}]); assert.deepEqual(sql(`SELECT person FROM circle_managers WHERE hub = '${hubId}' AND circle = '${porch.id}'`), []);
    assert.deepEqual(sql("SELECT circle, ref FROM circle_gates WHERE id = 'tvs-dee-token'"), [{circle: porch.id, ref: 'tvsdee0000000001'}]); assert.deepEqual(line('tvs-dee'), []);
    assert.deepEqual(sql(`SELECT owner FROM circles WHERE hub = '${hubId}' AND id = '${loft}'`), [{owner: 'ada'}]); assert.deepEqual(sql(`SELECT person FROM circle_managers WHERE hub = '${hubId}' AND circle = '${loft}'`), [{person: 'ada'}]);
    assert.deepEqual(saidTo(from, 'Circle Manager'), [{title: 'Circle Manager', body: 'You manage Loft now. Its last manager is no longer in the hub, and you’ve been in the circle longest, so it passed to you. Open it under Connect to invite people or sign its devices out.', open: '#/me/connect'}]);
    // The hub's circle with nobody left in it stays too.
    assert.equal((await owner('DELETE', `/api/circles/${porch.id}/members/eli`)).status, 200); assert.deepEqual(sql(`SELECT count(*) AS n FROM circles WHERE hub = '${hubId}' AND id = '${porch.id}'`), [{n: 1}]);
  } finally {
    await ben.ask('PUT', '/api/people/ben/alias', {name: ''}).catch(() => {});
    for (const id of circles) await owner('DELETE', `/api/circles/${id}`).catch(() => {});
    for (const id of people) await owner('DELETE', `/api/people/${id}`).catch(() => {});
    const value = one => one === null ? 'NULL' : typeof one === 'number' ? one : `'${String(one).replaceAll("'", "''")}'`;
    for (const row of had) sql(`INSERT OR IGNORE INTO devices (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(value).join(', ')})`);
    sql(`DELETE FROM person_pins WHERE hub = '${hubId}' AND person IN ('ada', 'ben'); ${adaPin ? `INSERT INTO person_pins (hub, person, pin, updated) VALUES ('${hubId}', 'ada', '${adaPin.pin}', ${adaPin.updated});` : ''} ${benPin ? `INSERT INTO person_pins (hub, person, pin, updated) VALUES ('${hubId}', 'ben', '${benPin.pin}', ${benPin.updated});` : ''}
      DELETE FROM devices WHERE device LIKE 'tvs-%'; DELETE FROM circle_gates WHERE device LIKE 'tvs-%' OR id = 'tvs-dee-token'; DELETE FROM attempts WHERE key LIKE 'circle-pin:%'; DELETE FROM notes_sent WHERE hub = '${hubId}'; DELETE FROM sessions WHERE id = '${ben.id}'`);
    restoreAttempts(); await guest('DELETE', '/api/push');
  }
});
test('two circle TVs that send the same device id are two lines: picks, switches and back to the picker reach only the TV doing them, and her own app with that id is apart from both (learned:D-PE-13)', async () => {
  const at = `/h/${hub.code}`, hubId = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0].id, restoreAttempts = givenBack();
  const jf = id => sql(`SELECT jf FROM people WHERE hub = '${hubId}' AND id = '${id}'`)[0].jf, adaJf = jf('ada'), benJf = jf('ben');
  const auth = (token, name) => ({authorization: `MediaBrowser Client="AIOStreams", Device="${name}", DeviceId="dup-tv"${token ? `, Token="${token}"` : ''}`});
  const call = async (method, path, body, token, name = 'TV') => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', ...auth(token, name)}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
  const pins = sql(`SELECT * FROM person_pins WHERE hub = '${hubId}' AND person IN ('ada', 'ben')`), had = sql("SELECT * FROM devices WHERE person = 'ada' AND circle = '' AND device NOT LIKE 'dup-%'");
  const circles = [];
  try {
    sql(`DELETE FROM attempts WHERE key LIKE 'ip:%'; DELETE FROM person_pins WHERE hub = '${hubId}' AND person IN ('ada', 'ben')`);
    const made = await owner('POST', '/api/circles', {name: 'Hall', members: ['ada', 'ben']}); assert.equal(made.status, 200); const hall = made.body.circle; circles.push(hall.id);
    const gate = async name => {const got = await call('POST', '/Users/AuthenticateByName', {Username: made.body.username, Pw: made.body.password}, undefined, name); assert.equal(got.status, 200); return got.body.AccessToken;};
    const pick = async (token, name, user) => {const got = await call('POST', '/AIOStreams/Token', {UserId: user}, token, name); assert.equal(got.status, 200, JSON.stringify(got.body)); return got.body.AccessToken;};
    const me = async (token, name) => {const got = await call('GET', '/Users/Me', undefined, token, name); return got.status === 200 ? got.body.Id : got.status;};
    const tvs = () => sql(`SELECT ref, person, name FROM devices WHERE hub = '${hubId}' AND circle = '${hall.id}' ORDER BY name`);
    // Her own app on the same device id, signed in before either TV.
    const ownApp = async () => {const got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="Test", Device="Phone", DeviceId="dup-tv"'}); assert.equal(got.status, 200); return got.body.AccessToken;};
    let phone = await ownApp();
    // 1. Two TVs sign in to the circle with one device id and pick different profiles: neither signs the other out.
    const den = await pick(await gate('Den TV'), 'Den TV', adaJf), attic = await pick(await gate('Attic TV'), 'Attic TV', benJf);
    assert.equal(await me(den, 'Den TV'), adaJf, 'the first TV is still on her'); assert.equal(await me(attic, 'Attic TV'), benJf);
    const lines = tvs(); assert.deepEqual(lines.map(one => [one.name, one.person]), [['Attic TV', 'ben'], ['Den TV', 'ada']]); assert.notEqual(lines[0].ref, lines[1].ref);
    const [atticRef, denRef] = lines.map(one => one.ref);
    assert.equal(sql(`SELECT count(*) AS n FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND circle = '' AND device = 'dup-tv'`)[0].n, 1, 'her own app stays'); assert.equal(await me(phone, 'Phone'), adaJf);
    // 2. A switch moves only its own TV: the attic TV to her, the den TV stays as it was; still one line each.
    assert.equal(await pick(attic, 'Attic TV', adaJf), attic, 'a switch keeps its own token');
    assert.deepEqual(tvs().map(one => [one.ref, one.person]), [[atticRef, 'ada'], [denRef, 'ada']]); assert.equal(await me(den, 'Den TV'), adaJf);
    assert.equal(await pick(attic, 'Attic TV', benJf), attic);
    // 3. Back to its picker and picked again there: the same TV, its own line and handle, the other untouched.
    assert.equal((await guest('DELETE', `/api/people/ada/devices/${denRef}`)).status, 200);
    assert.deepEqual(tvs().map(one => [one.ref, one.person]), [[atticRef, 'ben']]); assert.match(String(await me(den, 'Den TV')), /^circle-/, 'at its picker');
    const denAgain = await pick(den, 'Den TV', benJf);
    assert.deepEqual(tvs().map(one => [one.ref, one.person]), [[atticRef, 'ben'], [denRef, 'ben']], 'one line per TV'); assert.equal(await me(attic, 'Attic TV'), benJf); assert.equal(await me(denAgain, 'Den TV'), benJf);
    // 4. Her own app signing in again with the id never touches the circle's lines (a TV of the circle on Ben has the id, so her sign-in is
    // a line of its own and her earlier one stays: learned:D-PE-4); Quick Connect into the circle on a third TV with it is a line of its own.
    const before = phone; phone = await ownApp(); assert.equal(sql(`SELECT count(*) AS n FROM devices WHERE hub = '${hubId}' AND person = 'ada' AND circle = '' AND device = 'dup-tv'`)[0].n, 2); assert.equal(await me(before, 'Phone'), adaJf);
    assert.equal(tvs().length, 2); assert.equal(await me(attic, 'Attic TV'), benJf); assert.equal(await me(denAgain, 'Den TV'), benJf);
    assert.equal(await pick(attic, 'Attic TV', adaJf), attic);
    const started = await (await fetch(`${BASE}${at}/QuickConnect/Initiate`, {method: 'POST', headers: auth('', 'Porch TV')})).json();
    assert.equal((await owner('POST', '/api/people/ada/quick', {code: started.Code, circle: hall.id})).status, 200);
    const porch = await fetch(`${BASE}${at}/Users/AuthenticateWithQuickConnect`, {method: 'POST', headers: {'content-type': 'application/json', ...auth('', 'Porch TV')}, body: JSON.stringify({Secret: started.Secret})});
    assert.equal(porch.status, 200); const porchToken = (await porch.json()).AccessToken;
    assert.deepEqual(tvs().map(one => [one.name, one.person]), [['Attic TV', 'ada'], ['Den TV', 'ben'], ['Porch TV', 'ada']]);
    assert.equal(await me(attic, 'Attic TV'), adaJf, 'the TV on her with that id stays'); assert.equal(await me(porchToken, 'Porch TV'), adaJf); assert.equal(await me(phone, 'Phone'), adaJf);
  } finally {
    for (const id of circles) await owner('DELETE', `/api/circles/${id}`).catch(() => {});
    const value = one => one === null ? 'NULL' : typeof one === 'number' ? one : `'${String(one).replaceAll("'", "''")}'`;
    sql(`DELETE FROM devices WHERE device = 'dup-tv'; DELETE FROM circle_gates WHERE device = 'dup-tv'; DELETE FROM quick WHERE device = 'dup-tv'`);
    for (const row of had) sql(`INSERT OR IGNORE INTO devices (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(value).join(', ')})`);
    for (const row of pins) sql(`INSERT OR REPLACE INTO person_pins (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(value).join(', ')})`);
    restoreAttempts();
  }
});
test('audio and subtitle settings reach every AIOStreams user and configuration read, and overwrite what an app tries to save, while other configuration stays', async () => {
  const at = `/h/${hub.code}`, state = async () => (await owner('GET', '/api/state')).body.hub;
  const ada = async () => (await state()).people.find(person => person.id === 'ada'), restoreAttempts = givenBack();
  const put = async settings => {const p = await ada(); assert.equal((await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);};
  const had = await ada(); let device = 'config-tv';
  const fields = config => ({AudioLanguagePreference: config.AudioLanguagePreference, AudioLanguages: config.AudioLanguages, PlayDefaultAudioTrack: config.PlayDefaultAudioTrack, AudioTypes: config.AudioTypes,
    SubtitleLanguagePreference: config.SubtitleLanguagePreference, SubtitleLanguages: config.SubtitleLanguages, SubtitleTypes: config.SubtitleTypes, ListPreferredSubtitlesOnly: config.ListPreferredSubtitlesOnly,
    SubtitleMode: config.SubtitleMode, RememberAudioSelections: config.RememberAudioSelections, RememberSubtitleSelections: config.RememberSubtitleSelections});
  const original = {AudioLanguagePreference: 'OriginalLanguage', AudioLanguages: ['OriginalLanguage'], PlayDefaultAudioTrack: false, AudioTypes: ['main', 'description', 'commentary'],
    SubtitleLanguagePreference: 'eng', SubtitleLanguages: ['eng'], SubtitleTypes: ['normal', 'sdh', 'forced', 'signs'], ListPreferredSubtitlesOnly: true, SubtitleMode: 'Smart', RememberAudioSelections: false, RememberSubtitleSelections: false};
  try {
    await put({...had.settings, audioMode: 'original', subtitleMode: 'smart', languages: ['English'], subtitles: ['English']});
    const signed = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(signed.status, 200);
    const auth = `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${signed.body.AccessToken}"`, me = signed.body.User.Id;
    assert.deepEqual(fields(signed.body.User.Configuration), original);
    const ask = async (method, path, body) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: auth}, body: body === undefined ? undefined : JSON.stringify(body)}); return {status: got.status, body: await got.json().catch(() => null)};};
    assert.deepEqual(fields((await ask('GET', '/Users/Me')).body.Configuration), original);
    assert.deepEqual(fields((await ask('GET', `/Users/${me}`)).body.Configuration), original);
    assert.deepEqual(fields((await ask('GET', '/Users/Configuration')).body), original);
    const posted = {...original, AudioLanguagePreference: 'eng', AudioLanguages: ['eng'], PlayDefaultAudioTrack: true, SubtitleLanguagePreference: '', SubtitleLanguages: [], SubtitleTypes: ['signs', 'forced', 'sdh', 'normal'], AudioTypes: ['commentary', 'main', 'description'], ListPreferredSubtitlesOnly: false, SubtitleMode: 'Default', RememberAudioSelections: true, RememberSubtitleSelections: true, EnableNextEpisodeAutoPlay: false, DisplayMissingEpisodes: false};
    const saved = await ask('POST', '/Users/Configuration', posted); assert.equal(saved.status, 204);
    const held = playerOf('Ada L').configWrite; assert.deepEqual(fields(held), original); assert.equal(held.EnableNextEpisodeAutoPlay, false); assert.equal(held.DisplayMissingEpisodes, false, 'other settings stay as the app sent them');
    const readBack = await ask('GET', '/Users/Configuration'); assert.deepEqual(fields(readBack.body), original); assert.equal(readBack.body.EnableNextEpisodeAutoPlay, false); assert.equal(readBack.body.DisplayMissingEpisodes, false);
    // A nearer setting wins: her own languages and subtitles over the hub's.
    await put({...had.settings, audioMode: 'mine', languages: ['Japanese', 'English'], subtitleMode: 'always', subtitles: ['French', 'English']});
    const mine = fields((await ask('GET', '/Users/Me')).body.Configuration);
    assert.deepEqual(mine, {...original, AudioLanguagePreference: 'jpn', AudioLanguages: ['jpn', 'eng', 'OriginalLanguage'], SubtitleLanguagePreference: 'fre', SubtitleLanguages: ['fre', 'eng'], SubtitleMode: 'Always'});
    // The file's default audio and no subtitle languages: fall back to the audio languages for subtitles.
    await put({...had.settings, audioMode: 'file', languages: ['English'], subtitleMode: 'never', subtitles: []});
    const fileDefault = fields((await ask('GET', '/Users/Me')).body.Configuration);
    assert.deepEqual(fileDefault, {...original, AudioLanguagePreference: '', AudioLanguages: [], PlayDefaultAudioTrack: true, SubtitleLanguagePreference: 'eng', SubtitleLanguages: ['eng'], SubtitleMode: 'None'});
  } finally {
    const p = await ada(); await owner('PUT', '/api/people/ada', {name: p.name, groupId: p.groupId, rows: p.rows, settings: had.settings, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v});
    for (const table of ['devices']) sql(`DELETE FROM ${table} WHERE device = '${device}'`); restoreAttempts();
  }
});
// TEMPORARY, until 17 Dec 2026 (worker/front.ts, heardTracks): remove with it.
test('a play the app went on with after its last report (the 11 Dec case: a stop and a tick 7 s in, then 9 reads over 45 minutes) is one line with the tick: kept playing about N min without sending progress, marked as watched; without a tick, a line of its own, interest only; twice in a week, the app isn’t sending their progress; a report since starts the count again', async () => {
  const at = `/h/${hub.code}`, mac = 'MediaBrowser Client="Strand", Device="Mac", DeviceId="qs-mac"';
  const signed = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: mac}); assert.equal(signed.status, 200);
  const auth = `${mac}, Token="${signed.body.AccessToken}"`, me = signed.body.User.Id, MB = 1048576;
  const send = (method, path, body, ago, range) => fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: auth, 'x-test-ago': String(ago), ...(range ? {range} : {})}, body: body === undefined ? undefined : JSON.stringify(body)}).then(answer => answer.status);
  // (Each read's send is timed by the test's clock, so what the hub dated it is checked against that, never a reading taken reads
  // later: learned:L-TS-01.)
  const sentAt = {}, said = (item, ago) => sentAt[`${item}@${ago}`];
  const say = async (path, body, ago) => {await send('POST', path, body, ago); await idle();}, read = async (item, ago, n) => {const from = t(); await send('GET', `/Videos/${item}/stream.mkv?static=true`, undefined, ago, n ? `bytes=${n * 50 * MB}-` : 'bytes=0-65535'); sentAt[`${item}@${ago}`] = [from, t()]; await idle();};
  const tick = (item, ago) => say(`/Users/${me}/PlayedItems/${item}`, {}, ago), fetchOf = item => sql(`SELECT reads, after_reads, after_at, last, at FROM fetches WHERE item = '${item.replace(/-/g, '')}'`)[0];
  const t = () => Math.floor(Date.now() / 1000), dated = (at, [from, to], ago) => at >= from - ago - 1 && at <= to - ago;
  try {
    // E1: its file read, the play started, stopped 7 s in and ticked (Strand's Stopped and PlayedItems); then read 8 times more over 43 minutes
    // (the last 320 s ago: 43 min to the second, so the seconds the reads themselves take never round it to 44).
    await read('e1-ep', 3000, 0); await say('/Sessions/Playing', {ItemId: 'e1-ep', PositionTicks: 0}, 2995);
    await say('/Sessions/Playing/Stopped', {ItemId: 'e1-ep', PositionTicks: 7e7}, 2988); await tick('e1-ep', 2988);
    for (const [n, ago] of [2900, 2600, 2300, 2000, 1700, 1200, 700, 320].entries()) await read('e1-ep', ago, n + 1);
    // The next episode starts, and Strand ticks E1 again as it does.
    await say('/Sessions/Playing', {ItemId: 'e2-ep', PositionTicks: 0}, 31); await tick('e1-ep', 30);
    const e1 = fetchOf('e1-ep');
    assert.deepEqual([e1.reads, e1.after_reads], [9, 8], 'the read before its report is not one after it'); assert.ok(dated(e1.after_at, said('e1-ep', 2900), 2900) && dated(e1.last, said('e1-ep', 320), 320), JSON.stringify([e1, sentAt]));
    // E3: the same with no tick (its 5 s sitting too little to show): a line of its own. E4: read on after its stop, then reported again,
    // and read once more: the count starts again, and nothing shows.
    await read('e3-ep', 2500, 0); await say('/Sessions/Playing', {ItemId: 'e3-ep', PositionTicks: 0}, 2495); await say('/Sessions/Playing/Stopped', {ItemId: 'e3-ep', PositionTicks: 5e7}, 2490);
    for (const [n, ago] of [2400, 2100, 1800].entries()) await read('e3-ep', ago, n + 1);
    await read('e4-ep', 1500, 0); await say('/Sessions/Playing', {ItemId: 'e4-ep', PositionTicks: 0}, 1495); await say('/Sessions/Playing/Stopped', {ItemId: 'e4-ep', PositionTicks: 5e7}, 1490);
    for (const [n, ago] of [1400, 1300, 1100].entries()) await read('e4-ep', ago, n + 1);
    await say('/Sessions/Playing', {ItemId: 'e4-ep', PositionTicks: 900e7}, 1000); await read('e4-ep', 990, 9);
    assert.deepEqual([fetchOf('e3-ep').after_reads, fetchOf('e4-ep').after_reads], [3, 1]);
    // Activity: E1 and E3 each a play the app did not report, from the first read after its report; E1's ticked sitting is there (a ticked
    // sitting is never left out as too short; its second tick, nothing played, folds into it as it always has), E3's 5 s is not.
    const found = (await owner('GET', '/api/activity')).body, mine = list => (list ?? []).filter(row => /^e\d/i.test(row.item));
    assert.deepEqual(mine(found.unreported).map(row => [row.item, row.after, row.last - row.at]).sort(), [['e1ep', 1, e1.last - e1.after_at], ['e3ep', 1, fetchOf('e3-ep').last - fetchOf('e3-ep').after_at]]);
    assert.deepEqual(mine(found.sittings).filter(row => row.item !== 'e2-ep').map(row => [row.item, row.parts]), [['e1-ep', '0-7 marked']]);
    assert.deepEqual(mine(found.downloads), []);
    // On the page: one line for E1, its ticks the finish; E3's says only that it kept playing. Nothing of E4.
    const {linesOf} = await bundled("export {linesOf} from './src/activity';"), lines = linesOf(found, hub.code).filter(line => line.title === 'Quiet Strand' && !line.detail.includes('Episode 2'));
    assert.deepEqual(lines.map(line => line.detail), ['Season 1 · Episode 1 · kept playing about 43 min without sending progress · marked as watched', 'Season 1 · Episode 3 · kept playing about 10 min without sending progress']);
    // Interest only: E3 is played as interest, never watched or sent (nothing new in plays for it but its own 5 s report).
    assert.deepEqual(sql("SELECT position, scrobbled FROM plays WHERE item = 'e3-ep'"), [{position: 5, scrobbled: null}]);
    // Two such plays on the Mac this week: their app is said as stopping partway, to the manager, and to them.
    const state = (await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada');
    assert.deepEqual(state.silent, [{device: 'Strand · Mac', since: null, partway: true}]);
    const {needsOf} = await bundled("export {needsOf} from './src/data';");
    assert.deepEqual(needsOf([{id: 'ada', name: 'Ada', silent: state.silent}], [], Date.now(), []).map(need => [need.key, need.text]), [['silent Strand · Mac', 'Looks like they’re watching on Strand on Mac, but it stops sending their progress partway through. Ask them to check it’s up to date.']]);
    // One alone is no line.
    sql("UPDATE fetches SET after_reads = 0 WHERE item = 'e3ep'");
    assert.equal((await owner('GET', '/api/state')).body.hub.people.find(person => person.id === 'ada').silent, undefined);
  } finally {sql("DELETE FROM fetches WHERE item LIKE 'e_ep'; DELETE FROM sittings WHERE item LIKE 'e_-ep'; DELETE FROM plays WHERE item LIKE 'e_-ep'; DELETE FROM devices WHERE device = 'qs-mac'");}
});
test('one finished line (learned:D-MK-1): 80% of the listed length is finished in SQL and on Activity, 79.7% is stopped at 79%; Trakt is told the same line in percent', async () => {
  const {FINISHED_AT, FINISHED_PCT, PAUSED_MOST} = await bundled("export {FINISHED_AT, FINISHED_PCT, PAUSED_MOST} from './src/data';"), {FINISHED} = await bundled("export {FINISHED} from './worker/finished';");
  assert.deepEqual([FINISHED_AT, FINISHED_PCT, PAUSED_MOST], [0.8, 80, 79.99]);
  const hubId = sql('SELECT id FROM hubs')[0].id, t = Math.floor(Date.now() / 1000), row = (item, position) => `('${hubId}', 'ada', '${item}', 'Line ${item}', 'Movie', ${position}, 6000, ${t - 100})`;
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, updated) VALUES ${row('fl-80', 4800)}, ${row('fl-79', 4782)}, ${row('fl-89', 5340)}`);
  try {
    assert.deepEqual(sql(`SELECT item FROM plays WHERE item LIKE 'fl-%' AND ${FINISHED} ORDER BY item`).map(one => one.item), ['fl-80', 'fl-89']);
    const {linesOf} = await bundled("export {linesOf} from './src/activity';"), sitting = (item, position) => ({person: 'ada', item, started: t - 6000, title: `Line ${item}`, detail: 'Movie', position, duration: 6000, device: 'Test · TV', playing: 0, updated: t - 100, parts: `0-${position}`});
    const lines = linesOf({now: t, sittings: [sitting('fl-80', 4800), sitting('fl-79', 4782), sitting('fl-89', 5340)]}, hub.code);
    assert.deepEqual(lines.map(line => [line.title, line.detail, line.progress]).sort(), [['Line fl-79', 'Movie · stopped at 79%', 80], ['Line fl-80', 'Movie · finished', undefined], ['Line fl-89', 'Movie · finished', undefined]]);
  } finally {sql("DELETE FROM plays WHERE item LIKE 'fl-%'");}
});
test('a title with no listed length yet (learned:L-MK-02): Activity says where it stopped or paused as a time, never finished; a tick as one', async () => {
  const {linesOf} = await bundled("export {linesOf} from './src/activity';"), t = 1_800_000_000;
  const sitting = (item, fields) => ({person: 'ada', item, started: t - 9000, title: `Line ${item}`, detail: 'Episode', position: 2920, duration: 0, device: 'Test · TV', playing: 0, updated: t - 6000, parts: '0-2920', ...fields});
  const said = sittings => Object.fromEntries(linesOf({now: t, sittings}, hub.code).map(line => [line.title, [line.detail, line.parts, line.progress]]));
  assert.deepEqual(said([sitting('nl-stop', {}), sitting('nl-paused', {playing: 1, paused: 1, position: 1873, parts: '0-1873'}), sitting('nl-ticked', {parts: '0-2920 marked'}), sitting('nl-none', {position: 0, parts: '0-0'}),
    // With a length, as before: a bar, so no time for a pause; a share for a stop.
    sitting('nl-listed', {duration: 3000, playing: 1, paused: 1, position: 1873, parts: '0-1873'}), sitting('nl-listed-stop', {duration: 6000})]), {
    'Line nl-stop': ['Episode · stopped at 48:40', undefined, undefined], 'Line nl-paused': ['Episode · paused at 31:13', undefined, undefined], 'Line nl-ticked': ['Episode · marked as watched', undefined, undefined],
    'Line nl-none': ['Episode', undefined, undefined], 'Line nl-listed': ['Episode · paused', [[0, 1873 / 3000 * 100]], 62], 'Line nl-listed-stop': ['Episode · stopped at 49%', [[0, 2920 / 6000 * 100]], 49]});
});
test('where stops land (TEMPORARY, to 15 Jan 2027: worker/stops.ts): per hub, stops between 70% and 95% by band, kind, how they ended and what came next, counts only, the manager’s alone', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, t = Math.floor(Date.now() / 1000), counts = async () => {const got = await owner('GET', '/api/__report-stops'); assert.equal(got.status, 200); assert.deepEqual([got.body.from, got.body.to, got.body.until], ['2026-12-11', '2027-01-08', '2027-01-15']); return got.body.counts;};
  const was = await counts(), by = list => Object.fromEntries(list.map(({count, ...key}) => [JSON.stringify(key), count]));
  const play = (item, detail, duration, position) => `('${hubId}', 'ada', '${item}', 'Stops ${item}', '${detail}', ${position}, ${duration}, ${t}, 'show-st')`;
  const sat = (item, started, updated, position, playing, parts) => `('${hubId}', 'ada', '${item}', ${t - started}, 'Test · TV', ${position}, ${playing}, 0, 0, ${t - updated}, '${parts}')`;
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, updated, art) VALUES ${play('st-1', 'Season 1 · Episode 1', 2400, 2130)}, ${play('st-2', 'Season 1 · Episode 2', 2400, 2400)}, ${play('st-3', 'Season 1 · Episode 3', 2400, 2400)},
      ${play('st-4', 'Season 1 · Episode 4', 2400, 2400)}, ${play('st-5', 'Season 1 · Episode 5', 2400, 2050)}, ${play('st-6', 'Season 1 · Episode 6', 2400, 2050)}, ${play('st-f', 'Movie', 6000, 5500)};
    INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts) VALUES
      ${sat('st-1', 7200, 5400, 2130, 0, '0-2130')}, ${sat('st-2', 5300, 2900, 2400, 0, '0-2400')},
      ${sat('st-3', 6500, 4000, 1800, 1, '0-1800')}, ${sat('st-3', 3000, 2400, 2400, 0, '1800-2400')},
      ${sat('st-4', 6400, 4300, 2040, 0, '0-2040 marked')}, ${sat('st-5', 4200, 4100, 2050, 0, '2000-2050')}, ${sat('st-6', 3000, 60, 2050, 1, '0-2050')}, ${sat('st-f', 7000, 1000, 5500, 0, '0-5500')}`);
  try {
    const now = by(await counts()), before = by(was), added = Object.fromEntries(Object.entries(now).map(([key, n]) => [key, n - (before[key] ?? 0)]).filter(([, n]) => n));
    // Until 8 Jan: E1 at 88.75%, stopped, the next episode started within 30 minutes; E3 at 75%, gone quiet, carried on from there; the
    // film at 91.7%, stopped, under 7 days ago. Not counted: one the app ticked, one too short, one still under way, and the rest of the band.
    assert.deepEqual(added, Date.now() < Date.UTC(2027, 0, 8) ? {
      [JSON.stringify({band: '70-80', kind: 'episode', ended: 'quiet', then: 'carried on'})]: 1,
      [JSON.stringify({band: '80-90', kind: 'episode', ended: 'stopped', then: 'next episode'})]: 1,
      [JSON.stringify({band: '90-95', kind: 'film', ended: 'stopped', then: 'not known yet'})]: 1} : {});
    const answer = JSON.stringify((await owner('GET', '/api/__report-stops')).body);
    assert.ok(!/st-|Stops|ada/.test(answer), 'counts only');
    assert.equal((await guest('GET', '/api/__report-stops')).status, 403, 'the manager’s alone');
  } finally {sql("DELETE FROM sittings WHERE item LIKE 'st-%'; DELETE FROM plays WHERE item LIKE 'st-%'");}
});
test('a look at a person’s own server (TEMPORARY, to 15 Jan 2027: worker/look.ts): a show’s episodes, Continue Watching and Next Up as their server says, names and numbers only, read with the kept sign-in, GETs only, nothing written, the manager’s alone', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, t = Math.floor(Date.now() / 1000), home = playerOf('Ada L'), uuid = [...fake.homes].find(([, one]) => one === home)[0];
  // Her apps signed in at least once, so a sign-in is kept for her (as for anyone who played).
  assert.equal((await stranger('POST', `/h/${hub.code}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="Test", Device="TV", DeviceId="look-1"'})).status, 200);
  const ep = (n, data, runtime = 2400) => ({Id: `lk-${n}`, Name: `Look ${n}`, Type: 'Episode', SeriesName: 'Lookout Quay', SeriesId: 'show-look', ParentIndexNumber: 1, IndexNumber: n, ...(runtime ? {RunTimeTicks: runtime * 1e7} : {}), UserData: data});
  fake.look = {series: 'show-look',
    episodes: [ep(3, {Played: true, PlayedPercentage: 0, PlaybackPositionTicks: 0, PlayCount: 1, LastPlayedDate: '2026-12-10T21:00:00Z'}), ep(1, {Played: true, PlaybackPositionTicks: 0}),
      ep(2, {Played: false, PlayedPercentage: 41.5, PlaybackPositionTicks: 996 * 1e7, LastPlayedDate: '2026-12-09T20:00:00Z'}, 0)],
    resume: [{Id: 'film-other', Name: 'Other Film', Type: 'Movie', UserData: {PlaybackPositionTicks: 60 * 1e7}}, ep(2, {Played: false, PlayedPercentage: 41.5, PlaybackPositionTicks: 996 * 1e7}, 0)],
    nextUp: [ep(4, {Played: false}), {...ep(1, {}), Id: 'other-1', SeriesId: 'show-other', SeriesName: 'Elsewhere'}]};
  sql(`INSERT INTO plays (hub, person, item, title, detail, position, duration, updated, art) VALUES ('${hubId}', 'ada', 'lk-3', 'Lookout Quay', 'Season 1 · Episode 3', 2400, 2400, ${t - 10}, 'show-look'),
    ('${hubId}', 'ada', 'lk-old', 'Lookout Quay Again', 'Movie', 10, 100, ${t}, '')`);
  const kept = () => JSON.stringify([sql("SELECT kind, value FROM secrets WHERE owner = 'ada' ORDER BY kind"), sql("SELECT * FROM plays WHERE item LIKE 'lk-%' ORDER BY item"), sql("SELECT * FROM sittings WHERE item LIKE 'lk-%'"), sql("SELECT * FROM rows_cache WHERE person = 'ada' ORDER BY kind")]);
  try {
    await idle(); const before = kept(), signIns = fake.signIns, from = fake.asked.length;
    const got = await owner('GET', '/api/__look?person=Ada%20L&title=lookout%20quay');
    assert.equal(got.status, 200);
    const mine = fake.asked.slice(from).filter(call => call.includes(`/jellyfin/${uuid}/`));
    assert.deepEqual(mine.map(call => call.split(' ')[0]), ['GET', 'GET', 'GET', 'GET'], 'four reads of her server, and nothing else asked of it');
    assert.deepEqual({...got.body, asked: undefined}, {person: 'Ada L', title: 'Lookout Quay', kind: 'show', others: ['Lookout Quay Again'], server: 'their own', signedIn: true, asked: undefined, show: 'Lookout Quay',
      episodes: [
        {season: 1, episode: 1, name: 'Look 1', runTime: 2400, played: true, playedPercentage: null, position: 0, lastPlayed: null, playCount: null},
        {season: 1, episode: 2, name: 'Look 2', runTime: null, played: false, playedPercentage: 41.5, position: 996, lastPlayed: '2026-12-09T20:00:00Z', playCount: null},
        {season: 1, episode: 3, name: 'Look 3', runTime: 2400, played: true, playedPercentage: 0, position: 0, lastPlayed: '2026-12-10T21:00:00Z', playCount: 1}],
      continueWatching: {listed: 2, at: [{place: 2, season: 1, episode: 2, name: 'Look 2', runTime: null, played: false, playedPercentage: 41.5, position: 996, lastPlayed: null, playCount: null}]},
      nextUp: {listed: 2, at: [{place: 1, season: 1, episode: 4, name: 'Look 4'}]}, nextUpForShow: [{season: 1, episode: 4, name: 'Look 4'}]});
    assert.deepEqual(got.body.asked, {episodes: 200, continueWatching: 200, nextUp: 200, nextUpForShow: 200});
    // Names and numbers only: no id of a title, a setup or a server, no token, no address.
    const said = JSON.stringify(got.body); for (const secret of ['lk-', 'show-look', uuid, 'aiom-token', hubId, 'jellyfin', 'http']) assert.ok(!said.includes(secret), secret);
    // A name said whole wins over a newer one that holds it (above); said in part, the newest holding it, by her id as well.
    assert.deepEqual(['kind', 'title'].map(field => got.body[field]), ['show', 'Lookout Quay']);
    const film = (await owner('GET', '/api/__look?person=ada&title=lookout')).body; assert.deepEqual([film.kind, film.title, film.others], ['film', 'Lookout Quay Again', ['Lookout Quay']]);
    // Refused, it says so and signs in to nothing.
    fake.refuseAll = true;
    try {const refused = await owner('GET', '/api/__look?person=ada&title=lookout%20quay'); assert.deepEqual([refused.status, refused.body.refused, refused.body.asked], [200, true, {episodes: 401, continueWatching: 401, nextUp: 401, nextUpForShow: 401}]);}
    finally {fake.refuseAll = false;}
    assert.equal(fake.signIns, signIns, 'no new sign-in made'); assert.deepEqual([...new Set(fake.asked.slice(from).filter(call => call.includes(`/jellyfin/${uuid}/`)).map(call => call.split(' ')[0]))], ['GET'], 'only reads'); await idle(); assert.equal(kept(), before, 'nothing written');
    assert.equal((await owner('GET', '/api/__look?person=nobody&title=lookout')).status, 404);
    assert.equal((await owner('GET', '/api/__look?person=ada&title=nothing-called-this')).status, 404);
    assert.equal((await guest('GET', '/api/__look?person=ada&title=lookout')).status, 403, 'the manager’s alone, not Ada’s own sign-in');
  } finally {delete fake.look; sql("DELETE FROM plays WHERE item LIKE 'lk-%'");}
});
test('Continue Watching, Next Up and Upcoming on a person’s Home (learned:D-HM-4): as their own server has them now, read with the kept sign-in only when asked, three GETs, nothing written; their own, or the manager’s for anyone in the hub', async () => {
  const home = playerOf('Ada L'), uuid = [...fake.homes].find(([, one]) => one === home)[0];
  // Her apps signed in at least once, so a sign-in is kept for her.
  assert.equal((await stranger('POST', `/h/${hub.code}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: 'MediaBrowser Client="Test", Device="TV", DeviceId="rows-1"'})).status, 200);
  const ep = (n, data, runtime = 2400) => ({Id: `fr-${n}`, Name: `Row ${n}`, Type: 'Episode', SeriesName: 'Harbour Lights', SeriesId: 'show-rows', ParentIndexNumber: 1, IndexNumber: n, ...(runtime ? {RunTimeTicks: runtime * 1e7} : {}), UserData: data});
  fake.look = {series: 'show-rows', episodes: [],
    resume: [{Id: 'film-rows', Name: 'Quiet Film', Type: 'Movie', RunTimeTicks: 6000 * 1e7, UserData: {PlaybackPositionTicks: 65 * 1e7}}, ep(2, {PlaybackPositionTicks: 996 * 1e7}, 0), {Id: 'no-name', Type: 'Movie'}],
    nextUp: [ep(4, {Played: false})], upcoming: [{...ep(1, {Played: false}), Id: 'fr-s2', ParentIndexNumber: 2, Name: 'Return', PremiereDate: '2027-01-08T00:00:00.0000000Z'}]};
  const kept = () => JSON.stringify([sql("SELECT kind, value FROM secrets WHERE owner = 'ada' ORDER BY kind"), sql("SELECT count(*) AS n FROM plays"), sql("SELECT count(*) AS n FROM rows_cache")]);
  try {
    await idle(); const before = kept(), signIns = fake.signIns, from = fake.asked.length, mine = () => fake.asked.slice(from).filter(call => call.includes(`/jellyfin/${uuid}/`));
    const want = {signedIn: true, continueWatching: [{name: 'Quiet Film', at: 65, runTime: 6000, art: 'film-rows'}, {name: 'Harbour Lights', season: 1, episode: 2, title: 'Row 2', at: 996, art: 'show-rows'}],
      nextUp: [{name: 'Harbour Lights', season: 1, episode: 4, title: 'Row 4', runTime: 2400, art: 'show-rows'}],
      upcoming: [{name: 'Harbour Lights', season: 2, episode: 1, title: 'Return', runTime: 2400, out: '2027-01-08', art: 'show-rows'}]};
    const got = await owner('GET', '/api/firstrows?person=ada');
    assert.deepEqual([got.status, got.body], [200, want], 'a film by its name, an episode by its show, its picture the show’s, the day an upcoming one comes out; one with no name left out');
    assert.deepEqual(mine().map(call => call.split(' ')[0]), ['GET', 'GET', 'GET'], 'three reads of her server, nothing else asked of it');
    // No token, address or setup in the answer.
    const said = JSON.stringify(got.body); for (const secret of [uuid, 'aiom-token', 'jellyfin', 'http']) assert.ok(!said.includes(secret), secret);
    // Her own page reads her own, whoever it names.
    assert.deepEqual((await guest('GET', '/api/firstrows')).body, want);
    assert.deepEqual((await guest('GET', '/api/firstrows?person=ben')).body, want, 'only ever her own');
    // Refused, it says so and signs in to nothing.
    fake.refuseAll = true;
    try {assert.deepEqual((await owner('GET', '/api/firstrows?person=ada')).body, {signedIn: true, refused: true, continueWatching: null, nextUp: null, upcoming: null});}
    finally {fake.refuseAll = false;}
    // One whose apps never signed in through the hub: nothing kept, nothing read.
    const never = sql("SELECT id FROM people p WHERE NOT EXISTS (SELECT 1 FROM secrets s WHERE s.hub = p.hub AND s.owner = p.id AND s.kind IN ('upstream', 'upstream-aiom')) LIMIT 1")[0]?.id;
    if (never) assert.deepEqual((await owner('GET', `/api/firstrows?person=${never}`)).body, {signedIn: false, continueWatching: null, nextUp: null, upcoming: null});
    assert.equal(fake.signIns, signIns, 'no new sign-in made'); assert.deepEqual([...new Set(mine().map(call => call.split(' ')[0]))], ['GET'], 'only reads'); await idle(); assert.equal(kept(), before, 'nothing written');
    // Her server not read just then: a list stands in from the copy her apps' own asks left (worker/kept.ts, keptLists), with when it
    // was made; where she got to is the hub's own record since, and one she finished since is no longer under way. Never one show's
    // Next Up or one library's list, nor a copy made under another setup.
    const at = Date.now() - 2 * 3600_000, ago = Math.floor(at / 1000), copy = (id, ask, items, when = at, setup = 's.value') => `INSERT INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, body, down, acts)
      SELECT p.hub, p.id, '${id}', '${ask}', 'test', 0, 0, ${setup === 's.value' ? 'substr(s.value, 4, 16)' : `'${setup}'`}, coalesce(json_extract(p.data, '$.settings.limit'), json_extract(g.data, '$.settings.limit'), json_extract(h.data, '$.defaults.limit'), 'all'), 2, ${when}, ${when}, 'h', ${items.length}, '${JSON.stringify({Items: items, TotalRecordCount: items.length}).replace(/'/g, "''")}', 1, 1
      FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom' WHERE p.id = 'ada'`;
    const film = {Id: 'cw-film', Name: 'Quiet Film', Type: 'Movie', RunTimeTicks: 6000 * 1e7, UserData: {PlaybackPositionTicks: 65 * 1e7}};
    sql(`DELETE FROM kept WHERE person = 'ada' AND id LIKE 'cw-%'`); const voided = sql("SELECT hub, person, void FROM kept_people WHERE person IN ('ada', '')");
    sql("UPDATE kept_people SET void = 0 WHERE person IN ('ada', '')"); // (copies let go earlier in this run would hide these)
    sql(copy('cw-resume', '/UserItems/Resume?Limit=20', [film, {...ep(2, {PlaybackPositionTicks: 996 * 1e7}), Id: 'cw-ep2'}, {...ep(3, {PlaybackPositionTicks: 30 * 1e7}), Id: 'cw-ep3'}]));
    sql(copy('cw-show', '/Shows/NextUp?Limit=1&SeriesId=show-rows', [ep(9, {Played: false})], Date.now() - 60_000));
    sql(copy('cw-lib', '/UserItems/Resume?ParentId=0123456789abcdef0123456789abcdef', [ep(7, {})], Date.now() - 60_000));
    sql(copy('cw-soon', '/Shows/Upcoming?Limit=20', [{...ep(1, {Played: false}), Id: 'cw-s2', ParentIndexNumber: 2, Name: 'Return', PremiereDate: '2027-01-08T00:00:00.0000000Z'}]));
    sql(copy('cw-other', '/Shows/Upcoming?Limit=30', [ep(8, {})], Date.now() - 60_000, 'another-setup00'));
    sql(`INSERT INTO plays (hub, person, item, title, position, duration, updated) SELECT hub, id, 'cw-ep2', 'Harbour Lights', 1200, 2400, ${ago + 60} FROM people WHERE id = 'ada'`);
    sql(`INSERT INTO plays (hub, person, item, title, position, duration, updated) SELECT hub, id, 'cw-ep3', 'Harbour Lights', 2400, 2400, ${ago + 60} FROM people WHERE id = 'ada'`);
    fake.refuseAll = true;
    try {
      const stood = (await owner('GET', '/api/firstrows?person=ada')).body;
      assert.deepEqual(stood, {signedIn: true, refused: true, continueWatching: [{name: 'Quiet Film', at: 65, runTime: 6000, art: 'cw-film'}, {name: 'Harbour Lights', season: 1, episode: 2, title: 'Row 2', at: 1200, runTime: 2400, art: 'show-rows'}],
        nextUp: null, upcoming: [{name: 'Harbour Lights', season: 2, episode: 1, title: 'Return', runTime: 2400, out: '2027-01-08', art: 'show-rows'}], kept: {continueWatching: at, upcoming: at}},
        'the copies of the whole lists, with when they were made; her place from the hub’s own record; the one finished since gone; not one show’s, one library’s or another setup’s');
      // A copy older than AGE (3 days), or let go since, never stands in.
      sql(`UPDATE kept SET at = ${Date.now() - 4 * 86400_000} WHERE person = 'ada' AND id = 'cw-soon'`);
      assert.equal((await owner('GET', '/api/firstrows?person=ada')).body.upcoming, null, 'too old');
      sql(`INSERT INTO kept_people (hub, person, void) SELECT hub, id, ${Date.now()} FROM people WHERE id = 'ada' ON CONFLICT (hub, person) DO UPDATE SET void = excluded.void`);
      assert.deepEqual((await owner('GET', '/api/firstrows?person=ada')).body, {signedIn: true, refused: true, continueWatching: null, nextUp: null, upcoming: null}, 'let go');
    } finally {fake.refuseAll = false; sql(`DELETE FROM kept WHERE person = 'ada' AND id LIKE 'cw-%'; DELETE FROM plays WHERE item IN ('cw-ep2', 'cw-ep3'); DELETE FROM kept_people WHERE person = 'ada' AND ${voided.some(was => was.person === 'ada') ? 0 : 1}`);
      for (const was of voided) sql(`UPDATE kept_people SET void = ${was.void} WHERE hub = '${was.hub}' AND person = '${was.person}'`);}
    // Read as it should be, her server's own answer is shown, and no copy is said.
    assert.deepEqual((await owner('GET', '/api/firstrows?person=ada')).body, want);
    assert.equal((await owner('GET', '/api/firstrows?person=nobody')).status, 404);
    assert.equal((await owner('GET', '/api/firstrows')).status, 400);
  } finally {delete fake.look;}
});
test('the setups left behind, as leaving() weighs them (TEMPORARY, to 15 Jan 2027: worker/look.ts, left=1): owner by name, kind, host, dates, tries and flags, the branch that holds each, never a uuid or password, nothing written, the manager’s alone', async () => {
  const hubId = sql('SELECT id FROM hubs')[0].id, time = Math.floor(Date.now() / 1000), was = sql(`SELECT data FROM hubs WHERE id = '${hubId}'`)[0].data;
  // Sealed as the hub seals (tests/local.vars, VAULT_KEY), so the Worker opens them as its own.
  const vault = createHash('sha256').update('local-test-vault-key').digest(), seal = (where, value) => {const iv = randomBytes(12), shut = createCipheriv('aes-256-gcm', vault, iv); shut.setAAD(Buffer.from(where)); const data = Buffer.concat([shut.update(JSON.stringify(value)), shut.final()]); return `v1.${Buffer.concat([iv, data, shut.getAuthTag()]).toString('base64url')}`;};
  const put = (owner, uuid, value) => sql(`INSERT INTO secrets (hub, owner, kind, value) VALUES ('${hubId}', '${owner}', 'left:${uuid}', '${seal(`${hubId}/${owner}/left:${uuid}`, {uuid, password: `pw-${uuid}`, tries: 0, ...value})}')`);
  const NEXT = 'http://next-home.example', OLD = 'http://old-home.example';
  put('#hub', 'lf-hub-0000', {at: OLD, kind: 'catalogs', since: time - 86_400, next: time + 3600, tries: 1});
  put('ada', 'lf-held-000', {at: OLD, kind: 'aiom', since: time - 86_400, next: 0, hold: true, read: true});
  put('ada', 'lf-next-000', {at: NEXT, kind: 'aiom', since: time - 86_400, next: 0});
  put('ada', 'lf-due-0000', {at: OLD, kind: 'aiom', since: time - 40 * 86_400, next: 0, tries: 31, late: time - 9 * 86_400});
  put('gone-person', 'lf-gone-000', {at: OLD, kind: 'aiom', since: time - 86_400, next: 0, hold: true, password: '', uuid: '', gaveUp: time - 3600});
  sql(`UPDATE hubs SET data = json_set(data, '$.homesAlso', json('[{"url": "${NEXT}"}]')) WHERE id = '${hubId}'`);
  try {
    const before = JSON.stringify(sql("SELECT owner, kind, value FROM secrets WHERE kind LIKE 'left:%' ORDER BY owner, kind")), got = await owner('GET', '/api/__look?left=1');
    assert.equal(got.status, 200);
    assert.deepEqual([got.body.homesListed, got.body.listIncludesInUse, got.body.nextHome], [['next-home.example'], false, 'next-home.example']);
    const mine = got.body.setups.filter(one => one.host === 'old-home.example' || one.host === 'next-home.example').map(({since, next, late, gaveUp, ...rest}) => ({...rest, dated: [since, next, late, gaveUp].map(one => one === null ? null : typeof one)}));
    assert.deepEqual(mine, [
      {owner: 'hub', kind: 'catalogs', host: 'old-home.example', tries: 1, hold: false, read: false, here: false, holding: 'notYet', dated: ['string', 'string', null, null]},
      {owner: 'Ada L', kind: 'aiom', host: 'old-home.example', tries: 31, hold: false, read: false, here: true, holding: 'due', dated: ['string', null, 'string', null]},
      {owner: 'Ada L', kind: 'aiom', host: 'old-home.example', tries: 0, hold: true, read: true, here: true, holding: 'hold', dated: ['string', null, null, null]},
      {owner: 'Ada L', kind: 'aiom', host: 'next-home.example', tries: 0, hold: false, read: false, here: true, holding: 'due', dated: ['string', null, null, null]},
      {owner: '(no longer in the hub)', kind: 'aiom', host: 'old-home.example', tries: 0, hold: true, read: false, here: false, holding: 'gaveUp', dated: ['string', null, null, 'string']}]);
    const said = JSON.stringify(got.body); for (const secret of ['lf-', 'pw-', 'password', 'uuid', hubId, 'http']) assert.ok(!said.includes(secret), secret);
    assert.equal(JSON.stringify(sql("SELECT owner, kind, value FROM secrets WHERE kind LIKE 'left:%' ORDER BY owner, kind")), before, 'nothing written');
    assert.equal((await guest('GET', '/api/__look?left=1')).status, 403, 'the manager’s alone');
  } finally {sql(`DELETE FROM secrets WHERE kind LIKE 'left:lf-%'; UPDATE hubs SET data = '${was.replaceAll("'", "''")}' WHERE id = '${hubId}'`);}
});
test('the hub’s daily budget is a cap: at it, everyone’s new plays wait for the reset, whatever is left of their own share, browsing still answers; Add 10% today for the hub lets plays through; the reset clears it; no budget, no cap', async () => {
  sql('DELETE FROM requests; DELETE FROM requests_people'); await vars({});
  const at = `/h/${hub.code}`, {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0], day = new Date().toISOString().slice(0, 10), yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const {inAbout, untilReset} = await bundled("export {inAbout, untilReset} from './src/data';");
  const spent = () => ['Today’s limit is reached.', `Back ${inAbout(untilReset(Date.now() / 1000))}.`], LIMIT = `${BASE}/api/limit.mp4`;
  let devices = 0;
  const ada = async () => {const device = `cap-${++devices}`, got = await stranger('POST', `${at}/Users/AuthenticateByName`, {Username: 'ada-l', Pw: player}, {authorization: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}"`}); assert.equal(got.status, 200); return {auth: `MediaBrowser Client="Test", Device="TV", DeviceId="${device}", Token="${got.body.AccessToken}"`, me: got.body.User.Id};};
  const ask = async (app, method, path, body, headers = {}) => {const got = await fetch(`${BASE}${at}${path}`, {method, headers: {'content-type': 'application/json', authorization: app.auth, ...headers}, body: body === undefined ? undefined : JSON.stringify(body)}); const text = await got.text(); let json = null; try {json = JSON.parse(text);} catch {/* not json */} return {status: got.status, body: json};};
  const versions = async app => (await ask(app, 'POST', `/Items/film-gate/PlaybackInfo?UserId=${app.me}`, {DeviceProfile: {}})).body.MediaSources;
  const plays = async app => assert.deepEqual((await versions(app)).map(source => source.Name).sort(), ['1080p', '2160p']);
  const gated = async app => {const sources = await versions(app); assert.equal(sources.length, 1); assert.deepEqual([sources[0].Name, sources[0].Path], [spent().join('\n'), LIMIT]);};
  const state = async () => (await owner('GET', '/api/state')).body.hub;
  const hubAt = async (budget, dailyShare) => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, budget, defaults: {...h.defaults, dailyShare}, order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  const total = () => sql(`SELECT coalesce(sum(count), 0) AS n FROM requests WHERE day = '${day}' AND hub = '${id}'`)[0].n;
  const used = n => sql(`DELETE FROM requests WHERE hub = '${id}'; INSERT INTO requests (day, hub, app, count) VALUES ('${day}', '${id}', 'Odin', ${n})`);

  // A budget of 1,000, and everyone's own share all of it: under the budget, plays go on. A small budget (under 2,000) counts every
  // request of the hub's apps as one, whatever the one-in-twenty coin says, as the Today card shows it.
  await hubAt(1000, 100); used(0);
  let app = await ada(); await plays(app); await idle(); const was = total();
  for (let n = 0; n < 5; n++) assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/film-9`, undefined, {'x-test-every': '20', 'x-test-toss': '0.9'})).status, 200);
  await idle(); assert.equal(total(), was + 5, 'counted exactly');
  // At the budget: Ada, far under her own share, meets the same gate and clip as someone past their limit; browsing still answers.
  used(1000); app = await ada();
  await gated(app); await idle();
  assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/film-9`)).status, 200);
  assert.equal(sql(`SELECT coalesce(sum(count), 0) AS n FROM requests_people WHERE day = '${day}' AND person = 'ada'`)[0].n < 100, true, 'far under her own');
  // The manager's page: the hub reached it (Needs a look's hub line), no one is past their own; a person's page says none of it.
  const capped = await state(); assert.equal(capped.reached, true); assert.ok(capped.people.every(one => !one.over));
  const hers = (await guest('GET', '/api/state')).body.hub; assert.deepEqual([hers.reached, hers.today], [undefined, undefined]);
  // Add 10% today for the hub, the manager's alone: a tenth of the budget more, for today only, as often as asked; plays go on at once.
  assert.equal((await guest('POST', '/api/hub/extra', {})).status, 403);
  // (`used`: the hub's count today, said in place on the page: at least the 1,000 put there.)
  const {used: counted, ...gave} = (await owner('POST', '/api/hub/extra', {})).body; assert.deepEqual(gave, {added: 100, extra: 100, budget: 1000}); assert.ok(counted >= 1000, `used ${counted}`);
  await plays(app); const bumped = await state(); assert.deepEqual([bumped.reached, bumped.today.extra], [undefined, 100]);
  used(1100); await gated(await ada());
  const {used: again, ...more} = (await owner('POST', '/api/hub/extra', {})).body; assert.deepEqual(more, {added: 100, extra: 200, budget: 1000}); assert.ok(again >= 1100, `used ${again}`); await plays(app);
  // The reset: today's count and what was added become yesterday's; neither counts today.
  used(1300); await gated(await ada());
  sql(`UPDATE requests SET day = '${yesterday}' WHERE hub = '${id}'; UPDATE requests_people SET day = '${yesterday}' WHERE hub = '${id}'`);
  await plays(await ada()); const reset = await state(); assert.deepEqual([reset.reached, reset.today.extra], [undefined, undefined]);
  // Above 2,000 the hub's count is the one in twenty again.
  await hubAt(5000, 100); app = await ada(); await idle(); const before = total();
  for (let n = 0; n < 4; n++) assert.equal((await ask(app, 'GET', `/Users/${app.me}/Items/film-9`, undefined, {'x-test-every': '20', 'x-test-toss': n % 2 ? '0.9' : '0'})).status, 200);
  await idle(); assert.equal(total(), before + 40, 'two of four picked, each as twenty');
  // No budget: no cap, however many.
  await hubAt(0, 0); used(1_000_000); await plays(await ada()); assert.equal((await state()).reached, undefined);
  const none = await owner('POST', '/api/hub/extra', {}); assert.equal(none.status, 400); assert.match(none.body.message, /no daily budget/);

  for (let n = 1; n <= devices; n++) sql(`DELETE FROM devices WHERE device = 'cap-${n}'`);
  sql('DELETE FROM requests; DELETE FROM requests_people');
});
test('what a daily limit buys is said in hours of watching: the hub’s own requests per hour of watching over its last week, on the days with both, or 400 an hour with under three hours watched', async () => {
  sql('DELETE FROM requests_people');
  const {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0], dayOf = n => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const at = (n, hours) => Date.parse(`${dayOf(n)}T00:00:00Z`) / 1000 + hours * 3600, rate = async (who = owner) => (await who('GET', '/api/state')).body.hub.perHour;
  const sitting = (n, item, from, to, idle = 0, undone = 0) => `('${id}', 'ada', '${item}', ${at(n, from)}, ${at(n, to)}, ${idle}, ${undone})`;
  assert.equal(await rate(), 400, 'nothing to go on');
  // Three days ago: 2,000 requests (Ada's and Ben's together) and two hours watched. Under three hours on record: still 400.
  sql(`INSERT INTO requests_people (day, hub, person, count) VALUES ('${dayOf(3)}', '${id}', 'ada', 1500), ('${dayOf(3)}', '${id}', 'ben', 500)`);
  sql(`INSERT INTO sittings (hub, person, item, started, updated, idle, undone) VALUES ${sitting(3, 'rate-1', 1, 3)}`);
  assert.equal(await rate(), 400);
  // Four days ago: 1,000 requests, and a sitting two hours long that sat paused for half an hour of it. 3,000 over 3.5 hours.
  sql(`INSERT INTO requests_people (day, hub, person, count) VALUES ('${dayOf(4)}', '${id}', 'ada', 1000)`);
  sql(`INSERT INTO sittings (hub, person, item, started, updated, idle, undone) VALUES ${sitting(4, 'rate-2', 20, 22, 1800)}`);
  assert.equal(await rate(), Math.round(3000 / 3.5));
  // A day with watching and no requests, one with requests and no watching, a tick taken back and anything older than the week
  // change nothing. The same number for a person on the hub.
  sql(`INSERT INTO requests_people (day, hub, person, count) VALUES ('${dayOf(6)}', '${id}', 'ada', 9999), ('${dayOf(7)}', '${id}', 'ada', 500)`);
  sql(`INSERT INTO sittings (hub, person, item, started, updated, idle, undone) VALUES ${[sitting(5, 'rate-3', 1, 6), sitting(3, 'rate-4', 10, 15, 0, 1), sitting(7, 'rate-5', 1, 9)].join(', ')}`);
  assert.equal(await rate(), 857); assert.equal(await rate(guest), 857);
  sql("DELETE FROM requests_people; DELETE FROM sittings WHERE item LIKE 'rate-%'");
});
/* Today's pace (worker/requests.ts, paceOf; learned:D-CO-4): where the day ends if the rest of it goes as the hub's recent days went, hour
   by hour, and when it passes the day's limit. */
test('today’s pace follows the hub’s own day hour by hour: an evening-heavy week says a quiet afternoon ends far higher than a straight line would, and when it runs out; nothing before enough of the day; a straight line while there is little history', async () => {
  const {shapeOf, doneBy, paceOf, HOURS, PACE_ENOUGH} = await bundled("export {shapeOf, doneBy, paceOf, HOURS, PACE_ENOUGH} from './worker/requests';"), {paceSaid} = await bundled("export {paceSaid} from './src/data';");
  // A day as the hub counted it: `hours` by UTC hour, its count the same unless said.
  const dayOf = (day, hours, n = hours.reduce((all, one) => all + one, 0)) => ({day, n, ...Object.fromEntries(HOURS.map((hour, at) => [hour, hours[at]]))});
  // Evenings: 30 an hour to noon, 65 an hour to 18:00, 375 an hour after; 3,000 a day.
  const evening = Array.from({length: 24}, (_, hour) => hour < 12 ? 30 : hour < 18 ? 65 : 375), week = ['2026-12-19', '2026-12-20', '2026-12-21'].map(day => dayOf(day, evening));
  const shape = shapeOf(week), start = Date.parse('2026-12-22T00:00:00Z'), at = hours => start + hours * 3600_000, near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(shape.reduce((all, one) => all + one, 0), 1)); assert.ok(near(shape[20], 375 / 3000));
  assert.ok(near(doneBy(shape, 18 * 3600), 0.25)); assert.ok(near(doneBy(shape, 18.5 * 3600), 0.25 + 0.125 / 2));
  // At noon only 12% of a usual day is done: too little to say anything, whatever the count.
  assert.equal(paceOf(shape, 2000, 10_000, at(12)), null); assert.ok(PACE_ENOUGH > 0.12);
  // At 18:00, 3,000 so far is a quarter of a usual day: the day ends near 12,000, where a straight line from 00:00 UTC says 4,000. Past a
  // limit of 10,000 it runs out once five sixths of a usual day is done, at 22:40, in about 5 hours (4 h 40 min, to the nearest hour).
  const busy = paceOf(shape, 3000, 10_000, at(18)); assert.equal(busy.end, 12_000); assert.ok(Math.abs(busy.out - at(22 + 40 / 60) / 1000) <= 1, JSON.stringify(busy));
  assert.equal(paceSaid(busy.out, at(18) / 1000), 'At today’s pace, it runs out in about 5 hours.'); assert.equal(paceSaid(busy.out, at(22) / 1000), 'At today’s pace, it runs out in under an hour.');
  // Under the limit: where it ends, and no moment. Already at it: no moment either (the hub reached it; Needs a look says so).
  assert.deepEqual(paceOf(shape, 3000, 20_000, at(18)), {end: 12_000, out: null}); assert.deepEqual(paceOf(shape, 10_000, 10_000, at(18)), {end: 40_000, out: null});
  // Add 10% today counts: the limit is the budget and what was added (11,000 and 1,100), and past 12,000 it no longer runs out.
  assert.ok(paceOf(shape, 3000, 11_000, at(18)).out > 0); assert.deepEqual(paceOf(shape, 3000, 11_000 + 1100, at(18)), {end: 12_000, out: null});
  // No budget: where it ends, never a moment.
  assert.deepEqual(paceOf(shape, 3000, 0, at(18)), {end: 12_000, out: null}); assert.equal(paceOf(shape, 0, 10_000, at(18)), null);
  // Days that say nothing of the shape are left out: one counted before the hours were kept (its hours hold little of its count), one
  // with too few counted. With no days at all the shape is a straight line.
  const flat = shapeOf([]); assert.ok(flat.every(one => near(one, 1 / 24)));
  assert.deepEqual(shapeOf([...week, dayOf('2026-12-18', evening.map(one => one / 3), 5000), dayOf('2026-12-17', evening.map(() => 5))]), shape);
  assert.deepEqual(shapeOf([dayOf('2026-12-18', evening.map(() => 0), 5000)]), flat);
  // Little history: each of the three days missing counts as an even day. A new hub at 06:00 is a quarter done, and 1,000 so far ends
  // near 4,000; at 03:00 an eighth, too little. One evening day moves it a third of the way to its own shape.
  const fresh = paceOf(flat, 1000, 3000, at(6)); assert.equal(fresh.end, 4000); assert.ok(Math.abs(fresh.out - at(18) / 1000) <= 1, JSON.stringify(fresh)); assert.equal(paceOf(flat, 1000, 3000, at(3)), null);
  const one = shapeOf([week[0]]); assert.ok(near(one[20], (375 / 3000 + 2 / 24) / 3)); assert.ok(near(doneBy(one, 18 * 3600), (0.25 + 2 * 18 / 24) / 3));
});
test('Today’s pace on the manager’s page: each counted request adds to its UTC hour too, the hub’s own last days give the shape, Add 10% today counts, a person sees none of it', async () => {
  sql('DELETE FROM requests; DELETE FROM requests_people'); await offMidnight(300);
  const {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0], dayOf = n => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10), hour = () => new Date().getUTCHours();
  const state = async (who = owner) => (await who('GET', '/api/state')).body.hub, hubAt = async budget => {const h = await state(); assert.equal((await owner('PUT', '/api/hub', {...h, budget, order: h.groups.map(one => one.id), v: h.v})).status, 200);};
  // A counted request goes on its hour's column as on the day's count, in the same row.
  const had = (await state()).budget, was = hour(); await idle();
  const now = hour(), row = sql(`SELECT count, ${[...new Set([was, now])].map(at => `h${at}`).join(' + ')} AS hours FROM requests WHERE day = '${dayOf(0)}' AND hub = '${id}' AND app = 'site'`)[0];
  assert.ok(row.count > 0 && row.hours === row.count, JSON.stringify(row));
  // Three days before today, each half before this hour and half after it, none in it: by now half a usual day is done. A day from before
  // the hours were kept, another hub's day and one older than the week change nothing.
  const H = hour(), before = Array.from({length: H}, (_, at) => at), after = Array.from({length: 23 - H}, (_, at) => H + 1 + at);
  const split = (hours, total) => Object.fromEntries(hours.map((at, n) => [`h${at}`, Math.floor(total / hours.length) + (n < total % hours.length ? 1 : 0)]));
  const day = n => ({day: dayOf(n), count: (before.length ? 1000 : 0) + (after.length ? 1000 : 0), ...(before.length ? split(before, 1000) : {}), ...(after.length ? split(after, 1000) : {})});
  const insert = (hubId, one) => sql(`INSERT INTO requests (hub, app, ${Object.keys(one).join(', ')}) VALUES ('${hubId}', 'Odin', ${Object.values(one).map(value => typeof value === 'string' ? `'${value}'` : value).join(', ')})`);
  for (const n of [1, 2, 3]) insert(id, day(n));
  insert(id, {day: dayOf(4), count: 9000}); insert('another-hub', {...day(5), h0: 9000, count: 11_000}); insert(id, {day: dayOf(8), count: 2000, h0: 2000});
  sql(`DELETE FROM requests WHERE day = '${dayOf(0)}' AND hub = '${id}'; INSERT INTO requests (day, hub, app, count) VALUES ('${dayOf(0)}', '${id}', 'Odin', 3000)`);
  const done = before.length && after.length ? 0.5 : before.length ? 1 : 0, ends = Math.round(3000 / (done || 1));
  // A budget a little under where the day ends; then Add 10% today twice, past it.
  await hubAt(Math.round(ends * 0.9 / 10) * 10);
  const paced = (await state()).today.pace;
  if (!done) assert.equal(paced, null, 'at 00:00 UTC to 01:00 nothing of a usual day is done yet');
  else {
    assert.ok(paced.end >= ends && paced.end < ends * 1.02, JSON.stringify(paced));
    if (done === 1) assert.equal(paced.out, null, 'in the last hour the usual day is done: it ends where it is');
    else {
      const left = paced.out - Date.now() / 1000; assert.ok(left > 0 && left < (24 - H) * 3600, JSON.stringify(paced));
      for (const _ of [1, 2]) assert.equal((await owner('POST', '/api/hub/extra', {})).status, 200);
      assert.deepEqual((await state()).today.pace.out, null, 'Add 10% today counts');
    }
  }
  // A person sees none of it; without a budget, there is no pace.
  assert.equal((await state(guest)).today, undefined);
  await hubAt(0); assert.equal((await state()).today.pace, null);
  await hubAt(had); sql('DELETE FROM requests; DELETE FROM requests_people');
});
test('an old daily limit, a number of requests, becomes the hub’s budget and shares of it (migrations/0049_daily_shares.sql)', async () => {
  const {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0], at = path => `json_extract(data, '${path}')`;
  // As a hub saved them before: 1,000 for everyone, 3,000 for Family, 5 for Ada, none on purpose (0) for Ben; no budget.
  sql(`UPDATE hubs SET data = json_remove(json_set(data, '$.defaults.dailyLimit', 1000), '$.defaults.dailyShare', '$.budget') WHERE id = '${id}';
    UPDATE groups SET data = json_set(json_remove(data, '$.settings.dailyShare'), '$.settings.dailyLimit', 3000) WHERE hub = '${id}' AND id = 'family';
    UPDATE people SET data = json_set(json_remove(data, '$.settings.dailyShare'), '$.settings.dailyLimit', 5) WHERE hub = '${id}' AND id = 'ada';
    UPDATE people SET data = json_set(json_remove(data, '$.settings.dailyShare'), '$.settings.dailyLimit', 0) WHERE hub = '${id}' AND id = 'ben'`);
  const versions = () => sql(`SELECT (SELECT version FROM hubs WHERE id = '${id}') AS hub, (SELECT version FROM groups WHERE hub = '${id}' AND id = 'family') AS family, (SELECT version FROM people WHERE hub = '${id}' AND id = 'ada') AS ada`)[0], was = versions();
  sql(readFileSync(new URL('../migrations/0049_daily_shares.sql', import.meta.url), 'utf8'));
  // The budget is the largest number; each becomes its share of it, rounded to 5% and at least 5%: 1,000 of 3,000 is 35%, 3,000 is
  // 100%, 5 is 5% (150 a day, the least a share can be), and Ben's none stays none. Nothing is left under the old name, and each
  // row changed has a new version, so a page still open with the old settings is refreshed before it saves.
  const state = (await owner('GET', '/api/state')).body.hub;
  assert.deepEqual([state.budget, state.dailyBudget, state.defaults.dailyShare, state.groups.find(one => one.id === 'family').settings.dailyShare, state.people.find(one => one.id === 'ada').settings.dailyShare, state.people.find(one => one.id === 'ben').settings.dailyShare], [3000, 3000, 35, 100, 5, 0]);
  assert.equal(sql(`SELECT count(*) AS n FROM (SELECT data FROM hubs UNION ALL SELECT data FROM groups UNION ALL SELECT data FROM people) WHERE data LIKE '%dailyLimit%'`)[0].n, 0);
  const now = versions(); assert.ok(now.hub > was.hub && now.family > was.family && now.ada > was.ada, JSON.stringify([was, now]));
  // A hub with no number anywhere gets no budget.
  assert.equal(sql(`SELECT count(*) AS n FROM hubs WHERE id <> '${id}' AND ${at('$.budget')} IS NOT NULL`)[0].n, 0);
  // Back to none, through the page as a manager would.
  const h = state, put = (path, body) => owner('PUT', path, body);
  assert.equal((await put('/api/hub', {...h, budget: 0, defaults: {...h.defaults, dailyShare: 0}, order: h.groups.map(one => one.id), v: h.v})).status, 200);
  const family = h.groups.find(one => one.id === 'family'), {dailyShare: _family, ...familySettings} = family.settings;
  assert.equal((await put('/api/groups/family', {name: family.name, rows: family.rows, settings: familySettings, paused: !!family.paused, v: family.v})).status, 200);
  for (const pid of ['ada', 'ben']) {const p = h.people.find(one => one.id === pid), {dailyShare: _own, ...settings} = p.settings; assert.equal((await put(`/api/people/${pid}`, {name: p.name, groupId: p.groupId, rows: p.rows, settings, can: p.can, trakt: p.trakt, lists: p.lists, paused: !!p.paused, v: p.v})).status, 200);}
  const after = (await owner('GET', '/api/state')).body.hub; assert.deepEqual([after.budget, after.dailyBudget], [0, 0]);
});
test('Today, under Background work: this hub’s requests so far by app (one line each, an app not known last) and by person, for the manager only; rows AIOMetadata reads are counted as the hub’s', async () => {
  sql('DELETE FROM requests; DELETE FROM requests_people');
  const {id} = sql(`SELECT id FROM hubs WHERE code = '${hub.code}'`)[0], day = new Date().toISOString().slice(0, 10), token = 'today-rows-token';
  // AIOMetadata reading a person's rows (worker/rows.ts): this hub's, under AIOMetadata, never under no hub as this site.
  sql(`INSERT INTO rows_keys (id, hub, person) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', 'ada')`);
  assert.equal((await stranger('GET', `/api/rows/${token}/manifest.json`)).status, 200); await idle();
  assert.deepEqual(sql(`SELECT hub, app, count FROM requests WHERE day = '${day}'`), [{hub: id, app: 'AIOMetadata', count: 1}]);
  // A poster asked for with no sign-in is the app's its user agent names, by the names of the apps signed in to this hub; a library
  // or a browser names none of them, and stays Other. (Strand and Odin here; the user agents as they came on 4 Dec.)
  sql(`INSERT INTO devices (id, ref, hub, person, app, name, seen, created) VALUES ('ua-1', 'ua-1', '${id}', 'ada', 'Strand', 'Mac', 0, 0), ('ua-2', 'ua-2', '${id}', 'ada', 'Odin', 'Mac', 0, 0)`);
  for (const agent of ['Strand%20Mac%20Lab/122 CFNetwork/3860.700.1 Darwin/25.6.0', 'OdinApp/1.0', 'Odin/1.2026.329 CFNetwork/3896.100.1.1.1 Darwin/27.0.0', 'okhttp/5.1.0', 'Strands/1.0', 'Mozilla/5.0 (Apple TV; CPU OS 18_0 like Mac OS X)']) await fetch(`${BASE}/h/${hub.code}/Items/${AIOM_ITEM}/Images/Primary`, {headers: {'user-agent': agent}, redirect: 'manual'});
  await idle(); assert.deepEqual(sql(`SELECT app, count FROM requests WHERE day = '${day}' AND app != 'AIOMetadata' ORDER BY app`), [{app: 'Odin', count: 2}, {app: 'Strand', count: 1}, {app: 'other', count: 3}]);
  sql("DELETE FROM devices WHERE id LIKE 'ua-%'; DELETE FROM requests WHERE app != 'AIOMetadata'");
  // The rest as counted: this site's own pages (and before anyone signed in, no hub's), apps, another hub, and people.
  sql(`INSERT INTO requests (day, hub, app, count) VALUES ('${day}', '${id}', 'Odin', 2400), ('${day}', '${id}', 'other', 3000), ('${day}', '${id}', 'site', 300), ('${day}', '', 'site', 500), ('${day}', 'another-hub', 'Infuse', 9000);
    INSERT INTO requests_people (day, hub, person, count) VALUES ('${day}', '${id}', 'ada', 1800), ('${day}', '${id}', 'ben', 900), ('${day}', '${id}', 'someone-gone', 40), ('${day}', 'another-hub', 'cy', 700)`);
  const today = (await owner('GET', '/api/state')).body.hub.today;
  assert.deepEqual(today.apps.filter(one => one.app !== 'site'), [{app: 'Odin', count: 2400}, {app: 'AIOMetadata', count: 1}, {app: 'other', count: 3000}]);
  // This site once, this hub's alone (its own count grows as the page asks): the 500 no hub was known for are not this hub's.
  const site = today.apps.filter(one => one.app === 'site'); assert.equal(site.length, 1); assert.ok(site[0].count >= 300 && site[0].count < 500, JSON.stringify(site));
  assert.deepEqual(today.people, [{id: 'ada', count: 1800}, {id: 'ben', count: 900}]);
  assert.ok(!JSON.stringify(today).includes('another-hub') && !JSON.stringify(today).includes('Infuse'));
  // A person sees none of it.
  const theirs = (await guest('GET', '/api/state')).body.hub; assert.equal(theirs.today, undefined);
  sql(`DELETE FROM requests; DELETE FROM requests_people; DELETE FROM rows_keys WHERE hub = '${id}' AND person = 'ada' AND id = '${createHash('sha256').update(token).digest('hex')}'`);
});
/* A page works only on Homes kept as their changes (worker/api.ts, unread; worker/homes.ts): one sent as changes worked out on the page from
   a copy not kept so yet is refused, as the Home above on that page may hold what the hub never saved; reading the hub again keeps it. */
test('a group’s Home sent as changes from a copy not kept as its changes yet is refused; read again, the hub keeps every Home so, and the next save is taken', async () => {
  const group = sql('SELECT id, name, data FROM groups ORDER BY created LIMIT 1')[0], q = value => `'${JSON.stringify(value).replaceAll("'", "''")}'`;
  try {
    sql(`UPDATE groups SET data = json_remove(data, '$.home') WHERE id = '${group.id}'`);
    const stale = (await owner('GET', '/api/state')).body.hub.groups.find(item => item.id === group.id);
    assert.ok(Array.isArray(stale.home), 'kept as its changes before the page reads it');
    sql(`UPDATE groups SET data = json_remove(data, '$.home') WHERE id = '${group.id}'`);
    const sent = {name: stale.name, rows: stale.rows, home: [{id: 'top-movies', on: false}], settings: stale.settings, v: stale.v};
    assert.deepEqual(await owner('PUT', `/api/groups/${group.id}`, sent), {status: 409, body: {message: 'This changed somewhere else. The page has been refreshed.'}});
    const again = (await owner('GET', '/api/state')).body.hub.groups.find(item => item.id === group.id);
    assert.equal((await owner('PUT', `/api/groups/${group.id}`, {...sent, home: [...again.home, {id: 'top-movies', on: false}], v: again.v})).status, 200);
    assert.deepEqual(JSON.parse(sql(`SELECT data FROM groups WHERE id = '${group.id}'`)[0].data).home.at(-1), {id: 'top-movies', on: false});
  } finally {sql(`UPDATE groups SET data = ${q(JSON.parse(group.data))} WHERE id = '${group.id}'`);}
});
test('removing a person removes their sign-in', async () => {
  const theirs = () => sql("SELECT (SELECT count(*) FROM sittings WHERE person = 'ada') + (SELECT count(*) FROM fetches WHERE person = 'ada') + (SELECT count(*) FROM watchlist_taps WHERE person = 'ada') AS n")[0].n;
  assert.ok(theirs() > 0); assert.equal((await owner('DELETE', '/api/people/ada')).status, 200); assert.equal(theirs(), 0, 'and what they watched');
  assert.equal((await guest('GET', '/api/state')).status, 401);
  assert.deepEqual((await client()('POST', '/api/join', {token: link})).body, {gone: true});
  // Their passkeys went with them: none is kept, and the one that worked a moment ago signs nobody in.
  assert.equal(sql('SELECT count(*) AS n FROM person_passkeys')[0].n, 0); assert.equal((await adaKey.use()).status, 403);
});
// The hub's maintenance switch (worker/down.ts), which whoever runs the hub turns on and off (scripts/down.mjs asks /api/hub/down).
test('the maintenance switch: on, the site and the apps are told to wait and the background work does not start; whoever runs the hub turns it off', async () => {
  const at = `/h/${hub.code}`, said = 'The hub is updating. Back in a minute.';
  try {
    const was = (await owner('GET', '/api/hub/down')).body; assert.equal(was.down, 0); assert.equal(typeof was.running, 'number');
    // Only whoever runs the hub: a request with no sign-in is refused, and so is a POST that does not say on or off.
    assert.equal((await stranger('POST', '/api/hub/down', {on: true})).status, 401);
    assert.equal((await owner('POST', '/api/hub/down', {on: 'yes'})).status, 400);
    const time = Math.floor(Date.now() / 1000), on = (await owner('POST', '/api/hub/down', {on: true})).body;
    assert.ok(on.down >= time + 595 && on.down <= time + 605, JSON.stringify(on));
    // Down: the site says "back in a minute", the apps are told to wait and ask again, and the background work does not start.
    const site = await owner('GET', '/api/state'); assert.equal(site.status, 503); assert.deepEqual(site.body, {message: said, down: true});
    const app = await fetch(`${BASE}${at}/System/Info/Public`); assert.equal(app.status, 503); assert.equal(app.headers.get('retry-after'), '30'); assert.equal(app.headers.get('x-hub-down'), '1');
    assert.equal((await app.json()).Message, said);
    const lease = () => JSON.stringify(sql("SELECT count, token FROM runs WHERE job = 'cron'"));
    const leaseBefore = lease(); await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}&time=${Date.now()}`).then(answer => answer.text()); await idle();
    assert.equal(lease(), leaseBefore, 'no run of the background work while the hub is down');
    // The switch itself still answers its manager, and turns it off.
    assert.equal((await owner('GET', '/api/hub/down')).body.down, on.down);
    assert.equal((await owner('POST', '/api/hub/down', {on: false})).body.down, 0);
    assert.equal((await owner('GET', '/api/state')).status, 200); assert.equal((await fetch(`${BASE}${at}/System/Info/Public`)).status, 200);
  } finally {sql("UPDATE hubs SET down = 0");}
});
test('deleting the hub also removes its setups: the one on AIOStreams, and every one on AIOMetadata', async () => {
  assert.deepEqual((await owner('POST', '/api/sync', {})).body, {state: 'ok'});
  assert.equal(playerOf('Ada L'), undefined, 'a removed person’s own setup must go too'); assert.equal(playerOf('Benjamin').config.jellyfinUserName, 'Benjamin'); assert.deepEqual(players().jellyfin.personas, []);
  assert.equal((await guest('POST', '/api/hub/delete', {password: 'x'})).status, 401);
  assert.equal((await owner('POST', '/api/hub/delete', {password: 'not it'})).status, 403); assert.equal(fake.configs.size, 1);
  assert.equal((await owner('POST', '/api/hub/delete', {password: 'recovered password'})).status, 200); assert.equal(sql('SELECT count(*) AS n FROM sittings')[0].n, 0); assert.equal(fake.configs.size, 0); assert.equal(fake.homes.size, 0);
  assert.equal((await owner('GET', '/api/state')).status, 401); assert.equal((await stranger('GET', '/api/open')).body.signup, true);
});
test('a hub whose setup never finished is deleted the same way: nothing was made on a server, and the site is empty again, for a new hub or a backup', async () => {
  const mistaken = client(), open = (await mistaken('GET', '/api/open')).body, giveBack = givenBack(); assert.equal(open.signup, true);
  assert.equal((await mistaken('POST', '/api/signup', {password: 'started by mistake', code: 'local-claim', hub: open.hub, proof: open.proof})).status, 200);
  // As far as the first steps go: a key given, no group and nobody yet, so no setup is made on either server.
  assert.equal((await mistaken('PUT', '/api/keys/tmdb', {key: 'good-tmdb-key'})).status, 200); assert.equal((await mistaken('GET', '/api/state')).body.hub.groups.length, 0);
  assert.equal((await mistaken('POST', '/api/sync', {})).body.state, 'needs-key'); assert.deepEqual([fake.configs.size, fake.homes.size], [0, 0]);
  assert.equal((await mistaken('POST', '/api/hub/delete', {password: 'not it'})).status, 403);
  const gone = await mistaken('POST', '/api/hub/delete', {password: 'started by mistake'}); assert.equal(gone.status, 200); assert.deepEqual(gone.body.stays, []);
  assert.equal((await mistaken('GET', '/api/state')).status, 401); assert.equal(sql(`SELECT count(*) AS n FROM hubs WHERE code = '${open.hub}'`)[0].n, 0); assert.equal(sql(`SELECT count(*) AS n FROM accounts WHERE username = '${open.hub}'`)[0].n, 0);
  // Empty again: a new hub can be made, or one started from a backup (which goes only into a copy with none).
  assert.equal((await stranger('GET', '/api/open')).body.signup, true);
  giveBack();
});
/* A new hub's servers (worker/api.ts, setHost and pickServers; learned:D-FO-3), from a stand-in of the uptime tracker and of each public
   server (SERVERS_VIA): the real ones are never asked. */
test('a new hub’s servers: chosen in advance only where the site sets them; Pick for me takes two distinct healthy servers a side at random, the first in use and the second its backup, never one under the floor, unusable, failing or not passing its check now; with the tracker down it checks what a hub here kept, else says so and changes nothing; never for a hub with people in it', async () => {
  const sam = client(), open = (await sam('GET', '/api/open')).body, giveBack = givenBack(), health = sql("SELECT items FROM rows_cache WHERE hub = '#site' AND person = '#hub' AND kind = 'servers'")[0]?.items;
  assert.equal(open.signup, true);
  assert.equal((await sam('POST', '/api/signup', {password: 'picking servers', code: 'local-claim', hub: open.hub, proof: open.proof})).status, 200);
  const hubId = sql(`SELECT id FROM hubs WHERE code = '${open.hub}'`)[0].id, data = () => JSON.parse(sql(`SELECT data FROM hubs WHERE id = '${hubId}'`)[0].data);
  const service = (host, group, d30) => ({group, name: `${group} (${host.split('.')[0]})`, url: `https://${host}/configure/`, hoster: host, uptimeWindows: {d30}});
  const META = {addonVersion: '4.2.3', jellyfinEnabled: true}, STATUS = {data: {settings: {protected: false, presets: ['custom', 'stremthruStore', 'torrentio', 'comet', 'meteor', 'stremthruTorz', 'subsource'].map(ID => ({ID}))}}};
  const goodHomes = ['home-a.example', 'home-b.example', 'home-c.example'], goodStreams = ['streams-a.example', 'streams-b.example', 'streams-c.example'];
  // Besides the good ones: under the floor (98% of 30 days), player apps off, failing the site's own check, no answer, a password asked.
  fake.uptime = {services: [...goodHomes.map(host => service(host, 'AIOMetadata', 99.5)), service('home-low.example', 'AIOMetadata', 97.9), service('home-off.example', 'AIOMetadata', 100),
    service('home-failing.example', 'AIOMetadata', 100), service('home-down.example', 'AIOMetadata', 100),
    ...goodStreams.map(host => service(host, 'AIOStreams', 99.9)), service('streams-low.example', 'AIOStreams', 90), service('streams-locked.example', 'AIOStreams', 100), service('streams-down.example', 'AIOStreams', 100)]};
  const healthy = () => {
    fake.serverConfigs = {...Object.fromEntries([...goodHomes, 'home-low.example', 'home-failing.example'].map(host => [host, META])), 'home-off.example': {...META, jellyfinEnabled: false}};
    fake.serverStatus = {...Object.fromEntries([...goodStreams, 'streams-low.example'].map(host => [host, STATUS])), 'streams-locked.example': {data: {settings: {...STATUS.data.settings, protected: true}}}};
  };
  healthy();
  // One a hub here lists, failing the site's own hourly check (tiers.ts).
  sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('#site', '#hub', 'servers', unixepoch(), '${JSON.stringify({'home https://home-failing.example': {n: 2, first: 1, at: 1, failing: 1}})}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`);
  try {
    // The site's own two (the local stand-ins: tests/local.vars) are chosen in advance, and nothing is kept for the hub.
    let state = (await sam('GET', '/api/state')).body.hub;
    assert.deepEqual(state.usual, {aiostreams: UP, aiometadata: UP}); assert.equal(state.hostUrl, ''); assert.equal(state.metaUrl, '');
    // A site that sets none, as a new one: nothing is chosen in advance, and a blank Streams address is no server at all.
    await vars({AIOSTREAMS_ORIGIN: null, AIOMETADATA_ORIGIN: null});
    state = (await sam('GET', '/api/state')).body.hub; assert.deepEqual(state.usual, {aiostreams: '', aiometadata: ''});
    const blank = await sam('PUT', '/api/host', {aiostreams: '', aiometadata: ''}); assert.equal(blank.status, 400); assert.equal(blank.body.message, 'Choose a Stream server.');
    // The public lists, as the setup shows them (asked once, kept a day), before anything is picked.
    assert.equal((await sam('GET', '/api/uptime')).body.streams.length, 6); fake.configAsked = [];
    // Pick for me: each time two healthy servers a side, distinct, the first in use and the second its backup, kept as the hub's own lists.
    const firsts = new Set();
    for (let n = 0; n < 12; n++) {
      const got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 200, JSON.stringify(got.body));
      const homes = got.body.home.map(one => new URL(one.url).host), streams = got.body.streams.map(one => new URL(one.url).host);
      assert.equal(new Set(homes).size, 2, homes.join()); assert.ok(homes.every(host => goodHomes.includes(host)), homes.join());
      assert.equal(new Set(streams).size, 2, streams.join()); assert.ok(streams.every(host => goodStreams.includes(host)), streams.join());
      assert.deepEqual(got.body.home[0], {url: `https://${homes[0]}`, name: homes[0].split('.')[0], d30: 99.5}, 'named as the tracker names it, with its uptime');
      const kept = data(); assert.equal(kept.metaUrl, `https://${homes[0]}`); assert.deepEqual(kept.homesAlso, [{url: `https://${homes[1]}`}]);
      assert.equal(kept.hostUrl, `https://${streams[0]}`); assert.deepEqual(kept.missing, []); assert.deepEqual(kept.streamsAlso, [{url: `https://${streams[1]}`, missing: []}]);
      firsts.add(`${homes[0]} ${streams[0]}`);
    }
    assert.ok(firsts.size > 1, 'at random, so new hubs spread: not the same servers every time');
    // Under the floor, unusable or failing: never even asked. The rest are asked as a server added by hand is.
    const asked = new Set(fake.configAsked.map(line => line.split(' ')[1]));
    for (const host of ['home-low.example', 'home-off.example', 'home-failing.example', 'streams-low.example']) assert.ok(!asked.has(host), host);
    assert.ok(fake.configAsked.every(line => / \/api\/(config|v1\/status)$/.test(line)), fake.configAsked.join());
    // One healthy Home server only: in use, with no backup.
    fake.serverConfigs = {'home-a.example': META};
    let got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 200);
    assert.deepEqual(got.body.home.map(one => one.url), ['https://home-a.example']); assert.equal(data().homesAlso, undefined); assert.equal(data().metaUrl, 'https://home-a.example'); assert.equal(data().streamsAlso.length, 1);
    // None for a side: it says so, and nothing changes.
    const before = data(); fake.serverStatus = {};
    got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 503); assert.equal(got.body.message, 'No public Stream server passed a check just now, so nothing was changed. Try again in a moment, or type an address.'); assert.deepEqual(data(), before);
    // The tracker down, and no figures kept by any hub here: said plainly, and nothing changes. The setup shows no list.
    healthy(); sql("DELETE FROM rows_cache WHERE kind = 'uptime'"); fake.uptime = 500;
    got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 503); assert.equal(got.body.message, 'The public server list can’t be reached right now, so Pick for me can’t choose. Type an address instead, or try again in a moment.');
    assert.deepEqual(data(), before); assert.deepEqual((await sam('GET', '/api/uptime')).body, {servers: []});
    // With figures another hub here kept, however old (the tracker's alone), it checks those instead.
    sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('another-hub', '#hub', 'uptime', 1, '${JSON.stringify([...goodHomes.map(host => ({host, name: host, d30: 99})), ...goodStreams.map(host => ({host, name: host, d30: 99, streams: true}))])}')`);
    got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 200, JSON.stringify(got.body)); assert.ok(goodHomes.includes(new URL(got.body.home[0].url).host)); assert.ok(goodStreams.includes(new URL(got.body.streams[1].url).host));
    // The list switched off on this site: Pick for me says so.
    await vars({AIOSTREAMS_ORIGIN: null, AIOMETADATA_ORIGIN: null, SERVER_UPTIME: 'off'});
    got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 400); assert.equal(got.body.message, 'Pick for me needs the public server list, which this site has switched off. Type an address instead.');
    // The site's own two, with the site setting them: left as they are, nothing is kept for the hub, so it follows them.
    await vars({}); assert.equal((await sam('PUT', '/api/host', {aiostreams: '', aiometadata: ''})).status, 200); assert.equal(data().hostUrl, ''); assert.equal(data().metaUrl, '');
    // Once anyone is in the hub, Pick for me is refused, and its servers stay exactly as they are.
    assert.equal((await sam('PUT', '/api/groups/family', {name: 'Family', rows: null, settings: {}})).status, 200);
    const settled = data(); got = await sam('POST', '/api/host/pick', {}); assert.equal(got.status, 409); assert.deepEqual(data(), settled);
  } finally {
    await vars({}); fake.uptime = undefined; fake.serverConfigs = undefined; fake.serverStatus = undefined; sql("DELETE FROM rows_cache WHERE kind = 'uptime'");
    sql(health ? `UPDATE rows_cache SET items = '${health.replaceAll("'", "''")}' WHERE hub = '#site' AND person = '#hub' AND kind = 'servers'` : "DELETE FROM rows_cache WHERE hub = '#site' AND person = '#hub' AND kind = 'servers'");
    await sam('POST', '/api/hub/delete', {password: 'picking servers', anyway: true});
    giveBack();
  }
});
test('wrong guesses are cut off', async () => {
  const tries = [];
  for (let i = 0; i < 9; i++) tries.push((await stranger('POST', '/api/signin', {username: hub.code, password: 'guess ' + i})).status);
  const cut = tries.indexOf(429);
  // Earlier tests already spent a few wrong guesses on this name; the limit is 8 in ten minutes in total.
  assert.ok(cut > 0 && cut <= 8, String(tries)); assert.ok(tries.slice(0, cut).every(status => status === 403) && tries.slice(cut).every(status => status === 429));
  assert.equal((await stranger('POST', '/api/signin', {username: hub.code, password: 'recovered password'})).status, 429);
});
test('wrong passkeys are cut off the same way', async () => {
  // Counted by where the tries come from, with every other wrong guess from there (40 in ten minutes), as for the manager's.
  const tries = []; for (let i = 0; i < 41; i++) tries.push((await adaKey.use()).status);
  const cut = tries.indexOf(429); assert.ok(cut > 0, String(tries)); assert.ok(tries.slice(0, cut).every(status => status === 403) && tries.slice(cut).every(status => status === 429));
});
/* Watched titles as kept (src/data.ts): every stored shape at each level, as the site and the Worker read it. */
test('Watched titles: every stored shape at the hub, a group and a person reads as one of three, the nearest level that has one winning, the switch it grew from as before; how far Left out everywhere reaches for each kind of account', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {defaultSettings, newPerson, resolve, storedWatched, watchedReach, watchedTitles} = await import('../src/data.ts'); hooks.deregister();
  // What each shape means: nothing and false are as before (suggestions), true is the switch on (everywhere), 'shown' the one new value.
  const MEANS = [[undefined, 'suggestions'], [false, 'suggestions'], [true, 'everywhere'], ['shown', 'shown'], ['everywhere', 'everywhere'], ['suggestions', 'suggestions'], [1, 'suggestions'], ['x', 'suggestions']];
  for (const [kept, means] of MEANS) assert.equal(watchedTitles({hideWatched: kept}), means, String(kept));
  for (const value of ['suggestions', 'everywhere', 'shown']) assert.equal(watchedTitles({hideWatched: storedWatched(value)}), value);
  assert.deepEqual(['suggestions', 'everywhere', 'shown'].map(storedWatched), [false, true, 'shown']); assert.equal(defaultSettings().hideWatched, false);
  // Hub × group × person, each with no value or one of the shapes kept: the person's own wins, else the group's, else the hub's.
  const SHAPES = [undefined, false, true, 'shown'], at = value => value === undefined ? {} : {hideWatched: value};
  for (const top of SHAPES) for (const theirs of SHAPES) for (const own of SHAPES) {
    const group = {id: 'g', name: 'G', rows: null, settings: at(theirs)}, hub = {defaults: {...defaultSettings(), ...at(top)}, groups: [group], people: []}, person = {...newPerson(hub, 'Ada', 'g'), settings: at(own)};
    const {values, from} = resolve(hub, group, person), nearest = own !== undefined ? own : theirs !== undefined ? theirs : top ?? false;
    assert.equal(watchedTitles(values), watchedTitles({hideWatched: nearest}), JSON.stringify([top, theirs, own]));
    assert.equal(from.hideWatched, own !== undefined ? 'own' : theirs !== undefined ? 'group' : 'hub');
  }
  // How far it reaches (worker/native.ts sends AIOMetadata the flag for her MDBList with MDBList sync on; AIOMetadata never holds
  // a Trakt of hers): MDBList alone, whole; MDBList with Trakt on the hub, a watch only Trakt has stays; nothing else at all, Trakt
  // on the hub included, and a Trakt flag kept from the older link counts for nothing.
  const hub = {defaults: defaultSettings(), groups: [{id: 'g', name: 'G', rows: null, settings: {}}], people: []}, who = extra => ({...newPerson(hub, 'Ada', 'g'), ...extra}), linked = {username: 'a', again: false};
  for (const [extra, reach] of [[{lists: true}, 'whole'], [{lists: true, history: linked}, 'mdblist'], [{lists: true, trakt: true}, 'whole'], [{trakt: true}, 'none'], [{trakt: true, history: linked}, 'none'],
    [{history: linked}, 'none'], [{history: {...linked, again: true}, trakt: true}, 'none'], [{listsKept: true}, 'none'], [{}, 'none']]) assert.equal(watchedReach(who(extra)), reach, JSON.stringify(extra));
});
/* The source graph as declared (src/graph.ts; docs/dev/graph.md, step 4): which change remakes how much of a person's picks, the clocks,
   and every edge a change marks has its mark in the Worker (worker/graph.ts). */
test('the source graph: a finished watch re-picks every place not kept, 3 a day; a change of rows or settings re-picks all; a watchlist change or something new going on waits for the pick hour; leaving stops everything made for them, and coming back makes their setups again; a change with no edge remakes nothing; each mark is there', {skip: !process.features.typescript}, async () => {
  const {NODES, edgeOf, hourOf, reached, waitsOf} = await import('../src/graph.ts');
  const how = (id, change) => {const edge = edgeOf(id, change); return edge && [edge.remakes, edge.most ?? null, !!edge.mark];};
  assert.deepEqual(how('picks', 'finished'), ['all', 3, true]); assert.deepEqual(how('picks', 'rows'), ['all', null, true]);
  assert.deepEqual(how('picks', 'watchlist'), ['clock', null, false]); assert.deepEqual(how('picks', 'moments'), ['clock', null, false]); assert.deepEqual(how('picks', 'played'), ['clock', null, false]);
  // A finish reaches the picks and Up Next (unless Trakt hears of it), and nothing else; a watchlist change marks nothing but their activity's stamp.
  assert.deepEqual(reached('finished').map(([id, edge]) => [id, edge.remakes]), [['ahead', 'all'], ['picks', 'all']]);
  assert.deepEqual(reached('watchlist').filter(([, edge]) => edge.mark), []); assert.deepEqual(reached('watchlist').map(([id]) => id).sort(), ['history', 'kept', 'picks']);
  // A change with no edge to a node remakes nothing of it.
  for (const id of ['services', 'moments', 'everyone', 'titles', 'lists']) for (const change of ['finished', 'played', 'watchlist', 'rows', 'left', 'back']) assert.equal(edgeOf(id, change), undefined, `${id} on ${change}`);
  // Someone who left the hub (worker/api.ts, leave): every node made for a person stops for them, what is kept of theirs left as it is;
  // brought back, the setups are made again with them (marked), Ratings looked up again, the rest on their own clocks.
  assert.deepEqual(reached('left').map(([id, edge]) => [id, edge.remakes]), ['seen', 'recs', 'ahead', 'shelf', 'picks', 'ratings', 'setups', 'kept', 'history', 'ready'].map(id => [id, 'stops']));
  assert.deepEqual(reached('back').map(([id, edge]) => [id, edge.remakes, !!edge.mark]), [['seen', 'clock', false], ['recs', 'clock', false], ['ahead', 'clock', false], ['shelf', 'clock', false], ['picks', 'clock', false], ['ratings', 'all', false], ['setups', 'all', true], ['history', 'clock', false]]);
  // The clocks: picks at five, what is going on an hour before them (moved with them), the folders at one, Recommended and Up Next at four.
  assert.deepEqual(['picks', 'moments', 'services', 'recs', 'ahead'].map(id => hourOf(id)), [5, 4, 1, 4, 4]);
  assert.deepEqual([hourOf('picks', {FORYOU_HOUR: '2'}), hourOf('moments', {FORYOU_HOUR: '2'}), hourOf('moments', {FORYOU_HOUR: '0'}), hourOf('recs', {RECS_HOUR: '6'}), hourOf('ahead', {RECS_HOUR: '6'})], [2, 1, 23, 6, 6]);
  // Every edge is on a change or a node, every output a node, every budget within a run's fifty calls; Background work's words name the hour.
  const changes = new Set(['finished', 'played', 'watchlist', 'rows', 'accounts', 'mylists', 'shared', 'unshared', 'left', 'back', ...Object.keys(NODES)]);
  for (const [id, node] of Object.entries(NODES)) {
    for (const edge of node.edges) assert.ok(changes.has(edge.on), `${id} on ${edge.on}`);
    for (const out of node.outputs) assert.ok(NODES[out], `${id} feeds ${out}`);
    assert.ok(node.calls >= 0 && node.calls <= 50, id);
    if (node.clock) assert.match(waitsOf(id, hour => `${hour}h`), /\d+h/, id);
  }
  assert.equal(waitsOf('picks', hour => `${hour}:00`).split('.')[0], 'Waits for 5:00 each day');
  // The Worker has a mark for every edge that says a change marks it.
  assert.deepEqual((await (await fetch(`${BASE}/api/__test/graph`)).json()).unmarked, []);
});
/* Direct or ticked (learned:D-GR-1): how each input really reaches a node is declared, and the marks written by hand before are the
   graph's. */
test('the source graph says how each change reaches a node: a finish Trakt took marks her pages (Up Next read at once); a new content limit marks Recommended, taken before the day’s hour; a pick, a My lists row or a folder that changed flags the setups; her lists moving marks My lists; the kept copies wait for a free run after something moved, and for the next open after a row is made anew, behind AIOMetadata’s own cache; which ages an ask finds and which a run', {skip: !process.features.typescript}, async () => {
  const {NODES, edgeOf} = await import('../src/graph.ts');
  const how = (id, change) => {const edge = edgeOf(id, change); return edge && [edge.remakes, !!edge.mark, edge.tick ?? null];};
  assert.deepEqual(how('pages', 'played'), ['one', true, null]); assert.deepEqual(how('recs', 'rows'), ['all', true, null]); assert.deepEqual(how('ahead', 'finished'), ['all', true, null]);
  for (const change of ['picks', 'shelf', 'services']) assert.deepEqual(how('setups', change), ['all', true, null], change);
  assert.deepEqual(how('shelf', 'mylists'), ['all', true, null]);
  for (const change of ['played', 'watchlist', 'setups', 'picks']) assert.equal(how('kept', change)[2], 'window', change);
  for (const change of ['recs', 'ahead', 'everyone', 'ratings']) assert.deepEqual(how('kept', change), ['reading', false, 'ask'], change);
  assert.deepEqual(Object.fromEntries(Object.entries(NODES).filter(([, node]) => node.age).map(([id, node]) => [id, node.by])), {pages: 'ask', seen: 'run', shelf: 'run', kept: 'ask', history: 'run', ready: 'run', titles: 'run', lists: 'run'});
  assert.match(NODES.kept.cache, /cacheTTL/); assert.deepEqual(Object.entries(NODES).filter(([, node]) => node.cache).map(([id]) => id), ['kept']);
});
test('every mark is the graph’s: each statement in the Worker that sets a kept page or row due (SET at = 0) or flags the hub’s setups is called from worker/graph.ts (MARKS) and nowhere else', () => {
  const dir = new URL('../worker/', import.meta.url), source = Object.fromEntries(readdirSync(dir).filter(name => name.endsWith('.ts')).map(name => [name, readFileSync(new URL(name, dir), 'utf8')]));
  const declared = /^(?:export )?(?:async )?(?:const|function) (\w+)/;
  // Not a node: the copy of each Streams server's manifest, kept only to stand in while every server fails (streams.ts).
  const apart = new Set(['manifestsStale']), names = new Set(['flag']);
  for (const [file, text] of Object.entries(source)) text.split('\n').forEach((line, n, lines) => {
    if (!line.includes('SET at = 0')) return;
    const name = lines.slice(0, n + 1).reverse().map(one => declared.exec(one)?.[1]).find(Boolean);
    assert.ok(name, `${file}:${n + 1}`); names.add(name);
  });
  assert.deepEqual([...names].sort(), ['flag', 'manifestsStale', 'pageDue', 'recsDue', 'shelfAgain', 'shelfDue', 'watchedMore']);
  for (const name of names) {
    if (apart.has(name)) continue;
    const call = new RegExp(`(?<![.\\w])${name}\\(env\\b`);
    assert.match(source['graph.ts'], call, `${name} is not in MARKS`);
    for (const [file, text] of Object.entries(source)) if (file !== 'graph.ts') assert.deepEqual(text.split('\n').filter(line => call.test(line)), [], `${name} called in ${file}`);
  }
});
/* What the site works out for itself (src/data.ts), read as it is. */
test('a history copy stopped for a day, or not yet back in their apps, is no Needs a look line and is told to nobody: Background work says each, by name (learned:D-ST-2)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {needsOf, backgroundNotes} = await import('../src/data.ts'); hooks.deregister();
  const now = Date.now(), t = Math.floor(now / 1000), ada = {id: 'ada', name: 'Ada', history: null, level: {failing: t - 90_000, why: 'Trakt didn’t answer just now.'}, historyOwed: t - 2 * 86400};
  assert.deepEqual(needsOf([ada], [], now, []), []);
  assert.deepEqual(backgroundNotes([ada], now), ['Copying Ada’s watch history has stopped for now. It tries again by itself.', 'Some of Ada’s history isn’t back in their apps yet. It keeps trying by itself.']);
  // Under a day of failing it is not said at all; nor anything of someone who left.
  assert.deepEqual(backgroundNotes([{...ada, level: {failing: t - 3600, why: 'x'}, historyOwed: undefined}], now), []); assert.deepEqual(backgroundNotes([{...ada, left: t}], now), []);
});
test('countries and languages are a general chooser: every ISO country and language generates the same two TMDB rows, no country has lists of its own, legacy Nigeria ids resolve, and no existing row changes', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {COUNTRIES, SPOKEN_LANGUAGES, regionSuggestions, suggestionOf} = await import('../src/data.ts'); hooks.deregister();
  assert.ok(COUNTRIES.length > 190 && SPOKEN_LANGUAGES.length > 150); assert.ok(COUNTRIES.some(item => item.code === 'NG' && item.name === 'Nigeria')); assert.ok(SPOKEN_LANGUAGES.some(item => item.code === 'ja' && item.name === 'Japanese'));
  assert.deepEqual(['ve', 'vo', 'ug'].map(code => SPOKEN_LANGUAGES.find(item => item.code === code)?.name), ['Venda', 'Volapük', 'Uyghur']); assert.ok(SPOKEN_LANGUAGES.every(item => item.name && item.name.toLowerCase() !== item.code.toLowerCase()));
  assert.deepEqual(regionSuggestions('', true, 'all'), []);
  // The same two rows for Nigeria as for any country (owner, 30 Dec: learned:D-RW-5), with an MDBList key or without, searched or picked.
  for (const lists of [true, false]) assert.deepEqual(regionSuggestions('Nigeria', lists, 'all').map(item => item.title), ['Movies from Nigeria', 'Shows from Nigeria']);
  assert.deepEqual(regionSuggestions('', true, 'all', 'country:NG').map(item => item.id), ['country.ng.movies', 'country.ng.shows']);
  assert.deepEqual(regionSuggestions('', true, 'all', 'country:gh').map(item => item.title), ['Movies from Ghana', 'Shows from Ghana']);
  const japan = regionSuggestions('Japan', true, 'all').map(item => item.title);
  assert.deepEqual(japan, ['Movies from Japan', 'Shows from Japan', 'Movies in Japanese', 'Shows in Japanese']);
  assert.deepEqual(regionSuggestions('Japanese', true, 'all').map(item => item.title), ['Movies in Japanese', 'Shows in Japanese']);
  assert.deepEqual(regionSuggestions('nollywood', true, 'all'), []);
  // The four lists that were Nigeria's own are no ready-made rows: on a Home they are rows added by link, filled as any (native.ts, plainOf).
  for (const id of ['mdblist.167871.movie', 'mdblist.167872.series', 'letterboxd.e2xhU', 'letterboxd.T1ZRS']) assert.equal(suggestionOf(id), undefined, id);
  const movie = suggestionOf('country.ng.movies'), shows = suggestionOf('sg.nigeria-shows'), french = suggestionOf('language.fr.shows');
  assert.equal(movie?.title, 'Movies from Nigeria'); assert.deepEqual(movie?.parts[0].part.params.with_origin_country, 'NG');
  assert.equal(shows?.title, 'Shows from Nigeria'); assert.equal(shows?.parts[0].part.type, 'series'); // old id aliases the generated row
  assert.equal(french?.title, 'Shows in French'); assert.equal(french?.parts[0].part.params.with_original_language, 'fr');
  assert.equal(suggestionOf('country.zz.movies'), undefined);
});
test('one generated profile PNG serves the site and the apps: same name same bytes, different names different pictures', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {avatarPngBytes} = await import('../src/avatar.ts'); hooks.deregister();
  const ada = await avatarPngBytes('Ada'), again = await avatarPngBytes('Ada'), ben = await avatarPngBytes('Ben');
  assert.deepEqual([...ada.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]); assert.ok(ada.length > 1000); assert.deepEqual(ada, again); assert.notDeepEqual(ada, ben);
});
test('Needs a look says someone reached today’s limit only while they can play: not while they are paused, nor while their group is (src/data.ts, pausedOf, the rule their apps go by), on the page and in what the manager is told alike', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {needsOf} = await import('../src/data.ts'); hooks.deregister();
  const now = Date.now(), nora = {id: 'nora', name: 'Nora', groupId: 'family', over: true}, keys = (people, groups) => needsOf(people, [], now, groups).map(need => `${need.person.id} ${need.key}`);
  assert.deepEqual(keys([nora], [{id: 'family'}]), ['nora limit']);
  assert.deepEqual(keys([nora], [{id: 'family', paused: true}]), [], 'her group paused');
  assert.deepEqual(keys([{...nora, paused: true}], [{id: 'family'}]), [], 'she is paused');
  assert.deepEqual(keys([nora, {...nora, id: 'theo', name: 'Theo', groupId: 'friends'}], [{id: 'family', paused: true}, {id: 'friends'}]), ['theo limit'], 'another group’s pause is not hers');
});
test('the Watchlist says Trakt and MDBList only where both fill it, and a season’s rows are offered by the day in UTC', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {defaultRows, defaultSettings, newPerson, personRows, suggestedFor} = await import('../src/data.ts'); hooks.deregister();
  const hub = {rows: defaultRows(), defaults: defaultSettings(), groups: [{id: 'g', name: 'G', rows: null, settings: {}}], people: []}, person = extra => ({...newPerson(hub, 'Ada', 'g'), ...extra});
  const from = extra => personRows(hub, person(extra)).find(row => row.id === 'watchlist')?.source, linked = {username: 'a', again: false};
  assert.equal(from({history: linked, listsKept: true}), 'Trakt and MDBList'); assert.equal(from({history: linked}), 'Trakt'); assert.equal(from({listsKept: true}), 'MDBList');
  // Trakt connected the older way, on AIOMetadata alone: the row is its Trakt's, and MDBList is not in it. Trakt to be connected again: MDBList's.
  assert.equal(from({trakt: true, listsKept: true}), 'Trakt'); assert.equal(from({history: {...linked, again: true}, listsKept: true}), 'MDBList');
  // 1 October in UTC is when Halloween begins, whatever the day is where it is looked at.
  const was = process.env.TZ, on = at => suggestedFor(() => false, 'all', true, new Date(at)).picks.some(item => item.id === 'mdblist.41422.movie');
  try {for (const zone of ['Pacific/Auckland', 'America/Los_Angeles']) {process.env.TZ = zone; assert.deepEqual([on('2026-09-30T23:30:00Z'), on('2026-10-01T00:30:00Z'), on('2026-11-01T23:30:00Z'), on('2026-11-02T00:30:00Z')], [false, true, true, false], zone);}}
  finally {if (was === undefined) delete process.env.TZ; else process.env.TZ = was;}
});
/* Lists shared with the hub on any Home, as the site and the Worker both work them out (src/data.ts; learned:D-SH-1). */
test('a shared list on the hub’s or a group’s Home reaches everyone following it, as any row there; one no longer shared leaves every Home; its sharer sees each list once', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {defaultRows, defaultSettings, linkedOf, newPerson, onceOn, personRows, quietOf, sharedWith, sharesOn} = await import('../src/data.ts'); hooks.deregister();
  const ADA = 'shared-by.aaaaaaaaaaaa', HEIST = 'shared.111111111111', LIKED = 'shared.222222222222';
  const shared = [{id: ADA, from: 'Ada', by: 'ada', lists: [{id: HEIST, title: 'Heist nights', list: 'trakt-mine.501'}, {id: LIKED, title: 'Liked one', list: 'trakt-liked.777'}]}];
  const onHub = {id: ADA, title: 'Shared by Ada', kind: 'Collection · 1 list', source: 'Trakt', origin: 'hub', on: true}, onGroup = {id: LIKED, title: 'Liked one', kind: 'List', source: 'Shared by Ada', origin: 'group', on: true};
  const baseRows = defaultRows().filter(row => !['trakt-lists', 'trakt-liked-lists'].includes(row.id));
  const hub = {rows: [onHub, ...baseRows], defaults: defaultSettings(), groups: [{id: 'g', name: 'G', rows: null, settings: {}}, {id: 'f', name: 'F', rows: [onGroup, ...baseRows], settings: {}}], people: [], shared};
  const who = (name, group, extra = {}) => ({...newPerson(hub, name, group), ...extra}), ben = who('Ben', 'g'), dot = who('Dot', 'f'), ada = who('Ada', 'g', {id: 'ada', history: {username: 'a', again: false}});
  const sharedOf = (person, on = hub) => personRows(on, person).filter(row => /^shared/.test(row.id)).map(row => [row.id, row.title, row.kind, row.on]);
  // Ben follows the hub's Home: the collection, counted as it is now. Dot follows her group's: the list. A Home made their own keeps it.
  // (Her group's Home was kept whole without the hub's collection: read as its changes, that row is there, off: learned:D-HM-1.)
  assert.deepEqual(sharedOf(ben), [[ADA, 'Shared by Ada', 'Collection · 2 lists', true]]); assert.deepEqual(sharedOf(dot), [[LIKED, 'Liked one', 'List', true], [ADA, 'Shared by Ada', 'Collection · 2 lists', false]]);
  const benOwn = who('Ben', 'g', {rows: personRows(hub, ben)}); assert.deepEqual(sharedOf(benOwn), sharedOf(ben));
  // One list unshared: the collection keeps the other, the row that was that list goes. Nothing shared: gone from every Home, the
  // hub's and the group's as the site shows them too.
  const one = {...hub, shared: [{...shared[0], lists: [shared[0].lists[0]]}]};
  assert.deepEqual(sharedOf(ben, one), [[ADA, 'Shared by Ada', 'Collection · 1 list', true]]); assert.deepEqual(sharedOf(dot, one), [[ADA, 'Shared by Ada', 'Collection · 1 list', false]]);
  for (const person of [ben, dot, benOwn]) assert.deepEqual(sharedOf(person, {...hub, shared: undefined}), [], person.name);
  assert.deepEqual(sharesOn(hub.rows, undefined).filter(row => /^shared/.test(row.id)), []); assert.equal(sharesOn(hub.rows, shared)[0].kind, 'Collection · 2 lists');
  // Never another hub's: the same ids shared elsewhere are not this hub's, so the row is on nobody's Home here.
  assert.deepEqual(sharedOf(ben, {...hub, shared: [{...shared[0], id: 'shared-by.bbbbbbbbbbbb'}]}), []);
  // The sharer is never offered her own in Add row, but the hub's Home gives it to her: each list once. With neither of her lists rows on,
  // both are in it; with My lists, the list she liked; with both, none, and her page says why.
  assert.deepEqual(sharedWith(shared, 'ada'), []); assert.deepEqual(sharedOf(ada), [[ADA, 'Shared by Ada', 'Collection · 2 lists', true]]);
  const shelf = [{id: 'trakt-mine.501', title: 'Heist nights'}, {id: 'trakt-liked.777', title: 'Liked one'}], rowsOn = (person, ids, extra = {}) => [...personRows(hub, person), ...ids.map(id => ({id, title: id, kind: 'Collection', source: 'Trakt', origin: 'own', on: true, ...extra}))];
  const left = (rows, of = 'ada', list = shared) => onceOn(list, of, rows, shelf)[0].lists.map(item => item.id);
  assert.deepEqual(left(rowsOn(ada, [])), [HEIST, LIKED]); assert.deepEqual(left(rowsOn(ada, ['trakt-lists'])), [LIKED]); assert.deepEqual(left(rowsOn(ada, ['trakt-liked-lists'])), [HEIST]);
  assert.deepEqual(left(rowsOn(ada, ['trakt-lists'], {on: false})), [HEIST, LIKED], 'switched off, they show nothing');
  assert.deepEqual(left(rowsOn(ada, ['trakt-lists'], {tiles: [{id: 'trakt-mine.501', hidden: true}]})), [HEIST, LIKED], 'hidden there, it is not shown there');
  const both = rowsOn(ada, ['trakt-lists', 'trakt-liked-lists']), once = onceOn(shared, 'ada', both, shelf);
  assert.deepEqual(once[0].lists, []); assert.deepEqual(quietOf(both, linkedOf(hub, ada), once), {[ADA]: 'On this Home already, in My lists or Lists I liked.'});
  // A list of hers as a row of its own, from her group's Home: the same.
  const adaF = who('Ada', 'f', {id: 'ada', history: {username: 'a', again: false}}), liked = rowsOn(adaF, ['trakt-liked-lists']);
  assert.deepEqual(quietOf(liked, linkedOf(hub, adaF), onceOn(shared, 'ada', liked, shelf)), {[LIKED]: 'On this Home already, in My lists or Lists I liked.'});
  // Nobody else's is cut, whatever their own lists hold (Ben liked the same list); and without which list each is (the manager's
  // view), nothing is.
  assert.deepEqual(left(rowsOn(ben, ['trakt-liked-lists']), 'ben'), [HEIST, LIKED]);
  assert.deepEqual(left(both, 'ada', [{...shared[0], lists: shared[0].lists.map(({list: _, ...rest}) => rest)}]), [HEIST, LIKED]);
});
/* Up Next (src/data.ts, nextFor; learned:D-RW-1). */
test('Up Next is offered only with Trakt connected and its sync off; switched on it stays, saying when the app’s own Next Up covers it; from the Home above it reaches only those it is offered to', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {defaultRows, defaultSettings, hubHome, linkedOf, newPerson, personRows, quietOf, rowsOf} = await import('../src/data.ts'); hooks.deregister();
  const on = rows => rows.map(row => row.id === 'up-next' ? {...row, on: true} : row), hub = {rows: defaultRows(), defaults: defaultSettings(), groups: [{id: 'g', name: 'G', rows: null, settings: {}}], people: []};
  const who = (extra = {}, at = hub) => ({...newPerson(at, 'Ada', 'g'), ...extra}), upNext = (person, at = hub) => personRows(at, person).find(row => row.id === 'up-next');
  // (Without Trakt, once they played something here: no row of their own is filled before.)
  const trakt = {history: {username: 'a', again: false}}, synced = {...trakt, matching: {on: true}}, none = {played: true};
  // Off by default, and listed (in Add row) only with Trakt connected and its sync off.
  assert.equal(defaultRows().find(row => row.id === 'up-next').on, false);
  assert.equal(upNext(who(none)), undefined); assert.equal(upNext(who(synced)), undefined); assert.equal(upNext(who(trakt)).on, false);
  // The same on a Home of their own with it off: not listed for those it is not offered to.
  for (const extra of [none, synced]) assert.equal(upNext(who({...extra, rows: defaultRows()})), undefined, JSON.stringify(extra)); assert.equal(upNext(who({...trakt, rows: defaultRows()})).on, false);
  // On a Home of their own and on: kept, whatever. With sync on it says the app's own Next Up covers it now.
  for (const extra of [none, trakt, synced]) assert.equal(upNext(who({...extra, rows: on(defaultRows())})).on, true, JSON.stringify(extra));
  const note = (extra, mine) => {const person = who({...extra, rows: on(defaultRows())}); return quietOf(personRows(hub, person), linkedOf(hub, person), [], mine);};
  assert.deepEqual(note(synced), {'up-next': 'Your app’s Next Up covers this now.'}); assert.deepEqual(note(synced, false), {'up-next': 'Their app’s Next Up covers this now.'});
  assert.deepEqual(note(trakt), {}); assert.deepEqual(note(none), {});
  // On the hub's Home and on: only those it is offered to get it. Switched on the old way, on top of the Home above, it stays.
  const hubOn = {...hub, rows: on(hub.rows)};
  assert.equal(upNext(who(none, hubOn), hubOn), undefined); assert.equal(upNext(who(synced, hubOn), hubOn), undefined); assert.equal(upNext(who(trakt, hubOn), hubOn).on, true);
  assert.equal(upNext(who({...none, picks: {'up-next': true}}, hubOn), hubOn).on, true);
  // A Home with changes of its own elsewhere still follows the Home above for Up Next: it reaches only those it is offered to.
  const saved = extra => upNext(who({...extra, home: [{id: 'trending-movies', on: false}]}, hubOn), hubOn)?.on;
  assert.deepEqual([saved(none), saved(synced), saved(trakt)], [undefined, undefined, true]);
  // The Worker's own (rowsOf, as native.ts and ahead.ts call it): the same.
  const sent = has => rowsOf(null, hubHome(hubOn), {lists: false, watched: true, ...has}).find(row => row.id === 'up-next')?.on;
  assert.deepEqual([sent({trakt: true}), sent({trakt: true, synced: true}), sent({trakt: false})], [true, undefined, undefined]);
});
/* One rule, one story (learned:D-RW-4, as the owner unified it on 25 Dec): a row on someone's own Home with nothing for them right now
   stays in its place on their Home here, says why and what fills it in one shape, and can be moved or switched off like any row.
   The cast: Mo, a member who has only downloaded a film here (no account, nothing played); Zia, who has done nothing yet; Lu, with
   Trakt connected and no list of her own. */
test('a row with nothing for someone now waits in its place on their Home, saying why and what fills it, the same way for each case: no account, nothing watched or downloaded yet, no list; the manager moves or switches it off like any other (learned:D-RW-4)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {defaultRows, defaultSettings, emptyWait, hubHome, linkedOf, newPerson, personRows, placedAfter, rowsOf, waitingRows} = await import('../src/data.ts'); hooks.deregister();
  const hub = {rows: defaultRows(), defaults: defaultSettings(), groups: [{id: 'g', name: 'G', rows: null, settings: {}}], people: []};
  const who = (name, extra = {}) => ({...newPerson(hub, name, 'g'), ...extra}), ids = rows => rows.map(row => row.id);
  const mo = who('Mo', {fetched: true}), zia = who('Zia'), lu = who('Lu', {history: {username: 'lu', again: false}});
  // Every row of the Home above is on each of their Homes, in the same order, whatever they have: none is taken away.
  const order = ids(personRows(hub, lu)).filter(id => id !== 'up-next');
  for (const person of [mo, zia]) assert.deepEqual(ids(personRows(hub, person)), order, person.name);
  // Mo, as her manager sees her: the Watchlist needs an account, Recently Watched waits for a finished watch; Recommended and New for
  // you fill from her download, so they don't wait. My lists and Lists I liked need an account too.
  const said = (person, mine = false, shelf) => waitingRows(personRows(hub, person), linkedOf(hub, person), mine, shelf);
  assert.deepEqual(said(mo), {
    watchlist: {line: 'Needs Trakt or MDBList', said: 'Needs Trakt or MDBList, so it’s on none of their apps. It comes on by itself once they connect one.', connect: 'Trakt or MDBList'},
    'recently-watched': {line: 'Fills once they finish something in their apps', said: 'Nothing in it yet, so it’s on none of their apps. It comes on by itself once they finish something in their apps.'},
    'trakt-lists': {line: 'Needs Trakt or MDBList', said: 'Needs Trakt or MDBList, so it’s on none of their apps. It comes on by itself once they connect one.', connect: 'Trakt or MDBList'},
    'trakt-liked-lists': {line: 'Needs Trakt or MDBList', said: 'Needs Trakt or MDBList, so it’s on none of their apps. It comes on by itself once they connect one.', connect: 'Trakt or MDBList'}});
  // Her Watchlist and lists rows say no account of hers they don't have: "Trakt or MDBList" (no pill).
  assert.deepEqual(personRows(hub, mo).filter(row => ['watchlist', 'trakt-lists'].includes(row.id)).map(row => row.source), ['Trakt or MDBList', 'Trakt or MDBList']);
  // Zia, on her own page: the rows that follow watching say what she has yet to do, to her.
  const zias = said(zia, true);
  assert.deepEqual(Object.keys(zias).sort(), ['new-for-you', 'recently-watched', 'recommended-movies', 'recommended-series', 'trakt-liked-lists', 'trakt-lists', 'watchlist'].filter(id => personRows(hub, zia).find(row => row.id === id).on).sort());
  assert.deepEqual(zias['recommended-movies'], {line: 'Fills once you watch or download something in your apps', said: 'Nothing in it yet, so it’s on none of your apps. It comes on by itself once you watch or download something in your apps.'});
  // Lu has Trakt: nothing of hers waits for an account or a watch. Her lists, once worked out with none she made, wait for one; her
  // liked one is there. Not worked out yet: not known, so nothing is said.
  assert.deepEqual(said(lu, true), {}); assert.deepEqual(said(lu, true, {at: 0, tiles: []}), {});
  assert.deepEqual(said(lu, true, {at: 1, tiles: [{liked: true}]}), {'trakt-lists': {line: 'Fills once you make a list on Trakt', said: 'No list yet, so it’s on none of your apps. It comes on by itself once you make one on Trakt.'}});
  // Known empty, in the same shape.
  assert.deepEqual(emptyWait(false), {line: 'Nothing in it now', said: 'Nothing in it now, so it’s on none of their apps. It comes on by itself once it has something.'});
  // The manager moves Mo's waiting Recently Watched to the top and switches her Watchlist off, as any row: both kept; a row off says
  // nothing of waiting (it is off).
  const moved = who('Mo', {fetched: true, home: placedAfter([{id: 'watchlist', on: false}], 'recently-watched', null, order[order.indexOf('recently-watched') - 1])});
  const rows = personRows(hub, moved);
  assert.equal(rows[0].id, 'recently-watched'); assert.equal(rows.find(row => row.id === 'watchlist').on, false);
  assert.deepEqual(Object.keys(said(moved)).sort(), ['recently-watched', 'trakt-liked-lists', 'trakt-lists']);
  // The Worker sends the same rows (rowsOf, as native.ts calls it): the waiting ones are in her setup, in their places.
  const sent = ids(rowsOf(null, hubHome(hub), {trakt: false, lists: false, watched: false, interest: true}));
  assert.deepEqual(sent, order);
});
test('the lists under the ready-made folders and rows are checked once a week with the hub’s MDBList key, a few a run, and those gone or nearly empty are named', {skip: !process.features.typescript}, async () => {
  const {env, run, counts} = await memoryDb(), work = await bundled("export {listcheck, CURATED} from './worker/listcheck'; export {putSecret} from './worker/util';"), was = {fetch: globalThis.fetch, now: Date.now};
  const ids = [...work.CURATED.keys()], gone = 91390, small = 198749, asked = [], said = {busy: false};
  assert.ok(ids.length > 90 && ids.includes(gone) && ids.includes(small) && ids.includes(86628), `${ids.length} lists`);
  // MDBList: the Anime shows' list gone, the Star Wars films' down to 5, and one fault on its side (which names nothing).
  globalThis.fetch = async input => {
    const url = new URL(String(input)), id = Number(url.pathname.split('/').pop()); asked.push(id); assert.equal(url.searchParams.get('apikey'), 'hub-key');
    if (said.busy) return new Response('{}', {status: 429});
    return id === gone ? new Response('{}', {status: 404}) : id === 86628 ? new Response('', {status: 503}) : new Response(JSON.stringify([{id, name: 'L', items: id === small ? 5 : 100}]));
  };
  let time = Date.parse('2026-12-04T03:00:00Z'); Date.now = () => time;
  try {
    Object.assign(env, {MDBLIST_API: 'https://mdblist.test'}); run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h', 'c', 'o', '{}', 1)", []);
    const step = async () => {counts.db = 0; asked.length = 0; const did = await work.listcheck(env); return {did, db: counts.db, out: asked.length};}, kept = () => JSON.parse(run("SELECT items FROM rows_cache WHERE kind = 'lists'", []).results[0]?.items ?? '{}');
    assert.deepEqual(await step(), {did: false, db: 1, out: 0}, 'no MDBList key: nothing asked');
    await (await work.putSecret(env, 'h', '#hub', 'key:mdblist', {key: 'hub-key', username: 'hublists'})).run();
    // A run MDBList turns away (429) reads nothing more, and the hub is left be for an hour, so other work has the runs meanwhile.
    said.busy = true; assert.deepEqual(await step(), {did: true, db: 3, out: 1}); assert.equal(kept().todo.length, ids.length); said.busy = false;
    assert.deepEqual(await step(), {did: false, db: 1, out: 0}); time += 3_600_000;
    const runs = []; for (let n = 0; n < 10; n++) {const got = await step(); if (!got.did) break; runs.push(got);}
    assert.equal(runs.length, Math.ceil(ids.length / 25)); assert.ok(runs.every(got => got.out <= 25 && got.db <= 3), JSON.stringify(runs));
    assert.deepEqual(kept().bad, ['Genres: Anime (gone)', 'Star Wars: Movies (5 titles)']);
    // The one that did not answer is counted, so the round is not said to have found them all there.
    assert.deepEqual([kept().todo, kept().unknown, kept().checked, kept().next], [undefined, 1, time / 1000, time / 1000 + 7 * 86400]);
    // A week on, all again.
    assert.equal((await step()).did, false); time += 7 * 86_400_000; assert.deepEqual(await step(), {did: true, db: 3, out: 25});
  } finally {globalThis.fetch = was.fetch; Date.now = was.now;}
});
/* Stream sources added by link, checked (worker/addons.ts; learned:D-AD-2), on a database of their own with the outside made up: each
   source's manifest and its streams for the one title asked, and the hub's notification address (ntfy). Every run's time is the test's. */
test('stream sources added by link are asked for a well-known film every 15 minutes, their streams given 15 seconds; two problem checks in a row are trouble, told once to whoever runs the hub in the source’s own words, and over only after two good checks in a row; recovering says nothing; the link is never kept, said or sent (learned:D-AD-2)', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), work = await bundled("export {addonChecks, addonTroubleOf, addonTroubleQuery, probeOf, streamsOf, saidOf, PROBE} from './worker/addons'; export {putSecret} from './worker/util'; export {hubKindOf, sentKindOf, addonToldSaid, addonTroubleSaid, HUB_KINDS} from './src/data';"), was = {fetch: globalThis.fetch, now: Date.now, timeout: AbortSignal.timeout};
  // A link that holds its setup, as an install link does: never to be found anywhere the hub writes or sends.
  const TOKEN = 'sEcReT-setup-7f3a', pithos = `https://pithos.example/${TOKEN}/manifest.json`, shows = 'https://shows.example/manifest.json', OFF = 'https://off.example/manifest.json';
  // What each source answers, by host: its manifest and its streams ('down': no answer; a number: that status; a string: that text).
  const film = {id: 'org.pithos', name: 'Pithos', resources: ['stream'], types: ['movie', 'series'], idPrefixes: ['tt']};
  const playable = {streams: [{name: 'Pithos', title: 'The film 1080p', url: 'https://cdn.example/film.mkv'}]};
  const said = {pithos: {manifest: film, streams: playable}, shows: {manifest: {id: 'org.shows', name: 'Shows', resources: [{name: 'stream', types: ['series'], idPrefixes: ['tt']}], types: ['series']}, streams: {streams: []}}, off: {manifest: film, streams: playable}};
  // How long each answer takes, by host and part (ms; none: at once), against the wait its call was given, with no real waiting: each
  // call's AbortSignal.timeout is noted, and an answer slower than it is cut off as the wait would.
  const asked = [], posted = [], takes = {}, waits = new WeakMap();
  AbortSignal.timeout = ms => {const signal = new AbortController().signal; waits.set(signal, ms); return signal;};
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'ntfy.sh') {posted.push({title: init.headers?.title, body: String(init.body)}); return new Response('', {status: 200});}
    const host = url.hostname.split('.')[0], kind = url.pathname.endsWith('/manifest.json') ? 'manifest' : 'streams';
    asked.push(`${url.hostname}${url.pathname}`); waited.push(`${host} ${kind} ${waits.get(init.signal)}`);
    if ((takes[host]?.[kind] ?? 0) >= waits.get(init.signal)) throw new DOMException('The operation timed out.', 'TimeoutError');
    const one = said[host], part = one[kind];
    if (part === 'down') throw new TypeError('fetch failed');
    return typeof part === 'number' ? new Response('{}', {status: part}) : new Response(typeof part === 'string' ? part : JSON.stringify(part));
  };
  const t0 = Date.parse('2026-12-25T02:00:00Z'), EVERY = 300_000, Q = 900_000; let time = t0; Date.now = () => time;
  const hubData = addons => JSON.stringify({hostUrl: '', services: [], defaults: {sources: ['library', 'custom-pithos', 'custom-shows']}, rows: [], addons: [{id: 'library', name: 'Your library', note: '', locked: true}, {id: 'torrentio', name: 'Torrentio', note: ''}, ...addons]});
  const listed = [{id: 'custom-pithos', name: 'Pithos', note: '', custom: true, url: pithos}, {id: 'custom-shows', name: 'Shows', note: '', custom: true, url: shows}, {id: 'custom-off', name: 'Off', note: '', custom: true, url: OFF}];
  const waited = [], step = async at => {time = at; asked.length = 0; waited.length = 0; return work.addonChecks(env, at, EVERY);};
  const row = addon => run('SELECT link, at, state, n, since, reason, had, told, good FROM addon_checks WHERE hub = ? AND addon = ?', ['h', addon]).results[0];
  // The manager's lines (the state's addonTrouble: their source's row and Needs a look).
  const trouble = async () => work.addonTroubleOf((await work.addonTroubleQuery(env, 'h').all()).results, listed);
  const notes = () => run("SELECT person, kind, key, title, body, delivered FROM notes_sent WHERE hub = 'h' ORDER BY rowid", []).results.map(one => ({...one}));
  try {
    run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h', 'c', 'o', ?, 1)", [hubData(listed)]);
    // The title asked for, by what each manifest says it serves: the film, else the show's first episode; nothing for ids not IMDb's, or a
    // manifest with no streams (its manifest is all that is checked then).
    assert.deepEqual([work.probeOf(film), work.probeOf(said.shows.manifest), work.probeOf({resources: ['stream'], types: ['movie'], idPrefixes: ['kitsu:']}), work.probeOf({resources: ['catalog', 'meta'], types: ['movie']}), work.probeOf({types: ['movie']})],
      [`movie/${work.PROBE.movie}`, `series/${work.PROBE.series}`, null, null, `movie/${work.PROBE.movie}`]);
    // A streams answer: playable streams counted; with none, an error stream's own words kept, on one line, no link, cut short.
    assert.deepEqual(work.streamsOf({streams: [{url: 'https://x.example/a'}, {infoHash: 'abc'}, {externalUrl: 'https://x.example/page', title: 'Open the page'}]}), {answered: true, streams: 2});
    assert.deepEqual(work.streamsOf({streams: [{externalUrl: `https://pithos.example/${TOKEN}/configure`, name: 'Pithos', description: `MovieBox changed\nits API. See https://pithos.example/${TOKEN}/help <b>now</b>`}]}), {answered: true, streams: 0, reason: 'MovieBox changed its API. See now'});
    assert.deepEqual([work.streamsOf({streams: []}), work.streamsOf({metas: []}), work.streamsOf(null)], [{answered: true, streams: 0}, {answered: false, streams: null}, {answered: false, streams: null}]);
    assert.equal(work.saidOf('x'.repeat(400)).length, 160);
    // With nowhere to tell (no device, no address), trouble is not noted as told: it goes once there is somewhere.
    await (await work.putSecret(env, 'h', '#hub', 'key:notify', 'https://ntfy.sh/aiohub-test-topic')).run();
    // First run: each source on for someone asked for its manifest and the title (two calls each); one off for everyone never. The manifest
    // is given 8 seconds, the streams 15: Pithos, looking the title up as it is asked, answers in 10 and is working (29 Dec).
    takes.pithos = {streams: 10_000};
    assert.equal(await step(t0), true);
    assert.deepEqual(asked.sort(), [`pithos.example/${TOKEN}/manifest.json`, `pithos.example/${TOKEN}/stream/movie/tt0111161.json`, 'shows.example/manifest.json', 'shows.example/stream/series/tt0903747:1:1.json']);
    assert.deepEqual(waited.sort(), ['pithos manifest 8000', 'pithos streams 15000', 'shows manifest 8000', 'shows streams 15000']);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').had, row('custom-shows').state, row('custom-off')], ['ok', 1, 'none', undefined]);
    delete takes.pithos;
    // Not again within the quarter hour.
    assert.equal(await step(t0 + EVERY), false); assert.deepEqual(asked, []);
    // Shows never had streams for its title: answering none, again and again, is no problem.
    for (const at of [t0 + Q, t0 + 2 * Q]) await step(at);
    assert.deepEqual([row('custom-shows').state, row('custom-shows').n], ['none', 0]);
    // 25 Dec: MovieBox answers play with a stand-in clip, so Pithos answers with an error stream and nothing to play. One check is not trouble.
    said.pithos.streams = {streams: [{name: 'Pithos', title: `⚠️ MovieBox sent a 23-second preview instead of the film.\nTry again later. https://pithos.example/${TOKEN}/configure`, externalUrl: `https://pithos.example/${TOKEN}/configure`}]};
    await step(t0 + 3 * Q); assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').told], ['empty', 1, (t0 + 3 * Q) / 1000, 0]); assert.equal(posted.length, 0);
    // Two in a row: told once, in its own words, as the hub's own Needs a look line of its own kind, and kept in notes_sent.
    await step(t0 + 4 * Q);
    const reason = '⚠️ MovieBox sent a 23-second preview instead of the film. Try again later.', since = (t0 + 3 * Q) / 1000;
    assert.deepEqual(posted, [{title: 'AIOHub: Needs a Look', body: `Pithos isn’t finding streams. It says: “${reason}”`}]);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').reason, row('custom-pithos').told], ['empty', 2, since, reason, (t0 + 4 * Q) / 1000]);
    assert.deepEqual(notes(), [{person: '#hub', kind: 'needs', key: `#hub addon custom-pithos ${since}`, title: 'Needs a Look', body: `Pithos isn’t finding streams. It says: “${reason}”`, delivered: 1}]);
    assert.equal(work.sentKindOf(true, 'needs', `#hub addon custom-pithos ${since}`), 'addons', 'Recent names its kind'); assert.equal(work.hubKindOf(true, `addon custom-pithos ${since}`), 'addons');
    assert.ok(work.HUB_KINDS.some(kind => kind.id === 'addons'), 'with its own switch on each device');
    // While it stands, nothing more is told: not as it goes on, nor when it stops answering at all (the same trouble).
    await step(t0 + 5 * Q); said.pithos.manifest = 503; await step(t0 + 6 * Q);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since], ['failed', 4, since]); assert.equal(posted.length, 1);
    // Working again once (a sleeping computer awake for a moment): the trouble stands, its line as it was, since the first problem check,
    // and nothing is sent. A problem check between starts the count again, and says nothing new either (owner, 29 Dec).
    const standing = [{id: 'custom-pithos', name: 'Pithos', what: 'answer', since}];
    said.pithos.manifest = film; said.pithos.streams = playable; await step(t0 + 7 * Q);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').told, row('custom-pithos').good], ['failed', 4, since, (t0 + 4 * Q) / 1000, 1]);
    assert.deepEqual(await trouble(), standing); assert.equal(posted.length, 1);
    said.pithos.manifest = 503; await step(t0 + 8 * Q);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').good], ['failed', 5, since, 0]);
    said.pithos.manifest = film; await step(t0 + 9 * Q); assert.equal(row('custom-pithos').good, 1);
    said.pithos.manifest = 'down'; await step(t0 + 10 * Q);
    assert.deepEqual([row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').good], [6, since, 0]); assert.deepEqual(await trouble(), standing); assert.equal(posted.length, 1);
    // An answer slower than the streams' 15 seconds is no answer: a problem check, the trouble still the same one.
    said.pithos.manifest = film; await step(t0 + 11 * Q); takes.pithos = {streams: 15_000}; await step(t0 + 12 * Q); delete takes.pithos;
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').good], ['failed', 7, 0]); assert.equal(posted.length, 1);
    // Two good checks in a row: the trouble goes with nothing said.
    await step(t0 + 13 * Q); assert.deepEqual(await trouble(), standing);
    await step(t0 + 14 * Q);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').since, row('custom-pithos').reason, row('custom-pithos').told, row('custom-pithos').good], ['ok', 0, null, null, 0, 0]);
    assert.deepEqual(await trouble(), []); assert.equal(posted.length, 1);
    // One problem check and then a good one, with no trouble, is nothing: the next good check needs no second.
    said.pithos.manifest = 503; await step(t0 + 15 * Q); said.pithos.manifest = film; await step(t0 + 16 * Q);
    assert.deepEqual([row('custom-pithos').state, row('custom-pithos').n, row('custom-pithos').good], ['ok', 0, 0]);
    // Trouble anew is told anew: an answer that isn't JSON, then none at all, is not answering.
    said.pithos.manifest = '<html>Bad gateway</html>'; await step(t0 + 17 * Q); said.pithos.manifest = 'down'; await step(t0 + 18 * Q);
    assert.deepEqual(posted.map(one => one.body), [`Pithos isn’t finding streams. It says: “${reason}”`, 'Pithos isn’t answering, so it adds nothing to anyone’s streams for now.']);
    assert.equal(notes()[1].key, `#hub addon custom-pithos ${(t0 + 17 * Q) / 1000}`);
    // Shows finds streams once: from then on, none for that title is trouble (its streams gone), said plainly with no words of its own.
    said.pithos.manifest = film; said.shows.streams = playable; await step(t0 + 19 * Q); said.shows.streams = {streams: []}; await step(t0 + 20 * Q); await step(t0 + 21 * Q);
    assert.deepEqual([row('custom-shows').state, row('custom-shows').n], ['empty', 2]); assert.equal(posted.at(-1).body, 'Shows isn’t finding streams, so it adds nothing to anyone’s streams for now.');
    // A new link (Configure) starts its run of checks again; that it had streams stays.
    const relinked = listed.map(one => one.id === 'custom-shows' ? {...one, url: 'https://shows.example/new-setup/manifest.json'} : one); said.shows.streams = {streams: []};
    run("UPDATE hubs SET data = ? WHERE id = 'h'", [hubData(relinked)]); await step(t0 + 22 * Q);
    assert.deepEqual([row('custom-shows').state, row('custom-shows').n, row('custom-shows').had, row('custom-shows').told], ['empty', 1, 1, 0]);
    // The link is never kept, said or sent: only a short hash of it, to see a new one.
    const everything = JSON.stringify([run('SELECT * FROM addon_checks', []).results, run('SELECT * FROM notes_sent', []).results, posted]);
    for (const part of [TOKEN, 'pithos.example', 'shows.example', 'new-setup', 'manifest.json']) assert.ok(!everything.includes(part), part);
    assert.match(row('custom-pithos').link, /^[0-9a-f]{16}$/);
    // Taken off the list, or off for everyone: forgotten at the next quarter hour.
    run("UPDATE hubs SET data = ? WHERE id = 'h'", [hubData(relinked.filter(one => one.id !== 'custom-shows'))]); await step(t0 + 23 * Q);
    assert.deepEqual([row('custom-shows'), row('custom-pithos').state], [undefined, 'ok']);
    // Many sources: three a run at most (two calls each), the longest unchecked first; the rest at the next runs.
    const many = Array.from({length: 5}, (_, n) => ({id: `custom-m${n}`, name: `M${n}`, note: '', custom: true, url: `https://off.example/m${n}/manifest.json`}));
    run("UPDATE hubs SET data = ? WHERE id = 'h'", [JSON.stringify({...JSON.parse(hubData(listed.slice(0, 1))), defaults: {sources: ['custom-pithos', ...many.map(one => one.id)]}, addons: [...listed.slice(0, 1), ...many]})]);
    await step(t0 + 23 * Q + EVERY); assert.equal(asked.length, 6); assert.equal(run("SELECT count(*) AS n FROM addon_checks WHERE addon LIKE 'custom-m%'", []).results[0].n, 3);
    await step(t0 + 23 * Q + 2 * EVERY); assert.equal(asked.length, 4); assert.equal(run("SELECT count(*) AS n FROM addon_checks WHERE addon LIKE 'custom-m%'", []).results[0].n, 5);
  } finally {globalThis.fetch = was.fetch; Date.now = was.now; AbortSignal.timeout = was.timeout;}
});
test('the hub’s MDBList key says whose it is: the account kept with it when saved, read with no call to MDBList; the weekly list check reads the key', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), work = await bundled("export {hubAccount, keyOf} from './worker/mdblist'; export {listcheck} from './worker/listcheck'; export {getSecret, putSecret} from './worker/util';"), was = {fetch: globalThis.fetch, now: Date.now};
  const asked = [];
  globalThis.fetch = async input => {const url = new URL(String(input)); asked.push(`${url.pathname} ${url.searchParams.get('apikey')}`); return new Response(JSON.stringify([{id: 1, name: 'L', items: 100}]));};
  const time = Date.parse('2026-12-04T03:00:00Z'); Date.now = () => time;
  try {
    Object.assign(env, {MDBLIST_API: 'https://mdblist.test'}); run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h', 'c', 'o', '{}', 1)", []);
    const account = () => work.hubAccount(env, 'h', run("SELECT value FROM secrets WHERE kind = 'key:mdblist'", []).results[0]?.value);
    assert.equal(await account(), null); assert.deepEqual([work.keyOf({key: 'hub-key', username: 'hublists'}), work.keyOf(null)], ['hub-key', null]);
    await (await work.putSecret(env, 'h', '#hub', 'key:mdblist', {key: 'hub-key', username: 'hublists'})).run();
    const sealed = run("SELECT value FROM secrets WHERE kind = 'key:mdblist'", []).results[0].value;
    assert.equal(await account(), 'hublists'); assert.deepEqual(asked, [], 'MDBList is never asked as the page is read');
    assert.equal(run("SELECT value FROM secrets WHERE kind = 'key:mdblist'", []).results[0].value, sealed, 'nothing written');
    assert.equal(await work.listcheck(env), true); assert.ok(asked.length && asked.every(call => call.endsWith(' hub-key')), asked.join());
  } finally {globalThis.fetch = was.fetch; Date.now = was.now;}
});
test('a ready-made row’s learnt titles stay when its list answers empty, and are read again in six hours', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), {titles} = await bundled("export {titles} from './worker/suggest';"), was = {fetch: globalThis.fetch, now: Date.now}, at = Date.parse('2026-12-04T03:00:00Z');
  globalThis.fetch = async input => new Response(JSON.stringify(String(input).includes('star-wars-movies') ? [] : [{id: 7, mediatype: 'movie', imdb_id: 'tt0000007'}]));
  Date.now = () => at;
  try {
    run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h', 'c', 'o', '{}', 1)", []); run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', '#hub', 'titles', 1, ?)", [JSON.stringify({next: 0, rows: {'m:11': 'sg.star-wars', 'm:12': 'gone.row'}})]);
    assert.equal(await titles(env), true); const kept = JSON.parse(run("SELECT items FROM rows_cache WHERE kind = 'titles'", []).results[0].items);
    assert.deepEqual([kept.rows['m:11'], kept.rows['m:7'] !== undefined, kept.next], ['sg.star-wars', true, at / 1000 + 6 * 3600]);
  } finally {globalThis.fetch = was.fetch; Date.now = was.now;}
});
/* The Track counts (learned:L-PL-10), deleted once (owner, 28 Dec: worker/forget.ts, forgetTracks). */
test('the Track counts are deleted once, with nothing else of rows_cache, and run again it finds none', async () => {
  // (A hub of its own: the counts were kept by hub, and the step deletes them whichever hub.)
  const hubId = 'tracks-hub';
  const step = async () => {const got = await fetch(`${BASE}/api/__test/step?name=tracks`, {method: 'POST'}); assert.equal(got.status, 200); return (await got.json()).worked;};
  const put = (person, kind) => sql(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', '${person}', '${kind}', 1, '{}') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`);
  const count = (person, kind) => sql(`SELECT count(*) AS n FROM rows_cache WHERE hub = '${hubId}' AND person = '${person}' AND kind = '${kind}'`)[0].n;
  try {
    put('report-tracks', 'tracks:2026-12-09'); put('report-tracks', 'tracks:2026-12-17'); put('ada', 'tracks:2026-12-09'); put('report-tracks', 'other');
    sql("DELETE FROM runs WHERE job = 'once:report-tracks'");
    assert.equal(await step(), true);
    assert.deepEqual([count('report-tracks', 'tracks:2026-12-09'), count('report-tracks', 'tracks:2026-12-17')], [0, 0]);
    // Only the counts: another person's row of that kind, and another kind under that name, stay.
    assert.deepEqual([count('ada', 'tracks:2026-12-09'), count('report-tracks', 'other')], [1, 1]);
    assert.equal(sql("SELECT count(*) AS n FROM runs WHERE job = 'once:report-tracks'")[0].n, 1);
    assert.equal(await step(), false);
  } finally {
    sql(`DELETE FROM rows_cache WHERE hub = '${hubId}' AND ((person = 'ada' AND kind = 'tracks:2026-12-09') OR (person = 'report-tracks' AND kind = 'other'))`);
  }
});
/* The counts of whether each app plays the audio and subtitle the hub picked (learned:D-AU-2), deleted once (owner, 29 Dec: "Remove
   it?" "Yes": worker/forget.ts, forgetTrackCounts), with each sitting's marks; the rest of a sitting stays. */
test('the counts of each app’s audio and subtitle are deleted once, with every sitting’s marks and nothing else of it, and run again it finds none', async () => {
  // (A hub of its own: the marks go on the sittings of every hub there is, the counts whichever hub.)
  const hubId = 'counts-hub', at = Math.floor(Date.now() / 1000);
  const step = async () => {const got = await fetch(`${BASE}/api/__test/step?name=${encodeURIComponent('track counts')}`, {method: 'POST'}); assert.equal(got.status, 200); return (await got.json()).worked;};
  try {
    sql(`INSERT INTO hubs (id, code, owner, data, created) VALUES ('${hubId}', 'counts-code', 'o', '{}', 1)`);
    sql(`INSERT INTO track_counts (hub, day, app, audio_followed, subtitle_switched) VALUES ('${hubId}', '2026-12-29', 'Odin', 3, 1), ('other-hub', '2026-12-29', 'Strand', 0, 2)`);
    sql(`INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, tracks) VALUES ('${hubId}', 'ada', 'marked-1', ${at - 1300}, 'Test · Den', 1200, 0, 0, 0, ${at}, '0-1200', '{"a":{"b":"followed","i":1},"s":{"b":"unsaid"}}')`);
    sql("DELETE FROM runs WHERE job = 'once:track-counts'");
    assert.equal(await step(), true);
    assert.equal(sql('SELECT count(*) AS n FROM track_counts')[0].n, 0, 'every hub’s counts');
    assert.deepEqual(sql(`SELECT position, parts, tracks FROM sittings WHERE hub = '${hubId}' AND person = 'ada' AND item = 'marked-1'`), [{position: 1200, parts: '0-1200', tracks: null}]);
    assert.equal(sql("SELECT count(*) AS n FROM runs WHERE job = 'once:track-counts'")[0].n, 1);
    assert.equal(await step(), false);
  } finally {
    sql(`DELETE FROM sittings WHERE hub = '${hubId}'`); sql(`DELETE FROM hubs WHERE id = '${hubId}'`);
  }
});
test('what Activity noted goes after half a year, and what the apps’ requests leave behind past its end, the log of each day’s picks after 60 days, the record of notifications sent and what was known of the versions offered after 30, where versions come from after a quarter of an hour, once a day from the cron, on a hub nobody plays on too', {skip: !process.features.typescript}, async () => {
  const {env, run, counts} = await memoryDb(), {forget} = await bundled("export {forget} from './worker/forget';"), was = Date.now, at = Date.parse('2026-12-04T03:00:00Z');
  try {
    Date.now = () => at; const days = n => at / 1000 - n * 86400;
    run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h', 'c', 'o', '{}', 1)", []);
    for (const [n, item] of [[181, 'old'], [179, 'kept']]) {
      run('INSERT INTO sittings (hub, person, item, started, updated) VALUES (?, ?, ?, ?, ?)', ['h', 'p', item, days(n), days(n)]); run('INSERT INTO starts (hub, person, item, at) VALUES (?, ?, ?, ?)', ['h', 'p', item, days(n)]);
      run('INSERT INTO fetches (hub, person, item, at, last) VALUES (?, ?, ?, ?, ?)', ['h', 'p', item, days(n), days(n)]); run('INSERT INTO watchlist_taps (hub, person, item, at) VALUES (?, ?, ?, ?)', ['h', 'p', item, days(n)]);
    }
    // A pick log by hub, person and day: one row a day, written over by a pick again that day.
    for (const n of [61, 60, 59]) run('INSERT INTO pick_days (hub, person, day, at) VALUES (?, ?, ?, ?)', ['h', 'p', new Date((days(n)) * 1000).toISOString().slice(0, 10), days(n)]);
    const logged = () => run('SELECT group_concat(day) AS days FROM (SELECT day FROM pick_days ORDER BY day)', []).results[0].days;
    // The record of notifications sent (worker/push.ts, noteSent): kept 30 days, every hub's and person's alike.
    for (const [n, key] of [[31, 'old'], [30.01, 'gone'], [29.99, 'kept'], [1, 'new']]) run('INSERT INTO notes_sent (hub, person, kind, key, title, body, at, delivered, failed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [n === 1 ? 'h2' : 'h', n === 1 ? '#hub' : 'p', 'near', key, 'Daily Limit', 'You’ve used 80% of today’s limit.', days(n), 1, 0]);
    const notes = () => run('SELECT group_concat(key) AS keys FROM (SELECT key FROM notes_sent ORDER BY at)', []).results[0].keys;
    // The version record (worker/front.ts, offered): 30 days from its last write. Where versions come from (worker/streams.ts, heardOf): a
    // quarter of an hour. The sizes kept before the record (rows_cache 'size:', written until 25 Dec): all of them, as nothing reads them.
    for (const [n, item] of [[30.01, 'gone'], [29.99, 'kept']]) run('INSERT INTO versions (hub, person, item, at, items) VALUES (?, ?, ?, ?, ?)', ['h', 'p', item, days(n), '{}']);
    for (const [ago, person] of [[901, 'gone'], [899, 'kept']]) run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', ?, 'heard', ?, '{}')", [person, at / 1000 - ago]);
    for (const [n, kind] of [[8, 'size:gone'], [6, 'size:kept']]) run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', 'p', ?, ?, '{}')", [kind, days(n)]);
    const versions = () => [run('SELECT group_concat(item) AS items FROM versions', []).results[0].items, run("SELECT group_concat(person) AS people FROM rows_cache WHERE kind = 'heard'", []).results[0].people, run("SELECT group_concat(kind) AS kinds FROM rows_cache WHERE kind LIKE 'size:%'", []).results[0].kinds];
    const left = () => ['sittings', 'starts', 'fetches', 'watchlist_taps'].map(table => run(`SELECT group_concat(item) AS items FROM (SELECT item FROM ${table} ORDER BY item)`, []).results[0].items);
    // What the apps' requests once let go now and then goes here alone: watching together past half a year, subtitle counts past 90
    // days, a title's kin past three days, a version exchange past a day, a clip past ten minutes, a circle sign-in or Quick Connect code
    // that ended, and request counts past a week. Each is kept up to its end.
    const ago = (seconds, key) => ({gone: at / 1000 - seconds - 1, kept: at / 1000 - seconds + 60})[key];
    for (const key of ['gone', 'kept']) {
      const started = key === 'gone' ? days(181) : days(179);
      run('INSERT INTO together (id, hub, starter, started) VALUES (?, ?, ?, ?)', [key, 'h', 'p', started]); run('INSERT INTO together_people (together, hub, person, invited) VALUES (?, ?, ?, ?)', [key, 'h', key, started]);
      run('INSERT INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES (?, ?, ?, ?, ?, ?, ?)', ['h', 'p', key, started, key, 'p', started]);
      run('INSERT INTO subtitles (hub, person, hour) VALUES (?, ?, ?)', ['h', key, Math.floor(at / 3_600_000) - 90 * 24 + (key === 'gone' ? -1 : 0)]);
      run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', '#tmdb', ?, ?, '{}')", [`kin:${key}`, ago(3 * 86400, key)]);
      run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', 'p', ?, ?, '{}')", [`first:${key}`, ago(86400, key)]);
      run('INSERT INTO clips (hub, person, device, item, at) VALUES (?, ?, ?, ?, ?)', ['h', 'p', 'tv', key, ago(600, key)]);
      run('INSERT INTO circle_gates (id, hub, circle, expires, created) VALUES (?, ?, ?, ?, ?)', [key, 'h', 'c', ago(0, key), 1]); run('INSERT INTO quick (secret, hub, code, expires) VALUES (?, ?, ?, ?)', [key, 'h', key, ago(0, key)]);
      const day = new Date((key === 'gone' ? days(8) : days(7)) * 1000).toISOString().slice(0, 10);
      run('INSERT INTO requests (day, hub, app) VALUES (?, ?, ?)', [day, 'h', key]); run('INSERT INTO requests_people (day, hub, person) VALUES (?, ?, ?)', [day, 'h', key]);
    }
    const traffic = () => [['together', 'id'], ['together_people', 'person'], ['together_plays', 'item'], ['subtitles', 'person'], ['clips', 'item'], ['circle_gates', 'id'], ['quick', 'secret'], ['requests', 'app'], ['requests_people', 'person']]
      .map(([table, column]) => run(`SELECT group_concat(${column}) AS kept FROM ${table}`, []).results[0].kept).concat(run("SELECT group_concat(kind) AS kept FROM (SELECT kind FROM rows_cache WHERE kind LIKE 'kin:%' OR kind LIKE 'first:%' ORDER BY kind)", []).results[0].kept);
    // Not in the run that starts an hour: nothing is asked.
    counts.db = 0; await forget(env, at + 600_000); assert.deepEqual([counts.db, left()], [0, Array(4).fill('kept,old')]);
    assert.equal(notes(), 'old,gone,kept,new'); await forget(env, at); assert.deepEqual(left(), Array(4).fill('kept')); assert.equal(logged(), ['2026-10-05', '2026-10-06'].join(), 'the last 60 days of picks stay');
    assert.deepEqual(traffic(), [...Array(9).fill('kept'), 'first:kept,kin:kept']);
    assert.equal(notes(), 'kept,new', 'the last 30 days of notifications sent stay'); assert.deepEqual(versions(), ['kept', 'kept', null]); const ran = run("SELECT at, count FROM runs WHERE job = 'forget'", []).results[0]; assert.deepEqual([ran.at, ran.count], [at / 1000, 1]);
    // Once a day: the next hours look, and do nothing until the day is over.
    counts.db = 0; Date.now = () => at + 3_600_000; await forget(env, at + 3_600_000); assert.equal(counts.db, 1);
    Date.now = () => at + 86_400_000; await forget(env, at + 86_400_000); assert.equal(run("SELECT count FROM runs WHERE job = 'forget'", []).results[0].count, 2);
  } finally {Date.now = was;}
});
/* One form per title (learned:L-AM-07; worker/versions.ts, canonical): the form apps send without dashes reads as the one form AIOMetadata
   writes; anything else stays as it came. */
test('one form per title: a packed id without dashes and with version 00 reads as the dashed one with 01; any other id as it came', {skip: !process.features.typescript}, async () => {
  const {canonical} = await bundled("export {canonical} from './worker/versions';");
  const film = pack('movie', 'tt0000101'), bare = id => `${id.replace(/-/g, '').slice(0, 26)}000000`;
  assert.deepEqual([canonical(bare(film)), canonical(bare(film).toUpperCase()), canonical(film), canonical('film-gate'), canonical('a1110100-0000-eaf7-78ff-ffffff510000')], [film, film, film, 'film-gate', 'a1110100-0000-eaf7-78ff-ffffff510000']);
});
/* The background work (worker/index.ts): on a schedule of every minute, every five minutes unless RUN_EVERY_MINUTE is on; one run at a
   time, the `cron` row its lease; what goes by the hour or the half hour (prune, forget, the ratings first, level sitting out) as often an
   hour at either pace. Against the database the tests make in memory, with nobody in it: every step looks, and finds nothing to do. */
test('the background work runs every five minutes, or every minute with RUN_EVERY_MINUTE on, one run at a time, and its hourly and half-hourly work comes as often an hour either way', {skip: !process.features.typescript}, async () => {
  const {default: worker} = await bundled("export {default} from './worker/index';"), was = {now: Date.now, fetch: globalThis.fetch}, hour = Date.parse('2026-12-04T03:00:00Z');
  // Each statement the run makes, as it is made.
  const watched = (db, said) => {const wrap = stmt => ({...stmt, bind: (...args) => wrap(stmt.bind(...args)), first: () => {said.push(stmt.sql); return stmt.first();}, all: () => {said.push(stmt.sql); return stmt.all();}, run: () => {said.push(stmt.sql); return stmt.run();}});
    return {prepare: sql => wrap(db.prepare(sql)), batch: list => {said.push(...list.map(one => one.sql)); return db.batch(list);}};};
  const go = async (env, at, cron = '* * * * *', setting) => {const pending = []; Date.now = () => at + 1000; await worker.scheduled({scheduledTime: at, cron}, {...env, ...(setting ? {RUN_EVERY_MINUTE: setting} : {})}, {waitUntil: work => pending.push(work), passThroughOnException() {}}); await Promise.all(pending);};
  const RATE = "SELECT r.hub, r.person FROM rows_cache r WHERE r.kind = ? AND r.at <= ? AND json_array_length(r.items, '$.want') > 0", LEVEL = 'SELECT l.hub, l.person, l.work, l.total, l.done';
  globalThis.fetch = async input => {throw new Error(`nothing is asked outside: ${input}`);};
  try {
    // An hour of the schedule, a minute at a time (or at each fifth minute, as an older schedule of every five minutes would wake it).
    const anHour = async (cron, setting) => {
      const {env, run} = await memoryDb(), said = [], db = {...env, DB: watched(env.DB, said)};
      for (let minute = 0; minute < 60; minute += cron === '* * * * *' ? 1 : 5) await go(db, hour + minute * 60_000, cron, setting);
      const runs = run("SELECT count FROM runs WHERE job = 'cron'", []).results[0]?.count ?? 0, times = start => said.filter(sql => sql.startsWith(start)).length;
      return {runs, prune: times('DELETE FROM kept WHERE at < ?1'), forget: said.filter(sql => sql === 'SELECT job, at FROM runs WHERE job IN (?, ?, ?, ?)').length, rateFirst: times(RATE) - runs, levelOut: runs - times(LEVEL)};
    };
    const hourly = {prune: 1, forget: 1, rateFirst: 2, levelOut: 3};
    assert.deepEqual(await anHour('* * * * *'), {runs: 12, ...hourly}, 'unset: every five minutes; the minutes between read one thing');
    assert.deepEqual(await anHour('* * * * *', 'off'), {runs: 12, ...hourly});
    assert.deepEqual(await anHour('* * * * *', 'on'), {runs: 60, ...hourly}, 'on: every minute, and the hourly work no more often');
    assert.deepEqual(await anHour('*/5 * * * *', 'on'), {runs: 12, ...hourly}, 'woken every five minutes, it runs every five whatever the setting');
    // A minute between the fifth ones, with the setting off: not even the count, only one read, whether any app failed lately (failover.ts:
    // with none, nothing more).
    {const {env, counts} = await memoryDb(); counts.db = 0; await go(env, hour + 60_000); assert.equal(counts.db, 1);}
    // One run at a time. Held by a run still going (or cut short): this one does nothing and is not counted; the lease runs out after
    // 240 seconds; a run that ends lets it go at once, so the next minute's runs; and a lease row gone is made again by the next run.
    const {env, run} = await memoryDb(), said = [], db = {...env, DB: watched(env.DB, said)}, cron = () => run("SELECT count, until FROM runs WHERE job = 'cron'", []).results[0];
    run("INSERT INTO runs (job, at, count, since, until, token) VALUES ('cron', 1, 5, 1, ?, 'another')", [hour / 1000 + 240]);
    await go(db, hour, '* * * * *', 'on'); assert.deepEqual([cron().count, said.some(sql => sql.startsWith(LEVEL))], [5, false], 'held: nothing done, not counted');
    await go(db, hour + 239_000, '* * * * *', 'on'); assert.equal(cron().count, 5, 'still held');
    await go(db, hour + 241_000, '* * * * *', 'on'); assert.deepEqual([cron().count, cron().until, said.some(sql => sql.startsWith(LEVEL))], [6, 0, true], 'run out: taken, counted, let go at the end');
    await go(db, hour + 301_000, '* * * * *', 'on'); assert.deepEqual([cron().count, cron().until], [7, 0], 'the next minute runs');
    run("DELETE FROM runs WHERE job = 'cron'", []); await go(db, hour + 361_000, '* * * * *', 'on'); assert.equal(cron().count, 1, 'made again');
  } finally {Date.now = was.now; globalThis.fetch = was.fetch;}
});
test('a service’s folder under a content limit asks for what is on it in the one country every Services folder goes by, the US', {skip: !process.features.typescript}, async () => {
  const {serviceOf} = await bundled("export {serviceOf} from './src/data';"), images = JSON.parse(readFileSync('src/collections.json', 'utf8'))[0].folders.slice(0, 6).map(folder => folder.image);
  for (const limit of ['kids', 'teen']) assert.deepEqual(images.map(image => serviceOf('movies-by-service', image, limit)), ['350', '8', '337', '1899', '9', '2303'].map(provider => ({provider, region: 'US'})), limit);
  assert.equal(serviceOf('movies-by-service', images[1], 'all'), null);
});
/* A content limit's chain (learned:D-LM-1; worker/limit.ts, passes, and the table in src/data.ts): the person's country, then the US,
   then where the title is from; the first that rates it decides; rated nowhere, Teens only. From TMDB's one answer for a title, as kept. */
test('a content limit judges a title by the first rating along its chain: their country, the US, where it is from; rated nowhere, Teens lets it in and Kids does not; a rating the table does not know is none', {skip: !process.features.typescript}, async () => {
  const {passes, recordOf, ratingsIn, current} = await bundled("export {passes, recordOf, ratingsIn, current} from './worker/limit';");
  const film = (from, ...countries) => ratingsIn({origin_country: from, release_dates: {results: countries.map(([iso_3166_1, ...certs]) => ({iso_3166_1, release_dates: certs.map(certification => ({certification}))}))}}, 'movie');
  const show = (from, ...countries) => ratingsIn({origin_country: from, content_ratings: {results: countries.map(([iso_3166_1, rating]) => ({iso_3166_1, rating}))}}, 'series');
  const judged = (type, ratings, cc) => ['kids', 'teen'].map(limit => passes(type, recordOf(ratings, cc), limit, cc));
  // An anime with only Japan's 12-and-up rating, for someone in Nigeria (no rating there) or nowhere known: Japan's decides.
  const anime = film(['JP'], ['JP', 'PG12']);
  assert.deepEqual(judged('movie', anime, 'NG'), [false, true]); assert.deepEqual(judged('movie', anime, ''), [false, true]);
  assert.deepEqual(judged('movie', film(['JP'], ['JP', 'G']), 'NG'), [true, true]); assert.deepEqual(judged('movie', film(['JP'], ['JP', 'R15+']), 'NG'), [false, false]);
  // Teens is 14 and under, as US TV-14: Brazil's 14 (and Canada's 14A) passes Teens and fails Kids; a 15 or 16 fails both.
  assert.deepEqual(judged('movie', film(['BR'], ['BR', '14']), 'BR'), [false, true]); assert.deepEqual(judged('movie', film(['BR'], ['BR', '14']), ''), [false, true]);
  assert.deepEqual(judged('movie', film(['CA'], ['CA', '14A']), 'CA'), [false, true]); assert.deepEqual(judged('movie', film(['BR'], ['BR', '16']), 'BR'), [false, false]);
  // Rated nowhere along the chain (its country's and the US's empty, a rating only elsewhere): Teens lets it in, Kids leaves it out.
  // TMDB with no entry for it at all is the same; one TMDB marks adult is out under either.
  assert.deepEqual(judged('movie', film(['KR'], ['FR', '16']), 'NG'), [false, true]); assert.deepEqual(judged('series', show([], ['US', '']), 'GB'), [false, true]);
  assert.deepEqual(['kids', 'teen'].map(limit => passes('movie', recordOf(null, 'NG'), limit, 'NG')), [false, true]);
  assert.deepEqual(judged('movie', {...film(['US']), x: 1}, 'NG'), [false, false]);
  // Rated R in the US and 15 in the UK, for someone in the UK: the UK's decides (out of Teens as well). The UK's decides the other
  // way too: 12A there lets an R film into Teens for them and nobody else; 15 there keeps a PG-13 film out for them alone.
  assert.deepEqual(judged('movie', film(['US'], ['US', 'R'], ['GB', '15']), 'GB'), [false, false]);
  assert.deepEqual(judged('movie', film(['US'], ['US', 'R'], ['GB', '12A']), 'GB'), [false, true]); assert.deepEqual(judged('movie', film(['US'], ['US', 'R'], ['GB', '12A']), 'NG'), [false, false]);
  assert.deepEqual(judged('movie', film(['US'], ['US', 'PG-13'], ['GB', '15']), 'GB'), [false, false]); assert.deepEqual(judged('movie', film(['US'], ['US', 'PG-13'], ['GB', '15']), 'NG'), [false, true]);
  // A title rated in the US alone is judged as before the chain (CERTS, every rating a film carries passing), whatever their country.
  for (const [type, certs] of [['movie', ['G', 'PG', 'PG-13', 'R', 'NC-17', 'G|PG', 'PG|R', '']], ['series', ['TV-Y', 'TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA']]]) for (const cert of certs) for (const cc of ['', 'US', 'NG', 'GB']) {
    const ratings = type === 'movie' ? film(['US'], ['US', ...cert.split('|')]) : show(['US'], ['US', cert]);
    if (cert) assert.deepEqual(judged(type, ratings, cc), ['kids', 'teen'].map(limit => passes(type, cert, limit)), `${type} ${cert} ${cc}`);
  }
  // A rating the table does not know (a spelling TMDB never listed, NR) is none from that country: the next one decides.
  assert.deepEqual(judged('movie', film(['US'], ['GB', 'Advisory'], ['US', 'PG']), 'GB'), [true, true]);
  assert.deepEqual(judged('movie', film(['JP'], ['US', 'NR'], ['JP', 'R15+']), 'NG'), [false, false]);
  assert.deepEqual(judged('series', show(['KR'], ['US', 'Unrated'], ['KR', '15']), ''), [false, false]);
  // Spelt as TMDB sometimes does: MA15+ is MA 15+, K12 is K-12.
  assert.deepEqual(judged('movie', film(['AU'], ['AU', 'MA15+']), 'AU'), [false, false]); assert.deepEqual(judged('movie', film(['FI'], ['FI', 'K12']), 'FI'), [false, true]);
  // What is kept: only the countries the chain asks, theirs even when empty, and where it is from; a record before the chain, or for
  // another country, is looked up again.
  assert.equal(recordOf(film(['JP'], ['JP', 'PG12'], ['FR', '12'], ['US', 'NR']), 'NG'), 'US:NR;NG:;JP:PG12;@JP');
  assert.ok(current('US:NR;NG:;JP:PG12;@JP', 'NG') && current('US:NR;NG:;JP:PG12;@JP', '') && !current('US:NR;NG:;JP:PG12;@JP', 'GB') && !current('PG-13', '') && !current(undefined, ''));
  // A record before the chain is judged as it was: the US rating alone, nothing with none.
  assert.deepEqual(['kids', 'teen'].map(limit => passes('movie', '', limit)), [false, false]); assert.deepEqual(['kids', 'teen'].map(limit => passes('movie', 'PG-13', limit)), [false, true]);
});
test('Up Next goes by the furthest episode finished: a rewatch of an early one, here, on MDBList or across the two, never takes it back', {skip: !process.features.typescript}, async () => {
  const {env, run} = await memoryDb(), work = await bundled("export {watchedOf} from './worker/rows'; export {putSecret} from './worker/util';"), was = globalThis.fetch;
  const show = (tmdb, title) => ({title, ids: {tmdb}}), episode = (tmdb, title, season, number, day) => ({last_watched_at: `2026-11-${day}T20:00:00Z`, episode: {season, number, show: show(tmdb, title)}});
  // On MDBList: Harbor Lights' first episode watched again after its third season's fifth; Tide Lines' first, after what was watched here.
  const mdb = {movies: [], shows: [], episodes: [episode(501, 'Harbor Lights', 1, 1, 20), episode(502, 'Tide Lines', 1, 1, 19), episode(501, 'Harbor Lights', 3, 5, 10)], pagination: {has_more: false}};
  globalThis.fetch = async input => String(input).includes('/sync/watched') ? new Response(JSON.stringify(mdb)) : new Response('{}', {status: 404});
  try {
    Object.assign(env, {MDBLIST_API: 'https://mdblist.test'}); await (await work.putSecret(env, 'h', 'p', 'mdblist', {key: 'k'})).run();
    // Here: Salt Roads' fifth episode of the third season, then its first again; Tide Lines' fifth of the third, before MDBList's rewatch.
    const day = n => Date.parse(`2026-11-${n}T21:00:00Z`) / 1000, play = (tmdb, title, season, number, at) => run('INSERT INTO plays (hub, person, item, title, detail, position, duration, updated, ids) VALUES (?, ?, ?, ?, ?, 3000, 3000, ?, ?)', ['h', 'p', `${tmdb}-${season}-${number}`, title, `Season ${season} · Episode ${number}`, at, JSON.stringify({show: {ids: {tmdb}}, episode: {season, number}})]);
    play(503, 'Salt Roads', 3, 5, day(11)); play(503, 'Salt Roads', 1, 1, day(21)); play(502, 'Tide Lines', 3, 5, day(12));
    const watched = await work.watchedOf(env, 'h', 'p', 50, null), of = tmdb => watched.items.find(item => item.tmdb === tmdb);
    assert.deepEqual([501, 502, 503].map(tmdb => of(tmdb)?.ep), [30005, 30005, 30005], JSON.stringify(watched.items));
    // When an episode was last finished still orders them: the rewatch.
    assert.deepEqual([501, 502, 503].map(tmdb => of(tmdb).epAt ?? of(tmdb).at), [Date.parse('2026-11-20T20:00:00Z') / 1000, Date.parse('2026-11-19T20:00:00Z') / 1000, day(21)]);
    assert.deepEqual(watched.here.shows.map(item => [item.done, item.doneAt]), [[30005, day(21)], [30005, day(12)]]);
  } finally {globalThis.fetch = was;}
});
/* A Home kept as its changes to the Home above (src/data.ts, HomeChange; learned:D-HM-1), as the site and the Worker both put it together. */
test('Home as its changes: a change above reaches each Home below that did not change that part and never one that did; one row dragged is that row alone; a row reset follows again', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {START, changedParts, groupHome, homeAt, hubHome, ordered, placedAfter, put, rowsOf, sets, whence} = await import('../src/data.ts'); hooks.deregister();
  const ids = rows => rows.map(row => row.id), row = (rows, id) => rows.find(item => item.id === id), has = {trakt: true, lists: false, watched: true};
  // The hub renames Trending Movies; the group switches Top Rated Shows off and renames Trending Movies its own way; Ada moves Genres first.
  const hub = {home: [{id: 'trending-movies', title: 'Hot Films'}]}, group = {home: [{id: 'top-series', on: false}, {id: 'trending-movies', title: 'Films Now'}]}, ada = {home: [{id: 'movies-by-genre', after: null}]};
  const theirs = (h = hub, g = group, a = ada) => rowsOf(a, groupHome(g, hubHome(h)), has);
  assert.equal(row(theirs(), 'trending-movies').title, 'Films Now'); assert.equal(row(theirs(), 'top-series').on, false); assert.equal(theirs()[0].id, 'movies-by-genre');
  // Above: the hub renames Top Rated Movies and Top Rated Shows, switches Popular Movies on, moves Trending Shows to the top and adds a row
  // after Trending Movies. What the group and Ada did not change reaches them; what they changed never does.
  const later = {home: [...hub.home, {id: 'top-movies', title: 'Top Films'}, {id: 'top-series', title: 'Top Shows'}, {id: 'popular-movies', on: true}, {id: 'trending-series', after: null}, {id: 'sg.bond', added: {id: 'sg.bond', title: 'James Bond', kind: 'Movies, in order', source: 'TMDB', origin: 'hub', on: true}, after: 'trending-movies'}]};
  const now = theirs(later);
  assert.equal(row(now, 'top-movies').title, 'Top Films'); assert.equal(row(now, 'popular-movies').on, true); assert.equal(row(now, 'trending-movies').title, 'Films Now', 'the group’s own name');
  assert.deepEqual([row(now, 'top-series').title, row(now, 'top-series').on], ['Top Shows', false], 'renamed above, still off as the group has it');
  assert.deepEqual(ids(now).slice(0, 2), ['movies-by-genre', 'trending-series'], 'her own first; the hub’s move after it'); assert.equal(ids(now)[ids(now).indexOf('trending-movies') + 1], 'sg.bond', 'new above, in its place');
  // One row dragged is that row alone: only its entry changes, and every other row keeps the order above.
  const base = groupHome(group, hubHome(later)), before = rowsOf({home: []}, base, has), at = ids(before).indexOf('top-movies');
  const dragged = placedAfter([], 'top-movies', 'watchlist', before[at - 1].id), after = rowsOf({home: dragged}, base, has);
  assert.deepEqual(dragged, [{id: 'top-movies', after: 'watchlist'}]); assert.deepEqual(ids(after).filter(id => id !== 'top-movies'), ids(before).filter(id => id !== 'top-movies')); assert.equal(ids(after)[ids(after).indexOf('watchlist') + 1], 'top-movies');
  // Dragged again: still the one entry, the latest; one placed right after it moves where it was, so nothing else moves.
  const both = placedAfter(placedAfter(dragged, 'top-series', 'top-movies', 'top-movies'), 'top-movies', null, 'watchlist'), shown = rowsOf({home: both}, base, has);
  assert.deepEqual(both, [{id: 'top-series', after: 'watchlist'}, {id: 'top-movies', after: null}]); assert.equal(ids(shown)[0], 'top-movies'); assert.equal(ids(shown)[ids(shown).indexOf('watchlist') + 1], 'top-series');
  // Of two placed after the same row, the later is nearer; one after a row that is not here keeps its own place.
  assert.deepEqual(ordered(['a', 'b', 'c', 'd'], [{id: 'c', after: 'a'}, {id: 'd', after: 'a'}]), ['a', 'd', 'c', 'b']); assert.deepEqual(ordered(['a', 'b', 'c'], [{id: 'b', after: 'gone'}]), ['a', 'b', 'c']);
  // Reset: a row's entry dropped (or one part of it) follows the Home above again, wholly, including what changed there since.
  const g2 = {home: put(group.home, 'trending-movies', was => ({...was, title: undefined}))}; assert.deepEqual(g2.home, [{id: 'top-series', on: false}]);
  assert.equal(row(theirs(later, g2), 'trending-movies').title, 'Hot Films'); assert.deepEqual(put([{id: 'x', on: false}], 'x', was => ({...was, on: undefined})), [], 'nothing left set: not kept');
  // Folders: each its own; the hub hides one and renames another, the group moved a third; all three as each level has them.
  const shipped = row(START(), 'movies-by-genre').covers.map(cover => cover.image), [f1, f2, f3] = shipped;
  const hubF = {home: [{id: 'movies-by-genre', folders: [{id: f1, hidden: true}, {id: f2, title: 'Two'}]}]}, groupF = {home: [{id: 'movies-by-genre', folders: [{id: f3, after: null}, {id: f2, title: 'Mine'}]}]};
  const covers = row(groupHome(groupF, hubHome(hubF)), 'movies-by-genre').covers;
  assert.deepEqual(covers.slice(0, 3).map(cover => [cover.image, cover.title, !!cover.hidden]), [[f3, covers[0].title, false], [f1, covers[1].title, true], [f2, 'Mine', false]]); assert.equal(covers.length, shipped.length);
  // Where each part is from, for its pill: the nearest level that set it, else the hub (as the starting Home).
  const levels = [['hub', later.home], ['group', group.home]];
  assert.deepEqual([whence(levels, 'trending-movies', 'title'), whence(levels, 'top-movies', 'title'), whence(levels, 'top-movies', 'on'), whence(levels, 'sg.bond'), whence(levels, 'top-series')], ['group', 'hub', 'hub', 'hub', 'group']);
  assert.ok(sets({id: 'a', folders: [{id: 'f', hidden: true}]}, {folder: 'f'})); assert.ok(!sets({id: 'a', on: false}, 'title'));
  // A Home's changed parts in words, for the manager (scripts/homes.mjs).
  assert.deepEqual(changedParts(group.home, hubHome(hub)), ['“Top Rated Shows”: switched off', '“Films Now”: named “Films Now” (above: “Hot Films”)']);
  assert.deepEqual(changedParts([{id: 'tmdb.list.1', added: {id: 'tmdb.list.1', title: 'Mine', kind: 'List', source: 'TMDB', origin: 'own', on: false}, after: null}], START()), ['“Mine”: added here, switched off']);
});
/* Homes kept whole until 13 Dec 2026 (rows, picks), read as their changes against the Home above as it is (src/data.ts, changesFrom). */
test('a Home kept whole is read as its changes: each part the same follows, each that differs is changed, and put together it is what it was', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {START, changesFrom, changesOf, defaultRows, groupHome, homeAt, hubHome, placed, rowsOf, sharesFor, tilesOf, withForYou} = await import('../src/data.ts'); hooks.deregister();
  // Many made-up copies against many Homes above (seeded): put together again, each is the copy, row for row, any row it lacked off.
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, shuffled = list => [...list].sort(() => rnd() - .5);
  const whole = rows => JSON.parse(JSON.stringify(withForYou(placed(rows)).map(({pick: _, ...item}) => item)));
  for (let n = 0; n < 200; n++) {
    const above = homeAt(START(), changesFrom({rows: shuffled(defaultRows()).map(item => rnd() < .2 ? {...item, on: !item.on} : item)}, START()));
    const copy = [...shuffled(above.slice(0, 8)), ...above.slice(8)].map(item => rnd() < .15 ? {...item, title: `${item.title} 2`} : rnd() < .1 ? {...item, shuffle: true} : item).filter(() => rnd() > .1);
    if (rnd() < .5) copy.splice(Math.floor(rnd() * copy.length), 0, {id: `tmdb.list.${n}`, title: 'L', kind: 'List', source: 'TMDB', origin: 'group', on: true});
    const changes = changesOf(whole(copy), above), back = homeAt(above, changes), kept = whole(copy);
    assert.deepEqual(JSON.parse(JSON.stringify(back.filter(item => kept.some(each => each.id === item.id)))).map(item => ({...item, title: item.title})), kept, `case ${n}`);
    assert.ok(back.filter(item => !kept.some(each => each.id === item.id)).every(item => !item.on), 'a row it lacked is off');
  }
  // A group's copy the same as the hub's: nothing changed, all of it follows.
  const top = hubHome({rows: defaultRows()}); assert.deepEqual(changesFrom({rows: defaultRows()}, top), []);
  // A person's copy is read as rowsOf read it: their own rows it lacks come back (the Watchlist first and on, the rest last and off), the
  // rows for children last and off under the Kids limit, Up Next on stays on for them whatever their Trakt sync, and a shared collection
  // given to every Home then and never switched on is not kept.
  const has = {trakt: true, lists: true, watched: true, synced: true, kids: true}, copy = defaultRows().filter(item => !['watchlist', 'recently-watched'].includes(item.id)).map(item => item.id === 'up-next' ? {...item, on: true} : item);
  const shares = sharesFor([{id: 'shared-by.aaaaaaaaaaaa', from: 'Ada', lists: [{id: 'shared.bbbbbbbbbbbb', title: 'Heist'}]}]);
  const rows = rowsOf({rows: [...copy, {...shares[0], on: false, core: true}]}, top, has, shares);
  assert.equal(rows[0].id, 'watchlist');
  assert.deepEqual(rows.filter(item => ['sg.kids-channels', 'sg.animation-studios', 'recently-watched'].includes(item.id)).map(item => item.on), [false, false, false]);
  assert.equal(rows.find(item => item.id === 'up-next')?.on, true, 'kept on, though their sync is on'); assert.equal(rows.some(item => item.id === 'shared-by.aaaaaaaaaaaa'), false);
  // Kept as its changes, it is the same: what the Worker keeps once (worker/homes.ts) reads as what it read before.
  const kept = changesFrom({rows: [...copy, {...shares[0], on: false, core: true}]}, (await import('../src/data.ts')).withKids(top, true), {kids: true, own: true, has, shares});
  assert.deepEqual(rowsOf({home: kept}, top, has, shares), rows); assert.deepEqual(kept.find(change => change.id === 'up-next'), {id: 'up-next', on: true});
  // Picks kept on top of the Home above (until 3 Dec): the rows they switched, and a shared collection switched on, added at the end.
  const picked = changesFrom({rows: null, picks: {'recently-watched': false, 'shared-by.aaaaaaaaaaaa': true}}, top, {own: true, has, shares});
  assert.deepEqual(picked.map(change => [change.id, change.on ?? change.added?.on, change.after]), [['recently-watched', false, undefined], ['shared-by.aaaaaaaaaaaa', true, top.at(-1).id]]);
  // A shared collection's folders kept whole: put together, laid out as before (tilesOf), those the copy did not name shown under their own names.
  const lists = [{id: 'shared.b', title: 'B'}, {id: 'shared.c', title: 'C'}, {id: 'shared.d', title: 'D'}], baseRow = {...shares[0], tiles: [{id: 'shared.d', hidden: true, after: null}]};
  const copied = {...shares[0], tiles: [{id: 'shared.c', title: 'Cee'}, {id: 'gone'}, {id: 'shared.b'}]}, back = homeAt([baseRow], changesOf([copied], [baseRow]))[0];
  assert.deepEqual(tilesOf(lists, back.tiles).map(list => [list.id, list.title, list.hidden]), [['shared.c', 'Cee', false], ['shared.b', 'B', false], ['shared.d', 'D', false]]);
});
/* What the review of 13 Dec found in reading Homes as their changes (learned:D-HM-1), each read as rowsOf read it before. */
test('Homes as their changes, read as before: the rows for children follow each person’s own limit; pick places a copy never held go where they went; a row added at two levels is the lower one’s', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {changesFrom, defaultRows, groupHome, homeAt, hubHome, isPlace, ownOn, personBase, rowsOf} = await import('../src/data.ts'); hooks.deregister();
  const on = rows => rows.filter(row => row.on).map(row => row.id), KIDS = ['sg.kids-channels', 'sg.animation-studios'], top = hubHome({rows: defaultRows()});
  // A group under the Kids limit, following the hub's: someone in it whose own limit is not Kids gets no rows for children; someone
  // under it gets them, where the Kids limit puts them.
  const kidsGroup = groupHome(null, top, true), grown = {trakt: true, lists: false, watched: true, kids: false}, young = {...grown, kids: true};
  assert.ok(KIDS.every(id => kidsGroup.some(row => row.id === id && row.on)), 'on the group’s own Home');
  assert.deepEqual(on(rowsOf(null, kidsGroup, grown)).filter(id => KIDS.includes(id)), []); assert.deepEqual(on(rowsOf(null, kidsGroup, young)).slice(2, 4), KIDS);
  // Kept as their changes (worker/homes.ts), the same: nothing of the rows for children is theirs.
  assert.deepEqual(changesFrom({rows: null}, personBase(kidsGroup, false), {own: true}), []);
  // A Kids group's copy that held them held them for everyone in it, as before; one switched off there is off for everyone.
  const copy = defaultRows().map(row => ({...row})); copy.splice(2, 0, {id: 'sg.kids-channels', title: 'Kids’ Channels', kind: 'Collection', source: 'TMDB', origin: 'group', on: true}, {id: 'sg.animation-studios', title: 'Animation Studios', kind: 'Collection', source: 'TMDB', origin: 'group', on: false});
  const held = groupHome({rows: copy}, top, true);
  assert.deepEqual(rowsOf(null, held, grown).filter(row => KIDS.includes(row.id)).map(row => [row.id, row.on]), [['sg.kids-channels', true], ['sg.animation-studios', false]]);
  // Pick places a Home kept whole never held: put in after the rows that can be filled for each person, as withForYou put them then.
  // The hub's copy without them, for someone under the Kids limit: the places after the Watchlist, the rows for children after their own rows.
  const bare = defaultRows().filter(row => !isPlace(row.id));
  assert.deepEqual(on(rowsOf(null, hubHome({rows: bare}), young)), ['new-for-you', 'watchlist', 'right-now', 'for-you-1', 'recommended-movies', 'recommended-series', ...KIDS, 'trakt-lists', 'trakt-liked-lists', 'trending-movies', 'trending-series', 'for-you-2', 'movies-by-service', 'movies-by-genre', 'for-you-3', 'top-movies', 'top-series', 'for-you-4', 'mixed-genre', 'recently-watched']);
  // Their own copy without them, and no Watchlist they can have: the first place after Trending Shows, two last, as before. The
  // Watchlist waits in its own place among them (learned:D-RW-4), and moves no place.
  const theirs = {trakt: false, lists: false, watched: true}, laid = on(rowsOf({rows: bare}, top, theirs));
  assert.deepEqual(laid, ['new-for-you', 'watchlist', 'recommended-movies', 'recommended-series', 'trakt-lists', 'trakt-liked-lists', 'trending-movies', 'trending-series', 'right-now', 'movies-by-service', 'movies-by-genre', 'for-you-1', 'top-movies', 'top-series', 'for-you-2', 'mixed-genre', 'recently-watched', 'for-you-3', 'for-you-4']);
  // A row added at two levels: added on by them, then added off on their group's Home, it is theirs, on; the same in ownOn.
  const list = {id: 'tmdb.list.7', title: 'Mine', kind: 'List', source: 'TMDB', origin: 'own', on: true}, group = {home: [{id: list.id, added: {...list, origin: 'group', on: false}, after: null}]};
  const mine = {home: [{id: list.id, added: list, after: 'watchlist'}]}, both = homeAt(groupHome(group, top), mine.home);
  assert.deepEqual([both.find(row => row.id === list.id).on, both.find(row => row.id === list.id).origin, ownOn(mine, [list.id])], [true, 'own', true]);
  assert.equal(both[both.findIndex(row => row.id === 'watchlist') + 1].id, list.id, 'where they put it');
  // A daily row they added under an id the hub later adds too: theirs, as they added it.
  const place = {id: 'for-you-5', title: 'Daily row', kind: 'Daily row', source: 'New each day', origin: 'own', on: true, core: true};
  const hubPlace = hubHome({home: [{id: 'for-you-5', added: {...place, origin: 'hub', on: false}, after: 'mixed-genre'}]});
  assert.equal(rowsOf({home: [{id: 'for-you-5', added: place, after: null}]}, hubPlace, grown).find(row => row.id === 'for-you-5').on, true);
});
/* Kept as their changes once (worker/homes.ts, settle): never over what another save or the cron wrote meanwhile. */
test('settle reads every Home afresh and writes each only while it is as it was read: a write meanwhile is kept, and it is worked out again', {skip: !process.features.typescript}, async () => {
  const {run, env} = await memoryDb(), {settle} = await bundled("export {settle} from './worker/homes';"), {defaultRows, defaultSettings} = await bundled("export {defaultRows, defaultSettings} from './src/data';");
  const q = value => JSON.stringify(value), rows = defaultRows().map(row => row.id === 'top-movies' ? {...row, title: 'Best Films'} : row);
  run('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, 0)', ['h', 'c', 'o', q({rows, defaults: defaultSettings(), metaUrl: 'one'})]);
  run('INSERT INTO groups (hub, id, name, data, created) VALUES (?, ?, ?, ?, 0)', ['h', 'g', 'G', q({rows: null, settings: {}})]);
  run('INSERT INTO people (hub, id, grp, name, data, jf, invite, created) VALUES (?, ?, ?, ?, ?, ?, ?, 0)', ['h', 'p', 'g', 'P', q({rows: null, settings: {}, can: {}}), 'j', 'i']);
  // The cron moves the hub to another server, and a save changes the person, between settle's read and its write: once.
  const batch = env.DB.batch; let meddled = false;
  env.DB.batch = async list => {if (!meddled && list.some(one => /^UPDATE/.test(one.sql))) {meddled = true; run("UPDATE hubs SET data = json_set(data, '$.metaUrl', 'two'), version = version + 1 WHERE id = 'h'", []); run("UPDATE people SET data = json_set(data, '$.settings.quality', 'best') WHERE id = 'p'", []);} return batch(list);};
  const out = JSON.parse(await settle(env, 'h')), stored = table => JSON.parse(run(`SELECT data FROM ${table}`, []).results[0].data);
  assert.ok(meddled); assert.equal(stored('hubs').metaUrl, 'two', 'the cron’s write kept'); assert.equal(out.metaUrl, 'two', 'what the save goes on from');
  assert.deepEqual(stored('hubs').home, [{id: 'top-movies', title: 'Best Films'}]); assert.deepEqual(stored('people').settings, {quality: 'best'}, 'the save’s write kept');
  assert.deepEqual([stored('people').home, stored('groups').home], [[], []]); assert.equal(run('SELECT version FROM hubs', []).results[0].version, 2, 'settle moves no version');
  // Nothing left: nothing read twice, nothing written.
  env.DB.batch = async list => {assert.ok(!list.some(one => /^UPDATE/.test(one.sql)), 'nothing written'); return batch(list);}; await settle(env, 'h');
});
/* The owner's list of every Home's changed parts (scripts/homes.mjs), with the lists shared in the hub. */
test('the list of each Home’s changed parts names a shared row switched on before 3 Dec, as the hub keeps it', async () => {
  const file = `${process.env.TMPDIR ?? '/tmp'}/homes-${process.pid}.json`, level = (kind, id, name, grp, data) => ({level: kind, hub: 'h', id, name, grp, data: JSON.stringify(data)});
  writeFileSync(file, JSON.stringify([{results: [level('hub', '', '', '', {rows: null, defaults: {}}), level('group', 'g', 'G', '', {rows: null, settings: {}}),
    level('person', 'p', 'Pat', 'g', {rows: null, picks: {'shared-by.aaaaaaaaaaaa': true, 'recently-watched': false}, settings: {}}), level('share', 'bbbbbbbbbbbb', 'Zed', 'aaaaaaaaaaaa', {person: 'z', name: 'Heist', at: 1})]}]));
  const said = execFileSync('node', ['scripts/homes.mjs', file], {encoding: 'utf8'});
  assert.match(said, /Pat, against G’s\n {2}“Recently Watched”: switched off\n {2}“Shared by Zed”: added here/);
});
/* Kinds of pick: each kind's place is the level's own or follows the order above, as a Home's rows (src/data.ts, placesFrom, orderAt). */
test('kinds of pick in order: a kind placed at a level stays there, the rest follow the order above, and a whole order kept before is read as its places', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {PICK_ORDER, defaultSettings, newPerson, orderAt, placesFrom, resolve, settingsOf} = await import('../src/data.ts'); hooks.deregister();
  const order = (...levels) => settingsOf(...levels).forYouOrder;
  assert.deepEqual(order(defaultSettings()), PICK_ORDER);
  // The hub puts Top 10 first; the group puts Seasonal first: the group has both, Seasonal before Top 10; a person who placed Genres first has all three.
  const hub = {...defaultSettings(), forYouPlaces: [{id: 'top10', after: null}]}, group = {forYouPlaces: [{id: 'seasonal', after: null}]}, own = {forYouPlaces: [{id: 'genres', after: null}]};
  assert.deepEqual(order(hub, group).slice(0, 2), ['seasonal', 'top10']); assert.deepEqual(order(hub, group, own).slice(0, 3), ['genres', 'seasonal', 'top10']);
  // A whole order kept before at the group: read as its places on the hub's as it is now, the same order.
  const whole = ['different', ...PICK_ORDER.filter(kind => kind !== 'different')], kept = {forYouOrder: whole};
  assert.deepEqual(order(defaultSettings(), kept), whole); assert.deepEqual(placesFrom(kept, PICK_ORDER), [{id: 'different', after: null}]);
  // Kept as places, a change of the hub's order reaches the group for each kind it did not place.
  const placed = {forYouPlaces: placesFrom(kept, PICK_ORDER)}, moved = {...defaultSettings(), forYouPlaces: [{id: 'talked', after: 'ahead'}]};
  assert.deepEqual(order(moved, placed).slice(0, 3), ['different', 'ahead', 'talked']); assert.deepEqual(orderAt([moved, {forYouPlaces: []}]).slice(0, 2), ['ahead', 'talked'], 'empty: following every kind');
  // Where each kind is from, its switch or its place, whichever was set nearest; and this level's places, for its pills.
  const at = {defaults: hub, groups: [{id: 'g', name: 'G', rows: null, settings: {...group, forYouKinds: {crew: false}}}], people: []}, person = {...newPerson(at, 'Ada', 'g'), settings: own};
  const {kinds, places, placedAt} = resolve(at, at.groups[0], person);
  assert.deepEqual([kinds.genres, kinds.seasonal, kinds.top10, kinds.crew, kinds.because], ['own', 'group', 'hub', 'group', 'hub']); assert.deepEqual(places, own.forYouPlaces); assert.equal(placedAt.top10, 'hub');
});
test('picks: one pool, each pick scored by its parts, good enough with a reason of its own, the places down the order of kinds, three of a kind at most (the 8 Dec replay, the 9 Dec vet); an order saved before carries over', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {ABOUT_THEM, PICK_ORDER, TIMELY, arrange, clears, directorRow, offOf, orderOf, reasonOf, recency, scoreOf, weightOf} = await import('../src/data.ts'); hooks.deregister();
  // One list, the order the daily rows go in (learned:D-PK-10), carried as a weight: two for each kind below. What has its moment first.
  assert.deepEqual(PICK_ORDER, ['ahead', 'remember', 'because', 'series', 'pickup', 'seasonal', 'year', 'actor', 'crew', 'new', 'top10', 'genres', 'different', 'talked']);
  assert.deepEqual(PICK_ORDER.map(kind => weightOf(PICK_ORDER, kind)), [26, 24, 22, 20, 18, 16, 14, 12, 10, 8, 6, 4, 2, 0]);
  // Every saved shape: none, empty, the old two sides as they started (once with nine kinds), a side changed, all twelve moved, one list.
  assert.deepEqual(orderOf(), PICK_ORDER); assert.deepEqual(orderOf([]), PICK_ORDER);
  assert.deepEqual(orderOf(['series', 'because', 'seasonal', 'new', 'pickup', 'crew', 'top10', 'genres', 'different']), PICK_ORDER, 'a side saved as it started says nothing');
  assert.deepEqual(orderOf(['genres', 'crew']), ['ahead', 'remember', 'series', 'because', 'pickup', 'seasonal', 'year', 'actor', 'genres', 'new', 'top10', 'crew', 'different', 'talked'], 'For you’s kinds in For you’s places');
  assert.deepEqual(orderOf(['talked', 'genres', 'remember', 'series', 'top10', 'because', 'ahead', 'pickup', 'new', 'crew', 'seasonal', 'different']),
    ['talked', 'remember', 'genres', 'series', 'because', 'top10', 'year', 'actor', 'pickup', 'ahead', 'new', 'crew', 'different', 'seasonal'], 'each side’s k-th kind in its side’s k-th place; More with an actor and Best of the year in their own');
  const one = ['top10', ...PICK_ORDER.filter(kind => kind !== 'top10')]; assert.deepEqual(orderOf(one), one); assert.deepEqual(orderOf(['actor', 'bogus', 'actor']), PICK_ORDER, 'one kind alone keeps its place among the rest');
  // Off stays off and moves no weight; Someone in the news off until asked for.
  assert.deepEqual(offOf({forYouOff: ['seasonal', 'top10', 'crew']}), ['seasonal', 'top10', 'crew', 'talked']); assert.deepEqual(offOf({forYouOff: [], forYouOn: ['talked']}), []);
  // Each part's formula at its edges.
  assert.deepEqual([15, 14, 0, -3, -7, -8, -15, -17].map(TIMELY.release), [15, 16, 30, 30, 30, 27, 6, 0], 'a release: before, on the day and the week after, then 3 less a day');
  // A release with nothing of theirs in it (A 0) is timely 20 at most; with something of theirs, as it is; 0 from day 17 either way.
  assert.deepEqual([[0, 0], [0, 20], [5, 0], [14, 0], [-11, 0], [-16, 30], [-17, 30], [-17, 0]].map(([d, A]) => TIMELY.ahead(d, A)), [20, 30, 20, 16, 18, 3, 0, 0]);
  assert.deepEqual([0, 7, 8].map(TIMELY.death), [30, 2, 0]); assert.deepEqual([TIMELY.season(true), TIMELY.season(false), TIMELY.chart(), TIMELY.news(0), TIMELY.news(25)], [28, 14, 15, 20, 0]);
  const at = 1_796_706_000; assert.equal(recency(at, at), 1); assert.equal(recency(at - 100 * 86400, at), 0.35, 'never under its floor'); assert.equal(recency(undefined, at), 0.35);
  assert.deepEqual([ABOUT_THEM.ahead(true, true, true), ABOUT_THEM.ahead(false, true, true), ABOUT_THEM.ahead(false, false, true), ABOUT_THEM.ahead(false, false, false)], [40, 30, 20, 0]);
  assert.deepEqual([ABOUT_THEM.because(undefined, 1), ABOUT_THEM.because('downloaded', 1), ABOUT_THEM.because('played', 0.5), ABOUT_THEM.because('saved', 0.35)], [35, 30, 15, 20]);
  assert.deepEqual([ABOUT_THEM.actor(2, 1), ABOUT_THEM.actor(3, 1), ABOUT_THEM.actor(5, 1), ABOUT_THEM.people(2), ABOUT_THEM.people(4)], [30, 35, 35, 20, 30]);
  // A director's row: their name, then their surname alone over forty characters, then "More from" them.
  assert.equal(directorRow('Denis Villeneuve', 'Dune'), 'Denis Villeneuve, director of Dune');
  assert.equal(directorRow('Christopher Nolan', 'The Dark Knight Rises'), 'Nolan, director of The Dark Knight Rises');
  assert.equal(directorRow('Christopher Nolan', 'The Lord of the Rings: The Return of the King'), 'More from Christopher Nolan');
  // Good enough (learned:D-PK-10): a reason of its own, about them or timely, 15 at least; nothing else. Never the order: the same pick
  // clears or not wherever its kind is. Scored by the order of that day, less Best of the year (added 17 Dec).
  const DEC8 = ['series', 'ahead', 'because', 'pickup', 'remember', 'actor', 'crew', 'seasonal', 'new', 'top10', 'genres', 'different', 'talked'], s = (kind, key, parts, extra = {}) => scoreOf({kind, key: `${kind}:${key}`, parts, ...extra}, DEC8);
  const top = kind => [kind, ...PICK_ORDER.filter(other => other !== kind)], bottom = kind => [...PICK_ORDER.filter(other => other !== kind), kind];
  assert.deepEqual([{A: 15}, {T: 15}, {A: 14, T: 14, Q: 6}, {A: 15, Q: 0.2}].map(parts => clears({parts})), [true, true, false, true], 'a reason, not a sum, and not how full its row is');
  for (const kind of ['series', 'genres', 'top10']) for (const parts of [{A: 15, Q: 4}, {A: 14, Q: 6}, {T: 15, Q: 4.5}])
    assert.equal(clears(scoreOf({kind, key: kind, parts}, top(kind))), clears(scoreOf({kind, key: kind, parts}, bottom(kind))), `${kind}: the order never makes it good enough`);
  // Their genres and something different (A 15) and a Top 10 (T 15) clear: where they sit in the order says whether they get a row.
  assert.deepEqual([clears(s('genres', '18', {A: 15, Q: 4})), clears(s('different', '37', {A: 15, Q: 5.4})), clears(s('top10', 'n', {T: 15, Q: 4.5}))], [true, true, true]);
  // F never takes a row off Home: a row shown three days running (F -15) scores less and still clears.
  assert.deepEqual([s('because', 'x', {A: 25, Q: 5, F: -15}).score, clears(s('because', 'x', {A: 25, Q: 5, F: -15}))], [35, true]);
  assert.equal(scoreOf({kind: 'series', key: 'x', parts: {A: 40, T: 30, Q: 6}}, top('series')).score, 100); assert.equal(scoreOf({kind: 'ahead', key: 'a', parts: {A: 40, T: 30, Q: 6}}, ['ahead']).score, 76, 'at most 100, K by the order given');
  // The owner's day on 8 Dec, as the replay scored it (no names): two big releases on the watchlist from series he has seen, a
  // remembrance a week on, Christmas.
  const sand = s('ahead', 'sand', {A: 40, T: 23, Q: 2.7}, {serve: 'foryou_before_upnext_9_93', why: {title: 'Sand: Part Three', list: true, had: ['Sand', 'Sand: Part Two'], out: '2026-12-15'}});
  const heroes = s('ahead', 'heroes', {A: 40, T: 22, Q: 3}, {serve: 'foryou_before_upnext_7_73'}), seen = s('because', 'a', {A: 33.4, Q: 5.1, F: -5}), back = s('pickup', 'x', {A: 30, Q: 4.8, F: -5});
  const xmas = s('seasonal', 'christmas', {T: 28, Q: 5.1}), crew = s('crew', 'z', {A: 29.3, Q: 3.9, F: -5}), gone = s('remember', 'p1', {A: 20, T: 3.2, Q: 5.1, F: -5});
  const older = [s('because', 'b', {A: 12.2, Q: 5.2}), s('because', 'c', {A: 12.2, Q: 4.6}), s('top10', 'n', {A: 10, T: 15, Q: 4.5}), s('top10', 'p', {A: 10, T: 15, Q: 4.2}), s('genres', '878', {A: 15, Q: 4}), s('different', '53', {A: 15, Q: 5.4})];
  assert.deepEqual([sand, heroes, seen, back, xmas, crew, gone].map(pick => pick.score), [87.7, 87, 53.5, 47.8, 43.1, 40.2, 39.3]); assert.equal(clears(gone), true, 'the remembrance clears before F (44.3), the last of all');
  // (Each reason read as on that day: from another year, a day carries its year, "out 15 Dec 2026".)
  const on8 = at * 1000, OWN = ['right-now', 'for-you-1', 'right-now-2', 'for-you-2', 'for-you-3'], day = [gone, ...older, crew, xmas, back, seen, heroes, sand];
  const keys = picks => Object.fromEntries(Object.entries(picks).map(([place, pick]) => [place, pick.key]));
  {const {picks, left} = arrange(day, OWN);
    // (learned:D-PK-10: down that day's order; until 18 Dec the best first: both Befores, Because, Pick back up, Christmas.)
    assert.deepEqual(keys(picks), {'right-now': 'ahead:sand', 'for-you-1': 'ahead:heroes', 'right-now-2': 'because:a', 'for-you-2': 'pickup:x', 'for-you-3': 'remember:p1'}, 'down the order: both Befores, Because, Pick back up, the remembrance');
    assert.equal(left[0].key, 'seasonal:christmas', 'good enough with no place left: the first option'); assert.ok(left.some(pick => pick.key === 'crew:z'));
    assert.match(reasonOf(picks['right-now'], true, on8), /^on your watchlist · you’ve seen Sand and Sand: Part Two · out (15 Dec|Dec 15)$/);}
  // With no day for their country, the day is TMDB's own, and the reason says whose it is (its More from row says the same).
  assert.match(reasonOf({kind: 'ahead', why: {title: 'Sand: Part Three', out: '2026-12-18', where: 'us'}}, false, on8), /^out (18 Dec|Dec 18) in the US$/);
  assert.match(reasonOf({kind: 'ahead', why: {title: 'Sand: Part Three', out: '2026-12-15', where: 'ng'}}, true, on8), /^out (15 Dec|Dec 15) in Nigeria$/);
  assert.match(reasonOf({kind: 'series', why: {title: 'Sand', out: '2026-12-18', where: 'us'}}, true, on8), / · the new one out (18 Dec|Dec 18) in the US$/);
  // Five places at a new hub's Home, the same day: the same five.
  assert.deepEqual(Object.keys(arrange(day, ['right-now', 'for-you-1', 'for-you-2', 'for-you-3', 'for-you-4']).picks).length, 5);
  // A quiet day (nothing coming out, nobody remembered, no season): what of his own, then the charts and his genres, in the order.
  {const quiet = day.filter(pick => !['ahead', 'remember', 'seasonal'].includes(pick.kind)), {picks} = arrange(quiet, OWN);
    assert.deepEqual(keys(picks), {'right-now': 'because:a', 'for-you-1': 'pickup:x', 'right-now-2': 'crew:z', 'for-you-2': 'top10:n', 'for-you-3': 'top10:p'});}
  // Nothing of their own with a reason: what is timely where they watch (New to stream, a Top 10) and their genres still fill, in the
  // order; nothing at all, and the places hold nothing, so they are on no Home in the apps.
  {const fresh = s('new', 'ng', {T: 15, Q: 5.2}), charts = [s('top10', 'a', {T: 15, Q: 4.5}), s('top10', 'b', {T: 15, Q: 4.5})], {picks} = arrange([...charts, fresh, s('genres', '18', {A: 15, Q: 4})], OWN);
    assert.deepEqual(keys(picks), {'right-now': 'new:ng', 'for-you-1': 'top10:a', 'right-now-2': 'top10:b', 'for-you-2': 'genres:18'});
    assert.deepEqual(arrange([s('because', 'z', {A: 10, Q: 4})], OWN).picks, {}, 'no reason, no row');}
  // Down the order of kinds, three of a kind at most (learned:D-PK-10, 18 Dec; before, each place the best left, D-PK-2), the fourth
  // left out even with places to spare.
  {const mine = [s('because', 'r', {A: 30.3, Q: 5.5}), s('series', 'cm', {A: 33, Q: 3.2, F: -5}), s('because', 'h', {A: 30, Q: 5.1}), s('ahead', 'sand', {T: 23, Q: 2.7}), s('ahead', 'heroes', {T: 22, Q: 3}), s('because', 'g', {A: 25.6, Q: 5.2, F: -5}), xmas, s('crew', 'f', {A: 30, Q: 3.7, F: -5})];
    const {picks, passed} = arrange(mine, ['p1', 'p2', 'p3', 'p4', 'p5']);
    // (Two big releases with nothing of his (A 0): one row, the better, learned:D-PK-11; the other passed over as such.)
    assert.deepEqual(Object.values(picks).map(pick => pick.key), ['series:cm', 'ahead:sand', 'because:r', 'because:h', 'because:g']); assert.deepEqual(passed['ahead:heroes'], {why: 'release'});
    assert.deepEqual(Object.values(arrange([sand, heroes], ['p1', 'p2', 'p3']).picks).map(pick => pick.key), ['ahead:sand', 'ahead:heroes'], 'Befores of his own (his watchlist): any number, as any kind');
    const more = [...mine, s('because', 'k', {A: 26, Q: 5})], nine = Object.values(arrange(more, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']).picks);
    assert.deepEqual(nine.map(pick => pick.key), ['series:cm', 'ahead:sand', 'because:r', 'because:h', 'because:k', 'crew:f', 'seasonal:christmas'], 'the fourth Because (g) out, the second release with nothing of his out, places to spare');
    // One Before row with nothing of theirs at a time (learned:D-PK-11): three such releases give one row, the best (Jumanji-like A 0,
    // T 20), beside a Before of their own; a kept one with nothing of theirs is that one, so none other is placed.
    const r1 = s('ahead', 'r1', {T: 20, Q: 2.5}), r2 = s('ahead', 'r2', {T: 20, Q: 3}), r3 = s('ahead', 'r3', {T: 20, Q: 2, F: -5}), own = s('ahead', 'own', {A: 30, T: 30, Q: 3});
    assert.deepEqual(Object.values(arrange([r1, r2, r3, own, seen], ['p1', 'p2', 'p3', 'p4']).picks).map(pick => pick.key), ['ahead:own', 'ahead:r2', 'because:a']);
    assert.deepEqual(Object.values(arrange([r1, r2, r3, seen], ['p1', 'p2', 'p3'], {p1: {...r3, keep: true}}).picks).map(pick => pick.key), ['because:a'], 'a kept one is the one');
    // F orders a kind's own: a row shown three days running (50 before F, 35 after) goes below a weaker one of its kind not shown lately, and is still placed.
    assert.deepEqual(Object.values(arrange([s('because', 'x', {A: 25, Q: 5, F: -15}), s('because', 'y', {A: 25, Q: 4})], ['p1', 'p2', 'p3']).picks).map(pick => pick.key), ['because:y', 'because:x']);}
  // One per film series: a Before row and a More from row of one series are one pick, the higher, with the other's day and watchlist.
  {const more = s('series', 'sand', {A: 34, Q: 3}, {serve: 'foryou_series_9', why: {title: 'Sand', more: 1}}), before = s('ahead', 'sand', {A: 30, T: 23, Q: 2}, {serve: 'foryou_before_upnext_9_93', why: {title: 'Sand: Part Three', list: true, out: '2026-12-15'}});
    const {picks} = arrange([more, before, seen], ['p1', 'p2', 'p3']);
    assert.deepEqual(Object.values(picks).map(pick => pick.key), ['ahead:sand', 'because:a']); const won = arrange([{...more, score: 90}, before], ['p1', 'p2']).picks.p1;
    assert.deepEqual([won.key, won.why.out, won.why.list, Object.keys(arrange([{...more, score: 90}, before], ['p1', 'p2']).picks).length], ['series:sand', '2026-12-15', true, 1]);}
  // A kept pick stays in its place and counts: for its kind, its film series, and the place above the next.
  {const {picks} = arrange(day, OWN, {'right-now': {...seen, keep: true}});
    assert.deepEqual(keys(picks), {'for-you-1': 'ahead:sand', 'right-now-2': 'ahead:heroes', 'for-you-2': 'pickup:x', 'for-you-3': 'remember:p1'});
    const three = [s('because', 'b1', {A: 30, Q: 5}), s('because', 'b2', {A: 29, Q: 5}), s('because', 'b3', {A: 28, Q: 5}), back];
    assert.deepEqual(Object.values(arrange(three, ['p1', 'p2', 'p3', 'p4'], {p4: {...seen, keep: true}}).picks).map(pick => pick.key), ['because:b1', 'because:b2', 'pickup:x'], 'three of a kind at most, the kept one among them');}
  // Kept nothing and nothing over the bar: no place holds anything.
  assert.deepEqual(arrange([s('remember', 'p2', {A: 20, T: 0, Q: 3}), ...older.slice(0, 2)], OWN).picks, {});
});
test('picks: the daily rows go down the order of kinds, each kind’s best first, three of a kind at most (a kept one among them), one shown three days running after every other; good enough is a reason of its own; one with no row says why: a series taken, a fourth of a kind, a third from one title, no reason (learned:D-PK-10)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {PICK_ORDER, arrange, scoreOf} = await import('../src/data.ts'); hooks.deregister();
  const s = (kind, key, parts, extra = {}, order = PICK_ORDER) => scoreOf({kind, key: `${kind}:${key}`, name: `${kind} ${key}`, parts, ...extra}, order);
  const places = ['p1', 'p2', 'p3', 'p4', 'p5'], kept = {p3: {key: 'series:9', kind: 'series', name: 'More from Lantern', keep: true}};
  // Four Becauses, an actor and a director from the title the first came from (m1), the Before row of the kept series, a Top 10 and a genre.
  const dayBy = order => [s('because', 'a', {A: 34}, {seed: 'm1'}, order), s('because', 'b', {A: 30}, {seed: 'm2'}, order), s('because', 'c', {A: 28}, {seed: 'm3'}, order), s('because', 'd', {A: 27}, {seed: 'm4'}, order),
    s('actor', 'y', {A: 30}, {seed: 'p7', from: 'm1'}, order), s('crew', 'x', {A: 30}, {seed: 'm1'}, order), s('ahead', '9', {A: 30, T: 20, Q: 3}, {}, order), s('top10', 'n', {T: 15, Q: 4.5}, {}, order), s('genres', '18', {A: 15, Q: 4}, {}, order)];
  const keys = picks => Object.fromEntries(Object.entries(picks).map(([place, pick]) => [place, pick.key])), top = kind => [kind, ...PICK_ORDER.filter(id => id !== kind)];
  {const {picks, passed} = arrange(dayBy(PICK_ORDER), places, kept);
    // Down the order (the kept row is the series'): three Becauses, then the actor.
    assert.deepEqual(keys(picks), {p1: 'because:a', p2: 'because:b', p4: 'because:c', p5: 'actor:y'});
    assert.deepEqual(passed, {'ahead:9': {why: 'series', by: ['series:9']}, 'because:d': {why: 'kind'}, 'crew:x': {why: 'title', by: ['because:a', 'actor:y']}});}
  // More with an actor dragged above Because you watched: it takes the first row, and the rest follow in the order.
  {const {picks} = arrange(dayBy(top('actor')), places, kept); assert.deepEqual(keys(picks), {p1: 'actor:y', p2: 'because:a', p4: 'because:b', p5: 'because:c'});}
  // Your genres dragged to the top: the first row, the same idea as before (the order never made it better or worse).
  {const {picks} = arrange(dayBy(top('genres')), places, kept); assert.deepEqual(keys(picks), {p1: 'genres:18', p2: 'because:a', p4: 'because:b', p5: 'because:c'});}
  // Two places: the first two in the order; the rest has no row left, with no reason of passing.
  {const {picks, passed} = arrange(dayBy(PICK_ORDER).slice(0, 5), ['p1', 'p2']); assert.deepEqual(keys(picks), {p1: 'because:a', p2: 'because:b'}); assert.equal(passed['actor:y'], undefined);}
  // A Before row and a More from row of one series, by their keys alone as the site has them (no `serve`): the higher, the other passed over.
  {const {picks, passed} = arrange([s('series', '4', {A: 34}), s('ahead', '4', {A: 30, T: 20})], ['p1', 'p2']); assert.deepEqual(keys(picks), {p1: 'ahead:4'}); assert.deepEqual(passed['series:4'], {why: 'series', by: ['ahead:4']});}
  // Without a reason of its own (watched too long ago; the season outside its heart) a pick is passed over, and a place left holds nothing.
  {const {picks, passed} = arrange([s('because', 'z', {A: 10, Q: 4}), s('seasonal', 'c', {T: 14, Q: 5})], places); assert.deepEqual(keys(picks), {}); assert.deepEqual(passed, {'because:z': {why: 'bar'}, 'seasonal:c': {why: 'bar'}});}
  // Shown on each of the last three days (F -15): after every other, still on Home.
  {const {picks} = arrange([s('ahead', 's', {A: 40, T: 30, Q: 3, F: -15}), s('because', 'a', {A: 30, Q: 5}), s('series', 'q', {A: 30, Q: 2})], ['p1', 'p2', 'p3']);
    assert.deepEqual(keys(picks), {p1: 'because:a', p2: 'series:q', p3: 'ahead:s'});}
  // Their year in review holding the first place (26 Dec to 10 Jan: worker/foryou.ts, stayOf) is held as a kept one: never scored, and
  // the kinds fill the places around it in their order.
  {const review = {key: 'review:2026', kind: 'review', name: 'Your 2026', seed: 'review:2026'}, {picks} = arrange(dayBy(PICK_ORDER), places, {p1: review});
    assert.deepEqual(keys(picks), {p2: 'ahead:9', p3: 'because:a', p4: 'because:b', p5: 'because:c'});}
});
test('picks: a big release with nothing of theirs never takes Row 1 while a row of their own is on Home: it goes just after the first, the rows between moving up one; with no row of their own, a kept pick in the first place, or a release of theirs, the order as it is (learned:D-PK-12)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {PICK_ORDER, arrange, scoreOf, theirOwn} = await import('../src/data.ts'); hooks.deregister();
  const s = (kind, key, parts, extra = {}) => scoreOf({kind, key: `${kind}:${key}`, name: `${kind} ${key}`, parts, ...extra}, PICK_ORDER);
  const keys = picks => Object.fromEntries(Object.entries(picks).map(([place, pick]) => [place, pick.key]));
  const order = picks => Object.keys(picks).join(), places = ['p1', 'p2', 'p3', 'p4', 'p5'];
  // A big release with nothing of theirs (A 0: timely by being big, 20 at most), a Because of theirs, someone remembered, the season,
  // a Top 10 and a Before row of theirs (their watchlist).
  const big = s('ahead', 'big', {T: 20, Q: 3}), seen = s('because', 'a', {A: 30, Q: 5}), gone = s('remember', 'p1', {T: 26, Q: 5}), xmas = s('seasonal', 'christmas', {T: 28, Q: 5});
  const chart = s('top10', 'n', {T: 15, Q: 4.5}), listed = s('ahead', 'listed', {A: 40, T: 30, Q: 3});
  // A row of their own: from what they watch, a Before row of theirs, their year in review; never one from what is going on alone.
  assert.deepEqual([seen, listed, {kind: 'review'}, s('genres', '18', {A: 15}), s('pickup', 'x', {A: 30})].map(theirOwn), [true, true, true, true, true]);
  assert.deepEqual([big, gone, xmas, chart, s('year', 'films', {T: 25}), s('new', 'ng', {T: 15}), s('talked', 'p9', {T: 20}), {kind: 'popular'}].map(theirOwn), [false, false, false, false, false, false, false, false]);
  // The order puts the release first (Before a big release leads it); a Because of theirs is on Home, so the release goes just after it.
  {const {picks} = arrange([big, seen, chart], places); assert.deepEqual(keys(picks), {p1: 'because:a', p2: 'ahead:big', p3: 'top10:n'}); assert.equal(order(picks), 'p1,p2,p3', 'in Home order');}
  // A row from what is going on between it and their own row (in the order a hub starts with, only Remembering someone is) moves up
  // one; the release goes right after their own row, and the rows below stay where they were.
  {const {picks} = arrange([big, gone, xmas, seen, chart], places); assert.deepEqual(keys(picks), {p1: 'remember:p1', p2: 'because:a', p3: 'ahead:big', p4: 'seasonal:christmas', p5: 'top10:n'});}
  // Nothing of their own on Home: the order as it is, the release first.
  {const {picks} = arrange([big, gone, chart], places); assert.deepEqual(keys(picks), {p1: 'ahead:big', p2: 'remember:p1', p3: 'top10:n'});}
  // A row of their own with no place left for it (two places): not on Home, so the release leads as before.
  {const {picks} = arrange([big, gone, seen], ['p1', 'p2']); assert.deepEqual(keys(picks), {p1: 'ahead:big', p2: 'remember:p1'});}
  // A kept pick in the first place stays, whatever it is; the release is placed after it in the order, as before.
  {const {picks} = arrange([big, seen], ['p1', 'p2', 'p3'], {p1: {...chart, keep: true}}); assert.deepEqual(keys(picks), {p2: 'ahead:big', p3: 'because:a'});}
  {const {picks} = arrange([big, seen], ['p1', 'p2', 'p3'], {p1: {key: 'review:2026', kind: 'review', name: 'Your 2026'}}); assert.deepEqual(keys(picks), {p2: 'ahead:big', p3: 'because:a'});}
  // A kept row of their own further down counts: the release goes just after it, the picks above it moving up one.
  {const {picks} = arrange([big, gone, seen, s('because', 'b', {A: 28, Q: 5})], ['p1', 'p2', 'p3', 'p4'], {p3: {key: 'series:9', kind: 'series', name: 'More from Lantern', keep: true}});
    assert.deepEqual(keys(picks), {p1: 'remember:p1', p2: 'because:a', p4: 'ahead:big'});}
  // Every place after that kept row kept too: it goes as far down as a place not kept allows, still on Home.
  {const {picks} = arrange([big, gone], ['p1', 'p2', 'p3'], {p3: {key: 'series:9', kind: 'series', name: 'More from Lantern', keep: true}}); assert.deepEqual(keys(picks), {p1: 'remember:p1', p2: 'ahead:big'});}
  // A release of theirs (on their watchlist, a series they watch: A over 0) is any pick of its kind: it leads, by the order.
  {const {picks} = arrange([listed, seen, chart], places); assert.deepEqual(keys(picks), {p1: 'ahead:listed', p2: 'because:a', p3: 'top10:n'});}
  // Beside a release of theirs, the one with nothing of theirs keeps its place below it.
  {const {picks} = arrange([big, listed, seen], places); assert.deepEqual(keys(picks), {p1: 'ahead:listed', p2: 'ahead:big', p3: 'because:a'});}
  // A row of their own shown three days running (STALE) still comes before the release, which only it would have led.
  {const {picks} = arrange([big, s('because', 'x', {A: 30, Q: 5, F: -15})], places); assert.deepEqual(keys(picks), {p1: 'because:x', p2: 'ahead:big'});}
});
test('picks: a fresh watch is timely, 30 right after the finish and none a day on, smoothly; the rows it seeds come first for half a day, then are their kinds’ first in the order (learned:D-PK-10); three of a kind and the bar hold (learned:D-PK-7)', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {ABOUT_THEM, PICK_ORDER, PER_TITLE, SEEDED, TIMELY, arrange, clears, overAt, recency, scoreOf, timelyAt, titleOf} = await import('../src/data.ts'); hooks.deregister();
  const H = 3600, at = 1_796_706_000, tenth = n => Math.round(n * 10) / 10;
  // The curve: 30 at the finish (and for one noted a moment after the run's time), 0 from a day on, falling all the way.
  assert.deepEqual([-60, 0, 2, 6, 12, 18, 23.9, 24, 30].map(h => tenth(TIMELY.finished(h * H))), [30, 30, 29.5, 25.6, 15, 4.4, 0, 0, 0]);
  const curve = Array.from({length: 49}, (_, n) => TIMELY.finished(n * H / 2)); assert.ok(curve.every((T, n) => !n || T <= curve[n - 1]), 'never rises');
  assert.ok(curve.every((T, n) => !n || curve[n - 1] - T < 1.1), 'no step over a point in half an hour');
  // Only for the kinds a watched title seeds, from a title watched (not one downloaded, saved or watched part of).
  assert.deepEqual(SEEDED, ['because', 'series', 'crew', 'actor']);
  const of = (kind, why, parts = {A: 35, Q: 5}) => timelyAt({kind, key: `${kind}:x`, why, parts}, at);
  assert.deepEqual(SEEDED.map(kind => of(kind, {seen: at - 2 * H}).parts.T), [29.5, 29.5, 29.5, 29.5]);
  assert.deepEqual(['downloaded', 'saved', 'partly'].map(how => of('because', {seen: at, how}).parts.T), [undefined, undefined, undefined]);
  assert.equal(of('because', {}).parts.T, undefined, 'no time, no T');
  assert.deepEqual(of('ahead', {seen: at}, {A: 40, T: 23}).parts, {A: 40, T: 23}, 'another kind keeps its own T');
  // Worked out anew each time, never added to what was kept: a day on it is gone, whatever it was.
  const once = of('because', {seen: at}); assert.equal(once.parts.T, 30); assert.equal(timelyAt(once, at + 25 * H).parts.T, undefined); assert.deepEqual(timelyAt(timelyAt(once, at + 6 * H), at + 6 * H), timelyAt(once, at + 6 * H));
  // A and T split: A (about her) by the same time fades over a month and barely moves in a day; T is gone in a day.
  assert.ok(35 * (recency(at - 24 * H, at) - recency(at - 0, at)) > -1.2);
  // The owner's day of 8 Dec (the picks test above): two Befores of films on the watchlist lead at 87.7 and 87, by the order of that day
  // (before Best of the year, 17 Dec).
  const DEC8 = ['series', 'ahead', 'because', 'pickup', 'remember', 'actor', 'crew', 'seasonal', 'new', 'top10', 'genres', 'different', 'talked'], s = (kind, key, parts, extra = {}) => scoreOf({kind, key: `${kind}:${key}`, parts, ...extra}, DEC8);
  const day = [s('ahead', 'sand', {A: 40, T: 23, Q: 2.7}), s('ahead', 'heroes', {A: 40, T: 22, Q: 3}), s('because', 'a', {A: 33.4, Q: 5.1, F: -5}), s('pickup', 'x', {A: 30, Q: 4.8, F: -5}), s('seasonal', 'christmas', {T: 28, Q: 5.1}), s('crew', 'z', {A: 29.3, Q: 3.9, F: -5})];
  const PLACES = ['p1', 'p2', 'p3', 'p4', 'p5'], fresh = (kind, h, A, Q) => scoreOf(timelyAt({kind, key: `${kind}:fresh`, ...(kind === 'actor' ? {seed: 'p9', from: 'm1'} : {seed: 'm1'}), why: {seen: at - h * H}, parts: {A: tenth(A(recency(at - h * H, at))), Q}}, at), DEC8);
  const placeOf = pick => Object.values(arrange([...day, pick], PLACES).picks).findIndex(item => item.key === pick.key) + 1;
  // Because you watched it, finished t hours ago: its score and place among that day's rows.
  const because = h => fresh('because', h, r => ABOUT_THEM.because(undefined, r), 5.1), table = [0, 2, 6, 12, 24].map(h => [h, because(h).score, placeOf(because(h))]);
  // The first place for half a day (timely 15 or more), then Because's place in the order, after that day's two Befores (learned:D-PK-10).
  assert.deepEqual(table, [[0, 90.1, 1], [2, 89.5, 1], [6, 85.4, 1], [12, 74.5, 1], [24, 59, 3]]);
  // A day on it sits where it would have without the finish being fresh: as a Because with no T.
  const plain = scoreOf({kind: 'because', key: 'because:fresh', parts: {A: tenth(ABOUT_THEM.because(undefined, recency(at - 24 * H, at))), Q: 5.1}}, DEC8);
  assert.deepEqual([because(24).score, placeOf(because(24))], [plain.score, placeOf(plain)]);
  // Right after, the rows the title seeds come first, two at most (PER_TITLE: its director's row, third of them, gives its place to the
  // next); a day on, each is its kind's first, in the order.
  const all = h => Object.values(arrange([...day, fresh('because', h, r => ABOUT_THEM.because(undefined, r), 5.1), fresh('series', h, ABOUT_THEM.series, 2.7), fresh('crew', h, r => ABOUT_THEM.crew(r), 3.6), fresh('actor', h, r => ABOUT_THEM.actor(2, r), 3.5)], PLACES).picks).map(pick => pick.key);
  assert.deepEqual(all(0), ['series:fresh', 'because:fresh', 'ahead:sand', 'ahead:heroes', 'because:a']);
  assert.deepEqual(all(24), ['series:fresh', 'ahead:sand', 'ahead:heroes', 'because:fresh', 'because:a']);
  // Two rows a title (owner, 11 Dec): its Because, series, director and actor rows are of one title (an actor's by `from`, the newest
  // title of theirs the actor is in); a kept one counts; another title's rows are their own; rows of no title are not counted.
  assert.equal(PER_TITLE, 2); assert.deepEqual(['because', 'series', 'crew'].map(kind => titleOf({kind, seed: 'm1'})), ['m1', 'm1', 'm1']);
  assert.deepEqual([titleOf({kind: 'actor', seed: 'p9', from: 'm1'}), titleOf({kind: 'actor', seed: 'p9'}), titleOf({kind: 'ahead', seed: 'x'})], ['m1', '', '']);
  {const one = ['because', 'series', 'crew', 'actor'].map(kind => fresh(kind, 0, () => 35, 4)), other = {...fresh('crew', 0, () => 35, 4), key: 'crew:other', seed: 'm2'};
    const placed = Object.values(arrange([...one, other, ...day], [...PLACES, 'p6', 'p7', 'p8']).picks).map(pick => pick.key);
    assert.deepEqual(placed.filter(key => key.endsWith(':fresh')).length, 2, JSON.stringify(placed)); assert.ok(placed.includes('crew:other'), 'another title’s rows are their own');
    assert.deepEqual(Object.values(arrange(one, PLACES).picks).map(pick => pick.key), ['series:fresh', 'because:fresh'], 'the third waits, with places to spare');
    assert.deepEqual(Object.values(arrange(one, PLACES, {p1: one[3]}).picks).map(pick => pick.key), ['series:fresh'], 'a kept one counts');}
  // Three of a kind at most still: four fresh Because rows (each its own title), the fourth left out with places to spare.
  const four = [1, 2, 3, 4].map(n => ({...fresh('because', n / 10, r => ABOUT_THEM.because(undefined, r), 5), key: `because:f${n}`, seed: `m${n}`}));
  assert.deepEqual(Object.values(arrange(four, ['p1', 'p2', 'p3', 'p4', 'p5']).picks).map(pick => pick.key), ['because:f1', 'because:f2', 'because:f3']);
  // Picked once a day, the time parts roll: every T worked out again for the time the day is laid out, from what the pick says of
  // itself. A big release by its day where they watch (with its A); someone remembered by the days since; in the news by the days since
  // first in it; the season by its heart; a Top 10 as it is.
  const day0 = Date.parse('2026-12-10T12:00:00Z') / 1000, rolled = (pick, h) => timelyAt(pick, day0 + h * H).parts.T;
  const before = {kind: 'ahead', key: 'ahead:x', why: {out: '2026-12-18'}, parts: {A: 30, T: 0}}, alone = {...before, parts: {A: 0}};
  assert.deepEqual([0, 12, 24 * 8, 24 * 15, 24 * 22, 24 * 23].map(h => rolled(before, h)), [22, 23, 30, 30, 9, 6]); assert.deepEqual([rolled(alone, 0), rolled(alone, 24 * 8)], [20, 20], 'nothing of theirs: 20 at most');
  assert.deepEqual([overAt(before, day0 + 24 * 24 * H), overAt(before, day0 + 24 * 27 * H)], [false, true], 'over on day 17');
  assert.deepEqual([0, 24, 48].map(h => rolled({kind: 'remember', key: 'remember:p', why: {seen: day0}, parts: {T: 30}}, h)), [30, 26, 22]);
  assert.deepEqual([0, 24].map(h => rolled({kind: 'talked', key: 'talked:p', why: {since: day0 - 2 * 24 * H}, parts: {T: 18}}, h)), [18, 17]);
  assert.deepEqual([rolled({kind: 'talked', key: 'talked:p', parts: {T: 18}}, 24), rolled({kind: 'top10', key: 'top10:a', parts: {T: 15}}, 24)], [18, 15], 'nothing to roll by: as it is');
  assert.deepEqual([-24 * 9 - 13, 0, 24 * 16].map(h => rolled({kind: 'seasonal', key: 'seasonal:christmas', parts: {T: 28}}, h)), [14, 28, 14], 'the heart: 1 to 25 Dec');
  // The bar is before F, and T counts towards it as any T: a fresh row shown three days running still clears; one under the bar
  // with T gone does not clear by F.
  const shown = scoreOf({...timelyAt({kind: 'actor', key: 'actor:y', why: {seen: at - 30 * H}, parts: {A: 12, Q: 3, F: -15}}, at)}, DEC8);
  assert.deepEqual([shown.parts.T, clears(shown)], [0, false]);
  // Twelve hours on (T 15, a reason of its own): 44 before F, 29 after, and it still clears.
  const fresher = scoreOf({...timelyAt({kind: 'actor', key: 'actor:y', why: {seen: at - 12 * H}, parts: {A: 12, Q: 3, F: -15}}, at)}, DEC8);
  assert.deepEqual([fresher.parts.T, fresher.score, clears(fresher)], [15, 29, true]);
});
test('picks: Best of the year, from 15 Dec to the 31st, timely rising to the last day and gone with the year; a kind added follows the order above wherever a level placed others, a whole order kept before among them', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {ABOUT_THEM, FOR_YOU_KINDS, PICK_ORDER, TIMELY, YEAR_END, YEAR_LEAST, YEAR_MEAN, YEAR_WEIGHT, clears, defaultSettings, placesFrom, reasonOf, scoreOf, settingsOf, timelyAt, wholeAsPlaces, yearOf, yearRating} = await import('../src/data.ts'); hooks.deregister();
  // Its weeks, each year: nothing on the 14th or once the year is over, the next December with no change.
  assert.deepEqual(YEAR_END, {from: '12-15', to: '12-31'}); assert.deepEqual(FOR_YOU_KINDS.find(kind => kind.id === 'year'), {id: 'year', title: 'Best of the year', now: true});
  assert.deepEqual(['2026-12-14', '2026-12-15', '2026-12-31', '2027-01-01', '2027-06-30', '2027-12-20'].map(yearOf), ['', '2026', '2026', '', '', '2027']);
  // T: 24 on the 15th, rising evenly to 30 on the 31st (as timely as a release on its day); none outside.
  const days = Array.from({length: 17}, (_, n) => `2026-12-${String(15 + n).padStart(2, '0')}`), T = days.map(TIMELY.year);
  assert.deepEqual([TIMELY.year('2026-12-14'), T[0], T[8], T[16], TIMELY.year('2027-01-01')], [0, 24, 27, 30, 0]); assert.ok(T.every((t, n) => !n || t > T[n - 1]), 'rises every day');
  // Ranked by weighted rating (the IMDb Top 250 formula): many votes pull a title towards its own average, few towards the mean, so a
  // fan favourite few rated never leads the widely seen best.
  assert.deepEqual([YEAR_LEAST, YEAR_MEAN, YEAR_WEIGHT], [7, 6.8, {movie: 2000, series: 600}]);
  const wr = (type, v, n) => Math.round(yearRating(type, v, n) * 100) / 100;
  assert.deepEqual([wr('movie', 8.1, 4900), wr('movie', 9.6, 310), wr('movie', 7.5, 0), wr('series', 8.6, 300), wr('series', 8.2, 3000)], [7.72, 7.18, 6.8, 7.4, 7.97]);
  // A: by how much of the row is in the genres they watch most, a weak reason (15 at most), and 10 with a title on their watchlist.
  assert.deepEqual([ABOUT_THEM.year(0, 0), ABOUT_THEM.year(1, 0), ABOUT_THEM.year(0.5, 2)], [0, 15, 17.5]);
  // Picked once a day, its T rolls: the last day 30, then gone once the year is, and the row with it.
  const pick = {kind: 'year', key: 'year:movie', why: {title: '2026'}, parts: {A: 0, T: 24, Q: 5.3}}, at = day => Date.parse(`${day}T12:00:00Z`) / 1000;
  assert.equal(timelyAt(pick, at('2026-12-31')).parts.T, 30); assert.equal(timelyAt(pick, Date.parse('2027-01-01T01:00:00Z') / 1000).parts.T, undefined);
  const score = (day, A = 0) => scoreOf(timelyAt({...pick, parts: {...pick.parts, A}}, at(day)), PICK_ORDER);
  // Timely from its first day (24): good enough all its weeks, with nothing of theirs in it or not; where it sits in the order says
  // whether it gets a row (learned:D-PK-10). Scored in the default order (K 14).
  assert.deepEqual([score('2026-12-15').score, clears(score('2026-12-15')), clears(score('2026-12-18')), clears(score('2026-12-15', 7.5)), score('2026-12-31').score], [43.3, true, true, true, 49.3]);
  assert.equal(clears(score('2027-01-01', 7.5)), false, 'gone with the year');
  // Its reason: the watchlist, the genres they watch most, and what it is.
  const why = {title: '2026', n: 2, genres: ['Drama', 'Thriller']};
  assert.equal(reasonOf({kind: 'year', why}), '2 are on your watchlist · Drama and Thriller, which you watch most · the best of 2026 you haven’t seen');
  assert.equal(reasonOf({kind: 'year', why: {title: '2026'}}, false), 'the best of 2026 they haven’t seen');
  // Added right after Seasonal, it moves nobody's own places: the hub placed Top 10 first, a person Genres first, and each keeps theirs.
  const order = (...levels) => settingsOf(...levels).forYouOrder;
  assert.deepEqual(order(defaultSettings()).slice(5, 8), ['seasonal', 'year', 'actor']);
  assert.deepEqual(order({...defaultSettings(), forYouPlaces: [{id: 'top10', after: null}]}, {}, {forYouPlaces: [{id: 'genres', after: null}]}).slice(0, 3), ['genres', 'top10', 'ahead']);
  // A whole order kept before it (13 kinds), read as its places: only what that level moved, Best of the year following the order
  // above; where the level had moved Seasonal first, it stays where the order above has it.
  const DEC13 = PICK_ORDER.filter(kind => kind !== 'year'), kept = ['different', ...DEC13.filter(kind => kind !== 'different')], first = ['seasonal', ...DEC13.filter(kind => kind !== 'seasonal')];
  assert.deepEqual(placesFrom({forYouOrder: kept}, PICK_ORDER), [{id: 'different', after: null}]); assert.deepEqual(order(defaultSettings(), {forYouOrder: kept}), ['different', ...PICK_ORDER.filter(kind => kind !== 'different')]);
  assert.deepEqual(wholeAsPlaces(first, PICK_ORDER), [{id: 'seasonal', after: null}]); assert.deepEqual(order(defaultSettings(), {forYouOrder: first}).slice(0, 1), ['seasonal']);
  assert.deepEqual(order(defaultSettings(), {forYouOrder: first}).slice(5, 8), ['pickup', 'year', 'actor']);
  // A level that placed it keeps it there.
  assert.deepEqual(order(defaultSettings(), {forYouPlaces: [{id: 'year', after: null}]})[0], 'year'); assert.deepEqual(wholeAsPlaces(['year', ...DEC13], PICK_ORDER), [{id: 'year', after: null}]);
});
/* After a finished watch (worker/foryou.ts, again): the places are filled again by the daily pick's own rule, over the day's pool and what
   the finish brings, never one place by a rule of its own (owner, 11 Dec). */
test('a finished watch works the daily rows out again by the daily rule: the day’s pool and the finish’s candidates, down the order of kinds, kept places as they are', {skip: !process.features.typescript}, async () => {
  const {choose} = await bundled("export {choose} from './worker/foryou';"), PLACES = ['p1', 'p2', 'p3', 'p4', 'p5'], none = new Map();
  // A candidate as the pick finds it: Q 3 (a full row of middling titles), K by the kind's place in the default order (Before a big
  // release 26, Because 22, a series 20, Pick back up 18, an actor 12, a director 10).
  const c = (kind, key, A, T) => ({pick: {kind, key: `${kind}:${key}`, name: key, type: 'movie', serve: `foryou_${kind}_${key}`, parts: {A, ...(T ? {T} : {})}}, titles: 20, quality: 0});
  // The day: six candidates, each with a reason of its own (the release in its weeks); the places go down the order, the director's
  // (lowest in it) an option.
  const found = [c('series', 'r1', 30), c('ahead', 'r2', 30, 20), c('because', 'r3', 28), c('pickup', 'r4', 25), c('crew', 'r5', 27), c('actor', 'r6', 24)];
  const keys = picks => PLACES.map(place => picks[place]?.key ?? null), dayOf = (chosen, kept = {}) => [...PLACES.flatMap(place => chosen.picks[place] ?? kept[place] ? [chosen.picks[place] ?? kept[place]] : []), ...chosen.pool];
  const daily = choose(found, PLACES, none);
  assert.deepEqual([keys(daily.picks), PLACES.map(place => daily.picks[place].score), daily.pool.map(pick => pick.key)], [['ahead:r2', 'because:r3', 'series:r1', 'pickup:r4', 'actor:r6'], [79, 53, 53, 46, 39], ['crew:r5']]);
  const day = dayOf(daily);
  // Nothing new: the same Home, in the same order.
  assert.deepEqual(keys(choose([], PLACES, none, {}, undefined, day).picks), keys(daily.picks));
  // A new Because better than the day's (56 over 53): Because's first, the rest of the order after it, the last kind's row an option.
  {const {picks, pool, all} = choose([c('because', 'new', 31)], PLACES, none, {}, undefined, day);
    assert.deepEqual(keys(picks), ['ahead:r2', 'because:new', 'because:r3', 'series:r1', 'pickup:r4']); assert.equal(picks.p2.score, 56);
    assert.deepEqual(pool.map(pick => pick.key), ['crew:r5', 'actor:r6'], 'the rows of the kinds lowest in the order go back among the options');
    assert.equal(all.length, 7, 'the day’s log has the day’s pool and the new candidate');}
  // A weaker Because (42) is still Because’s second, above the kinds after it in the order.
  assert.deepEqual(keys(choose([c('because', 'low', 17)], PLACES, none, {}, undefined, day).picks), ['ahead:r2', 'because:r3', 'because:low', 'series:r1', 'pickup:r4']);
  // What the finish changes of a row in the pool counts, but never moves its kind: a director's row about it now (A 35) is still last.
  assert.deepEqual(keys(choose([c('crew', 'r5', 35)], PLACES, none, {}, undefined, day).picks), keys(daily.picks));
  // A kept place stays as it is; the rest are filled around it, down the order.
  {const kept = {p3: {...daily.picks.p3, keep: true}}, held = choose(found, PLACES, none, kept), {picks} = choose([c('because', 'new', 31)], PLACES, none, kept, undefined, dayOf(held, kept));
    assert.deepEqual(keys(picks), ['ahead:r2', 'because:new', null, 'because:r3', 'pickup:r4']); assert.ok(!('p3' in picks), 'the kept place is the caller’s to keep');}
  // Three of a kind at most, as at the daily pick: a fourth Because is an option, never a row.
  {const three = choose([c('because', 'x', 31), c('because', 'y', 30)], PLACES, none, {}, undefined, day);
    assert.deepEqual(keys(three.picks), ['ahead:r2', 'because:x', 'because:y', 'because:r3', 'series:r1']); assert.equal(Object.values(three.picks).filter(pick => pick.kind === 'because').length, 3);}
});
test('kinds of pick: each kind switched at a level on its own, over the level above; a list saved before counts as that level\'s switches', {skip: !process.features.typescript}, async () => {
  const {registerHooks} = await import('node:module');
  const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)});
  const {offOf, settingsOf, switchesOf} = await import('../src/data.ts'); hooks.deregister();
  // Nothing switched anywhere: every kind as it starts (Someone in the news off until asked for).
  assert.deepEqual(offOf(settingsOf({}, {}, {})), ['talked']);
  // A person who switched one kind keeps following the hub for the rest, and a hub change to another kind reaches them.
  const hub = {forYouKinds: {seasonal: false}}, person = {forYouKinds: {because: false}};
  assert.deepEqual(offOf(settingsOf(hub, {}, person)).sort(), ['because', 'seasonal', 'talked']);
  assert.deepEqual(offOf(settingsOf({forYouKinds: {seasonal: false, genres: false}}, {}, person)).sort(), ['because', 'genres', 'seasonal', 'talked']);
  // The nearest level wins for each kind: a group switching the season on again, a person asking for Someone in the news.
  assert.deepEqual(offOf(settingsOf(hub, {forYouKinds: {seasonal: true}}, {forYouKinds: {talked: true}})), []);
  // Lists saved before (forYouOff, forYouOn) read as that level's switches, and only those kinds: the rest follow the level above.
  assert.deepEqual(switchesOf({forYouOff: ['because', 'crew'], forYouOn: ['talked']}), {because: false, crew: false, talked: true});
  assert.deepEqual(offOf(settingsOf({forYouOff: ['seasonal']}, {}, {forYouOff: ['because']})).sort(), ['because', 'seasonal', 'talked']);
  assert.deepEqual(offOf(settingsOf({forYouOff: ['seasonal', 'top10', 'crew']})), ['seasonal', 'crew', 'top10', 'talked'], 'a hub\'s list as it was');
  // A switch saved since wins over the list saved there before; put together, forYouOff and forYouOn are every kind off and asked for.
  const put = settingsOf({forYouOff: ['seasonal'], forYouKinds: {seasonal: true, new: false}}, {forYouOn: ['talked']});
  assert.deepEqual([put.forYouOff, put.forYouOn, put.forYouKinds.seasonal, put.forYouKinds.talked], [['new'], ['talked'], true, true]);
});
/* The Worker's own reading of a Home (worker/native.ts, homeOf) and the site's (src/data.ts), bundled together. */
// (esbuild's service can stop answering while the rest of the suite runs beside it, seen 7 Dec: a build that has not answered in a minute
// is given up on, the service stopped, and the build asked once more of a new one.)
const bundled = async entry => {
  const esbuild = await import('esbuild'), once = () => Promise.race([esbuild.build({stdin: {contents: entry, resolveDir: process.cwd(), loader: 'ts'}, bundle: true, format: 'esm', write: false, logLevel: 'silent', external: ['cloudflare:*']}),
    new Promise((_, fail) => setTimeout(() => fail(new Error('esbuild did not answer')), 60_000).unref())]);
  const out = await once().catch(async () => {await esbuild.stop(); return once();});
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
};
/* The background run's steps as Background work tells them (worker/steps.ts; src/data.ts, STEP_JOBS; learned:D-ST-3): every step that may
   take a run has the name of its job, for Yesterday's runs. Work someone waits on (`late`) is the moves, Home changes, history brought
   in from another app and read back, picks, the servers
   kept ready, the syncs and the day's picks and rows; the kept copies, history, ratings, the weekly looks, the folders, the year in review
   and bringing places level are fillers, whose runs never make Background work say it fell behind. A step that shares the run has none. */
test('every step that takes a run is named for Background work, and only work someone waits on is time-sensitive', async () => {
  const {STEPS, STEP_JOBS} = await bundled("export {STEPS} from './worker/steps'; export {STEP_JOBS} from './src/data';");
  const taking = STEPS.filter(one => !one.shares);
  assert.deepEqual(taking.filter(one => !STEP_JOBS[one.name]).map(one => one.name), [], 'each has its job’s name');
  assert.deepEqual(STEPS.filter(one => one.shares && one.late).map(one => one.name), [], 'a step that shares the run never waits for one');
  const late = Object.fromEntries(taking.filter(one => one.late).map(one => [one.name, one.late / 60]));
  assert.deepEqual(late, {failover: 10, resend: 10, changed: 10, brought: 10, streams: 60, homes: 60, match: 60, hearts: 60, drift: 240, moments: 240, foryou: 240, leftovers: 240, nightly: 240, available: 240});
  assert.deepEqual([...new Set(taking.filter(one => !one.late).map(one => one.name))].sort(), ['history', 'kept', 'level', 'lists', 'rate', 'services', 'titles', 'year']);
  // The fillers come after all work someone waits on, but for the half-hourly turns of the ratings and history copies.
  const last = Math.max(...taking.flatMap((one, n) => one.late ? [n] : [])), early = taking.slice(0, last).filter(one => !one.late);
  assert.deepEqual(early.map(one => `${one.name}${one.when ? ' (its turn)' : ''}`), ['rate (its turn)', 'history (its turn)', 'year']);
});
const SHIPPED = JSON.parse(readFileSync('src/collections.json', 'utf8'));
const shippedRow = (id, extra = {}) => {const was = SHIPPED.find(item => item.row === id); return {id, title: was.title, kind: 'Collection', source: `${was.folders.length} folders`, origin: 'hub', on: true, core: true, covers: was.folders.map(({title, image}) => ({title, image})), ...extra};};
test('folders hold what they say: where each is filled from, and what a Home kept under an old name or picture is read as', async () => {
  const {current, folderFits, homeOf} = await bundled("export {homeOf} from './worker/native'; export {current, folderFits} from './src/data';"), rows = SHIPPED.map(item => shippedRow(item.row));
  const open = (title, row = 'Genres', limit = 'all') => {const {catalogs, collections} = homeOf(rows, true, false, null, limit); return collections.find(item => item.title === row).folders.find(folder => folder.title === title).sources.map(source => {const catalog = catalogs.find(item => item.id === source.catalogId && item.type === source.type); return [source.type, catalog.metadata?.discover?.params ?? catalog.id];});};
  assert.deepEqual(open('Crime'), [['movie', 'mdblist.167312'], ['series', 'mdblist.167314']]);
  assert.deepEqual(open('Anime'), [['movie', {sort_by: 'popularity.desc', with_genres: '16', with_original_language: 'ja', 'vote_count.gte': '100'}], ['series', 'mdblist.91390']]);
  assert.deepEqual(open('Creature Features'), [['movie', {sort_by: 'popularity.desc', with_keywords: '158126|11100|161791|223059|158108', with_genres: '27|878', without_keywords: '9715', 'vote_count.gte': '50'}]]);
  // Not Japanese: by TMDB's anime keyword, as AIOMetadata drops a search's without_original_language (getCatalog.ts, allowedParams).
  assert.deepEqual(open('Animated Comedies'), [['movie', {sort_by: 'popularity.desc', with_genres: '16,35', without_keywords: '210024', 'vote_count.gte': '100'}], ['series', {sort_by: 'popularity.desc', with_genres: '16,35', without_keywords: '210024', 'vote_count.gte': '50'}]]);
  assert.deepEqual(open('Zombie-O-Rama'), [['movie', {sort_by: 'popularity.desc', with_keywords: '12377', with_genres: '27', without_genres: '10751,14', without_keywords: '3133,12564,162846,161261,157634,155477', 'vote_count.gte': '50'}], ['series', {sort_by: 'popularity.desc', with_keywords: '12377|186565', without_keywords: '210024', 'vote_count.gte': '20'}]]);
  const max = {sort_by: 'popularity.desc', with_watch_providers: '1899', watch_region: 'US', with_watch_monetization_types: 'flatrate', without_genres: '10767,10763,10766', 'vote_count.gte': '10'};
  assert.deepEqual(open('HBO Max', 'Services'), [['movie', 'mdblist.89392'], ['series', max]]);
  // Under a limit HBO Max is the US's too, and a search for films is for rated ones.
  assert.deepEqual(open('HBO Max', 'Services', 'teen').map(([, params]) => [params.watch_region, params.certification]), [['US', 'G|PG|PG-13'], ['US', undefined]]);
  assert.deepEqual(open('Animated Comedies', 'Genres', 'kids'), [['movie', {sort_by: 'popularity.desc', with_genres: '16,35', without_keywords: '210024', 'vote_count.gte': '100', certification_country: 'US', certification: 'G|PG'}]]);
  // Every picture is its own, and every folder of the site's is one of the Worker's, for the same kinds.
  const made = JSON.parse(readFileSync('worker/collections.json', 'utf8'));
  for (const [n, item] of SHIPPED.entries()) {assert.equal(new Set(item.folders.map(folder => folder.image)).size, item.folders.length); assert.deepEqual(item.folders.map(folder => [folder.title, folder.image, folder.kinds]), made[n].folders.map(folder => [folder.title, folder.image, folder.parts.map(part => part.part?.type ?? part.catalog.type)]));}
  // A folder whose picture was replaced (scripts/covers.py keeps the old one in `was`) or which was renamed (`titles`): a Home kept
  // before says the new one, in its place, hidden as it was; a name of someone's own stays.
  const genres = SHIPPED.find(item => item.row === 'movies-by-genre').folders, at = genres.findIndex(folder => folder.titles?.includes('Arthouse Animation')), stop = genres[at];
  const kept = change => current([shippedRow('movies-by-genre', {covers: genres.map(({title, image}, n) => n === at ? change({title: 'Arthouse Animation', image: stop.was[0]}) : {title, image})})])[0].covers;
  assert.deepEqual(kept(cover => ({...cover, hidden: true}))[at], {title: 'Stop Motion', image: stop.image, hidden: true});
  assert.equal(kept(cover => ({...cover, title: 'Clay'}))[at].title, 'Clay');
  const between = current([shippedRow('mixed-genre', {covers: [{title: 'History, in order', image: SHIPPED.find(item => item.row === 'mixed-genre').folders.find(folder => folder.title === 'Learning Corner').was[0]}]})])[0].covers;
  assert.deepEqual(between.map(cover => [cover.title, cover.image]), [['Learning Corner', SHIPPED[2].folders.find(folder => folder.title === 'Learning Corner').image]]);
  assert.ok(!shippedRow('mixed-genre').covers.some(cover => folderFits('mixed-genre', cover.image, 'kids'))); assert.deepEqual(homeOf([shippedRow('mixed-genre')], true, false, null, 'kids').collections, []);
});
/* Every picture the site or the apps show is the hub's own (scripts/covers.py; learned:D-PX-1), filed by where it came from: a JPEG in
   public/art/<source>, listed in that folder's CREDITS.md, at the size it is shown, under a size cap, named by its content. The site's
   folder pictures at their row's house size, the apps' twice that; the Kids' Channels and Animation Studios posters 400x600 for both.
   8 Dec: 45 came from GitHub as PNGs of about 400 KB (Discovery+ 2.5 MB), kept 5 minutes; then all lay in one heap, public/covers. */
const jpegSize = bytes => {
  assert.ok(bytes[0] === 0xff && bytes[1] === 0xd8, 'a JPEG');
  for (let at = 2; at < bytes.length;) {const mark = bytes[at + 1], length = bytes.readUInt16BE(at + 2); if (mark >= 0xc0 && mark <= 0xc3) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)]; at += 2 + length;}
  return null;
};
const SOURCES = ['aiohub', 'fusion-starter-kit', 'kometa'], ART = /^\/art\/(aiohub|fusion-starter-kit|kometa)\/([\w-]+-([0-9a-f]{8})\.jpg)$/;
test('every picture the site and the apps show is the hub’s own, filed by its source and credited there, at the size it is shown', () => {
  const made = JSON.parse(readFileSync('worker/collections.json', 'utf8')), HOUSE = {'movies-by-service': [420, 242]}, read = path => readFileSync(`public${path}`);
  const credits = Object.fromEntries(SOURCES.map(source => [source, readFileSync(`public/art/${source}/CREDITS.md`, 'utf8')])), used = new Set();
  // Here, under its source, named by its content, and listed in that source's credits.
  const filed = (path, [w, h], cap, what) => {
    const [, source, name, hash] = ART.exec(path) ?? assert.fail(`${what}: ${path}`), bytes = read(path); used.add(`${source}/${name}`);
    assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 8), hash, `${what}: named by its content`);
    assert.ok(credits[source].includes(`\n| ${name} | `), `${what}: ${name} is in ${source}/CREDITS.md`);
    assert.deepEqual(jpegSize(bytes), [w, h], what); assert.ok(bytes.length <= cap, `${what}: ${bytes.length} bytes`);
  };
  for (const [n, row] of SHIPPED.entries()) {
    const [w, h] = HOUSE[row.row] ?? [420, 235];
    for (const [m, folder] of row.folders.entries()) {
      const twin = made[n].folders[m], what = `${row.title}: ${folder.title}`;
      assert.equal(twin.image, folder.image, what); assert.match(twin.cover, /-2x-[0-9a-f]{8}\.jpg$/, what);
      filed(folder.image, [w, h], 70_000, what); filed(twin.cover, [w * 2, h * 2], 200_000, `${what}, for the apps`);
    }
  }
  // The Kids' Channels and Animation Studios folders' posters (data.ts, POSTERS): the apps show them as posters, the site as tiles.
  const posters = [...readFileSync('src/data.ts', 'utf8').match(/const POSTERS: Record<string, string> = \{([^}]*)\}/)[1].matchAll(/'((?:kometa|aiohub)\/[\w-]+-[0-9a-f]{8})'/g)].map(found => `/art/${found[1]}.jpg`);
  assert.equal(posters.length, 17);
  for (const path of posters) filed(path, [400, 600], 40_000, path);
  // Nothing else is kept there, and each source's credits list nothing that is not; no picture is anywhere else (the site's icons aside).
  for (const source of SOURCES) {
    assert.deepEqual(readdirSync(`public/art/${source}`).filter(name => name !== 'CREDITS.md' && !used.has(`${source}/${name}`)), [], `public/art/${source}: each file is shown`);
    assert.deepEqual([...credits[source].matchAll(/^\| ([\w-]+\.jpg) \|/gm)].map(found => found[1]).filter(name => !used.has(`${source}/${name}`)), [], `${source}/CREDITS.md: each file is there`);
    assert.match(credits[source], /\n- Source: /); assert.match(credits[source], /\n- Terms: /); assert.match(credits[source], /\n- Kept here: [^]*at the size/);
  }
  assert.deepEqual(readdirSync('public/art').sort(), SOURCES);
  const pictures = readdirSync('public', {recursive: true}).filter(name => /\.(jpe?g|png|webp|gif|svg|avif)$/.test(name));
  assert.deepEqual(pictures.filter(name => !name.startsWith('art/')).sort(), ['apple-touch-icon.png', 'favicon.svg']);
  assert.match(credits.aiohub, /This product uses the TMDB API but is not endorsed or certified by TMDB\./);
  // Kept for good by browsers and apps: a name is never given other art. The credits are read afresh.
  const headers = readFileSync('public/_headers', 'utf8');
  assert.match(headers, /\n\/art\/\*\n {2}! Cache-Control\n {2}Cache-Control: public, max-age=31536000, immutable\n/);
  for (const source of SOURCES) assert.ok(headers.includes(`\n/art/${source}/CREDITS.md\n  ! Cache-Control\n  Cache-Control: public, max-age=0, must-revalidate\n`), source);
});
/* Each address a picture had before (public/covers, until 8 Dec) answers for good with where it is now (public/_redirects): saved
   Homes, setups not yet sent again and browsers may still ask for one. A folder's old picture leads to its picture now. */
test('every old picture address answers with a 301 to where its picture is now', async () => {
  const lines = readFileSync('public/_redirects', 'utf8').split('\n').filter(line => line && !line.startsWith('#')).map(line => line.split(' ')), to = new Map(lines.map(([from, where]) => [from, where]));
  for (const [from, where, code, ...rest] of lines) {assert.equal(code, '301', from); assert.deepEqual(rest, [], from); assert.match(from, /^\/covers\//); assert.match(where, ART, from); readFileSync(`public${where}`);}
  assert.equal(to.size, lines.length, 'each once'); assert.ok(to.size >= 182, `${to.size} addresses`);
  // A folder known by an old picture of ours, on a Home saved then: that address leads to the folder's picture now.
  for (const row of SHIPPED) for (const folder of row.folders) for (const was of (folder.was ?? []).filter(one => one.startsWith('/'))) assert.equal(to.get(was), folder.image, `${row.title}: ${folder.title} (${was})`);
  // The posters' and the site's old Kids' Channels copies too (all the names covers.py and 3d5ef77 gave them).
  for (const name of ['poster-cbbc-2668f513', 'poster-laika-a8972fc2', 'kids/cbbc', 'kids/walt-disney-animation-studios', 'cbbc', 'stop-motion-2x-5b3b47ca', 'apple-tv-2x-528e84ff']) assert.ok(to.has(`/covers/${name}.jpg`), name);
  // As the site answers them: the old address, then the picture, kept for good.
  const old = await fetch(`${BASE}/covers/00.jpg`, {redirect: 'manual'}); await old.arrayBuffer();
  assert.equal(old.status, 301); assert.equal(new URL(old.headers.get('location'), BASE).pathname, SHIPPED[0].folders[0].image);
  const now = await fetch(new URL(old.headers.get('location'), BASE)), bytes = Buffer.from(await now.arrayBuffer());
  assert.equal(now.status, 200); assert.match(now.headers.get('content-type'), /^image\/jpeg/); assert.deepEqual(jpegSize(bytes), [420, 242]); assert.match(now.headers.get('cache-control'), /immutable/);
  const kids = await fetch(`${BASE}/covers/kids/pixar.jpg`, {redirect: 'manual'}); await kids.arrayBuffer(); assert.equal(kids.status, 301); assert.match(kids.headers.get('location'), /\/art\/kometa\/poster-pixar-[0-9a-f]{8}\.jpg$/);
  const said = await fetch(`${BASE}/art/kometa/CREDITS.md`); await said.arrayBuffer(); assert.equal(said.status, 200); assert.doesNotMatch(said.headers.get('cache-control') ?? '', /immutable/);
});
/* The Services folders (worker/services.ts, worker/blend.ts). tests/service-blends.json: for the ten kinds made, what each list said in the US
   on 3 December 2026 and the sixty that came out of it, as measured then. */
const BLENDS = JSON.parse(readFileSync('tests/service-blends.json', 'utf8')), kindOf = name => name.endsWith('/tv') ? 'series' : 'movie', BLENDED = {netflix: 8, prime: 9, disney: 337, apple: 350, hbo: 1899, crunchyroll: 283, discovery: 520};
test('a service’s folder starts with the list that was measured: the same titles, in the same order', async () => {
  const {blend, followed, inTurns, legOf, unsure} = await import('../worker/blend.ts');
  const legs = (name, change = {}) => {const of = BLENDS.blends[name], kind = kindOf(name), leg = list => list.map(([id, ok, g]) => legOf(kind, {id, title: `T${id}`, genre_ids: (g ?? '').split(',').filter(Boolean).map(Number), poster_path: ok ? '/p.jpg' : null})), chart = list => list.map(([id, d]) => ({id, d, t: `T${id}`}));
    return {kind, day: BLENDS.day, reality: name.startsWith('discovery'), has: of.has, chart: chart(of.chart), world: chart(of.world), popular: leg(of.popular), fresh: leg(of.fresh), trending: BLENDS.trending[name.split('/')[1]], placed: id => of.placed[id], ...change};}, ids = list => list?.map(item => item.id);
  for (const [name, of] of Object.entries(BLENDS.blends)) assert.deepEqual(ids(blend(legs(name))), of.want, name);
  // Only a Top 10's titles no list has, and of those only what is old, or a show that may be reality, is looked up.
  assert.deepEqual(Object.keys(BLENDS.blends).map(name => unsure(legs(name)).length), [2, 4, 3, 5, 4, 2, 6, 7, 0, 5]);
  // A leg that is missing doesn't count; with neither a Top 10 nor what is popular there is no list.
  const some = blend(legs('netflix/movie', {chart: null})); assert.equal(some.length, 60); assert.notDeepEqual(ids(some), BLENDS.blends['netflix/movie'].want); assert.equal(blend(legs('netflix/movie', {popular: null}))?.length > 20, true); assert.equal(blend(legs('netflix/movie', {fresh: null, trending: null})).length, 45);
  assert.equal(blend(legs('netflix/movie', {chart: null, popular: null})), null); assert.equal(blend(legs('netflix/movie', {chart: [], world: [], popular: []})), null);
  // An old title of a Top 10 that TMDB does not place there is out; one it says nothing of stays; so does a new one. Reality is out of a Top 10,
  // but on a service for it, where talk on one stays too, as it was measured.
  const charted = (d, placed, name = 'netflix/movie') => ids(blend(legs(name, {chart: [{id: 1, d, t: 'X'}], placed: () => placed}))).includes(1);
  assert.deepEqual([charted('2004-01-01', {d: '2004-01-01', g: [], on: [337]}), charted('2004-01-01', undefined), charted('2004-01-01', {d: '2004-01-01', g: [], on: [8]}), charted('2026-11-20', {d: '2026-11-20', g: [], on: []}), charted('', {d: '', g: [], on: []})], [false, true, true, true, false]);
  assert.deepEqual([charted('2026-11-20', {d: '2026-11-20', g: [10764], on: [337]}, 'disney/tv'), charted('2026-11-20', {d: '2026-11-20', g: [10767], on: [337]}, 'disney/tv'), charted('2026-11-20', {d: '2026-11-20', g: [10764], on: [520]}, 'discovery/tv')], [false, true, true]);
  // The world's Top 10 stands in only for titles the service has here, and counts half as much.
  const world = blend(legs('netflix/movie', {chart: [], world: [{id: 1, d: '2026-11-20', t: 'X'}, ...legs('netflix/movie').popular.slice(30, 31)]})); assert.ok(!ids(world).includes(1)); assert.ok(ids(world).indexOf(BLENDS.blends['netflix/movie'].popular[30][0]) < ids(some).indexOf(BLENDS.blends['netflix/movie'].popular[30][0]));
  assert.deepEqual(followed([{id: 1}, {id: 2}], [{id: 2}, {id: 3}, {id: 1}, {id: 3}]).map(item => item.id), [1, 2, 3]); assert.deepEqual(inTurns([1, 2, 3], ['a']), [1, 'a', 2, 3]);
});
/* The step itself on a database of its own (SQLite, through the calls D1 takes), counting every trip to it and every call outside. */
/* A database in memory with every migration, as a Worker's env.DB (each trip to it counted, and the rows written), for what is tried
   without a Worker. */
async function memoryDb() {
  const {DatabaseSync} = await import('node:sqlite'), db = new DatabaseSync(':memory:'), counts = {db: 0, written: 0, out: []};
  for (const file of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${file}`, 'utf8'));
  // (Numbered parameters as D1 takes them, written out.)
  // (A write that says what it wrote, RETURNING, gives its rows as D1 does.)
  const run = (text, given) => {const args = /\?\d/.test(text) ? [] : given, sql = text.replace(/\?(\d+)/g, (_, n) => {args.push(given[n - 1]); return '?';}), stmt = db.prepare(sql); if (/^\s*(select|with)/i.test(sql)) return {results: stmt.all(...args), meta: {changes: 0}}; if (/\breturning\b/i.test(sql)) {const results = stmt.all(...args); counts.written += results.length; return {results, meta: {changes: results.length}};} const {changes} = stmt.run(...args); counts.written += Number(changes); return {results: [], meta: {changes: Number(changes)}};};
  const prepared = (sql, args = []) => ({sql, args, bind: (...more) => prepared(sql, more), first: async () => {counts.db++; return run(sql, args).results[0] ?? null;}, all: async () => {counts.db++; return run(sql, args);}, run: async () => {counts.db++; return run(sql, args);}});
  const env = {VAULT_KEY: 'x'.repeat(48), DB: {prepare: sql => prepared(sql), batch: async list => {counts.db++; return list.map(one => run(one.sql, one.args));}}};
  return {db, run, counts, env};
}
/* The Genres folders (worker/services.ts, worker/blend.ts). tests/genre-blends.json: from the genres study's saved answers (4 December
   2026; .private/genres-20261204, tests' copy made by its fixture.py), for some kinds what today's list and TMDB's rated theme said and
   what the formula the study chose makes of them, by the study's own code; Zombie-O-Rama's films, its search and the plain one after;
   and how many rated titles each theme has. */
const GENRE_BLENDS = JSON.parse(readFileSync('tests/genre-blends.json', 'utf8'));
// Each part of a Genres folder, with what the hub asks for it.
const GENRE_PARTS = JSON.parse(readFileSync('worker/collections.json', 'utf8')).find(item => item.row === 'movies-by-genre').folders.flatMap((folder, n) => folder.parts.map((part, m) => {const kind = (part.part ?? part.catalog).type; return {...part, folder: folder.title, kind, unit: `${kind === 'movie' ? 'movie' : 'tv'}/${folder.title}`, base: 600000 + n * 4000 + m * 2000};}));
async function servicesBench(ids = ['movies-by-service']) {
  const {db, run, counts, env} = await memoryDb(); counts.genres = [];
  const work = await bundled("export {isService, madeIn, serviceCatalog, serviceTitles, services} from './worker/services'; export {homeOf} from './worker/native'; export {putSecret} from './worker/util'; export {current} from './src/data';");
  // What the outside says: the lists of 3 December, MDBList's lists of 200 that share titles with them, and what a test changes.
  const said = {tmdb: true, flix: true, mdb: true, scraped: '2026-12-02T13:26:06+00:00', searches: true, genres: true}, titles = (kind, from, n) => Array.from({length: n}, (_, at) => ({id: from + at, mediatype: kind, title: `L${from + at}`}));
  const json = body => new Response(JSON.stringify(body), {status: body ? 200 : 503});
  const fetched = async input => {
    const url = new URL(String(input)), at = url.pathname.replace('/3/', ''), ask = url.searchParams; counts.out.push(`${at}${url.search}`);
    if (url.hostname === 'raw.githubusercontent.com') {
      if (!said.flix) return json(null);
      const charts = [], flix = {netflix: 'netflix', prime: 'amazon-prime', disney: 'disney', apple: 'apple-tv', hbo: 'hbo-max', crunchyroll: 'crunchyroll', discovery: 'discovery-plus'};
      for (const [name, of] of Object.entries(BLENDS.blends)) {const [id, type] = name.split('/'), over = ['crunchyroll', 'discovery'].includes(id); if (of.chart.length) charts.push({catalog_id: `${flix[id]}.${over ? 'overall' : type === 'tv' ? 'series' : 'movies'}`, entries: of.chart.map(([one, d]) => ({title: `T${one}`, tmdb: {id: one, media_type: type, release_date: d}}))});}
      return json({date: 'December 2, 2026', scraped_at_utc: said.scraped, charts});
    }
    // A Genres list: the study's, else two hundred of its own.
    const listed = GENRE_PARTS.find(part => part.slug && at === `/lists/${part.slug}/json`);
    if (listed) {const of = GENRE_BLENDS.units[listed.unit]?.list ?? Array.from({length: 200}, (_, n) => listed.base + n); return json(said.mdb ? of.map(id => ({id, mediatype: listed.kind === 'movie' ? 'movie' : 'show', title: `G${id}`})) : null);}
    if (url.hostname === 'mdblist.com') return json(said.mdb ? [...titles(/movies|amazon-prime-top-10-shows/.test(at) ? 'movie' : 'show', 900000, 200)].map((item, n) => n < 10 && at.includes('netflix-top-10-movies') ? {...item, id: BLENDS.blends['netflix/movie'].want[n * 5]} : item) : null);
    if (!said.tmdb) return json(null);
    const page = Number(ask.get('page') ?? 1), slice = (list, size = 20) => ({results: list.slice((page - 1) * size, page * size), total_pages: Math.max(1, Math.ceil(list.length / size))});
    const trend = /^trending\/(movie|tv)\/week$/.exec(at); if (trend) return json(slice(BLENDS.trending[trend[1]].map(id => ({id}))));
    const search = /^discover\/(movie|tv)$/.exec(at);
    if (search && !ask.has('with_watch_providers')) {
      // A Genres search: a theme (rated), the plain one after a search, or the search: the study's answers, else some of its own.
      const asked = Object.fromEntries([...ask].filter(([name]) => !['page', 'api_key'].includes(name))), same = params => !!params && JSON.stringify(Object.entries(params).sort()) === JSON.stringify(Object.entries(asked).sort());
      const part = GENRE_PARTS.find(item => (item.kind === 'movie') === (search[1] === 'movie') && [item.theme && {...item.theme, sort_by: 'popularity.desc', 'vote_average.gte': '6'}, item.tail && {...item.tail, sort_by: 'popularity.desc'}, item.part?.params].some(same));
      assert.ok(part, `${at}${url.search} is not asked for`); counts.genres.push(`${at}${url.search}`);
      if (!said.genres) return json(null);
      const unit = GENRE_BLENDS.units[part.unit], kind = part.theme ? 'theme' : same(part.part?.params) ? 'search' : 'tail', rated = part.theme ? GENRE_BLENDS.rated[part.unit] ?? 9999 : 9999;
      const rows = (kind === 'search' ? unit?.search?.map(id => [id, 1]) : unit?.[kind]) ?? Array.from({length: Math.min(rated, kind === 'theme' ? 60 : 200)}, (_, n) => [part.base + 1000 + n, 1]);
      return json({...slice(rows.map(([id, ok, g]) => ({id, title: `G${id}`, poster_path: ok ? '/p.jpg' : null, genre_ids: g ?? []}))), total_results: kind === 'theme' ? rated : rows.length});
    }
    if (search) {
      if (!said.searches) return json(null);
      if (ask.get('vote_count.gte') === '10') return json(slice(Array.from({length: 300}, (_, n) => ({id: 950000 + n, name: `S${n}`}))));
      const id = Object.keys(BLENDED).find(one => String(BLENDED[one]) === ask.get('with_watch_providers')), of = BLENDS.blends[`${id}/${search[1]}`]; assert.ok(of, `${id} ${search[1]} is not asked for`); assert.deepEqual([ask.get('watch_region'), ask.get('with_watch_monetization_types'), ask.get('vote_average.gte'), ask.get('without_genres')], ['US', 'flatrate', '6', search[1] === 'tv' ? '10767,10763,10766' : null]);
      const newer = ask.get('primary_release_date.gte') ?? ask.get('first_air_date.gte');
      assert.deepEqual([ask.get('vote_count.gte'), newer], newer ? [search[1] === 'tv' ? '20' : '50', new Date(Date.now() - (search[1] === 'tv' ? 1826 : 730) * 864e5).toISOString().slice(0, 10)] : [search[1] === 'tv' ? '50' : '100', null]);
      return json(slice(of[newer ? 'fresh' : 'popular'].map(([one, ok, g]) => ({id: one, title: `T${one}`, poster_path: ok ? '/p.jpg' : null, genre_ids: (g ?? '').split(',').filter(Boolean).map(Number)}))));
    }
    const one = /^(movie|tv)\/(\d+)$/.exec(at), had = Object.entries(BLENDS.blends).filter(([name]) => name.endsWith(one[1])).map(([, of]) => of.placed[one[2]]).find(Boolean);
    return json({release_date: had.d, first_air_date: had.d, genres: had.g.map(id => ({id})), 'watch/providers': {results: {US: {flatrate: had.on.map(provider_id => ({provider_id}))}}}});
  };
  const rows = work.current(ids.map(id => shippedRow(id))), was = {fetch: globalThis.fetch, now: Date.now};
  let time = Date.parse('2026-12-03T02:00:00Z'); globalThis.fetch = fetched; Date.now = () => time;
  const home = (data, hub = 'h') => {db.exec('DELETE FROM hubs; DELETE FROM groups; DELETE FROM people'); run('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, 1)', [hub, 'c', 'o', JSON.stringify({rows, defaults: {limit: 'all'}, ...data.hub})]); run('INSERT INTO groups (hub, id, name, data, created) VALUES (?, ?, ?, ?, 1)', [hub, 'g', 'G', JSON.stringify({rows: null, settings: {}, ...data.group})]);
    run("INSERT INTO people (hub, id, grp, name, data, created, jf, invite) VALUES (?, 'p', 'g', 'P', ?, 1, 'j', 'i')", [hub, JSON.stringify({rows: null, settings: {}, can: {}, ...data.person})]);};
  const step = async () => {counts.db = 0; counts.written = 0; counts.out = []; const did = await work.services(env); return {did, db: counts.db, written: counts.written, out: counts.out.length};};
  return {...work, env, db, run, said, counts, home, rows, step, go: to => {time = Date.parse(to);}, round: () => JSON.parse(run("SELECT items FROM rows_cache WHERE kind = 'services'", []).results[0]?.items ?? '{}'), kept: id => JSON.parse(run('SELECT items FROM rows_cache WHERE kind = ?', [`service:US:${id}`]).results[0]?.items ?? '{}'),
    day: async () => {const runs = []; for (let n = 0; n < 20; n++) {const got = await step(); if (!got.did) break; runs.push(got);} return runs;}, over: () => {globalThis.fetch = was.fetch; Date.now = was.now; db.close();}};
}
/* AIOMetadata's reading of a folder whose sources come one after another (4.2.3, jellyfin/collections.ts, boxSetMembers, and items.ts,
   fetchWindow): in pages of 20, each title once, a list of another addon read for any kind and filtered, the others passed by when they
   cannot hold what is asked for. `hub`: what the hub's answers at a place, or null where it does not answer. */
function walked(sources, {hub, lists, types = ['movie', 'series'], size = 50, most = 2000}) {
  const seen = new Set(), pages = []; let page = [], reads = 0;
  for (const source of sources) {
    const ours = source.catalogId.startsWith('custom.');
    if (!ours && source.type !== 'all' && !types.includes(source.type)) continue;
    for (let at = 0; seen.size < most; at += 20) {
      const got = ours ? hub(at) : lists[source.catalogId].slice(at, at + 20); reads++;
      if (!got?.length) break;
      for (const item of got) {if (!types.includes(item.type) || seen.has(`${item.type}${item.id}`)) continue; seen.add(`${item.type}${item.id}`); page.push(item); if (page.length === size) {pages.push(page); page = [];}}
      if (got.length < 20) break;
    }
  }
  return {pages: page.length ? [...pages, page] : pages, reads, all: [...pages.flat(), ...page]};
}
test('the Services folders: made once a day for the hub, a few services a run, only those some Home without a limit shows', async () => {
  const bench = await servicesBench();
  try {
    const {env, home, run, said, counts, round, kept, step, day, go} = bench;
    // Nobody to make them for: under a limit (the hub's, a group's, their own), the row off, every folder hidden, no MDBList key to read the row with, no
    // TMDB key, or no one at all. Nothing is asked, the run is not taken, and it is looked at again tomorrow.
    const key = (owner, kind) => env && bench.putSecret(env, 'h', owner, kind, kind === 'key:mdblist' ? {key: 'k', username: 'lists'} : 'k'), quiet = async why => {run("DELETE FROM rows_cache", []); const got = await step(); assert.deepEqual([got.did, got.out, round().of, round().next], [false, 0, 0, Date.parse('2026-12-04T01:00:00Z') / 1000], why);};
    const off = rows => rows.map(row => ({...row, on: false})), hide = rows => rows.map(row => ({...row, covers: row.covers.map(cover => ({...cover, hidden: true}))}));
    home({}); await quiet('no TMDB key'); await (await key('#hub', 'key:tmdb')).run(); await quiet('no MDBList key'); await (await key('#hub', 'key:mdblist')).run();
    for (const [why, data] of Object.entries({hub: {hub: {defaults: {limit: 'teen'}}}, group: {group: {settings: {limit: 'kids'}}}, theirs: {person: {settings: {limit: 'teen'}}}, off: {person: {rows: off(bench.rows)}}, 'off at the group': {group: {rows: off(bench.rows)}}, hidden: {person: {rows: hide(bench.rows)}}})) {home(data); await quiet(why);}
    home({}); bench.db.exec('DELETE FROM people'); await quiet('no one');
    assert.deepEqual((await step()), {did: false, db: 1, written: 0, out: 0}, 'one look a run after that');
    // One folder hidden by all is not made.
    home({person: {rows: bench.rows.map(row => ({...row, covers: row.covers.map(cover => cover.title === 'Netflix' ? cover : {...cover, hidden: true})}))}}); run('DELETE FROM rows_cache', []); await day(); assert.deepEqual([round().of, round().made], [1, ['netflix']]); assert.ok(!counts.out.some(path => /with_watch_providers=9&/.test(path)));
    // All of them: at most 40 calls outside and a handful of trips to the database a run, as many runs as it takes, each carrying on.
    home({}); run('DELETE FROM rows_cache', []); const first = await day(), all = runs => runs.reduce((sum, one) => sum + one.out, 0);
    assert.ok(first.every(one => one.out <= 36 && one.db <= 8), JSON.stringify(first)); assert.deepEqual([round().of, round().todo, round().short, round().shared, round().next], [7, [], [], undefined, Date.parse('2026-12-04T01:00:00Z') / 1000]);
    assert.deepEqual([...round().made].sort(), ['apple', 'crunchyroll', 'discovery', 'disney', 'hbo', 'netflix', 'prime']); assert.ok(first.length > 2 && first.length < 9, `${first.length} runs`);
    // The setups are asked to be brought in step once they are made, and the titles are the measured ones, then the list, repeats left out.
    assert.equal(run('SELECT count(*) AS n FROM foryou_sync', []).results[0].n, 1);
    for (const name of Object.keys(BLENDS.blends)) assert.deepEqual(kept(name.split('/')[0])[kindOf(name)].b.of.map(([id]) => id), BLENDS.blends[name].want, name);
    const titles = async id => bench.serviceTitles(env, 'h', bench.serviceCatalog(id)), before = counts.db, netflix = await titles('netflix'); assert.equal(counts.db, before + 1, 'one read a page');
    const films = netflix.filter(item => item.type === 'movie').map(item => item.id); assert.deepEqual(films.slice(0, 60), BLENDS.blends['netflix/movie'].want.map(id => `tmdb:${id}`)); assert.equal(films.length, 250); assert.equal(new Set(films).size, 250);
    // In turn, films first, as the folder has them; its shows are the list as it is.
    assert.deepEqual(netflix.slice(0, 8).map(item => item.type), ['movie', 'series', 'movie', 'series', 'movie', 'series', 'movie', 'series']); assert.deepEqual(netflix.filter(item => item.type === 'series').slice(0, 2).map(item => item.name), ['L900000', 'L900001']); assert.equal(netflix.length, 450);
    assert.ok((await titles('discovery')).every(item => item.type === 'series'));
    // The next day: the Top 10's older titles are known already, so fewer calls; nothing new, so no setup is written.
    run('DELETE FROM foryou_sync', []); go('2026-12-04T00:30:00Z'); assert.equal((await step()).did, false, 'not yet'); said.searches = true;
    go('2026-12-03T23:00:00Z'); run("UPDATE rows_cache SET items = json_set(items, '$.next', 0) WHERE kind = 'services'", []); const second = await day();
    assert.ok(all(second) < all(first) - 25 && second.every(one => one.out <= 36), `${all(second)} of ${all(first)}`); assert.equal(run('SELECT count(*) AS n FROM foryou_sync', []).results[0].n, 0);
  } finally {bench.over();}
});
test('a Services folder rests on no one thing: the blend, the last good one, today’s list, then AIOMetadata’s own', async () => {
  const bench = await servicesBench();
  try {
    const {env, home, run, said, round, kept, day, go} = bench, again = () => run("UPDATE rows_cache SET items = json_set(json_remove(items, '$.todo', '$.shared'), '$.next', 0) WHERE kind = 'services'", []), ids = async id => (await bench.serviceTitles(env, 'h', bench.serviceCatalog(id))).filter(item => item.type === 'movie').map(item => Number(item.id.slice(5)));
    for (const kind of ['key:tmdb', 'key:mdblist']) await (await bench.putSecret(env, 'h', '#hub', kind, kind === 'key:mdblist' ? {key: 'k', username: 'lists'} : 'k')).run();
    home({}); await day(); const want = BLENDS.blends['netflix/movie'].want;
    // TMDB down: tried again in an hour, three times at most that day; what was made stands. FlixPatrol's and MDBList's lists too.
    said.tmdb = said.mdb = said.flix = false; again(); await day(); assert.deepEqual([round().todo.length, round().tries, round().next], [7, 1, Date.parse('2026-12-03T03:00:00Z') / 1000]); assert.deepEqual((await ids('netflix')).slice(0, 60), want); assert.equal((await ids('netflix')).length, 250);
    for (const hour of ['03', '04', '05']) {go(`2026-12-03T${hour}:00:01Z`); await day();} assert.deepEqual([round().todo, round().next], [[], Date.parse('2026-12-04T01:00:00Z') / 1000]);
    // Still short after the last try: named, for Background work, by their folders' names.
    assert.deepEqual([...round().missed].sort(), ['Apple TV', 'Crunchyroll', 'Discovery+', 'Disney+', 'HBO Max', 'Netflix', 'Prime Video']);
    // Back: the same day's list without a Top 10 it can't have: a file four days old counts as none, by its own day.
    said.tmdb = said.mdb = said.flix = true; said.scraped = '2026-11-28T01:00:00+00:00'; again(); await day(); const without = kept('netflix').movie.b.of.map(([id]) => id); assert.equal(without.length, 60); assert.notDeepEqual(without, want);
    assert.deepEqual([round().short, round().missed], [[], []]); said.flix = false; again(); await day(); assert.deepEqual(kept('netflix').movie.b.of.map(([id]) => id), without); assert.equal(round().todo.length, 7, 'no answer is asked for again'); said.flix = true; said.scraped = '2026-12-02T13:26:06+00:00';
    // Six days on, what is popular gone with the Top 10: the last good blend. Eight days on: today's list alone, as just read.
    said.searches = false; said.flix = false; go('2026-12-09T02:00:00Z'); again(); await day(); assert.deepEqual((await ids('netflix')).slice(0, 60), without);
    go('2026-12-11T06:00:00Z'); again(); await day(); assert.deepEqual(await ids('netflix'), kept('netflix').movie.l.of.map(([id]) => id)); assert.deepEqual([(await ids('netflix'))[10], (await ids('netflix')).length], [900010, 200]); assert.ok(bench.madeIn(JSON.stringify(round())).has('netflix'));
    // HBO Max's shows are a search of TMDB's, so with nothing of theirs recent the service is not handed out, and the setups are told.
    run('DELETE FROM foryou_sync', []); again(); await day(); assert.ok(!bench.madeIn(JSON.stringify(round())).has('hbo'));
    // Nothing at all for a week: empty, so the folder is AIOMetadata's own lists.
    said.mdb = false; go('2026-12-20T02:00:00Z'); again(); await day(); assert.deepEqual(await ids('netflix'), []); assert.deepEqual(round().made, []);
    run("UPDATE rows_cache SET items = 'broken' WHERE kind LIKE 'service:%' OR kind = 'services'", []); assert.deepEqual(await ids('netflix'), []); assert.equal(bench.madeIn('broken').size, 0);
    said.tmdb = said.mdb = said.flix = said.searches = true; go('2026-12-03T02:00:00Z'); await day(); assert.equal(round().made.length, 7, 'a broken row is made again');
    for (const id of ['service_us_constructor', 'service_us_paramount', 'service_us_netflix.json', 'service_netflix']) assert.equal(bench.isService(id), false, id);
  } finally {bench.over();}
});
test('what a Services folder is sent: the hub’s list first and the old ones after, for a Home without a limit alone; pages neither repeat nor skip, for either kind', async () => {
  const bench = await servicesBench();
  try {
    const {env, home, rows, homeOf} = bench, served = services => ({at: 'https://hub.example/api/rows/r', trakt: false, lists: true, services: new Set(services)});
    const folder = (got, title) => got.collections[0].folders.find(item => item.title === title), tell = item => [item.sources.map(source => `${source.type} ${source.catalogId}`), item.mergeMode];
    const plain = homeOf(rows, true, false, served([]), 'all'), made = homeOf(rows, true, false, served(['netflix', 'hbo', 'discovery', 'paramount']), 'all');
    assert.deepEqual(tell(folder(plain, 'Netflix')), [['movie mdblist.86628', 'series mdblist.86620'], 'interleaved']);
    assert.deepEqual(tell(folder(made, 'Netflix')), [['all custom.aiohub_rows.all.service_us_netflix', 'movie mdblist.86628', 'series mdblist.86620'], undefined]); assert.deepEqual(tell(folder(made, 'Discovery+')), [['all custom.aiohub_rows.all.service_us_discovery', 'series mdblist.16592'], undefined]);
    for (const title of ['Apple TV', 'Paramount+', 'K-Drama+']) assert.deepEqual(tell(folder(made, title)), tell(folder(plain, title)), title);
    // What it reads is there, off Home, and its id says none of the words that keep watched titles in a row.
    const ours = made.catalogs.find(item => item.id === 'custom.aiohub_rows.all.service_us_netflix'); assert.deepEqual([ours.type, ours.enabled, ours.showInHome, ours.sourceUrl, ours.metadata], ['all', true, false, 'https://hub.example/api/rows/r/catalog/all/service_us_netflix.json', undefined]); assert.ok(!/watchlist|favorites|upnext|up_next|completed|history/.test(ours.id));
    for (const source of made.collections[0].folders.flatMap(item => item.sources)) assert.ok(made.catalogs.some(item => item.id === source.catalogId && item.type === source.type));
    // Under a limit, and on the hub's and a group's Home (no rows address): to the byte as without.
    for (const limit of ['teen', 'kids']) assert.deepEqual(homeOf(rows, true, false, served(['netflix', 'hbo']), limit), homeOf(rows, true, false, served([]), limit)); assert.deepEqual(homeOf(rows, true, false, null, 'all'), {...plain});
    // Read as AIOMetadata reads it.
    for (const kind of ['key:tmdb', 'key:mdblist']) await (await bench.putSecret(env, 'h', '#hub', kind, kind === 'key:mdblist' ? {key: 'k', username: 'lists'} : 'k')).run();
    home({}); await bench.day();
    for (const [title, id] of [['Netflix', 'netflix'], ['HBO Max', 'hbo'], ['Prime Video', 'prime'], ['Discovery+', 'discovery']]) {
      const all = await bench.serviceTitles(env, 'h', bench.serviceCatalog(id)), hub = at => all.slice(at, at + 20), sources = folder(homeOf(rows, true, false, served(['netflix', 'hbo', 'prime', 'discovery']), 'all'), title).sources, kept = bench.kept(id);
      const lists = Object.fromEntries(sources.slice(1).map(source => [source.catalogId, (kept[source.type].l.of).map(([n, t]) => ({id: `tmdb:${n}`, type: source.type, name: t}))])), today = Object.values(lists).flat();
      const open = walked(sources, {hub, lists}), shown = open.all.map(item => item.type + item.id); assert.equal(new Set(shown).size, shown.length, `${title} repeats`); assert.deepEqual(shown, all.map(item => item.type + item.id), `${title} in order, whole, with nothing left for the lists`);
      assert.ok(today.every(item => shown.includes(item.type + item.id)), `${title} is no shorter`); assert.ok(open.pages.slice(0, -1).every(page => page.length === 50));
      // Movies only, shows only: whole pages, in the same order.
      for (const type of ['movie', 'series']) {const one = walked(sources, {hub, lists, types: [type]}), want = all.filter(item => item.type === type); assert.deepEqual(one.all.map(item => item.id), want.map(item => item.id)); assert.ok(one.pages.slice(0, -1).every(page => page.length === 50)); assert.ok(!want.length || one.pages[0].length === 50);}
      // The hub not answering, from the start or partway: the old lists, nothing twice.
      const down = walked(sources, {hub: () => null, lists}); assert.deepEqual(down.all.map(item => item.id), today.map(item => item.id));
      const part = walked(sources, {hub: at => at < 40 ? hub(at) : null, lists}).all.map(item => item.type + item.id); assert.equal(new Set(part).size, part.length); assert.ok(today.every(item => part.includes(item.type + item.id)));
    }
  } finally {bench.over();}
});
test('a genre’s folder starts with what the genres study chose: its list twice and TMDB’s rated theme once, from the study’s own answers', async () => {
  const {themed, followed, legOf} = await import('../worker/blend.ts');
  const leg = (kind, rows) => rows.map(([id, ok, g]) => legOf(kind, {id, title: `G${id}`, poster_path: ok ? '/p.jpg' : null, genre_ids: g ?? []}, [])).filter(item => item.ok).map(item => item.id);
  for (const [name, of] of Object.entries(GENRE_BLENDS.units)) {
    const kind = name.startsWith('tv/') ? 'series' : 'movie';
    if (of.search) {assert.deepEqual(followed(of.search.map(id => ({id})), leg(kind, of.tail).map(id => ({id}))).map(item => item.id), of.want, name); continue;}
    assert.deepEqual(of.total < 30 ? of.list : themed(of.list, leg(kind, of.theme)), of.want, name);
  }
  // Today's first twenty stay within the first forty; a title TMDB gives on two pages counts once (Kids, Family Movie Night).
  for (const [name, of] of Object.entries(GENRE_BLENDS.units)) if (of.list) assert.ok(of.list.slice(0, 20).every(id => of.want.slice(0, 40).includes(id)), name);
  // Without a theme, the list as it is; without the list, the theme as it is.
  const action = GENRE_BLENDS.units['movie/Action'], theme = leg('movie', action.theme);
  assert.deepEqual(followed(themed(action.list, []).map(id => ({id})), action.list.map(id => ({id}))).map(item => item.id), action.list); assert.deepEqual(themed([], theme), theme.slice(0, 60));
  // Zombie-O-Rama's films: its search's two hundred as they were, then the films its exclusions lost, [REC]³ and ⁴, Diary of the Dead, City
  // of the Living Dead, Nightmare City, Versus and I Walked with a Zombie among them (by TMDB id).
  const zombie = GENRE_BLENDS.units['movie/Zombie-O-Rama'];
  assert.deepEqual(zombie.want.slice(0, 200), zombie.search); assert.ok([80280, 185341, 13025, 24920, 28319, 5842, 27130].every(id => zombie.want.indexOf(id) >= 200), 'the lost films come back after');
});
test('the Genres folders: made once a day with the Services, their TMDB answers once a week and once for folders that ask the same, the rule’s exceptions left as they were', async () => {
  const bench = await servicesBench(['movies-by-genre']), {legOf} = await import('../worker/blend.ts');
  try {
    const leg = (kind, rows) => rows.map(([n, ok, g]) => legOf(kind, {id: n, title: `G${n}`, poster_path: ok ? '/p.jpg' : null, genre_ids: g ?? []}, [])).filter(item => item.ok).map(item => item.id);
    const {env, home, run, said, counts, round, day, go, homeOf, rows} = bench, kept = id => JSON.parse(run('SELECT items FROM rows_cache WHERE kind = ?', [`genre:${id}`]).results[0]?.items ?? '{}');
    for (const kind of ['key:tmdb', 'key:mdblist']) await (await bench.putSecret(env, 'h', '#hub', kind, kind === 'key:mdblist' ? {key: 'k', username: 'lists'} : 'k')).run();
    home({}); const first = await day(), all = runs => runs.reduce((sum, one) => sum + one.out, 0);
    assert.ok(first.every(one => one.out <= 36 && one.db <= 7), JSON.stringify(first)); assert.equal(round().todo.length, 0);
    // Made: every folder with a theme that counts. Not: those whose theme has under 30 rated titles (High Seas Heroics, International,
    // Robots and AI, Tearjerkers, VHS-Era Frightmares), and none of those the study judged better as they are (no theme), nor a
    // Letterboxd list's.
    const made = new Set(round().made), want = ['action', 'action-adventures', 'action-thrillers', 'adult-animation', 'adventure', 'aliens', 'animation', 'anime', 'stop-motion', 'comedy', 'crime', 'disaster-epics', 'documentary', 'drama', 'dystopian-futures', 'family-movie-night', 'fantasy', 'fantasy-adventures', 'horror', 'kids', 'music', 'music-movies', 'psychological-terror', 'romance', 'sci-fi', 'space-epics', 'spies', 'super-shocks', 'superheroes', 'thriller', 'treasure-hunts', 'war-stories', 'westerns', 'whodunits', 'zombie-o-rama', 'reality', 'workplace-comedies'];
    assert.deepEqual([...made].sort(), [...want].sort()); assert.equal(round().of, 42); assert.deepEqual(round().short, []);
    // The study's: today's list twice and the rated theme once, then the list; a kind without a theme is its list as it is.
    for (const [name, of] of Object.entries(GENRE_BLENDS.units)) {
      const id = name.split('/')[1].toLowerCase().replace(/[^a-z0-9]+/g, '-'), kind = name.startsWith('tv/') ? 'series' : 'movie', got = kept(id)[kind];
      if (of.total < 30) {assert.equal(got, undefined, name); continue;}
      assert.deepEqual(got.b.of.map(([n]) => n), of.want, name);
      const titles = (await bench.serviceTitles(env, 'h', bench.serviceCatalog(id))).filter(item => item.type === kind).map(item => Number(item.id.slice(5)));
      assert.deepEqual(titles, [...new Set([...of.want, ...of.list ?? []])], name);
    }
    assert.deepEqual(kept('romance').series.b, undefined); assert.equal(kept('romance').series.l.of.length, 200);
    // Each page asked once in the round: Kids and Family Movie Night's films ask the same, and it is asked once (its three pages).
    assert.equal(counts.genres.length, new Set(counts.genres).size); assert.equal(counts.genres.filter(path => path.startsWith('discover/movie?with_genres=10751&vote_count.gte=100&')).length, 3);
    // The next day only the lists are read, one call each, of the folders made: nothing of TMDB's, and no setup written for nothing new.
    const id = title => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), action = GENRE_BLENDS.units['movie/Action'], b = () => kept('action').movie.b?.of.map(([n]) => n);
    run('DELETE FROM foryou_sync', []); counts.genres = []; go('2026-12-04T01:00:01Z'); const second = await day();
    assert.deepEqual(counts.genres, []); assert.equal(all(second), GENRE_PARTS.filter(part => part.slug && made.has(id(part.folder))).length); assert.equal(run('SELECT count(*) AS n FROM foryou_sync', []).results[0].n, 0);
    assert.ok(all(first) > all(second) + 100, `${all(first)}, then ${all(second)}`);
    // Something not answering is tried again in an hour, three times; then the folder is named under Background work.
    const settle = async date => {for (const at of ['02:00:30', '03:01:00', '04:01:30']) {go(`${date}T${at}Z`); await day();} assert.deepEqual(round().todo, []);};
    // MDBList not answering: the list as last read (a week at most), so the same.
    said.mdb = false; go('2026-12-05T01:00:01Z'); await day(); await settle('2026-12-05'); assert.deepEqual(b(), action.want); assert.ok(round().missed.includes('Action') && made.size === round().made.length); said.mdb = true;
    // A week on, TMDB is asked again; not answering, what it said last is used up to two weeks old, then the folders are as they always were.
    said.genres = false; counts.genres = []; go('2026-12-11T01:00:01Z'); await day(); await settle('2026-12-11'); assert.ok(counts.genres.length > 40); assert.deepEqual(b(), action.want); assert.equal(round().made.length, made.size);
    go('2026-12-18T01:00:01Z'); await day(); await settle('2026-12-18'); assert.deepEqual(round().made, [], 'no theme, every folder as it was');
    // TMDB back while MDBList is not, the list last read over a week ago: the theme alone.
    said.genres = true; said.mdb = false; go('2026-12-19T01:00:01Z'); await day(); await settle('2026-12-19'); assert.ok(round().made.includes('action')); assert.deepEqual(b(), leg('movie', action.theme).slice(0, 60)); assert.equal(kept('action').movie.l, undefined); said.mdb = true;
    // What a Home is sent: the hub's list first for a genre it made, the folder's own after; anything else, and under a limit, to the byte as before.
    const served = ids => ({at: 'https://hub.example/api/rows/r', trakt: false, lists: true, services: new Set(ids)}), folder = (got, title) => got.collections[0].folders.find(item => item.title === title), tell = item => [item.sources.map(source => `${source.type} ${source.catalogId}`), item.mergeMode];
    const plain = homeOf(rows, true, false, served([]), 'all'), ours = homeOf(rows, true, false, served(want), 'all');
    assert.deepEqual(tell(folder(ours, 'Action')), [['all custom.aiohub_rows.all.genre_action', 'movie mdblist.91211', 'series mdblist.91213'], undefined]); assert.deepEqual(tell(folder(plain, 'Action')), [['movie mdblist.91211', 'series mdblist.91213'], 'interleaved']);
    for (const title of ['Short Films', 'Nature', 'High Seas Heroics', 'Frontier Grit', 'Myths and Legends']) assert.deepEqual(tell(folder(ours, title)), tell(folder(plain, title)), title);
    for (const limit of ['teen', 'kids']) assert.deepEqual(homeOf(rows, true, false, served(want), limit), homeOf(rows, true, false, served([]), limit), limit);
    assert.ok(ours.catalogs.some(item => item.id === 'custom.aiohub_rows.all.genre_zombie-o-rama' && item.type === 'all' && !item.showInHome));
    for (const id of want) assert.ok(bench.isService(bench.serviceCatalog(id)) && !/watchlist|favorites|upnext|up_next|completed|history/.test(bench.serviceCatalog(id)), id);
    for (const id of ['genre_short-films', 'genre_netflix', 'genre_', 'genre_action.json', 'service_us_action']) assert.equal(bench.isService(id), false, id);
  } finally {bench.over();}
});
test('a length of time is written one way on the site: “45 min”, “2 h”, “3 days”', async () => {
  const {span} = await bundled("export {span} from './src/activity';");
  assert.deepEqual([20, 2700, 3590, 7200, 23 * 3600, 86400, 3 * 86400].map(seconds => span(seconds)), ['1 min', '45 min', '1 h', '2 h', '23 h', '1 day', '3 days']);
  assert.deepEqual([span(5700, 'min'), span(30 * 3600, 'h')], ['95 min', '30 h']);
  // Nothing else in src/ spells its own: no template ends a number in a bare unit, and only the formatter writes the short ones.
  for (const file of readdirSync('src', {recursive: true}).filter(name => /\.tsx?$/.test(name))) {
    const text = readFileSync(`src/${file}`, 'utf8').replace(/export const span = [\s\S]*?\n};/, '').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    assert.deepEqual(text.match(/\{[^{}]*\}\s?(h|hr|hrs|m|mins?|d)(?=[\s`'"·.,)<]).{0,20}/g) ?? [], [], file);
  }
});

/* Search (worker/search.ts) without a Worker: TMDB and their server as stand-ins, the hub's database in memory. */
test('a search is decided by its words: within the rating kept and the day out at home before a page is cut, a title named as typed listed all the same, every page and any running copy the same side, TMDB’s part kept by person ten minutes at most and let go once the device searched again, Wikipedia only for words TMDB found nothing for and the device left for IDLE', async () => {
  const {run, env, counts} = await memoryDb(), work = await bundled("export {askedOf, searchFor, searchMemory, forgetSearch, warm, IDLE} from './worker/search'; export {packed} from './worker/here'; export {putSecret} from './worker/util'; export {forgetKept} from './worker/kept';");
  const was = {fetch: globalThis.fetch, now: Date.now}; let time = Date.now(), tmdb = [], wiki = [], slow = new Map();
  const day = days => new Date(time + days * 864e5).toISOString().slice(0, 10);
  const METRO = [[9101, 'Metro Land', '2001-05-01', 500], [9102, 'Metro Land 2', day(-30), 300]];
  // "time travel" (TEST, 4 Dec): a film of that very name not out yet, beside known ones that hold the words.
  const films = {'metro land': METRO, 'metro land 2': [...METRO].reverse(), 'harbor lights': [[9201, 'Harbor Lights at Dawn', '2001-01-01', 900], [9202, 'Harbor Lights Again', '2002-01-01', 800], [9203, 'Harbor Lights Rising', '2003-01-01', 700]],
    'time travel': [[9301, 'Time Travel', day(-10), 5], [9302, 'Time Travel Tales', '2001-01-01', 900], [9303, 'About Time Travel', '2005-01-01', 400]]};
  // "quiet theme": a keyword with twelve films, found by discover.
  const THEME = Array.from({length: 12}, (_, n) => [9401 + n, `Quiet ${n + 1}`, '2010-01-01', 100 - n]);
  const names = new Map([...Object.values(films).flat(), ...THEME].map(([id, name]) => [work.packed('movie', {tmdb: id}), name]));
  // TMDB (and Wikipedia, apart) as stand-ins: `slow`, how long the words' searches take, by words.
  globalThis.fetch = async input => {
    const url = new URL(String(input)); if (url.host === 'wiki.test') {wiki.push(url.searchParams.get('search')); return new Response(JSON.stringify([url.searchParams.get('search'), [], [], []]));}
    const query = url.searchParams.get('query'); tmdb.push(`${url.pathname.slice(3)} ${query ?? ''}`); if (slow.get(query)) await new Promise(done => setTimeout(done, slow.get(query)));
    if (url.pathname.endsWith('/search/keyword') && query === 'quiet theme') return new Response(JSON.stringify({results: [{id: 77001, name: 'quiet theme'}]}));
    if (url.pathname.includes('/discover/') && url.searchParams.get('with_keywords') === '77001') return new Response(JSON.stringify({total_results: THEME.length, results: THEME.map(([id, title, release_date, vote_count]) => ({id, title, name: title, release_date, vote_count}))}));
    return new Response(JSON.stringify({results: url.pathname.endsWith('/search/movie') ? (films[query] ?? []).map(([id, title, release_date, vote_count]) => ({id, title, release_date, vote_count})) : []}));
  };
  Date.now = () => time;
  try {
    Object.assign(env, {TMDB_API: 'https://tmdb.test/3', WIKIPEDIA: 'https://wiki.test'});
    run('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, 1)', ['h', 'c', 'o', JSON.stringify({rows: [], defaults: {}})]); run('INSERT INTO groups (hub, id, name, data, created) VALUES (?, ?, ?, ?, 1)', ['h', 'g', 'G', JSON.stringify({rows: null, settings: {}})]);
    const as = (person, settings = {}) => run("INSERT INTO people (hub, id, grp, name, data, created, jf, invite, login) VALUES ('h', ?1, 'g', ?1, ?2, 1, 'j' || ?1, 'i' || ?1, ?1) ON CONFLICT (hub, id) DO UPDATE SET data = excluded.data", [person, JSON.stringify({rows: null, settings})]);
    as('p'); as('q'); await (await work.putSecret(env, 'h', '#hub', 'key:tmdb', 'k')).run();
    run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('#site', '#tmdb', 'search:words', 0, ?)", [JSON.stringify({at: Math.floor(time / 1000), gm: [], gt: [], langs: [], countries: [], providers: [], networks: []})]);
    const waited = [], ctx = {waitUntil: work => {waited.push(work);}}, hydrations = [], failing = new Set();
    // A running copy that has read nothing yet: the first search reads TMDB's words (one read), rather than give up.
    const search = async (person, query, device = 'd1') => {
      const got = await work.searchFor(env, ctx, {hub: 'h', person, device, ask: async path => {const ids = new URL(path, 'https://x').searchParams.get('Ids').split(','); hydrations.push(ids.length); await new Promise(done => setTimeout(done, 30)); if (ids.some(id => failing.has(id))) return new Response('{}', {status: 503}); return new Response(JSON.stringify({Items: ids.filter(id => names.has(id)).map(Id => ({Id, Type: 'Movie', Name: names.get(Id), OfficialRating: 'PG'}))}));}}, work.askedOf(new URL(`https://x/Users/j/Items?${query}`), '/users/j/items'), 'j');
      return got && {...got, names: JSON.parse(got.text).Items.map(item => item.Name), ids: JSON.parse(got.text).Items.map(item => item.Id), total: JSON.parse(got.text).TotalRecordCount};
    };
    const home = out => run("INSERT INTO answers (hub, id, recipe, at, body) VALUES ('h', 'home:movie/9102?append_to_response=release_dates', 1, ?1, ?2) ON CONFLICT (hub, id) DO UPDATE SET body = excluded.body", [Math.floor(time / 1000), JSON.stringify({d: day(-30), out})]);
    // "Hide unreleased titles" (on): a film out a month is left out while the day it came out to watch at home is not known, or
    // still to come; listed once it has come (ahead.ts keeps it). One named as typed is listed all the same: the hub's answer.
    assert.deepEqual((await search('p', 'searchTerm=metro%20land')).names, ['Metro Land']);
    assert.deepEqual((await search('p', 'searchTerm=metro%20land%202')).names, ['Metro Land 2', 'Metro Land']);
    home(day(-3)); assert.deepEqual((await search('p', 'searchTerm=metro%20land')).names, ['Metro Land', 'Metro Land 2']);
    home(day(10)); assert.deepEqual((await search('p', 'searchTerm=metro%20land%202')).names, ['Metro Land 2', 'Metro Land']); assert.deepEqual((await search('p', 'searchTerm=metro%20land')).names, ['Metro Land']);
    assert.deepEqual((await search('p', 'searchTerm=time%20travel')).names, ['Time Travel Tales', 'Time Travel', 'About Time Travel']);
    // With no content limit their ratings are not read: one read of the database a search (their settings).
    let reads = counts.db; await search('p', 'searchTerm=time%20travel'); assert.equal(counts.db - reads, 1);
    // Under a limit, by the US rating kept for them (as on their rows), whatever their server says, before the page is cut: the
    // first title has no rating kept, the second one rating of two the limit does not let through. One named as typed is left out
    // too, and the rest is still the hub's; with nothing left, their server's.
    as('p', {limit: 'kids'}); run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h', 'p', 'certs', 0, ?)", [JSON.stringify({certs: {m9202: 'PG|R', m9203: 'G', m9302: 'G', m9303: 'PG'}, ids: {}, want: [], miss: {}})]);
    assert.deepEqual(await search('p', 'searchTerm=harbor%20lights&Limit=1').then(got => [got.names, got.total]), [['Harbor Lights Rising'], 1]);
    assert.deepEqual((await search('p', 'searchTerm=time%20travel')).names, ['Time Travel Tales', 'About Time Travel']);
    assert.equal(await search('p', 'searchTerm=metro%20land'), null);
    // TMDB's part is each person's: hers is not his. Made for him, it goes on after the answer (the Worker is told to wait for it).
    let before = tmdb.length; waited.length = 0; const first = await search('q', 'searchTerm=harbor%20lights&Limit=1');
    assert.ok(tmdb.length > before); assert.ok(waited.length >= 1); assert.deepEqual(first.names, ['Harbor Lights at Dawn']);
    before = tmdb.length; await search('p', 'searchTerm=harbor%20lights'); assert.equal(tmdb.length, before);
    // Found by name: Wikipedia is never asked.
    assert.deepEqual(wiki, []);
    // Every page is the hub's, from any device, with one count; past the end, an empty page with that count.
    assert.deepEqual(await search('q', 'searchTerm=harbor%20lights&StartIndex=1&Limit=1').then(got => [got.names, got.total]), [['Harbor Lights Again'], 3]);
    assert.deepEqual(await search('q', 'searchTerm=harbor%20lights&StartIndex=2&Limit=1', 'd2').then(got => [got.names, got.total]), [['Harbor Lights Rising'], 3]);
    assert.deepEqual(await search('q', 'searchTerm=harbor%20lights&StartIndex=20&Limit=20', 'd2').then(got => [got.names, got.total]), [[], 3]);
    // The same words asked again in another running copy (nothing held: no plan, no words read): the same side, the same titles.
    // (Its database a little slow, as D1 is: the words are waited for.)
    const here = await search('q', 'searchTerm=harbor%20lights'), quick = env.DB.prepare; work.forgetSearch(); work.forgetKept();
    env.DB.prepare = sql => {const got = quick(sql), bind = got.bind; return {...got, bind: (...more) => {const one = bind(...more), first = one.first; return {...one, first: async () => {await new Promise(done => setTimeout(done, 20)); return first();}};}};};
    const there = await search('q', 'searchTerm=harbor%20lights'); env.DB.prepare = quick; assert.deepEqual([there.how, there.ids, there.total], [here.how, here.ids, here.total]);
    // The same request twice at once (Nuvio sends each twice): one plan, and their server asked once for the titles.
    work.forgetSearch(); before = tmdb.length; hydrations.length = 0;
    const twice = await Promise.all([search('q', 'searchTerm=harbor%20lights', 'd6'), search('q', 'searchTerm=harbor%20lights', 'd6')]);
    assert.deepEqual(twice.map(got => got.names.length), [3, 3]); assert.equal(hydrations.length, 1); assert.equal(tmdb.slice(before).filter(ask => ask === 'search/movie harbor lights').length, 1);
    // A newer search from the device while one is on its way: the older one is let go, and their server is not asked for its titles.
    slow.set('metro land', 300); hydrations.length = 0; const older = search('q', 'searchTerm=metro%20land', 'd5');
    await new Promise(done => setTimeout(done, 50)); const newer = await search('q', 'searchTerm=harbor%20lights', 'd5');
    assert.equal(await older, null); assert.deepEqual(newer.names.length, 3); assert.equal(hydrations.length, 1); slow.clear();
    // Let go between TMDB's first round and its second: the second is never asked (no discover), and what was found is not kept,
    // so the same words asked again are searched whole.
    slow.set('quiet theme', 200); before = tmdb.length; const halfway = search('q', 'searchTerm=quiet%20theme&IncludeItemTypes=Movie', 'd7');
    await new Promise(done => setTimeout(done, 50)); await search('q', 'searchTerm=harbor%20lights', 'd7'); assert.equal(await halfway, null); slow.clear();
    assert.deepEqual(tmdb.slice(before).filter(ask => ask.startsWith('discover/')), []);
    hydrations.length = 0; const whole = await search('q', 'searchTerm=quiet%20theme&IncludeItemTypes=Movie', 'd7'); assert.deepEqual([whole.how, whole.names.slice(0, 2), whole.total], ['kw', ['Quiet 1', 'Quiet 2'], 12]);
    // Their server is asked for a page's titles in parts of four at once (it makes four at a time), the list in its order; one
    // part failing is their server's own search (null), never a page with titles missing.
    assert.deepEqual([hydrations, whole.names], [[4, 4, 4], THEME.map(([, name]) => name)]);
    failing.add(work.packed('movie', {tmdb: 9409})); assert.equal(await search('q', 'searchTerm=quiet%20theme&IncludeItemTypes=Movie', 'd7'), null); failing.clear();
    assert.ok(tmdb.slice(before).some(ask => ask.startsWith('discover/movie')));
    // Typing a nine-letter word TMDB finds nothing for, as Nuvio does (films and shows, each asked twice, at every key), 150 ms between
    // keys as on a phone: from the fifth letter one search a key, the four requests sharing it; nothing more for words typed on, and
    // Wikipedia only for the last, once the device has not searched again for IDLE.
    before = tmdb.length; await search('q', 'searchTerm=harborliz', 'd4'); const once = tmdb.length - before; wiki.length = 0;
    before = tmdb.length; const keys = [], began = Date.now(), real = was.now;
    for (let n = 2; n <= 9; n++) {for (const kind of ['Movie', 'Series']) for (let i = 0; i < 2; i++) keys.push(search('q', `searchTerm=${'harborlig'.slice(0, n)}&IncludeItemTypes=${kind}`, 'd3')); await new Promise(done => setTimeout(done, 150));}
    assert.deepEqual(await Promise.all(keys), keys.map(() => null)); assert.ok(once > 0);
    assert.deepEqual(wiki, ['harborlig']); assert.equal(tmdb.length - before, 5 * once, tmdb.slice(before).join());
    assert.ok(real() - began >= work.IDLE, 'Wikipedia waited for');
    // Nothing of a search stays in memory once it is ten minutes old: the next search lets it go.
    assert.ok(work.searchMemory().plans >= 4); time += 11 * 60_000;
    await search('p', 'searchTerm=metro%20land'); assert.deepEqual(work.searchMemory(), {plans: 1, newest: 1});
  } finally {globalThis.fetch = was.fetch; Date.now = was.now;}
});

test('a genre said in the plural reads as that genre: “korean thrillers”, “french comedies”, “westerns”', async () => {
  const work = await bundled("export {askerOf, understood, vocabularyOf} from './worker/search';");
  const voc = work.vocabularyOf({at: 0, gm: [{id: 53, name: 'Thriller'}, {id: 35, name: 'Comedy'}, {id: 37, name: 'Western'}, {id: 80, name: 'Crime'}, {id: 18, name: 'Drama'}], gt: [{id: 37, name: 'Western'}, {id: 18, name: 'Drama'}], langs: [{iso_639_1: 'ko', english_name: 'Korean'}, {iso_639_1: 'fr', english_name: 'French'}], countries: [], providers: [], networks: []});
  assert.deepEqual(['thrillers', 'comedies', 'westerns', 'dramas'].map(word => voc.V.get(word)?.k), ['genre', 'genre', 'genre', 'genre']);
  // (And a small theme, a keyword with 40 titles and none well known: Wikipedia is asked only when TMDB found nothing at all.)
  for (const [words, how, genres, language] of [['korean thrillers', 'lang+genre', '53', 'ko'], ['french comedies', 'lang+genre', '35', 'fr'], ['westerns', 'genre', '37', null], ['crime dramas', 'genre+genre', '80,18', null], ['heist', 'kw', null, null]]) {
    const asked = [], fetcher = async url => {const at = new URL(url); asked.push(at); return at.pathname.includes('/discover/') ? {total_results: 40, results: Array.from({length: 20}, (_, n) => ({id: n + 1, title: `T${n}`, name: `T${n}`, vote_count: 100}))} : at.pathname.endsWith('/search/keyword') && at.searchParams.get('query') === 'heist' ? {results: [{id: 10051, name: 'heist'}]} : {results: []};};
    const got = await work.understood(work.askerOf(fetcher, 'https://tmdb.test/3', 'k', 'https://wiki.test', voc), words);
    const film = asked.find(at => at.pathname.endsWith('/discover/movie'));
    assert.deepEqual([got?.how, film?.searchParams.get('with_genres'), film?.searchParams.get('with_original_language')], [how, genres, language], words);
    assert.ok(!asked.some(at => at.host === 'wiki.test'), words);
  }
});
/* What a cron run asks outside never holds it up for good, and no two runs do the same round (worker/foryou.ts, mdblist.ts, services.ts). */
test('an outside answer kept for the hub, and a public MDBList list, are waited for four seconds at most', async () => {
  const work = await bundled("export {askFor, tmdb} from './worker/foryou'; export {publicList} from './worker/mdblist';"), {env} = await memoryDb(), was = globalThis.fetch, signals = [];
  // An answer that never comes, unless the call is given up.
  globalThis.fetch = async (input, init) => {signals.push(init?.signal); return new Promise((done, fail) => init?.signal?.addEventListener('abort', () => fail(init.signal.reason)));};
  // (The guard's timer keeps the test going: a fetch's own timeout does not hold node's event loop open.)
  let guard; const late = new Promise((done, fail) => {guard = setTimeout(() => fail(new Error('still waiting after 6 s')), 6000);});
  try {
    const began = Date.now();
    const got = await Promise.race([Promise.all([work.tmdb(work.askFor(env, 'h', 'k', 1), 'show', 'tv/1', body => body), work.publicList(env, 'someone/a-list')]), late]);
    assert.deepEqual([got, signals.length], [[null, null], 2]); assert.ok(Date.now() - began >= 3900, `${Date.now() - began} ms`);
  } finally {globalThis.fetch = was; clearTimeout(guard);}
});
test('the services round is one run’s at a time: a run that starts while another is at it does other work', async () => {
  const bench = await servicesBench();
  try {
    const {env, home, counts} = bench; home({}); for (const kind of ['key:tmdb', 'key:mdblist']) await (await bench.putSecret(env, 'h', '#hub', kind, kind === 'key:mdblist' ? {key: 'k', username: 'lists'} : 'k')).run();
    counts.out = []; assert.deepEqual((await Promise.all([bench.services(env), bench.services(env)])).sort(), [false, true]);
    // The run that had it wrote when it is next due (now, with more to make): the next run carries on.
    assert.ok(counts.out.length > 0); assert.equal(await bench.services(env), true);
  } finally {bench.over();}
});
/* What a request spends of the Worker's CPU (Workers Free: 10 ms a request) on two things measured on 4 Dec 2026: a running copy's
   first read of search's words (worker/search.ts, warm: parsing the kept row and making the vocabulary, behind its first request),
   at TMDB's real sizes (about 8,000 TV networks, 250 countries, 190 languages, 300 US services) with the real demonyms; and reading
   what someone with a long history has seen (worker/seen.ts, seenFrom: what a served suggestion row does with seenAsk's answers;
   the SQL itself runs in the database, not the Worker): 4,500 titles from Trakt, 3,000 in history pages, 3,000 played here, 200
   downloads. CPU time of this thread, the median of five after a first (cold) one, both said in the test's output. Measured on
   4 Dec on a loaded machine: the words 6.7 ms cold, 4.7 after, once a running copy (left behind its first request); the long
   history 22 ms cold and 14 after, 19 and 10 once here.ts unpacked and seen.ts seenKeys make no lists on the way (about 1 ms for
   a tenth of that history). */
test('a running copy’s first read of search’s words, and reading a long history of what was seen, each take a few milliseconds', async t => {
  const work = await bundled("export {vocabularyOf} from './worker/search'; export {seenFrom} from './worker/seen'; export {LINK} from './worker/trakt'; export {packed} from './worker/here'; export {putSecret} from './worker/util';");
  const cpu = () => {const used = process.threadCpuUsage ? process.threadCpuUsage() : process.cpuUsage(); return (used.user + used.system) / 1000;};
  // Each run of the work is followed by one of a fixed piece of plain work (`yardstick`: parsing the same text and filling a Map),
  // measured the same way: the median of the work over the yardstick beside it says how much it does, whatever the machine's speed or
  // load just then. Measured 11 Dec: the words 2.1 to 2.5 yardsticks, the long history 5.1 to 6, on a quiet machine's fast cores and on
  // its slow ones alike (taskpolicy -c background: each three times slower in milliseconds, over the old bounds).
  const round = ms => Math.round(ms * 10) / 10, median = all => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];
  const yardstick = () => {const parsed = JSON.parse(text), map = new Map(); for (const [key, ids] of parsed.networks) map.set(`${key}:${ids[0]}`, ids); return map.size;};
  const timed = async make => {const all = [], ref = []; for (let n = 0; n < 6; n++) {let began = cpu(); await make(); all.push(cpu() - began); began = cpu(); yardstick(); ref.push(cpu() - began);}
    const rest = all.slice(1); return {first: round(all[0]), median: round(median(rest)), yardstick: round(median(ref.slice(1))), times: round(median(rest.map((ms, n) => ms / ref[n + 1])))};};
  const name = n => `Network ${n.toString(36)} ${['Kanal', 'Télé', 'TV', 'Channel'][n % 4]}`;
  const text = JSON.stringify({at: 1, gm: Array.from({length: 19}, (_, n) => ({id: n, name: `Genre ${n}`})), gt: Array.from({length: 16}, (_, n) => ({id: 100 + n, name: `Show & Genre ${n}`})),
    langs: Array.from({length: 190}, (_, n) => ({iso_639_1: n.toString(36).padStart(2, 'a'), english_name: `Language ${n}; Tongue ${n}`})), countries: Array.from({length: 250}, (_, n) => ({iso_3166_1: n.toString(36).padStart(2, 'a').toUpperCase(), english_name: `Country ${n}`})),
    providers: Array.from({length: 300}, (_, n) => ({provider_id: n, provider_name: `Service ${n}+`})), networks: Array.from({length: 8000}, (_, n) => [name(n).toLowerCase(), [n + 1]])});
  const words = await timed(() => work.vocabularyOf(JSON.parse(text)));
  const {env} = await memoryDb(); env.TRAKT_CLIENT_ID = 'x';
  const sealed = async (kind, value) => (await work.putSecret(env, 'h', 'p', kind, value)).args[3];
  const tt = n => `tt${String(1000000 + n)}`, secrets = {results: [{kind: work.LINK, value: await sealed(work.LINK, {access: 'a', refresh: 'r', expires: 9e9})}, {kind: 'mdblist', value: await sealed('mdblist', {key: 'k'})}]};
  const trakt = Array.from({length: 4500}, (_, n) => n % 3 === 2 ? `s${50000 + n}` : `m${n + 1}${tt(n)}`);
  const pages = [...Array.from({length: 10}, (_, page) => ({kind: page ? `history.${page}` : 'history', items: JSON.stringify(Array.from({length: 100}, (_, n) => [tt(page * 100 + n), n % 4 ? 'movie' : 'series', page * 100 + n + 1, 1700000000 + n])), })),
    {kind: 'mdb_history', items: JSON.stringify(Array.from({length: 2000}, (_, n) => [tt(3000 + n), n % 5 ? 'movie' : 'series', 3001 + n, 1700000000 + n]))}];
  const plays = Array.from({length: 3000}, (_, n) => ({ids: JSON.stringify({imdb: tt(6000 + n), tmdb: 6001 + n}), movie: n % 3 ? 'object' : null, known: work.packed(n % 3 ? 'movie' : 'series', {tmdb: 6001 + n}).replace(/-/g, '').slice(0, 18), at: 1700000000 + n}));
  const downs = Array.from({length: 200}, (_, n) => ({item: work.packed('movie', {tmdb: 9001 + n}), title: `D${n}`, detail: '', at: 1700000000 + n, place: null}));
  const got = [secrets, {results: [{at: 1700000000, items: JSON.stringify({trakt, tmdb: {}})}]}, {results: pages}, {results: plays}, {results: downs}, {results: []}];
  let seen = null; const read = await timed(async () => {seen = await work.seenFrom(env, 'h', 'p', got);});
  t.diagnostic(`search's words, first read: ${words.first} ms cold, ${words.median} ms after (${words.times} yardsticks of ${words.yardstick} ms); a long history of seen: ${read.first} ms cold, ${read.median} ms after (${read.times} yardsticks of ${read.yardstick} ms) (${seen.keys.size} keys)`);
  assert.ok(seen.keys.size > 10000, String(seen.keys.size));
  // Bounds well over what was measured, to catch a change that multiplies it. In yardsticks, not milliseconds: the machine running the
  // tests is often loaded (a thread's CPU time on a loaded machine, or on a slower core, was over twice a quiet one's, 11 Dec), and the
  // yardstick, measured beside the work, slows with it.
  assert.ok(words.times < 8 && read.times < 16, JSON.stringify({words, read}));
});
/* The gate's clips (public/*.mp4) and their words (worker/clips.json), which the Worker reads for the versions it offers: each file is
   the one scripts/clips.mjs made from the words, the length and the design there now, and carries no name or note. Checked on this
   checkout, and on a copy whose words changed without the clip made again, and one whose clip was swapped by hand. (No Chrome or
   ffmpeg: the script records what it made, and this reads it.) */
test('the gate’s clips are the ones made from their words: words changed without the clips made again, or a clip swapped, fails', async () => {
  const {check} = await import('../scripts/clips.mjs'), {mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync} = await import('node:fs'), {tmpdir} = await import('node:os'), {join} = await import('node:path');
  const here = new URL('..', import.meta.url).pathname, names = Object.keys(clipsMade.clips);
  assert.deepEqual(check(here), []);
  assert.deepEqual(names, ['gate', 'limit', 'together']);
  for (const name of names) assert.equal(clipsMade.clips[name].seconds, 6, name);
  const root = mkdtempSync(join(tmpdir(), 'clips-'));
  try {
    mkdirSync(join(root, 'worker')); mkdirSync(join(root, 'public'));
    for (const file of ['favicon.svg', ...names.map(name => `${name}.mp4`)]) copyFileSync(join(here, 'public', file), join(root, 'public', file));
    const words = change => writeFileSync(join(root, 'worker', 'clips.json'), JSON.stringify(change(structuredClone(clipsMade))));
    words(made => made); assert.deepEqual(check(root), []);
    words(made => {made.clips.together.lines[1] = 'Leave it to play something else.'; return made;});
    assert.deepEqual(check(root), ["worker/clips.json: together's words, length or design changed since its clip was made: run node scripts/clips.mjs"]);
    words(made => {made.design.headline.size = 60; return made;});
    assert.equal(check(root).length, 3);
    words(made => made); copyFileSync(join(here, 'public', 'limit.mp4'), join(root, 'public', 'gate.mp4'));
    assert.deepEqual(check(root), ['public/gate.mp4 is not the clip worker/clips.json says was made: run node scripts/clips.mjs']);
  } finally {rmSync(root, {recursive: true, force: true});}
});
/* The learned-behaviour corpus (docs/dev/learned.md; tests/learned.mjs): every id cited is an entry, and every file an entry's Code
   names is there. Checked on this checkout, and on a made-up one where a citation dangles and an entry names a file gone. */
test('the learned corpus holds: every learned id cited has an entry, every file an entry names exists; a missing one fails', async () => {
  const {check} = await import('./learned.mjs'), {mkdtempSync, mkdirSync, writeFileSync, rmSync} = await import('node:fs'), {tmpdir} = await import('node:os'), {join} = await import('node:path');
  assert.deepEqual(check(new URL('..', import.meta.url).pathname), []);
  // (The made-up ids are put together here, so this file cites none the real check would look for.)
  const cite = id => `learned:${id}`, root = mkdtempSync(join(tmpdir(), 'learned-'));
  try {
    mkdirSync(join(root, 'docs', 'dev'), {recursive: true}); mkdirSync(join(root, 'worker'));
    writeFileSync(join(root, 'worker', 'here.ts'), `// rests on ${cite('L-ZZ-01')}\n// and on ${cite('L-ZZ-02')}\n`);
    const entry = (id, code, more = '') => `### ${id} A thing\n- Seen: it.\n- Code: ${code}\n${more}\n`;
    writeFileSync(join(root, 'docs', 'dev', 'learned.md'), `# Learned\n\n${entry('L-ZZ-01', '`worker/here.ts` (x)')}`);
    assert.deepEqual(check(root), [`worker/here.ts:2 cites ${cite('L-ZZ-02')}, which docs/dev/learned.md has no entry for`]);
    writeFileSync(join(root, 'docs', 'dev', 'learned.md'), `# Learned\n\n${entry('L-ZZ-01', '`worker/here.ts`, `worker/gone.ts`', '- Superseded by: L-ZZ-03')}${entry('L-ZZ-02', '`worker/here.ts`')}`);
    assert.deepEqual(check(root), ['docs/dev/learned.md: L-ZZ-01 names worker/gone.ts, which is not there', 'docs/dev/learned.md: L-ZZ-01 points at L-ZZ-03, which has no entry']);
    writeFileSync(join(root, 'docs', 'dev', 'learned.md'), `# Learned\n\n${entry('L-ZZ-01', '`worker/here.ts`')}${entry('L-ZZ-02', '`worker/here.ts`')}`);
    assert.deepEqual(check(root), []);
  } finally {rmSync(root, {recursive: true, force: true});}
});
/* The docs (tests/docs.mjs): links, anchors and pictures resolve, the product pages keep the house style, the hosting company is named
   only where it must be, a member's pages never speak of a person being paused, and Privacy's "Who sees what" is the Who sees what page.
   Checked on this checkout, and on a made-up one where each goes wrong. */
test('the docs hold: links, pictures, house words, member pages and Who sees what; each slip fails', async () => {
  const {check} = await import('./docs.mjs'), {mkdtempSync, mkdirSync, writeFileSync, rmSync} = await import('node:fs'), {tmpdir} = await import('node:os'), {join} = await import('node:path');
  assert.deepEqual(check(new URL('..', import.meta.url).pathname), []);
  const root = mkdtempSync(join(tmpdir(), 'docs-')), page = (...path) => join(root, ...path);
  const who = 'Whoever runs your hub can see what you watch.\n\nOther people in your hub see only your name.';
  try {
    mkdirSync(page('docs', 'images'), {recursive: true});
    writeFileSync(page('docs', 'images', 'tv.png'), '');
    writeFileSync(page('docs', 'first-day.md'), `# Your first day\n\n<img alt="" src="images/tv.png">\n\n## Leaving\n\nA player left paused, or a paused spot, is fine. See [Who sees what](who-sees-what.md).\n`);
    writeFileSync(page('docs', 'who-sees-what.md'), `# Who sees what\n\n${who}\n\n[Privacy](../PRIVACY.md) has the detail.\n`);
    writeFileSync(page('PRIVACY.md'), `# Privacy\n\n## Who sees what\n\n${who}\n\n## Where it lives\n\nWith Cloudflare.\n`);
    writeFileSync(page('docs', 'README.md'), '# Docs\n\n[Your first day](first-day.md) · [Who sees what](who-sees-what.md)\n');
    assert.deepEqual(check(root), []);
    writeFileSync(page('docs', 'playing.md'), "# Press play\n\n![](images/gone.png) [Next](first-day.md#leaving-now) and [more](nowhere.md).\n\nSmart — on Cloudflare. Theo is paused. Pause playing. Don't.\n");
    writeFileSync(page('docs', 'images', 'stray.png'), '');
    writeFileSync(page('PRIVACY.md'), `# Privacy\n\n## Who sees what\n\n${who} And more.\n`);
    assert.deepEqual(check(root), ['docs/playing.md: the picture images/gone.png is not there', 'docs/playing.md: first-day.md#leaving-now has no such heading',
      'docs/playing.md: nowhere.md is not there', 'docs/images/stray.png is used by no page', 'docs/README.md: docs/playing.md is not linked from the docs home',
      'docs/playing.md:5 has an em dash', 'docs/playing.md:5 says Smart', 'docs/playing.md:5 has a straight apostrophe', 'docs/playing.md:5 names Pause playing',
      'docs/playing.md:5 names the hosting company', 'docs/playing.md: speaks of a person being paused: “Pause playing”', 'docs/playing.md: speaks of a person being paused: “Theo is paused”',
      'PRIVACY.md: Who sees what differs from docs/who-sees-what.md', 'docs/playing.md:3 has a picture with no alt text (images/gone.png)']);
  } finally {rmSync(root, {recursive: true, force: true});}
});

/* The rules for a page rewritten to the docs plan (tests/docs.mjs, REWRITTEN): bold is a label a screen shows (a path checked label by
   label, a templated one by its pattern), each message under What a message means is one the UI has, retired words only inside bold
   or quotes, and alt text on every picture. A page not on the list is held to none of them. And a heading's anchor keeps the words of
   its code, as GitHub's does (scripts/anchors.mjs, which the public site's ids come from too). */
test('a rewritten docs page: bold labels, messages, retired words and alt text; a page not rewritten is left alone', async () => {
  const {check} = await import('./docs.mjs'), {headingsOf} = await import('../scripts/anchors.mjs');
  const {mkdtempSync, mkdirSync, writeFileSync, rmSync} = await import('node:fs'), {tmpdir} = await import('node:os'), {join} = await import('node:path');
  assert.deepEqual(headingsOf('# Docs\n\n## The `/Download` request\n\n```sh\n# not a heading\n```\n\n## Docs\n').map(one => one.id), ['docs', 'the-download-request', 'docs-1']);
  const root = mkdtempSync(join(tmpdir(), 'docs-')), page = (...path) => join(root, ...path);
  try {
    mkdirSync(page('docs', 'images'), {recursive: true}); mkdirSync(page('src')); mkdirSync(page('worker'));
    writeFileSync(page('docs', 'images', 'tv.png'), '');
    // Labels in the code; one only in a comment, which does not count.
    writeFileSync(page('src', 'ui.tsx'), "// Secret label\nexport const Tabs = () => <nav><a>Connect</a> <h3>Your circles</h3> <button>Kinds of pick</button></nav>;\n");
    writeFileSync(page('worker', 'api.ts'), "export const bad = 'Invalid username or password';\n");
    const good = '# A screen you share\n\n<img alt="A TV asking who’s watching" src="images/tv.png">\n\nOpen **Connect → Your circles**. Your recommendations are under **Kinds of pick**, and **Your 2026** sums the year. “Every source” is quoted. Theo picks Theo (the verb stays), **Approve as Nora** is a templated label and **+ Kinds of pick** an add button’s.\n\n## What a message means\n\n### “Invalid username or password”\n\nType it again.\n';
    writeFileSync(page('docs', 'apps.md'), good);
    writeFileSync(page('docs', 'README.md'), '# Docs\n\n[Your apps](apps.md) · [Old](old.md)\n');
    writeFileSync(page('docs', 'old.md'), '# Old\n\n**Just invited?** Your picks and versions, on every source.\n\n![](images/tv.png)\n');
    assert.deepEqual(check(root, {rewritten: ['docs/apps.md', `docs/${'gone'}.md`]}), []);
    writeFileSync(page('docs', 'apps.md'), `${good}\n**Just invited?** Open **Connect → Secret label** for your picks, two versions and the players. On Netflix, every source.\n\n### “Wrong code”\n\n<img src="images/tv.png">\n`);
    assert.deepEqual(check(root, {rewritten: ['docs/apps.md']}), [
      'docs/apps.md:13 has **Just invited?** in bold, which no screen shows (src/, worker/)',
      'docs/apps.md:13 has **Secret label** in bold, which no screen shows (src/, worker/)',
      'docs/apps.md: the message “Wrong code” is shown nowhere (src/, worker/)',
      'docs/apps.md:13 says “your picks”, a retired word, outside bold or quotes', 'docs/apps.md:13 says “versions”, a retired word, outside bold or quotes',
      'docs/apps.md:13 says “players”, a retired word, outside bold or quotes', 'docs/apps.md:13 says “Netflix”, a retired word, outside bold or quotes',
      'docs/apps.md:13 says “every source”, a retired word, outside bold or quotes', 'docs/apps.md:17 has a picture with no alt text (images/tv.png)']);
    assert.deepEqual(check(root, {rewritten: []}), []);
  } finally {rmSync(root, {recursive: true, force: true});}
});

/* ---------- Your year (worker/year.ts; learned:D-YR-1) ---------- */
/* A hub in memory with the cast (Nora, Theo, Keji, Jonah, Priya), for a year worked out at fixed moments of 2026: nothing here reads the
   wall clock for what it asserts. */
const YEAR = 2026, ymd = (day, h = 20, m = 0) => Date.UTC(YEAR, Number(day.slice(0, 2)) - 1, Number(day.slice(3, 5)), h, m) / 1000;
async function yearBench() {
  const {run, env} = await memoryDb(), work = await bundled(`export {factsOf, hereOf, merged, yearFor, yearOf, yearStep, yearTitles, yearTold, yearsOnHome, heldYears, keepZone, readTrakt} from './worker/year';
    export {stayOf} from './worker/foryou'; export {placeCatalog} from './worker/native'; export {rows} from './worker/rows'; export {putSecret, sha} from './worker/util'; export {LINK} from './worker/trakt';
    export {keep, turnedOff} from './worker/push'; export {yearLines, realYear} from './src/data';`);
  Object.assign(env, {SITE_ORIGIN: 'https://hub.example', TRAKT_CLIENT_ID: 'year-client', TRAKT_API: 'https://trakt.example'});
  run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h1', 'yr', 'owner-1', '{\"defaults\":{}}', 1)", []);
  run("INSERT INTO groups (hub, id, name, data, created) VALUES ('h1', 'g', 'Family', '{\"settings\":{}}', 1)", []);
  for (const [id, name] of [['nora', 'Nora'], ['theo', 'Theo'], ['keji', 'Keji'], ['jonah', 'Jonah'], ['priya', 'Priya']]) run(`INSERT INTO people (hub, id, grp, name, login, data, joined, jf, invite, created) VALUES ('h1', ?, 'g', ?, ?, '{}', 1, ?, ?, ?)`, [id, name, id, `jf-${id}`, `inv-${id}`, ymd('11-17', 9)]);
  // A play of hers: a sitting with its title's row (one per title), `minutes` played in one part, finished or left at a fifth.
  const played = (person, item, title, end, minutes, {finished = true, length = minutes, ticked = false} = {}) => {
    const started = end - minutes * 60, position = finished ? length * 60 - 30 : Math.round(length * 12);
    run('INSERT OR IGNORE INTO plays (hub, person, item, title, duration, position, updated) VALUES (?, ?, ?, ?, ?, ?, ?)', ['h1', person, item, title, length * 60, position, end]);
    run('INSERT INTO sittings (hub, person, item, started, position, updated, parts) VALUES (?, ?, ?, ?, ?, ?, ?)', ['h1', person, item, started, position, end, ticked ? 'marked' : `0-${minutes * 60}`]);
  };
  return {run, env, work, played};
}
test('Your year: worked out from fixture sittings, together and downloads, since she joined', async () => {
  const {run, env, work, played} = await yearBench();
  const film = pack('movie', 'tt0100001'), again = pack('movie', 'tt0100002'), ep = n => pack('episode', 'tt0200001', 1, n), other = n => pack('episode', 'tt0200002', 2, n);
  played('nora', film, 'Paper Kites', ymd('11-20'), 110);
  played('nora', again, 'Copper Bay', ymd('11-22'), 100); played('nora', again, 'Copper Bay', ymd('12-05'), 100);
  // Five episodes of Harbor Lights in one evening, and two of Salt Roads, one of them left early (not seen to the end), one a peek (left out).
  for (const n of [1, 2, 3, 4, 5]) played('nora', ep(n), 'Harbor Lights', ymd('11-28', 18 + n), 45);
  played('nora', other(1), 'Salt Roads', ymd('12-02'), 50); played('nora', other(2), 'Salt Roads', ymd('12-03'), 10, {finished: false, length: 50});
  played('nora', pack('movie', 'tt0100003'), 'Night Ferry', ymd('12-10'), 1, {finished: false, length: 90});
  // Still watching at 2:40 AM (London keeps UTC in winter) on 13 Dec.
  played('nora', pack('movie', 'tt0100004'), 'Late Signal', ymd('12-13', 2, 40), 95);
  // Watched together with Theo twice (two watch sessions), with Keji once; Priya asked and never joined.
  for (const [session, who, at] of [['s1', ['theo', 'keji'], ymd('11-20')], ['s2', ['theo'], ymd('12-05')]]) {
    run('INSERT INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES (?, ?, ?, ?, ?, ?, ?)', ['h1', 'nora', 'x', at, session, 'nora', at]);
    for (const one of ['nora', ...who]) run('INSERT INTO together_people (together, hub, person, invited, joined) VALUES (?, ?, ?, ?, ?)', [session, 'h1', one, at, at]);
    run('INSERT INTO together_people (together, hub, person, invited, joined) VALUES (?, ?, ?, ?, 0)', [session, 'h1', 'priya', at]);
  }
  // Two titles downloaded (asked for by the app's download address), one twice on two devices.
  for (const [item, device] of [['d1', 'phone'], ['d1', 'tablet'], ['d2', 'phone']]) run("INSERT INTO fetches (hub, person, item, device, at, last, title, asked) VALUES ('h1', 'nora', ?, ?, ?, ?, 'A download', 1)", [item, device, ymd('12-01'), ymd('12-01')]);
  await work.keepZone(env, 'h1', 'Europe/London').run();
  await work.yearFor(env, 'h1', 'nora', YEAR, ymd('12-20', 6));
  const {facts, names} = await work.yearOf(env, 'h1', 'nora', ymd('12-20', 6));
  assert.equal(facts.whole, false); assert.equal(facts.joined, true); assert.equal(facts.since, ymd('11-17', 9));
  assert.deepEqual([facts.films, facts.episodes, facts.shows, facts.titles], [4, 6, 2, 5]);
  // (Night Ferry, a minute of it, was a peek: left out.)
  assert.equal(facts.minutes, 110 + 200 + 5 * 45 + 50 + 10 + 95);
  // A film seen twice leads; the binge after it.
  assert.deepEqual(facts.top.map(title => [title.name, title.why, title.n]), [['Copper Bay', 'returned', 2], ['Harbor Lights', 'binged', 5], ['Paper Kites', 'finished', 1], ['Late Signal', 'finished', 1], ['Salt Roads', 'most', 1]]);
  assert.equal(facts.top[1].id, 'tt0200001'); assert.equal(facts.top[1].type, 'series');
  assert.deepEqual(facts.binge, {name: 'Harbor Lights', episodes: 5, day: '2026-11-28'}); assert.deepEqual(facts.month, {month: 10, minutes: 110 + 100 + 225}); assert.deepEqual(facts.streak, {days: 2, from: '2026-12-02', to: '2026-12-03'});
  assert.deepEqual(facts.late, {day: '2026-12-13', clock: 160, name: 'Late Signal'}); assert.deepEqual(facts.together, [{id: 'theo', times: 2}, {id: 'keji', times: 1}]);
  assert.equal(facts.downloads, 2); assert.deepEqual(facts.first, {name: 'Paper Kites', day: '2026-11-20'}); assert.deepEqual(facts.last, {name: 'Late Signal', day: '2026-12-13'});
  assert.deepEqual(names, {theo: 'Theo', keji: 'Keji'});
  // As her page says it, and as her manager's view says it.
  const said = work.yearLines(facts, true, id => names[id]);
  assert.equal(said.lead, 'Since you joined in November, from what you watched in your apps.');
  assert.deepEqual(said.lines, ['You watched for 12 hours.', 'That’s 4 films and 6 episodes of 2 shows seen to the end.', 'Your top title was Copper Bay, seen twice.', 'November was your biggest month, with 7 hours.',
    'Your biggest binge: 5 episodes of Harbor Lights on 28 Nov.', 'Your latest night: still watching Late Signal at 2:40 AM on 13 Dec.', 'You watched together most with Theo, twice.',
    'Your first was Paper Kites, on 20 Nov, and your latest is Late Signal.', 'You downloaded 2 titles to watch later.']);
  assert.ok(work.yearLines(facts, false, id => names[id]).lines.every(line => !/\b(you|your)\b/i.test(line) && !line.includes('—') && !line.includes("'") && !/smart/i.test(line)));
  assert.equal(work.yearLines(facts, false).lines[0], 'They watched for 12 hours.');
  // Its ten titles, as her first daily row place lists them, in order.
  assert.deepEqual((await work.yearTitles(env, 'h1', 'nora', YEAR)).map(item => [item.id, item.type]), [['tt0100002', 'movie'], ['tt0200001', 'series'], ['tt0100001', 'movie'], ['tt0100004', 'movie'], ['tt0200002', 'series']]);
  // Kept by hub and person: another hub's Nora reads nothing of hers.
  assert.equal(await work.yearOf(env, 'h2', 'nora', ymd('12-20', 6)), null);
  // Once the year is over it is worked out once more and kept as it was; a step finds nobody due after that.
  await work.yearFor(env, 'h1', 'nora', YEAR, Date.UTC(YEAR + 1, 0, 1, 6) / 1000);
  assert.equal(run("SELECT frozen FROM years WHERE person = 'nora'", []).results[0].frozen, 1);
  for (const id of ['theo', 'keji', 'jonah', 'priya']) await work.yearFor(env, 'h1', id, YEAR, Date.UTC(YEAR + 1, 0, 1, 6) / 1000);
  assert.equal(await work.yearStep(env, Date.UTC(YEAR + 1, 0, 2, 6)), false);
  assert.equal(await work.yearStep(env, Date.UTC(YEAR, 11, 18, 6)), false, 'before 19 Dec nothing is worked out');
});
test('Your year: read from Trakt a few pages at a time, and merged with the hub’s own plays', async () => {
  const {run, env, work, played} = await yearBench(), asked = [], starts = [], was = globalThis.fetch;
  await (await work.putSecret(env, 'h1', 'theo', work.LINK, {access: 'theo-access', refresh: 'theo-refresh', expires: Math.floor(Date.now() / 1000) + 30 * 86400, username: 'theo'})).run();
  const entry = (id, at, body) => ({id, watched_at: new Date(at * 1000).toISOString(), ...body});
  const film = (id, at, imdb, title, runtime) => entry(id, at, {type: 'movie', movie: {title, runtime, ids: {imdb, tmdb: id + 9000}}});
  const show = {title: 'Harbor Lights', ids: {imdb: 'tt0200001', tmdb: 555}}, episode = (id, at, n) => entry(id, at, {type: 'episode', show, episode: {season: 1, number: n, runtime: 45}});
  const pages = [[film(1, ymd('03-14'), 'tt0300001', 'Spring Thing', 100), film(2, ymd('06-01'), 'tt0300002', 'June Gloom', 120)], [episode(3, ymd('11-28', 19), 1), episode(4, ymd('11-28', 20), 2)], [film(5, ymd('11-20', 2), 'tt0100001', 'Paper Kites', 110)]];
  let failing = false;
  globalThis.fetch = async input => {
    const url = new URL(String(input)); if (url.hostname !== 'trakt.example') return was(input);
    asked.push(`${url.pathname}?${url.searchParams.get('page')}`); starts.push(url.searchParams.get('start_at')); assert.equal(url.searchParams.get('extended'), 'full');
    if (failing) return new Response('', {status: 503});
    const page = Number(url.searchParams.get('page')) - 1;
    return new Response(JSON.stringify(pages[page] ?? []), {status: 200, headers: {'x-pagination-page-count': String(pages.length), 'content-type': 'application/json'}});
  };
  try {
    // The hub saw two of the same: episode 1 (finished here, an hour after Trakt dates it) and Paper Kites (under its TMDB id here, so one title).
    played('theo', pack('episode', 'tt0200001', 1, 1), 'Harbor Lights', ymd('11-28', 20), 45);
    played('theo', pack('movie', 9005), 'Paper Kites', ymd('11-20', 3), 110);
    // (Everyone else has left the hub, which no step works for: Theo is the one due each time.)
    run("UPDATE people SET left_at = 1 WHERE id <> 'theo'", []);
    // Two pages a run: the first run reads two and keeps going, the next reads the last, and works the year out.
    assert.equal(await work.yearStep(env, ymd('12-20', 6) * 1000), true);
    assert.deepEqual(asked, ['/sync/history?1', '/sync/history?2']); assert.deepEqual(starts, ['2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z']); assert.equal(run("SELECT reading, facts FROM years WHERE person = 'theo'", []).results[0].reading, 1);
    assert.equal(await work.yearStep(env, ymd('12-20', 6) * 1000 + 300_000), true, 'the read under way comes before anyone else');
    const {facts} = await work.yearOf(env, 'h1', 'theo', ymd('12-20', 6));
    assert.equal(facts.whole, true); assert.equal(facts.since, undefined);
    // Spring Thing, June Gloom, Paper Kites (Trakt's, kept as one title with the hub's), two episodes: the one the hub saw counts once.
    assert.deepEqual([facts.films, facts.episodes, facts.titles], [3, 2, 4]); assert.equal(facts.minutes, 100 + 120 + 110 + 45 + 45);
    assert.deepEqual(facts.first, {name: 'Spring Thing', day: '2026-03-14'});
    assert.equal(work.yearLines(facts).lead, 'Your 2026, from your Trakt history and your apps.'); assert.equal(work.yearLines(facts).lines[0], 'You watched for 7 hours this year.');
    // A day later it is topped up from where the read ended, not read again from January.
    asked.length = 0; pages.splice(0, 3, [film(6, ymd('12-21'), 'tt0300003', 'Winter Light', 95)]);
    await work.yearStep(env, ymd('12-21', 7) * 1000);
    assert.equal(asked.length, 1); assert.equal(starts.at(-1), '2026-12-20T06:00:00Z'); assert.equal((await work.yearOf(env, 'h1', 'theo', ymd('12-21', 7))).facts.films, 4);
    const kept = JSON.parse(run("SELECT trakt FROM years WHERE person = 'theo'", []).results[0].trakt); assert.equal(kept.from, ymd('12-20', 6));
    // Trakt not answering rests them an hour, keeping what was read.
    failing = true; run("UPDATE years SET at = 0 WHERE person = 'theo'", []);
    await work.yearStep(env, ymd('12-23', 7) * 1000);
    const rested = run("SELECT rest, facts FROM years WHERE person = 'theo'", []).results[0]; assert.equal(rested.rest, ymd('12-23', 7) + 3600); assert.equal(JSON.parse(rested.facts).films, 4);
  } finally {globalThis.fetch = was;}
});
test('Your year: its ten titles hold the first daily row place from 26 Dec to 10 Jan, for a real year, and can be taken off Home', async () => {
  const {run, env, work} = await yearBench();
  const facts = (minutes, titles) => JSON.stringify({year: YEAR, whole: true, made: 1, minutes, films: titles, episodes: 0, shows: 0, titles, top: [{id: 'tt0100001', type: 'movie', name: 'Paper Kites', why: 'finished', minutes: 110, n: 1}], downloads: 0});
  run(`INSERT INTO years (hub, person, year, facts, at) VALUES ('h1', 'nora', ${YEAR}, ?, 1), ('h1', 'theo', ${YEAR}, ?, 1), ('h1', 'keji', ${YEAR}, ?, 1)`, [facts(900, 4), facts(200, 3), facts(100, 12)]);
  const held = async ms => work.heldYears((await work.yearsOnHome(env, ms).all()).results);
  // Nora (15 hours) and Keji (12 titles) have a real year; Theo (a little over 3 hours, 3 titles) has none to hold.
  for (const [ms, on] of [[Date.UTC(YEAR, 11, 25, 23, 59), false], [Date.UTC(YEAR, 11, 26, 5), true], [Date.UTC(YEAR + 1, 0, 10, 23, 59), true], [Date.UTC(YEAR + 1, 0, 11, 5), false]]) {
    const got = await held(ms); assert.deepEqual([...got.keys()].sort(), on ? ['h1/keji', 'h1/nora'] : [], new Date(ms).toISOString());
  }
  const review = (await held(Date.UTC(YEAR, 11, 26, 5))).get('h1/nora'), settings = {limit: 'all'}, places = ['right-now', 'for-you-1', 'for-you-2'];
  assert.deepEqual(review, {kind: 'review', key: `review:${YEAR}`, name: `Your ${YEAR}`, type: 'movie', serve: `history_review_${YEAR}`, seed: `review:${YEAR}`, why: {title: `Your ${YEAR}`}});
  // Held in the first place; a pick kept there by hand keeps it, and the year takes the next; taken off Home (its seed left out), none.
  assert.deepEqual(Object.keys(work.stayOf({places, settings, review}, {}, [])), ['right-now']);
  const kept = {kind: 'because', key: 'because:1', name: 'Because', type: 'movie', serve: 'foryou_because_m1', keep: true};
  assert.deepEqual(Object.entries(work.stayOf({places, settings, review}, {'right-now': kept}, [])).map(([place, pick]) => [place, pick.kind]), [['right-now', 'because'], ['for-you-1', 'review']]);
  assert.deepEqual(work.stayOf({places, settings, review}, {}, [`review:${YEAR}`]), {}); assert.deepEqual(work.stayOf({places: [], settings, review}, {}, []), {}, 'no daily row place, no row');
  assert.deepEqual(work.stayOf({places, settings}, {}, []), {}, 'outside the window, nothing held');
  // Sent to the apps as a row of films and shows the hub serves, under any content limit.
  for (const limit of ['all', 'kids']) assert.deepEqual(work.placeCatalog('right-now', {'right-now': review}, limit), {id: `custom.aiohub_rows.all.history_review_${YEAR}`, type: 'all'}, limit);
  run('INSERT INTO rows_keys (id, hub, person) VALUES (?, ?, ?)', [await work.sha('nora-rows-token'), 'h1', 'nora']);
  const answer = await work.rows(env, ['nora-rows-token', 'catalog', 'all', `history_review_${YEAR}.json`]);
  assert.deepEqual((await answer.json()).metas, [{id: 'tt0100001', type: 'movie', name: 'Paper Kites'}]);
  assert.equal((await work.rows(env, ['nora-rows-token', 'catalog', 'movie', `history_review_${YEAR}.json`])).status, 404);
});
test('Your year: one notification on 26 Dec in the evening, hub time, once, only to people with a real year and notifications on', async () => {
  const {run, env, work} = await yearBench(), sent = [], was = globalThis.fetch, real = (minutes, titles) => JSON.stringify({year: YEAR, whole: true, made: 1, minutes, films: titles, episodes: 0, shows: 0, titles, top: [], downloads: 0});
  for (const [id, facts] of [['nora', real(900, 4)], ['theo', real(60, 2)], ['keji', real(700, 3)], ['jonah', real(800, 9)], ['priya', real(1200, 20)]]) run('INSERT INTO years (hub, person, year, facts, at) VALUES (?, ?, ?, ?, 1)', ['h1', id, YEAR, facts]);
  // Jonah's playing is paused; Keji's group is (the rule an app's seat goes by: util.ts, pausedSql).
  run("UPDATE people SET paused = 1 WHERE id = 'jonah'", []); run("INSERT INTO groups (hub, id, name, data, created) VALUES ('h1', 'away', 'Away', '{\"settings\":{},\"paused\":true}', 1)", []); run("UPDATE people SET grp = 'away' WHERE id = 'keji'", []);
  // Devices: Nora's, Theo's, Keji's and Jonah's on; Priya's with "Your year in review" switched off.
  const devices = {};
  for (const id of ['nora', 'theo', 'priya', 'keji', 'jonah']) {
    run('INSERT INTO sessions (id, hub, person, expires) VALUES (?, ?, ?, ?)', [`session-${id}`, 'h1', id, Math.floor(Date.now() / 1000) + 86400]);
    devices[id] = deviceFor(`year-${id}`); await work.keep(env, 'h1', id, `session-${id}`, {endpoint: devices[id].endpoint, ...devices[id].json.keys});
  }
  await work.turnedOff(env, 'session-priya', ['review']);
  await work.keepZone(env, 'h1', 'America/New_York').run();
  globalThis.fetch = async (input, init) => {const url = String(input); if (!url.startsWith('https://fcm.googleapis.com/')) return was(input, init); sent.push({url, body: Buffer.from(init.body)}); return new Response(null, {status: 201});};
  try {
    // 6:30 PM in New York on 26 Dec: not yet. Nothing is looked at before 26 Dec anywhere.
    assert.equal(await work.yearTold(env, Date.UTC(YEAR, 11, 26, 23, 30)), false); assert.equal(await work.yearTold(env, Date.UTC(YEAR, 11, 25, 23, 30)), false); assert.equal(sent.length, 0);
    // 7:05 PM there: Nora's device, once.
    assert.equal(await work.yearTold(env, Date.UTC(YEAR, 11, 27, 0, 5)), true);
    assert.deepEqual(sent.map(one => one.url), ['https://fcm.googleapis.com/fcm/send/year-nora']);
    const note = JSON.parse(opened(sent[0].body, devices.nora).text);
    assert.deepEqual(note, {title: `Your ${YEAR} Is Ready`, body: 'You watched for 15 hours this year.', open: '#/me/activity'}); assert.ok(note.title.length <= 30);
    const told = Object.fromEntries(run('SELECT person, told FROM years', []).results.map(row => [row.person, row.told]));
    assert.deepEqual([told.nora > 0, told.theo, told.keji, told.jonah, told.priya > 0], [true, -1, 0, 0, true]);
    assert.equal(await work.yearTold(env, Date.UTC(YEAR, 11, 27, 1)), false); assert.equal(sent.length, 1, 'once');
    // Keji's group playing again that evening: told then, once.
    run(`UPDATE groups SET data = '{"settings":{}}' WHERE id = 'away'`, []);
    assert.equal(await work.yearTold(env, Date.UTC(YEAR, 11, 27, 2)), true); assert.deepEqual(sent.map(one => one.url).slice(1), ['https://fcm.googleapis.com/fcm/send/year-keji']);
  } finally {globalThis.fetch = was;}
});

/* ---------- "<title> Is Now Available" (worker/available.ts; learned:D-NT-3) ---------- */
test('a film saved before it was out: waited for, never looked up before its day, then one look-up a day through their streams and one notification once it has versions; one out already, one that left, a device with it off: nothing', async () => {
  const {run, env} = await memoryDb(), was = globalThis.fetch, sent = [], looked = [];
  const work = await bundled("export {availableFor, readyDay, availableNote, AVAILABLE} from './worker/available'; export {askFor} from './worker/foryou'; export {keep, turnedOff} from './worker/push'; export {putSecret} from './worker/util';");
  Object.assign(env, {SITE_ORIGIN: 'https://hub.example', TMDB_API: 'https://tmdb.test/3'});
  run("INSERT INTO hubs (id, code, owner, data, created) VALUES ('h1', 'av', 'owner-1', '{\"defaults\":{}}', 1)", []);
  run("INSERT INTO groups (hub, id, name, data, created) VALUES ('h1', 'g', 'Family', '{\"settings\":{}}', 1)", []);
  const DAY = 86400, start = Date.UTC(2027, 1, 1) / 1000, day = n => new Date((start + n * DAY) * 1000).toISOString().slice(0, 10);
  const devices = {};
  for (const id of ['nora', 'theo']) {
    run("INSERT INTO people (hub, id, grp, name, login, data, joined, jf, invite, created) VALUES ('h1', ?, 'g', ?, ?, '{}', 1, ?, ?, 1)", [id, id, id, `jf-${id}`, `inv-${id}`]);
    run('INSERT INTO sessions (id, hub, person, expires) VALUES (?, ?, ?, ?)', [`session-${id}`, 'h1', id, Math.floor(Date.now() / 1000) + 400 * DAY]);
    devices[id] = deviceFor(`available-${id}`); await work.keep(env, 'h1', id, `session-${id}`, {endpoint: devices[id].endpoint, ...devices[id].json.keys});
  }
  // Theo turned "A film you saved is out" off on his one device.
  await work.turnedOff(env, 'session-theo', ['available']);
  // TMDB: Old Harbor out at home long ago; Paper Kites, Glass Road and Low Tide out at home on day 10; Quiet Field with no dates at all.
  const homes = {101: {release_date: '2020-03-01', dates: [['US', 4, '2020-06-01']]}, 102: {release_date: day(-20), dates: [['GB', 3, day(-20)], ['US', 4, day(10)]]},
    103: {release_date: day(-20), dates: [['US', 3, day(-20)], ['US', 4, day(10)]]}, 104: {release_date: day(-20), dates: [['NG', 3, day(-20)], ['NG', 4, day(10)]]}, 105: {release_date: '', dates: []}};
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://fcm.googleapis.com/')) {sent.push({url, body: Buffer.from(init.body)}); return new Response(null, {status: 201});}
    const film = /^https:\/\/tmdb\.test\/3\/movie\/(\d+)\?append_to_response=release_dates/.exec(url);
    if (film && homes[film[1]]) {const one = homes[film[1]]; return Response.json({id: Number(film[1]), release_date: one.release_date, release_dates: {results: one.dates.map(([cc, type, date]) => ({iso_3166_1: cc, release_dates: [{type, release_date: `${date}T00:00:00.000Z`}]}))}});}
    return was(input, init);
  };
  const film = (n, name) => ({id: `tt010000${n}`, type: 'movie', name, tmdb: 100 + n});
  const all = [film(1, 'Old Harbor'), film(2, 'Paper Kites'), film(3, 'Glass Road'), film(4, 'Low Tide'), film(5, 'Quiet Field')];
  // Paper Kites has versions from day 10; Low Tide only from day 12.
  const look = async (hub, person, imdb, at) => {looked.push(`${person} ${imdb}`); return {tt0100002: 3, tt0100004: lookDay >= 12 ? 2 : 0}[imdb] ?? 0;};
  let lookDay = 0;
  const pass = async (person, films, n, whole = true) => {lookDay = n; const ask = work.askFor(env, 'h1', 'tmdb-key', 25), got = await work.availableFor(env, ask, 'h1', person, films, whole, start + n * DAY + 3600, look);
    run("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('h1', ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items", [person, work.AVAILABLE, start + n * DAY, JSON.stringify(got.kept)]);
    return got;};
  try {
    // Ready days by AIOStreams' rule (learned:D-VR-1): the first home day anywhere; a year after the first day with none; any day with no dates.
    assert.equal(work.readyDay({d: '2027-01-01', out: '2027-03-01', x: 0, a: '2027-02-01', n: 3}), Date.UTC(2027, 1, 1) / 1000);
    assert.equal(work.readyDay({d: '2027-01-01', out: '', x: 0, r: {gb: '2026-12-20'}, a: '', n: 1}), Date.UTC(2026, 11, 20) / 1000 + 365 * DAY);
    assert.equal(work.readyDay({d: '', out: '', x: 0, a: '', n: 0}), 1);
    assert.equal(work.readyDay({d: '2027-01-01', out: '2027-03-01', x: 0}), Date.UTC(2027, 2, 1) / 1000, 'an answer kept before 20 Dec: its row home day');
    // Day 0, first seen: only the three not out yet are waited for; nothing is looked up, nobody is told.
    let got = await pass('nora', all, 0);
    assert.deepEqual(Object.fromEntries(Object.entries(got.kept.f).map(([id, one]) => [id, !!one.w])), {tt0100001: false, tt0100002: true, tt0100003: true, tt0100004: true, tt0100005: false});
    assert.deepEqual([looked, sent.length, got.told], [[], 0, []]);
    // Day 9: their day has not come. Still nothing looked up.
    got = await pass('nora', all, 9); assert.deepEqual([looked, sent.length], [[], 0]);
    // Day 10: Glass Road left the watchlist (a whole read): let go, never looked up. Paper Kites has versions: told, once. Low Tide has none yet.
    const left = all.filter(one => one.id !== 'tt0100003');
    got = await pass('nora', left, 10);
    assert.deepEqual(looked, ['nora tt0100002', 'nora tt0100004']); assert.deepEqual(got.told, ['Paper Kites']); assert.equal(got.kept.f.tt0100003, undefined);
    assert.deepEqual(sent.map(one => one.url), ['https://fcm.googleapis.com/fcm/send/available-nora']);
    const note = JSON.parse(opened(sent[0].body, devices.nora).text);
    assert.deepEqual(note, {title: 'Paper Kites Is Now Available', body: 'It was on your watchlist. Play it in any of your apps.', open: '#/me'});
    // Later that day: no second look-up of Low Tide, nothing more sent.
    lookDay = 10; got = await work.availableFor(env, work.askFor(env, 'h1', 'tmdb-key', 25), 'h1', 'nora', left, true, start + 10 * DAY + 7200, look);
    assert.equal(looked.length, 2); assert.equal(sent.length, 1);
    // Day 11: Low Tide looked up again, none yet. Day 12: it has versions: told, once. Paper Kites is never looked up again.
    got = await pass('nora', left, 11); assert.deepEqual(looked.slice(2), ['nora tt0100004']); assert.equal(sent.length, 1);
    got = await pass('nora', left, 12); assert.deepEqual(looked.slice(3), ['nora tt0100004']); assert.deepEqual(got.told, ['Low Tide']); assert.equal(sent.length, 2);
    assert.equal(got.kept.n, 2);
    got = await pass('nora', left, 13); assert.equal(looked.length, 4, 'nothing left to look up'); assert.equal(sent.length, 2);
    // A read that was not whole lets nothing go.
    got = await pass('nora', [], 14, false); assert.equal(Object.keys(got.kept.f).length, 4);
    // Theo: Paper Kites waited for, then found: counted as told, but his only device has it off, so nothing is sent.
    await pass('theo', [film(2, 'Paper Kites')], 0); got = await pass('theo', [film(2, 'Paper Kites')], 10);
    assert.deepEqual(got.told, ['Paper Kites']); assert.equal(sent.length, 2);
  } finally {globalThis.fetch = was;}
});

/* ---------- what Homes show (worker/shown.ts, worker/credits.ts; learned:D-RC-1) ---------- */
test('what a Home listed and opened: a row’s first titles by tag once a day, its loads counted in memory and written at most every half hour; a search, Continue Watching and the other ways told apart, each search its own list; a page opened once in half an hour; never past the day’s writes', {skip: !process.features.typescript}, async () => {
  const {noteShown, noteOpen, titlesIn, tagOf, forgetShown, wayOf, CAP} = await import('../worker/shown.ts');
  // The ways to a title other than a row, by what the app asked.
  const way = (path, query = '') => wayOf(path.toLowerCase(), new URLSearchParams(query));
  assert.deepEqual([way('/Users/u/Items', 'searchTerm=jagun&Recursive=true'), way('/Search/Hints', 'SearchTerm=x'), way('/Items', 'searchTerm='), way('/UserItems/Resume'), way('/Users/u/Items/Resume'),
    way('/Shows/NextUp', 'Limit=20'), way('/Items/a1120100/Similar'), way('/Items', 'PersonIds=p1'), way('/Items', 'GenreIds=g1'), way('/Users/u/Items', 'ParentId=b2aa&Limit=20'), way('/Items/a1120100')],
    ['search', 'search', '', 'continue', 'continue', 'continue', 'similar', 'person', 'browse', '', '']);
  // AIOMetadata's packed ids (worker/here.ts): a film by TMDB id 27205, a show's episode (its show, 1396), a film by IMDb id.
  const pack = (kind, from, id) => `a1${(kind << 4 | from).toString(16)}01${id.toString(16).padStart(12, '0')}0000ffffffffffff`.slice(0, 32);
  const film = pack(1, 2, 27205), episode = pack(4, 2, 1396), imdb = pack(1, 1, 111161);
  assert.deepEqual([tagOf(film), tagOf(episode), tagOf(imdb), tagOf('not-an-id')], ['m27205', 's1396', 'mtt0111161', '']);
  assert.deepEqual(titlesIn(JSON.stringify({Items: [{Id: film}, {Id: episode}, {Id: film}, {Id: 'b2' + '0'.repeat(30)}]})), ['m27205', 's1396']);
  const writes = [], env = {DB: {prepare: sql => ({bind: (...args) => ({sql, args, run: async () => writes.push([sql, args])})}), batch: async list => {for (const one of list) writes.push([one.sql, one.args]);}}};
  forgetShown();
  const seat = {hub: 'h1', person: 'p1', screen: 'tv'}, body = JSON.stringify({Items: [{Id: film}, {Id: episode}]}), at = Date.UTC(2026, 11, 20, 20);
  await noteShown(env, seat, 'B2AA-BB', 0, body, at); await noteShown(env, seat, 'b2aabb', 0, body, at + 60_000); await noteShown(env, seat, 'b2aabb', 0, body, at + 120_000);
  assert.deepEqual(writes.map(([sql]) => /^INSERT (?:OR IGNORE )?INTO (\w+)/.exec(sql)[1]), ['shown_lists', 'shown'], 'two loads in the half hour: counted, not written');
  assert.deepEqual(JSON.parse(writes[0][1][5]), ['m27205', 's1396']); assert.equal(writes[1][1][4], 'b2aabb');
  await noteShown(env, seat, 'b2aabb', 0, body, at + 31 * 60_000);
  assert.equal(writes.at(-1)[1][7], 3, 'the two counted go with the next write');
  writes.length = 0; await noteOpen(env, seat, film, at); await noteOpen(env, seat, film, at + 60_000); await noteOpen(env, seat, 'b2' + '0'.repeat(30), at);
  assert.equal(writes.length, 1); assert.deepEqual(writes[0][1], ['h1', 'p1', 'tv', 'm27205', Math.floor(at / 1000)]);
  // A search's each answer is its own list, under the way's name: two searches in a minute are two writes, the same one again is counted.
  writes.length = 0; const found = JSON.stringify({Items: [{Id: film}]}), more = JSON.stringify({Items: [{Id: episode}, {Id: film}]});
  await noteShown(env, seat, '', 0, found, at, 'search'); await noteShown(env, seat, '', 0, more, at + 30_000, 'search'); await noteShown(env, seat, '', 0, found, at + 60_000, 'search');
  await noteShown(env, seat, '', 0, JSON.stringify({Items: []}), at, 'search');
  assert.deepEqual(writes.filter(([sql]) => sql.startsWith('INSERT INTO shown ')).map(([, args]) => args[4]), ['search', 'search']);
  assert.deepEqual(writes.filter(([sql]) => sql.includes('shown_lists')).map(([, args]) => JSON.parse(args[5])), [['m27205'], ['s1396', 'm27205']]);
  // Past the day's writes for this running copy: nothing more that day.
  forgetShown(); writes.length = 0;
  for (let n = 0; n < CAP + 5; n++) await noteOpen(env, {...seat, screen: `s${n}`}, film, at);
  assert.equal(writes.length, CAP);
  forgetShown();
});
