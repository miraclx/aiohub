/* Skip markers for films. An app asks a title's intro and credits times as it opens it (/MediaSegments/{id}, front.ts). A
   person's AIOMetadata asks IntroDB for an episode's, never a film's, so for a film its answer is empty. The hub then asks IntroDB
   itself, by the film's IMDb id alone, and answers with its end credits, shaped as AIOMetadata shapes an episode's. Only ever when the
   server had none: once it has any for a film, they go through untouched and nothing is asked here.
   What IntroDB is sent: GET /segments?imdb_id=tt…&is_movie=true, with a plain user agent. Never who is watching, the hub, a
   key or a cookie. IntroDB takes IMDb ids only, so a film known only by its TMDB id is left as its server answered.
   Kept in film_skips (migration 0046), one row a film for everyone: 30 days when IntroDB had credits, 7 when it had none, 3
   when it failed or took longer than SKIP_WAIT, which leaves the app the server's empty answer rather than keeping it waiting. */
import {type Env, enc, now} from './util';

export const INTRODB = 'https://api.introdb.app';
const SKIP_WAIT = 2000;
const KEEP = {found: 30 * 86400, none: 7 * 86400, failed: 3 * 86400};
export interface Mark {type: 'Outro'; startMs: number; endMs: number}

/* IntroDB's answer for a film, as markers: its end credits as the Outro, read as AIOMetadata reads a span (both ends numbers, the
   end after the start, the start not before 0), and nothing else. IntroDB documents only credits for films; the intro and recap
   rows some films carry are stray (5 of 16 in a sample, Iron Man's inside its credits) and would be false skip buttons, so they
   are left out, as AIOStreams leaves them. Where IntroDB marks a scene after the credits start (`post_credits`), the Outro ends
   where that scene starts, so skipping the credits never skips it (as AIOStreams does). */
export function marksOf(body: Record<string, {start_ms?: unknown; end_ms?: unknown} | null> | null): Mark[] {
  const startMs = Number(body?.outro?.start_ms), endMs = Number(body?.outro?.end_ms), scene = Number(body?.post_credits?.start_ms);
  if (body?.outro == null || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];
  return [{type: 'Outro', startMs: Math.max(0, startMs), endMs: Number.isFinite(scene) && scene > startMs && scene < endMs ? scene : endMs}];
}

/* A film's markers, from film_skips while they are fresh, else from IntroDB (and kept, after the answer). [] for none. */
export async function filmMarks(env: Env, ctx: ExecutionContext, imdb: string): Promise<Mark[]> {
  const row = await env.DB.prepare('SELECT marks, until FROM film_skips WHERE film = ?').bind(imdb).first<{marks: string; until: number}>().catch(() => null);
  if (row && row.until > now()) {try {return JSON.parse(row.marks) as Mark[];} catch {/* asked again below */}}
  let marks: Mark[] = [], result: keyof typeof KEEP = 'failed';
  try {
    const answer = await fetch(`${env.INTRODB_API ?? INTRODB}/segments?${new URLSearchParams({imdb_id: imdb, is_movie: 'true'})}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(SKIP_WAIT)});
    if (answer.status === 200) {marks = marksOf(await answer.json()); result = marks.length ? 'found' : 'none';}
    else if (answer.status === 404) result = 'none';
  } catch {marks = []; result = 'failed';}
  ctx.waitUntil(env.DB.prepare('INSERT INTO film_skips (film, marks, result, until) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (film) DO UPDATE SET marks = excluded.marks, result = excluded.result, until = excluded.until')
    .bind(imdb, JSON.stringify(marks), result, now() + KEEP[result]).run().catch(() => null));
  return marks;
}

const dashed = (hex: string) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
/* The markers as AIOMetadata answers an episode's: each one's Id the MD5 of the title's bare id (32 hex digits, as a packed id is)
   and its kind, both ids in the dashed form it sends, and times in ticks (100 ns). */
export async function segmentsOf(id: string, marks: Mark[]) {
  const bare = id.toLowerCase().replace(/-/g, '');
  return Promise.all(marks.map(async mark => ({
    Id: dashed([...new Uint8Array(await crypto.subtle.digest('MD5', enc.encode(`${bare}|${mark.type}`)))].map(byte => byte.toString(16).padStart(2, '0')).join('')),
    ItemId: dashed(bare), Type: mark.type, StartTicks: Math.round(mark.startMs * 10000), EndTicks: Math.round(mark.endMs * 10000),
  })));
}
