// The docs on the public site: `npm run build:site` runs this after vite has built the landing and the preview into site/dist. The same
// Markdown files GitHub shows (docs/*.md, and PRIVACY.md) become pages at /docs/<name>/, /docs/ (the docs home) and /privacy/, in the
// landing's look (site/base.css with site/docs.css), light or dark as the device is, phone first. vision.md, the developers' pages
// (docs/dev/) and anything else in the repo stay on GitHub, and links to them go there.
//
// Each page: its heading ids from scripts/anchors.mjs (the ones tests/docs.mjs checks links against), its .md links made the site's
// own, its pictures as WebP made here (the repo keeps PNG) with their size and lazy loading, a title and description, a skip link, the
// sidebar (site/docs-map.mjs; a <details> menu on a phone, with no script) and an "On this page" list when it is long. Then a 404 page,
// the search index (Pagefind, over the docs pages alone), and the host's _redirects and _headers: the hub's own (public/, which every
// hub serves unchanged) with the site's lines added. Last, every link in site/dist is followed: a page, file, anchor or /go/ address
// that is not there fails the build.
//
// Usage: node scripts/site.mjs (after vite build --mode site). Reads the repo, writes only into site/dist.
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, normalize, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Marked} from 'marked';
import sharp from 'sharp';
import * as pagefind from 'pagefind';
import {anchorsOf, headingsOf, slugger} from './anchors.mjs';
import {GO, MAP, movedTo} from '../site/docs-map.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), DIST = join(ROOT, 'site', 'dist');
const GITHUB = 'https://github.com/miraclx/aiohub';
// A page this long (in sections) gets its "On this page" list.
const TOC_FROM = 4;
const posix = path => path.split(sep).join('/');
const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/&amp;/g, '&');
const problems = [];

/* ---------- the pages ---------- */
// Every page the site makes, by its file in the repo: its address. A page that moved (site/docs-map.mjs, movedTo) is no page here: its
// address is sent on to where it went (MOVED, in the host's _redirects).
const DOCS = readdirSync(join(ROOT, 'docs')).filter(name => name.endsWith('.md') && name !== 'vision.md').sort();
const urlOf = name => name === 'README.md' ? '/docs/' : `/docs/${name.slice(0, -3)}/`;
const MOVED = new Map(DOCS.map(name => [name, movedTo(readFileSync(join(ROOT, 'docs', name), 'utf8'))]).filter(([, to]) => to));
const PAGES = new Map([
  ...DOCS.filter(name => !MOVED.has(name)).map(name => [`docs/${name}`, urlOf(name)]),
  ['PRIVACY.md', '/privacy/'],
]);
// A docs link's target (from docs/) as a file in the repo.
const fromDocs = target => posix(normalize(join('docs', target)));

// Where a link on `page` (a file in the repo) leads on the site: a page of its own, or the file on GitHub. Records what is not there.
function linkFor(page, target) {
  if (!target || target.startsWith('#') || /^[a-z][\w+.-]*:/i.test(target)) return target;
  // Already the site's own (a picture's link to its full size): the check over site/dist, at the end, follows it.
  if (target.startsWith('/')) return target;
  const [file, anchor] = target.split('#'), path = posix(normalize(join(dirname(page), decodeURIComponent(file))));
  const hash = anchor ? `#${anchor}` : '';
  if (PAGES.has(path)) return PAGES.get(path) + hash;
  if (path.startsWith('..') || !existsSync(join(ROOT, path))) {problems.push(`${page}: ${target} is not there`); return target;}
  if (anchor && path.endsWith('.md') && !anchorsOf(readFileSync(join(ROOT, path), 'utf8')).has(anchor)) problems.push(`${page}: ${target} has no such heading`);
  return `${GITHUB}/${statSync(join(ROOT, path)).isDirectory() ? 'tree' : 'blob'}/main/${path}${hash}`;
}

/* ---------- pictures ---------- */
// Every picture in docs/images, copied in and made WebP, with its size. The shots are taken at 2x (scripts/shots.mjs), so a picture
// with no width of its own shows at half its pixels.
const IMAGES = new Map();
async function pictures() {
  const from = join(ROOT, 'docs', 'images'), to = join(DIST, 'docs', 'images');
  mkdirSync(to, {recursive: true});
  for (const name of readdirSync(from).filter(name => /\.(png|jpe?g)$/i.test(name)).sort()) {
    const file = join(from, name), webp = name.replace(/\.\w+$/, '.webp');
    copyFileSync(file, join(to, name));
    const {width, height} = await sharp(file).metadata();
    await sharp(file).webp({quality: 86, effort: 5}).toFile(join(to, webp));
    IMAGES.set(`docs/images/${name}`, {url: `/docs/images/${name}`, webp: `/docs/images/${webp}`, width, height});
  }
}
const attrsOf = tag => Object.fromEntries([...tag.matchAll(/([a-zA-Z][\w-]*)(?:="([^"]*)")?/g)].slice(1).map(([, name, value]) => [name.toLowerCase(), value ?? '']));
const imageOf = (page, src) => {
  const path = posix(normalize(join(dirname(page), decodeURIComponent(src))));
  const image = IMAGES.get(path);
  if (!image) problems.push(`${page}: the picture ${src} is not there`);
  return image;
};
// One picture, as the site shows it: WebP first for each of its sources, then the PNG, with the picture's size and lazy loading, inside
// a link to the full-size PNG, so a tap on a phone opens it whole (named for a screen reader as the picture's alt, ", full size").
// `sources`: the <source>s a page's own <picture> had (a light version, say).
function picture(page, sources, imgTag) {
  const img = attrsOf(imgTag);
  if (!img.alt?.trim()) problems.push(`${page}: the picture ${img.src} has no alt text`);
  // A picture from elsewhere (the Deploy to Cloudflare button) is left as it is, its size unknown here, and loaded lazily.
  if (/^https:\/\//.test(img.src ?? '')) return imgTag.replace(/^<img\b/, '<img loading="lazy" decoding="async"');
  const image = imageOf(page, img.src ?? '');
  if (!image) return imgTag;
  const width = Number(img.width) || Math.round(image.width / 2), height = Math.round(width * image.height / image.width);
  const out = [];
  for (const source of sources) {
    const own = attrsOf(source), at = imageOf(page, own.srcset ?? '');
    if (!at) continue;
    const media = own.media ? ` media="${own.media}"` : '';
    out.push(`<source type="image/webp"${media} srcset="${at.webp}">`, `<source${media} srcset="${at.url}">`);
  }
  out.push(`<source type="image/webp" srcset="${image.webp}">`);
  out.push(`<img src="${image.url}" alt="${img.alt ?? ''}" width="${width}" height="${height}" loading="lazy" decoding="async">`);
  return `<a class="shot${img.align === 'right' ? ' right' : ''}" href="${image.url}" aria-label="${esc(unesc(img.alt ?? ''))}, full size"><picture>${out.join('')}</picture></a>`;
}
function withPictures(page, html) {
  const marked = [];
  html = html.replace(/<picture\b[^>]*>([\s\S]*?)<\/picture>/g, (whole, inner) => {
    const img = inner.match(/<img\b[^>]*>/)?.[0];
    if (!img) {problems.push(`${page}: a <picture> with no <img>`); return whole;}
    marked.push(picture(page, [...inner.matchAll(/<source\b[^>]*>/g)].map(([tag]) => tag), img));
    return `\u0000${marked.length - 1}\u0000`;
  });
  html = html.replace(/<img\b[^>]*>/g, tag => picture(page, [], tag));
  return html.replace(/\u0000(\d+)\u0000/g, (_, n) => marked[n]);
}

// The landing's pictures (site/index.html names the PNGs in docs/images, so vite's dev server shows them as they are): in the build,
// each becomes the docs' own copy at /docs/images, WebP first and the PNG after, as a docs page has it. Vite's hashed copies are
// then left unused, and go.
function landingPictures() {
  const file = join(DIST, 'index.html'), assets = join(DIST, 'assets');
  let html = readFileSync(file, 'utf8');
  const replaced = new Set();
  const ours = src => {
    const name = src.match(/^\/assets\/(.+)-[\w-]{8}\.png$/)?.[1];
    const image = name && IMAGES.get(`docs/images/${name}.png`);
    if (image) replaced.add(src.slice('/assets/'.length));
    else problems.push(`index.html: the picture ${src} is none of docs/images`);
    return image;
  };
  const sourcesOf = (attrs, srcset) => {
    const image = ours(srcset);
    return image ? `<source type="image/webp" srcset="${image.webp}"${attrs}><source srcset="${image.url}"${attrs}>` : '';
  };
  const withWebp = inner => inner
    .replace(/<source srcset="([^"]+)"([^>]*)>/g, (_, srcset, attrs) => sourcesOf(attrs, srcset))
    .replace(/<img\b([^>]*?)src="(\/assets\/[^"]+\.png)"([^>]*)>/g, (whole, before, src, after) => {
      const image = ours(src);
      return image ? `<source type="image/webp" srcset="${image.webp}"><img${before}src="${image.url}"${after}>` : whole;
    });
  const marked = [];
  html = html.replace(/<picture>([\s\S]*?)<\/picture>/g, (_, inner) => {marked.push(`<picture>${withWebp(inner)}</picture>`); return `\u0000${marked.length - 1}\u0000`;});
  html = html.replace(/<img\b[^>]*src="\/assets\/[^"]+\.png"[^>]*>/g, tag => `<picture>${withWebp(tag)}</picture>`);
  html = html.replace(/\u0000(\d+)\u0000/g, (_, n) => marked[n]);
  writeFileSync(file, html);
  const elsewhere = readdirSync(DIST, {recursive: true}).filter(name => /\.(html|css|js)$/.test(name) && name !== 'index.html').map(name => readFileSync(join(DIST, name), 'utf8')).join('\n');
  for (const name of replaced) if (!elsewhere.includes(name)) rmSync(join(assets, name));
}

/* ---------- one page ---------- */
// A page's Markdown made HTML: its headings with their ids (checked against scripts/anchors.mjs's), "Next:" lines marked, links and
// pictures made the site's. Gives its title, description and sections too.
function render(page) {
  const text = readFileSync(join(ROOT, page), 'utf8'), next = slugger(), ids = [], sections = [];
  let title = '', description = '';
  const marked = new Marked({gfm: true, renderer: {
    heading({tokens, depth, text: words}) {
      const id = next(words), inner = this.parser.parseInline(tokens);
      ids.push(id);
      if (depth === 1 && !title) title = plain(inner);
      if (depth === 2) sections.push({id, words: plain(inner)});
      return `<h${depth} id="${esc(id)}">${inner}</h${depth}>\n`;
    },
    paragraph({tokens}) {
      const inner = this.parser.parseInline(tokens);
      if (!description && title) description = plain(inner);
      return /^Next:/.test(plain(inner)) ? `<p class="next">${inner}</p>\n` : `<p>${inner}</p>\n`;
    },
  }});
  let html = marked.parse(text);
  const theirs = headingsOf(text).map(heading => heading.id);
  if (theirs.join('\n') !== ids.join('\n')) problems.push(`${page}: its headings' ids differ from tests/docs.mjs's (scripts/anchors.mjs): ${theirs.filter(id => !ids.includes(id)).concat(ids.filter(id => !theirs.includes(id))).join(', ')}`);
  html = withPictures(page, html);
  html = symptomTables(html);
  // A <br clear="right"> (GitHub's way to end a picture beside the words) clears the float here with no blank line of its own: a
  // heading after it clears anyway, and the empty paragraph marked wraps it in left a gap.
  html = html.replace(/<p>\s*<br\s+clear="[a-z]+"\s*\/?>\s*<\/p>|<br\s+clear="[a-z]+"\s*\/?>/gi, '<div class="clear"></div>');
  if (page === 'docs/README.md') html = doors(html);
  html = html.replace(/\bhref="([^"]*)"/g, (_, target) => `href="${esc(linkFor(page, unesc(target)))}"`);
  if (!title) problems.push(`${page}: no # heading to be its title`);
  return {html, title, description: clip(description), sections};
}
const plain = html => unesc(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
/* A "Something's wrong?" table (its first column "What you see"), and a side-by-side one such as Your apps' At a glance (its first
   column unnamed): each row's first cell its row's header, and every other cell
   carrying its column's name, so on a phone site/docs.css can stack each row under what was seen. The roles keep it a table for a
   screen reader once the CSS has made its parts blocks (a browser may drop a table's meaning with display: block). */
function symptomTables(html) {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (whole, inner) => {
    const heads = [...inner.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(([, words]) => plain(words));
    if (heads[0] !== 'What you see' && heads[0] !== '') return whole;
    const body = inner
      .replace(/<thead>/, '<thead role="rowgroup">').replace(/<tbody>/, '<tbody role="rowgroup">').replace(/<tr>/g, '<tr role="row">')
      .replace(/<th>/g, '<th role="columnheader">')
      .replace(/<tr role="row">\s*<td>([\s\S]*?)<\/td>/g, (_, cell) => `<tr role="row">\n<th scope="row" role="rowheader">${cell}</th>`)
      .replace(/<tr role="row">([\s\S]*?)<\/tr>/g, (row, cells) => {let n = 0; return `<tr role="row">${cells.replace(/<td>/g, () => `<td role="cell" data-label="${esc(heads[++n] ?? '')}">`)}</tr>`;});
    return `<table class="symptoms" role="table">${body}</table>`;
  });
}
/* The docs home's doors: the paragraphs between its opening one and its first section ("Invited to a hub? …", "Running a hub? …"),
   side by side as two cards from a tablet's width, one above the other on a phone. GitHub shows them as the paragraphs they are. */
function doors(html) {
  const at = html.indexOf('<h2 '), head = html.slice(0, at), paras = [...head.matchAll(/<p>[\s\S]*?<\/p>\n/g)];
  if (at < 0 || paras.length < 3) return html;
  const from = paras[1].index, to = paras.at(-1).index + paras.at(-1)[0].length;
  const cards = paras.slice(1).map(([one]) => one.replace(/^<p>/, '<p class="door">')).join('');
  return `${head.slice(0, from)}<div class="doors">\n${cards}</div>\n${head.slice(to)}${html.slice(at)}`;
}
// A description of at most about 160 characters, cut at a word.
const clip = text => text.length <= 160 ? text : `${text.slice(0, 157).replace(/\s+\S*$/, '')}…`;

/* ---------- the frame around a page ---------- */
// The top bar and the footer are the landing's own (site/index.html), so the two never drift apart.
const LANDING = readFileSync(join(ROOT, 'site', 'index.html'), 'utf8');
const [TOP, FOOT] = [/<header class="top wrap">[\s\S]*?<\/header>/, /<footer class="wrap foot[^"]*">[\s\S]*?<\/footer>/].map(rule => LANDING.match(rule)?.[0]);
if (!TOP || !FOOT) throw new Error('site/index.html: no top bar or footer to share');
// The sidebar: the docs home, then each section of the map with the pages it has today.
function sidebar(current) {
  const link = (url, words) => `<a href="${url}"${url === current ? ' aria-current="page"' : ''}>${esc(words)}</a>`;
  const parts = [link('/docs/', 'AIOHub docs')];
  for (const {label, pages} of MAP) {
    const here = pages.map(([file, words]) => [PAGES.get(fromDocs(file)), words]).filter(([url]) => url);
    if (here.length) parts.push(`<p class="group">${esc(label)}</p>`, ...here.map(([url, words]) => link(url, words)));
  }
  return parts.join('');
}
// Where a page sits in the sidebar, for the phone's menu to say while it is closed: its section and its title.
function placeOf(url) {
  if (url === '/docs/') return {label: '', title: 'AIOHub docs'};
  for (const {label, pages} of MAP) for (const [file, words] of pages) if (PAGES.get(fromDocs(file)) === url) return {label, title: words};
  return null;
}
function frame({url, title, description, body, sections = [], search = true}) {
  // The page's name, for site/docs.css to shape one page alone (page-words): the last part of its address.
  const page = url?.split('/').filter(Boolean).pop();
  const toc = sections.length >= TOC_FROM ? sections.map(({id, words}) => `<li><a href="#${esc(id)}">${esc(words)}</a></li>`).join('') : '';
  if (toc) body = body.replace(/<h2 /, `<details class="toc" data-pagefind-ignore><summary>On this page</summary><ol>${toc}</ol></details>\n<h2 `);
  const box = search ? '<div class="search" role="search"></div>' : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d0e12" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f5f4f0" media="(prefers-color-scheme: light)">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/docs/docs.css">
${search ? '<link rel="stylesheet" href="/docs/pagefind/pagefind-ui.css">\n<script src="/docs/pagefind/pagefind-ui.js" defer></script>\n<script src="/docs/search.js" defer></script>\n' : ''}</head>
<body>
<a class="skip" href="#content">Skip to the page</a>
${TOP}
<div class="docs wrap${toc ? ' has-toc' : ''}">
  <details class="menu"><summary>${menuSummary(url)}</summary>${box}<nav class="pages" aria-label="Docs">${sidebar(url)}</nav></details>
  <aside class="side"><nav class="pages" aria-label="Docs">${sidebar(url)}</nav></aside>
  <main id="content">
    ${search ? '<div class="wide-search">' + box + '</div>' : ''}
    <article class="prose${page ? ` page-${page}` : ''}"${search ? ' data-pagefind-body' : ''}>
${body}    </article>
  </main>
  ${toc ? `<nav class="toc-rail" aria-label="On this page"><p class="group">On this page</p><ol>${toc}</ol></nav>` : ''}
</div>
${FOOT}
</body>
</html>
`;
}

// The phone's menu, closed: the page's section and title beside "Menu", so a reader knows where they are; "Menu" alone elsewhere.
function menuSummary(url) {
  const here = placeOf(url);
  if (!here) return '<span class="where"><span class="title">Menu</span></span>';
  return `<span class="where">${here.label ? `<span class="section">${esc(here.label)}</span>` : ''}<span class="title">${esc(here.title)}</span></span><span class="open">Menu</span>`;
}

/* ---------- the host's files ---------- */
// The hub's _redirects with the /go/ addresses added, each to the first of its pages that is there.
function redirects() {
  const lines = Object.entries(GO).map(([key, files]) => {
    const url = files.map(file => PAGES.get(fromDocs(file))).find(Boolean);
    if (!url) problems.push(`site/docs-map.mjs: /go/${key} names no page that is there (${files.join(', ')})`);
    return `/go/${key} ${url} 302`;
  });
  // A page that moved: its old address, with and without its last slash (the host matches them apart), to the first page it names
  // and its section, if it names one (the host keeps a #section in the address it sends on to).
  const moved = [...MOVED].flatMap(([name, [to]]) => [urlOf(name), urlOf(name).slice(0, -1)].map(from => `${from} ${linkFor(`docs/${name}`, to)} 301`));
  return `${readFileSync(join(ROOT, 'public', '_redirects'), 'utf8').replace(/\n*$/, '\n')}
# The public site's lasting addresses (site/docs-map.mjs, GO; written by scripts/site.mjs): each answers with the page that holds it
# today, for a hub of any age that links here.
${lines.join('\n')}
# Pages that moved (site/docs-map.mjs, movedTo): each old address answers with where it went.
${moved.join('\n')}
`;
}
// The hub's _headers with the docs' content policy: the hub's own with 'wasm-unsafe-eval' added, which the search (Pagefind) needs to
// run its WebAssembly. A rule for /docs/* adds to the one for /*, so the policy /* sets is taken off first.
function headers() {
  const shared = readFileSync(join(ROOT, 'public', '_headers'), 'utf8'), policy = shared.match(/^\s+Content-Security-Policy:\s*(.+)$/m)?.[1];
  if (!policy || !/(^|;\s*)script-src /.test(policy)) {problems.push('public/_headers: no Content-Security-Policy with a script-src to add to'); return shared;}
  const ours = policy.replace(/((?:^|;\s*)script-src [^;]*)/, "$1 'wasm-unsafe-eval'");
  const block = path => `${path}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${ours}`;
  return `${shared.replace(/\n*$/, '\n')}# The docs' pages (scripts/site.mjs): the content policy above with 'wasm-unsafe-eval' added, for the search's WebAssembly. A rule
# here adds to /*, so its policy is taken off first.
${block('/docs/*')}
${block('/privacy/*')}
`;
}

/* ---------- every link in the site, followed ---------- */
function checkSite() {
  const files = (function walk(dir) {return readdirSync(dir).flatMap(name => {const at = join(dir, name); return statSync(at).isDirectory() ? walk(at) : [at];});})(DIST);
  const html = files.filter(file => file.endsWith('.html')), idsOf = new Map();
  const ids = file => {if (!idsOf.has(file)) idsOf.set(file, new Set([...readFileSync(file, 'utf8').matchAll(/\b(?:id|name)="([^"]+)"/g)].map(([, id]) => id))); return idsOf.get(file);};
  const moved = new Map(readFileSync(join(DIST, '_redirects'), 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.trim().split(/\s+/)));
  const fileFor = path => {
    for (let hops = 0; moved.has(path) && hops < 5; hops++) path = moved.get(path).split('#')[0];
    if (/^[a-z]+:/i.test(path)) return path;
    const at = join(DIST, decodeURIComponent(path));
    if (path.endsWith('/')) return existsSync(join(at, 'index.html')) ? join(at, 'index.html') : null;
    if (existsSync(at) && statSync(at).isFile()) return at;
    return existsSync(join(at, 'index.html')) ? join(at, 'index.html') : null;
  };
  for (const file of html) {
    const text = readFileSync(file, 'utf8'), where = posix(relative(DIST, file));
    const targets = [...text.matchAll(/\b(?:href|src)="([^"]*)"/g)].map(([, one]) => one)
      .concat([...text.matchAll(/\bsrcset="([^"]*)"/g)].flatMap(([, set]) => set.split(',').map(part => part.trim().split(/\s+/)[0])));
    for (const raw of targets) {
      const target = unesc(raw);
      if (!target || /^[a-z][\w+.-]*:/i.test(target) || target.startsWith('//')) continue;
      const [path, anchor] = target.split('#');
      if (path && !path.startsWith('/')) {problems.push(`${where}: ${target} is relative; every link in the site starts at /`); continue;}
      const into = path ? fileFor(path) : file;
      if (!into) {problems.push(`${where}: ${target} is not there`); continue;}
      if (anchor && into.endsWith('.html') && !ids(into).has(decodeURIComponent(anchor))) problems.push(`${where}: ${target} has no such anchor`);
    }
  }
}

/* ---------- the build ---------- */
if (!existsSync(join(DIST, 'index.html'))) {console.error('site/dist has no landing page: run vite build --mode site first (npm run build:site).'); process.exit(1);}
await pictures();
landingPictures();
const css = ['base.css', 'docs.css'].map(name => readFileSync(join(ROOT, 'site', name), 'utf8')).join('\n');
writeFileSync(join(DIST, 'docs', 'docs.css'), css);
copyFileSync(join(ROOT, 'site', 'search.js'), join(DIST, 'docs', 'search.js'));
const built = [];
for (const [page, url] of PAGES) {
  const {html, title, description, sections} = render(page);
  const full = url === '/docs/' ? title : url === '/privacy/' ? `${title} · AIOHub` : `${title} · AIOHub docs`;
  const out = frame({url, title: full, description, body: html, sections});
  mkdirSync(join(DIST, url), {recursive: true});
  writeFileSync(join(DIST, url, 'index.html'), out);
  built.push({url, out});
}
writeFileSync(join(DIST, '404.html'), frame({title: 'Nothing here · AIOHub', search: false, description: '',
  body: '<h1 id="nothing-here">Nothing lives at this address</h1>\n<p>The page may have moved, or the address may be cut short. The <a href="/docs/">docs home</a> lists every page, and the <a href="/">home page</a> says what AIOHub is.</p>\n'}));
writeFileSync(join(DIST, '_redirects'), redirects());
writeFileSync(join(DIST, '_headers'), headers());
// The search index, of the docs pages' own words (data-pagefind-body), at the addresses the site gives them.
const {index, errors} = await pagefind.createIndex({});
if (!index) problems.push(`Pagefind: ${errors.join('; ')}`);
else {
  for (const {url, out} of built) {const added = await index.addHTMLFile({url, content: out}); if (added.errors?.length) problems.push(`Pagefind, ${url}: ${added.errors.join('; ')}`);}
  const written = await index.writeFiles({outputPath: join(DIST, 'docs', 'pagefind')});
  if (written.errors?.length) problems.push(`Pagefind: ${written.errors.join('; ')}`);
}
await pagefind.close();
checkSite();
if (problems.length) {for (const line of [...new Set(problems)]) console.error(line); console.error(`The docs site has ${problems.length} problem${problems.length === 1 ? '' : 's'}.`); process.exit(1);}
console.log(`docs: ${built.length} pages, ${IMAGES.size} pictures, search index and the host's files, in site/dist`);
