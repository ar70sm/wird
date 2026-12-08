// بناء ثابت: esbuild للشيفرة و Tailwind للأنماط، ثم توليد Service Worker
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const { compile } = require('tailwindcss');
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await esbuild.build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'iife', jsx: 'automatic', target: 'es2020', outfile: 'dist/app.js', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'linked' });
const tw = dirname(require.resolve('tailwindcss/package.json'));
const compiler = await compile(await readFile('src/app.css', 'utf8'), {
  base: process.cwd(),
  loadStylesheet: async id => { const path = join(tw, id === 'tailwindcss' ? 'index.css' : id); return { path, base: tw, content: await readFile(path, 'utf8') }; },
});
const files = (await readdir('src', { recursive: true })).filter(f => /\.tsx?$/.test(f));
const tokens = new Set();
for (const f of files) for (const t of (await readFile(join('src', f), 'utf8')).split(/[\s"'`{}<>=;,]+/)) if (t) tokens.add(t);
await writeFile('dist/app.css', compiler.build([...tokens]));
const assets = (await readdir('dist', { recursive: true, withFileTypes: true })).filter(e => e.isFile()).map(e => join(e.parentPath, e.name).slice('dist/'.length)).sort();
const hash = createHash('sha256');
for (const f of assets) hash.update(await readFile(join('dist', f)));
const sw = (await readFile('scripts/sw.template.js', 'utf8'))
  .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['./', ...assets.map(f => `./${f}`)]));
await writeFile('dist/sw.js', sw);
console.log('dist/:', assets.join(' '));
