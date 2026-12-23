// Avatar packs are read from the gallery manifest; AIOHub carries no avatar artwork itself.
export const AVATAR_GALLERY_ORIGIN = 'https://aio-avatars.miraclx.workers.dev';
export const AVATAR_GALLERY_URL = `${AVATAR_GALLERY_ORIGIN}/packs.json`;
export const AVATAR_PACKS_URL = '/api/avatars';
/* Early saved pictures were IDs of the three bundled CC0 presets. The files now live on the gallery, keyed the same way, so old
   profile values keep resolving without rewriting anyone's data. */
export const AVATAR_IDS = new Set<string>(['open-peeps', 'lorelei', 'notionists'].flatMap(pack => ['ada', 'ben', 'chi', 'dee', 'kai', 'zoe', 'max', 'nia'].map(seed => `${pack}-${seed}`)));
export const isAvatarPreset = (value: string) => AVATAR_IDS.has(value);
export const isAvatarUrl = (value: string) => {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\s]/.test(value)) return false;
  try {const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !/^(localhost|\.|\.local)$/i.test(url.hostname) && !url.hostname.endsWith('.local');} catch {return false;}
};
/* A picture value as an image address: a link stays as it is, a legacy preset ID points at the gallery's copy. */
export const avatarImage = (value: string) => isAvatarUrl(value) ? value : `${AVATAR_GALLERY_ORIGIN}/avatars/${encodeURIComponent(value)}.png`;
