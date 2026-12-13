// Lists every Home's changed parts, for the manager to read through once after Homes were turned into their changes (13 Dec 2026;
// learned:D-HM-1; worker/homes.ts): the hub's against the starting Home, each group's against the hub's, each person's against their
// group's; and each level's kinds of pick placed there. A Home kept whole until then is read here as the hub reads it until it is kept
// as its changes, which is the same. Some parts nobody chose may show as changed (a copy kept a place or a name from before a change
// above): each can be reset on its own pill on the site. Read-only: it reads what it is given and prints, nothing else.
//
// Usage: node scripts/homes.mjs [file]   (reads stdin without a file)
// Its input is the answer, as JSON, of this read of the database (wrangler d1 execute DB --remote --json --command "…"). Only each
// level's Home and settings are read, never a key or an address:
//   SELECT 'hub' AS level, id AS hub, '' AS id, '' AS name, '' AS grp, json_object('rows', json_extract(data, '$.rows'), 'home', json_extract(data, '$.home'), 'defaults', json_extract(data, '$.defaults'), 'serverName', json_extract(data, '$.serverName')) AS data FROM hubs
//   UNION ALL SELECT 'group', hub, id, name, '', json_object('rows', json_extract(data, '$.rows'), 'home', json_extract(data, '$.home'), 'settings', json_extract(data, '$.settings')) FROM groups
//   UNION ALL SELECT 'person', hub, id, name, grp, json_object('rows', json_extract(data, '$.rows'), 'home', json_extract(data, '$.home'), 'picks', json_extract(data, '$.picks'), 'settings', json_extract(data, '$.settings'), 'trakt', json_extract(data, '$.trakt'), 'lists', json_extract(data, '$.lists')) FROM people
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const out = await build({entryPoints: [new URL('../src/data.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false, logLevel: 'silent', loader: {'.json': 'json'}});
const data = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const given = JSON.parse(readFileSync(process.argv[2] ?? 0, 'utf8'));
// The database's answer (a list of results, each with its rows), or the rows themselves.
const rows = (Array.isArray(given) ? given : [given]).flatMap(item => Array.isArray(item?.results) ? item.results : [item]).map(row => ({...row, data: typeof row.data === 'string' ? JSON.parse(row.data) : row.data ?? {}}));
const parsed = level => Object.fromEntries(Object.entries(level).map(([key, value]) => [key, typeof value === 'string' && /^[[{]/.test(value) ? JSON.parse(value) : value]));
const kinds = (places, above) => places.map(place => `kind “${data.FOR_YOU_KINDS.find(kind => kind.id === place.id)?.title ?? place.id}”: placed ${place.after === null ? 'first' : `after “${data.FOR_YOU_KINDS.find(kind => kind.id === place.after)?.title ?? place.after}”`}`).filter(() => above.length);
const say = (name, lines) => console.log(lines.length ? `${name}\n${lines.map(line => `  ${line}`).join('\n')}` : `${name}: follows wholly`);
const hubs = rows.filter(row => row.level === 'hub');
hubs.forEach((top, n) => {
  const hub = parsed(top.data), defaults = {...data.defaultSettings(), ...hub.defaults}, start = data.START(), hubRows = data.hubHome(hub), hubOrder = data.orderAt([defaults]);
  console.log(`\n== Hub ${n + 1}${hub.serverName ? ` (${hub.serverName})` : ''} ==`);
  say('The hub’s Home, against the starting Home', [...data.changedParts(data.changesFrom(hub, start), start), ...kinds(data.placesFrom(defaults, data.PICK_ORDER), data.PICK_ORDER)]);
  const groups = rows.filter(row => row.level === 'group' && row.hub === top.hub).map(row => ({...row, data: parsed(row.data)}));
  for (const group of groups) {
    const kids = data.settingsOf(defaults, group.data.settings).limit === 'kids', base = data.withKids(hubRows, kids);
    say(`Group ${group.name}, against the hub’s`, [...data.changedParts(data.changesFrom(group.data, base, {kids}), base), ...kinds(data.placesFrom(group.data.settings, hubOrder), hubOrder)]);
  }
  for (const person of rows.filter(row => row.level === 'person' && row.hub === top.hub).map(row => ({...row, data: parsed(row.data)}))) {
    const group = groups.find(item => item.id === person.grp), settings = data.settingsOf(defaults, group?.data.settings, person.data.settings), kids = settings.limit === 'kids';
    const base = data.withKids(data.groupHome(group?.data, hubRows, data.settingsOf(defaults, group?.data.settings).limit === 'kids'), kids), order = data.settingsOf(defaults, group?.data.settings).forYouOrder;
    const changes = data.changesFrom(person.data, base, {kids, own: true, has: {trakt: !!person.data.trakt, lists: !!person.data.lists, watched: false}, shares: []});
    say(`${person.name}, against ${group ? `${group.name}’s` : 'the hub’s'}`, [...data.changedParts(changes, base), ...kinds(data.placesFrom(person.data.settings, order), order)]);
  }
});
if (!hubs.length) console.log('No hub in what was given.');
