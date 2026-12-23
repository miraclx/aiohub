// Curated CC0 character pack generated from DiceBear 11.x (Open Peeps, Lorelei, Notionists).
export const AVATAR_GALLERY_URL = 'https://aio-avatars.miraclx.workers.dev/packs.json';
export const AVATAR_PACKS_URL = '/api/avatars';
export const AVATAR_PRESETS = [
  {
    "id": "open-peeps-ada",
    "label": "Open Peeps · Ada",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-ben",
    "label": "Open Peeps · Ben",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-chi",
    "label": "Open Peeps · Chi",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-dee",
    "label": "Open Peeps · Dee",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-kai",
    "label": "Open Peeps · Kai",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-zoe",
    "label": "Open Peeps · Zoe",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-max",
    "label": "Open Peeps · Max",
    "pack": "Open Peeps"
  },
  {
    "id": "open-peeps-nia",
    "label": "Open Peeps · Nia",
    "pack": "Open Peeps"
  },
  {
    "id": "lorelei-ada",
    "label": "Lorelei · Ada",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-ben",
    "label": "Lorelei · Ben",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-chi",
    "label": "Lorelei · Chi",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-dee",
    "label": "Lorelei · Dee",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-kai",
    "label": "Lorelei · Kai",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-zoe",
    "label": "Lorelei · Zoe",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-max",
    "label": "Lorelei · Max",
    "pack": "Lorelei"
  },
  {
    "id": "lorelei-nia",
    "label": "Lorelei · Nia",
    "pack": "Lorelei"
  },
  {
    "id": "notionists-ada",
    "label": "Notionists · Ada",
    "pack": "Notionists"
  },
  {
    "id": "notionists-ben",
    "label": "Notionists · Ben",
    "pack": "Notionists"
  },
  {
    "id": "notionists-chi",
    "label": "Notionists · Chi",
    "pack": "Notionists"
  },
  {
    "id": "notionists-dee",
    "label": "Notionists · Dee",
    "pack": "Notionists"
  },
  {
    "id": "notionists-kai",
    "label": "Notionists · Kai",
    "pack": "Notionists"
  },
  {
    "id": "notionists-zoe",
    "label": "Notionists · Zoe",
    "pack": "Notionists"
  },
  {
    "id": "notionists-max",
    "label": "Notionists · Max",
    "pack": "Notionists"
  },
  {
    "id": "notionists-nia",
    "label": "Notionists · Nia",
    "pack": "Notionists"
  }
] as const;
export const AVATAR_IDS = new Set<string>(AVATAR_PRESETS.map(item => item.id));
export const isAvatarPreset = (value: string) => AVATAR_IDS.has(value);
export const isAvatarUrl = (value: string) => {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\s]/.test(value)) return false;
  try {const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !/^(localhost|\.|\.local)$/i.test(url.hostname) && !url.hostname.endsWith('.local');} catch {return false;}
};
