// Avatar packs are read from the gallery manifest; AIOHub carries no avatar artwork itself.
export const AVATAR_GALLERY_ORIGIN = 'https://aio-avatars.miraclx.workers.dev';
export const AVATAR_GALLERY_URL = `${AVATAR_GALLERY_ORIGIN}/packs.json`;
export const AVATAR_PACKS_URL = '/api/avatars';
/* Early saved pictures were IDs of three DiceBear CC0 styles and eight seeds. Resolve them straight to DiceBear so old saved
   profile values keep working without any hosted copies. */
const LEGACY_STYLES = ['open-peeps', 'lorelei', 'notionists'], LEGACY_SEEDS = {ada: 'Ada', ben: 'Ben', chi: 'Chi', dee: 'Dee', kai: 'Kai', zoe: 'Zoe', max: 'Max', nia: 'Nia'};
export const AVATAR_IDS = new Set<string>(LEGACY_STYLES.flatMap(style => Object.keys(LEGACY_SEEDS).map(seed => `${style}-${seed}`)));
export const isAvatarPreset = (value: string) => AVATAR_IDS.has(value);
export const isAvatarUrl = (value: string) => {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\s]/.test(value)) return false;
  try {const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !/^(localhost|\.|\.local)$/i.test(url.hostname) && !url.hostname.endsWith('.local');} catch {return false;}
};
/* A picture value as an image address: a link stays as it is, a legacy preset ID maps to its DiceBear PNG. */
export const avatarImage = (value: string) => {
  if (isAvatarUrl(value)) return value;
  const found = /^(open-peeps|lorelei|notionists)-([a-z]+)$/.exec(value);
  if (found && Object.hasOwn(LEGACY_SEEDS, found[2])) return `https://api.dicebear.com/11.x/${found[1]}/png?seed=${LEGACY_SEEDS[found[2] as keyof typeof LEGACY_SEEDS]}&size=128`;
  return value;
};
