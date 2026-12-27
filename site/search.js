// The docs' search box (scripts/site.mjs copies this to /docs/search.js): Pagefind's own (pagefind-ui.js, loaded before this), in each
// place a page has for it: the menu on a phone, above the page on a wider screen. Its index is built with the site, so a search asks
// no server; without scripts the box is simply not there. The index holds each page's whole address (/docs/playing/), so the results are
// put under / (`baseUrl`), never under where the index sits (/docs/pagefind/), which would make them /docs/docs/playing/.
/* global PagefindUI */
for (const element of document.querySelectorAll('.search')) {
  new PagefindUI({element, baseUrl: '/', showSubResults: true, showImages: false, translations: {placeholder: 'Search the docs'}});
}
