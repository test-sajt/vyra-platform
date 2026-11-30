import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
for(const scenario of ['guest','reload','password','oauth','mfa','onboard','suspended','error']) test('startup: '+scenario,()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(new URL('./startup-case.mjs',import.meta.url)),scenario],{encoding:'utf8',timeout:10000});assert.equal(r.status,0,r.stderr||r.stdout||String(r.error));
});
