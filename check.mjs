import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dirs = ['src','public/ui','scripts','test'];
let count = 0;
for (const dir of dirs) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(mjs|js)$/.test(entry.name) || entry.name === 'supabase.js') continue;
    const file = join(dir, entry.name);
    const result = spawnSync(process.execPath, ['--check', file], {stdio:'inherit'});
    if (result.status !== 0) process.exit(1);
    count++;
  }
}
const sw = spawnSync(process.execPath, ['--check', 'public/sw.js'], {stdio:'inherit'});
if (sw.status !== 0) process.exit(1);
count++;
const pkg = JSON.parse(await readFile('package.json','utf8'));
const lock = JSON.parse(await readFile('package-lock.json','utf8'));
assert.equal(pkg.version, lock.version);
assert.equal(pkg.version, lock.packages[''].version);
assert.deepEqual(pkg.dependencies, lock.packages[''].dependencies);
assert.deepEqual(pkg.engines, lock.packages[''].engines);
for(const entry of Object.values(lock.packages)){
  if(!entry.resolved)continue;
  assert.ok(entry.resolved.startsWith('file:vendor/'), 'Expected a bundled dependency');
  const archive=await readFile(entry.resolved.slice(5));
  assert.equal('sha512-'+createHash('sha512').update(archive).digest('base64'),entry.integrity,'Bundled file integrity: '+entry.resolved);
}
await import('pg');
await import('@electric-sql/pglite');
console.log(`Syntax checks: ${count} modules; package and lock metadata consistent.`);
