// Puts the whole tool into one HTML file that works without a connection.
import esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const run = async o => (await esbuild.build({ bundle: true, minify: true, write: false, logLevel: 'warning', outdir: 'out', ...o })).outputFiles[0].text;
const js = await run({ entryPoints: [join(here, 'app.ts')], format: 'iife', target: 'es2021', loader: { '.png': 'binary', '.jpg': 'binary' } });
const css = await run({ entryPoints: [join(here, 'style.css')], loader: { '.woff2': 'dataurl' } });
const page = readFileSync(join(here, 'page.html'), 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(join(here, 'dist', 'index.html'), page);
console.log(`dist/index.html ${Math.round(page.length / 1024)} KB`);
