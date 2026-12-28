// Avatar packs are read from gallery manifests. AIOHub carries no avatar artwork itself and accepts only https image URLs.
export const AVATAR_GALLERY_ORIGIN = 'https://aio-avatars.miraclx.workers.dev';
// The gallery's own page, for any link a person reads as "the gallery". The manifest below is only ever fetched.
export const AVATAR_GALLERY_PAGE = `${AVATAR_GALLERY_ORIGIN}/`;
export const AVATAR_GALLERY_URL = `${AVATAR_GALLERY_ORIGIN}/packs.json`;
// The default gallery's own name, as its manifest gives it: a source not read yet (and the preview, which reads nothing) is named by it.
export const AVATAR_GALLERY_NAME = 'AIO Avatars';
export const AVATAR_PACKS_URL = '/api/avatars';
/* A hub's avatar sources: an ordered list of manifest addresses (Hub, General). A new hub, and one that never chose, has the default
   gallery alone; the list may also be empty. At most AVATAR_SOURCES_MAX. Each manifest is read to AVATAR_MANIFEST_MAX bytes at most
   (worker/api.ts, the avatars route): the default gallery's is about 610 KB (100 packs, 3,643 pictures, Dec 2026) and grows, so 4 MB
   leaves over six times that, and still bounds what one read holds in the Worker's memory and a phone has to parse. learned:D-PX-2. */
export const AVATAR_SOURCES_MAX = 10;
export const AVATAR_MANIFEST_MAX = 4 * 1024 * 1024;
export const isAvatarUrl = (value: string) => {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\s]/.test(value)) return false;
  try {const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !/^(localhost|\.|\.local)$/i.test(url.hostname) && !url.hostname.endsWith('.local');} catch {return false;}
};

export interface PackItem {id?: string; name: string; url: string; category?: string; file?: string}
/* `from`: where the pack came from, its manifest's own name or else its host (sourceLabel). */
export interface AvatarPack {id: string; name: string; source?: string; shape?: string; credit?: string; creditUrl?: string; license?: string; items: PackItem[]; from: string}
export interface ReadManifest {name: string; packs: AvatarPack[]}

/* An address as a person reads it: its host, without a leading www. */
export const hostLabel = (address: string) => {try {return new URL(address).hostname.replace(/^www\./, '');} catch {return address;}};
/* Where a pack came from, said on the Picture sheet: the manifest's own name if it has one, else its host. */
export const sourceLabel = (address: string, name?: string) => name?.trim() || (address === AVATAR_GALLERY_URL ? AVATAR_GALLERY_NAME : hostLabel(address));

const text = (value: unknown, most: number) => typeof value === 'string' ? value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, most) : '';
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
/* One manifest's text as packs, or null when it can't be used: not JSON, no `packs` list, or no pack in it with an id, a name and at
   least one https picture. Anything else in it that is malformed (a pack or picture without what it needs) is left out, never thrown
   on, so one bad manifest can't break the Picture sheet. A pack id seen twice in one manifest keeps its first. */
export function readManifest(body: string, address: string): ReadManifest | null {
  let parsed: unknown;
  try {parsed = JSON.parse(body);} catch {return null;}
  const top = record(parsed);
  if (!top || !Array.isArray(top.packs)) return null;
  const name = text(top.name, 80) || text(top.title, 80), from = sourceLabel(address, name), seen = new Set<string>(), packs: AvatarPack[] = [];
  for (const raw of top.packs) {
    const pack = record(raw), id = text(pack?.id, 120), title = text(pack?.name, 120);
    if (!pack || !id || !title || seen.has(id) || !Array.isArray(pack.items)) continue;
    const items: PackItem[] = [];
    for (const one of pack.items) {
      const item = record(one), url = typeof item?.url === 'string' ? item.url.trim() : '';
      if (!item || !isAvatarUrl(url)) continue;
      const itemId = text(item.id, 120), file = text(item.file, 240), category = text(item.category, 60);
      items.push({name: text(item.name, 120) || itemId || 'Picture', url, ...(itemId ? {id: itemId} : {}), ...(category ? {category} : {}), ...(file ? {file} : {})});
    }
    if (!items.length) continue;
    seen.add(id);
    const extra = Object.fromEntries((['source', 'shape', 'credit', 'license'] as const).map(key => [key, text(pack[key], 240)]).filter(([, value]) => value));
    const creditUrl = typeof pack.creditUrl === 'string' && isAvatarUrl(pack.creditUrl.trim()) ? pack.creditUrl.trim() : '';
    packs.push({id, name: title, ...extra, ...(creditUrl ? {creditUrl} : {}), items, from});
  }
  return packs.length ? {name, packs} : null;
}
/* Every source's packs as one list, in the hub's order: a pack whose id came earlier is left out (the first source wins), and each
   source that couldn't be read (`manifest` null) is named in `failed`, by its host, while the rest still show. `read`: how many were. */
export function mergePacks(sources: {url: string; manifest: ReadManifest | null}[]): {packs: AvatarPack[]; failed: string[]; read: number} {
  const seen = new Set<string>(), packs: AvatarPack[] = [], failed: string[] = [];
  for (const {url, manifest} of sources) {
    if (!manifest) {failed.push(hostLabel(url)); continue;}
    for (const pack of manifest.packs) if (!seen.has(pack.id)) {seen.add(pack.id); packs.push(pack);}
  }
  return {packs, failed, read: sources.length - failed.length};
}
/* The one line the Picture sheet says for the sources it couldn't read ('' for none). */
export function unreadLine(failed: string[]) {
  if (!failed.length) return '';
  const names = failed.length === 1 ? failed[0] : `${failed.slice(0, -1).join(', ')} and ${failed.at(-1)}`;
  return `Couldn’t read the packs from ${names} just now.`;
}
