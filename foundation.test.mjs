import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { database, one } from '../src/core.mjs';

test('canonical source layout and safe configuration template', async () => {
  const root = await readdir(new URL('../', import.meta.url));
  for (const f of ['server.mjs','core.mjs','chat.mjs','integrations.mjs','turn.mjs','start.js','social.js','settings.js','messages.js','studio.js','ringtone.js','sw.js','platform.test.mjs','push-worker.test.mjs']) assert.ok(!root.includes(f), `Inactive duplicate: ${f}`);
  // A browser upload to an existing 4.1 repository cannot remove its root copy.
  // It must match the authoritative SQL byte for byte and is never executed.
  if(root.includes('007_incoming_calls.sql')){
    const read=f=>readFile(new URL('../'+f, import.meta.url));
    assert.deepEqual(await read('007_incoming_calls.sql'),await read('migrations/007_incoming_calls.sql'));
  }
  const template = await readFile(new URL('../env.example',import.meta.url),'utf8');
  for (const name of ['DATABASE_URL','RECRUITMENT_EMAIL','SUPABASE_SERVICE_ROLE_KEY','B2_SECRET_ACCESS_KEY','R2_SECRET_ACCESS_KEY','RESEND_API_KEY','CLOUDFLARE_TURN_API_TOKEN','CLOUDFLARE_ANALYTICS_API_TOKEN','VAPID_PRIVATE_KEY','TURN_SECRET','TURN_BILLING_DAY']) assert.match(template,new RegExp(`^${name}=$`,'m'));
  assert.match(template,/^VYRA_CALLS_ENABLED=false$/m);
  const sql = await readdir(new URL('../migrations/',import.meta.url));
  assert.deepEqual(sql.filter(f=>f.endsWith('.sql')).sort().map(f=>f.slice(0,3)),Array.from({length:22},(_,i)=>String(i+1).padStart(3,'0')));
});

test('local database backup restores data and migration history', async () => {
  assert.ok(!process.env.DATABASE_URL, 'Run this test only with an isolated local database');
  const tmp = await mkdtemp(join(tmpdir(),'vyra-restore-'));
  let db;
  try {
    const original = join(tmp,'original'), backup = join(tmp,'backup');
    db = await database(original);
    await db.exec('CREATE TABLE foundation_restore_probe (value text NOT NULL)');
    await db.query('INSERT INTO foundation_restore_probe VALUES ($1)', ['restore-ok']);
    await db.close(); db = undefined;
    await cp(original,backup,{recursive:true});
    db = await database(backup);
    assert.equal((await one(db,'SELECT value FROM foundation_restore_probe')).value,'restore-ok');
    assert.equal(Number((await one(db,'SELECT count(*) AS n FROM vyra_migrations' )).n),22);
  } finally {
    if(db) await db.close();
    await rm(tmp,{recursive:true,force:true});
  }
});
