import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const here = import.meta.dirname;
// The AIO Sleeve version the hub hands out, from the first line of its pinned copy (worker/sleeve.ts, VERSION), for the preview's
// Hub, General (src/sample/fake.ts): it shows the version this hub serves, whenever the sample was recorded.
const define = {SLEEVE_VERSION: JSON.stringify(/^\/\*\s*aio-sleeve (v[\w.+-]+):/.exec(readFileSync(resolve(here, 'worker/sleeve.css'), 'utf8'))?.[1] ?? 'local')};
export default defineConfig(({mode}) => mode === 'site' ? {
  // The public site (`npm run build:site`, into site/dist): the landing page (site/index.html) and the preview (site/preview/), plain
  // files with no hub behind them, for a static host. The preview is the same site with its pretend hub always on (src/data.ts,
  // SAMPLE); public/ comes along whole, as the preview shows its pictures (/art) and the host reads _headers and _redirects.
  root: resolve(here, 'site'), publicDir: resolve(here, 'public'), define,
  build: {outDir: 'dist', emptyOutDir: true, rolldownOptions: {input: {landing: resolve(here, 'site/index.html'), preview: resolve(here, 'site/preview/index.html')}}},
} : {
  // One file for the site. The preview's pretend hub (src/sample, loaded only for an address ending in ?sample) is the one other.
  define,
  build: {outDir: 'dist', emptyOutDir: true, cssCodeSplit: false, rolldownOptions: {output: {entryFileNames: 'app.js', chunkFileNames: 'sample-[name].js', assetFileNames: a => a.names?.some(n => n.endsWith('.css')) ? 'styles.css' : '[name][extname]'}}},
});
