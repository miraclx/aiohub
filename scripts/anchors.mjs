// Headings' anchors as GitHub makes them, for the two places that need the same ones: the check of the docs (tests/docs.mjs), which
// holds every #anchor a page links to, and the public site (scripts/site.mjs), which gives each heading its id. One function, so the
// two can never disagree about where a link lands.

// Text with code left out (fences and spans), so a path or a word quoted as code is not taken for a link, a claim or a heading.
export const prose = text => text.replace(/^```[\s\S]*?^```/gm, block => block.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, span => ' '.repeat(span.length));
// Fenced code alone left out: a `# comment` line in a fence is no heading, while a heading's own `code` is part of its words.
const unfenced = text => text.replace(/^```[\s\S]*?^```/gm, block => block.replace(/[^\n]/g, ' '));

// A heading's slug: lower case, its tags and link syntax gone, anything but letters, digits, spaces, hyphens and underscores dropped
// (backticks among them), spaces as hyphens.
export const slugOf = heading => heading.replace(/<[^>]+>/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase()
  .replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');

// One page's headings in order, each slug made unique as GitHub does: a repeat gets -1, -2. Call it once per page, heading by heading.
export function slugger() {
  const seen = new Map();
  return heading => {const slug = slugOf(heading), n = seen.get(slug) ?? 0; seen.set(slug, n + 1); return n ? `${slug}-${n}` : slug;};
}

// Every heading of a Markdown page: its level, its words and its anchor.
export function headingsOf(text) {
  const next = slugger();
  return [...unfenced(text).matchAll(/^(#{1,6})\s+(.+?)\s*#*\s*$/gm)].map(([, marks, words]) => ({depth: marks.length, words, id: next(words)}));
}

// Every anchor a link may name on a page: its headings', and any `<a id="…">` (or name) it sets by hand.
export function anchorsOf(text) {
  const anchors = new Set(headingsOf(text).map(heading => heading.id));
  for (const [, id] of text.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(id);
  return anchors;
}
