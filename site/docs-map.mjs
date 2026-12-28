// The docs on the public site (scripts/site.mjs): the sidebar, and the lasting /go/ addresses. Pages are named as a docs page links them,
// from docs/ (`first-day.md`, `../PRIVACY.md`).

// The sidebar, in order: the docs plan's page map (27 Dec, §2), each section under its label and each page under its title. A page whose
// file is not there yet is left out, and a section with none is too, so the sidebar never has an empty slot. The docs home (README.md)
// heads it, above the sections. tests/docs.mjs holds that every docs page people read is here.
export const MAP = [
  {label: 'Start', pages: [
    ['what-it-is.md', 'What AIOHub is'],
    ['why.md', 'Why I built this'],
  ]},
  {label: 'For everyone in a hub', pages: [
    ['first-day.md', 'Your first day'],
    ['shared-screen.md', 'A screen you share'],
    ['your-home.md', 'Your Home'],
    ['playing.md', 'Press play'],
    ['watching-together.md', 'Watch together'],
    ['trakt-and-mdblist.md', 'Trakt and MDBList'],
    ['apps.md', 'Your apps'],
    ['who-sees-what.md', 'Who sees what'],
  ]},
  {label: 'For the manager', pages: [
    ['setup.md', 'Run your own'],
    ['people.md', 'Your people'],
    ['shape-home.md', 'Shape Home'],
    ['sources.md', 'Where it plays from'],
    ['limits.md', 'Limits'],
    ['keep-it-running.md', 'Keep it running'],
    ['configuration.md', 'Site settings'],
  ]},
  {label: 'Look it up', pages: [
    ['features.md', 'Everything it does'],
    ['good-to-know.md', 'Good to know'],
    ['words.md', 'The words'],
    ['../PRIVACY.md', 'Privacy'],
  ]},
];

// Addresses that never change, for anything outside the docs that links into them (a hub above all, which may be months old): /go/<key>
// answers with the page that holds it today. Each key names its page, or several, the first that is there taking it: a page the plan
// renames keeps its key, so a deployed hub's link never breaks.
export const GO = {
  'first-day': ['first-day.md'],
  apps: ['apps.md'],
  setup: ['setup.md'],
  docs: ['README.md'],
  help: ['good-to-know.md'],
  trouble: ['keep-it-running.md', 'running-your-hub.md'],
};

// A page that moved: a title and one line, "This page moved to [Its new name](its-file.md)." (more than one link where it split). It
// stays at its old path so an old link on GitHub still lands; the site sends its address on to the first page it names instead
// (scripts/site.mjs), and tests/docs.mjs leaves it out of the sidebar and the docs home, and holds that no page links to it.
// `text`: the page's Markdown. Gives the files it names, as written, or null for a page of its own.
export function movedTo(text) {
  const body = text.replace(/^# .*\n+/, '').trim();
  if (!/^This page moved to \[/.test(body) || body.includes('\n\n')) return null;
  return [...body.matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => target);
}
