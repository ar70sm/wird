import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
const esbuild = createRequire(import.meta.url)('esbuild');
await esbuild.build({ entryPoints: ['tests/engines.test.ts'], bundle: true, platform: 'node', format: 'esm', outfile: '.test/engines.test.mjs', logLevel: 'error' });
process.exit(spawnSync('node', ['--test', '.test/engines.test.mjs'], { stdio: 'inherit' }).status ?? 1);
