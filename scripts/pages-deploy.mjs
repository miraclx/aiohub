// Sends the built public site (site/dist) to the Pages project "aiohub": `npm run deploy:site` (branch main) and
// `npm run deploy:site:preview` (branch pilot) run it after build:site. Never from the repo itself: there wrangler finds the hub's own
// wrangler.jsonc and treats the deploy as the hub's Worker. So site/dist is copied into a new folder outside the repo, with no
// wrangler configuration in it or above it (checked here, as wrangler looks for one), and wrangler runs from there.
//
// Usage: node scripts/pages-deploy.mjs <branch>
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), DIST = join(ROOT, 'site', 'dist');
const WRANGLER = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), PROJECT = 'aiohub';
const branch = process.argv[2];
if (!/^[a-z0-9-]+$/.test(branch ?? '')) {console.error('Usage: node scripts/pages-deploy.mjs <branch>   (main, or a preview branch such as pilot)'); process.exit(2);}
if (!existsSync(join(DIST, 'index.html')) || !existsSync(join(DIST, 'docs', 'index.html'))) {console.error('site/dist is not built: npm run build:site first.'); process.exit(1);}

const away = mkdtempSync(join(tmpdir(), 'aiohub-pages-'));
try {
  // Wrangler takes the first wrangler.json, wrangler.jsonc or wrangler.toml in the folder it runs from or any above it.
  for (let at = away; ; at = dirname(at)) {
    const found = ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'].map(name => join(at, name)).find(existsSync);
    if (found) {console.error(`${found} would be read as the deploy's configuration: not deploying.`); process.exit(1);}
    if (dirname(at) === at) break;
  }
  cpSync(DIST, join(away, 'dist'), {recursive: true});
  const run = spawnSync(process.execPath, [WRANGLER, 'pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', branch], {cwd: away, stdio: 'inherit'});
  process.exitCode = run.status ?? 1;
} finally {rmSync(away, {recursive: true, force: true});}
