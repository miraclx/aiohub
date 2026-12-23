// Avatar packs are read from a gallery manifest. AIOHub carries no avatar artwork itself and accepts only https image URLs.
export const AVATAR_GALLERY_ORIGIN = 'https://aio-avatars.miraclx.workers.dev';
export const AVATAR_GALLERY_URL = `${AVATAR_GALLERY_ORIGIN}/packs.json`;
export const AVATAR_PACKS_URL = '/api/avatars';
export const isAvatarUrl = (value: string) => {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\s]/.test(value)) return false;
  try {const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !/^(localhost|\.|\.local)$/i.test(url.hostname) && !url.hostname.endsWith('.local');} catch {return false;}
};
