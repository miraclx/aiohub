import {defineConfig} from 'vite';
import {resolve} from 'node:path';

const here = import.meta.dirname;
export default defineConfig(({mode}) => mode === 'site' ? {
  // The public site (`npm run build:site`, into site/dist): the landing page (site/index.html) and the preview (site/preview/), plain
  // files with no hub behind them, for a static host. The preview is the same site with its pretend hub always on (src/data.ts,
  // SAMPLE); public/ comes along whole, as the preview shows its pictures (/art) and the host reads _headers and _redirects.
  root: resolve(here, 'site'), publicDir: resolve(here, 'public'),
  build: {outDir: 'dist', emptyOutDir: true, rolldownOptions: {input: {landing: resolve(here, 'site/index.html'), preview: resolve(here, 'site/preview/index.html')}}},
} : {
  // One file for the site. The preview's pretend hub (src/sample, loaded only for an address ending in ?sample) is the one other.
  build: {outDir: 'dist', emptyOutDir: true, cssCodeSplit: false, rolldownOptions: {output: {entryFileNames: 'app.js', chunkFileNames: 'sample-[name].js', assetFileNames: a => a.names?.some(n => n.endsWith('.css')) ? 'styles.css' : '[name][extname]'}}},
});
