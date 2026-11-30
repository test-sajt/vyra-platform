import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registrationAllowed,callsAllowed,releaseConfiguration} from '../src/release.mjs';
import {createApp} from '../src/server.mjs';
import {socketPath,localFetch} from './transport.mjs';
import {auth} from '../src/auth.mjs';
test('release defaults: production signup and calls require explicit opt-in',()=>{
 const prod={NODE_ENV:'production'};
 assert.equal(registrationAllowed(prod),false);assert.equal(callsAllowed(prod),false);
 for(const v of ['false','TRUE','1','']) { assert.equal(registrationAllowed({...prod,VYRA_PUBLIC_SIGNUP:v}),false);assert.equal(callsAllowed({...prod,VYRA_CALLS_ENABLED:v}),false); }
 assert.equal(registrationAllowed({...prod,VYRA_PUBLIC_SIGNUP:'true'}),true);
 assert.equal(callsAllowed({...prod,VYRA_CALLS_ENABLED:'true'}),true);
 assert.equal(registrationAllowed({}),true);assert.equal(callsAllowed({VYRA_CALLS_ENABLED:'false'}),false);
});
test('preflight validates configuration without exposing secret values',()=>{
 const good={NODE_ENV:'production',APP_ORIGIN:'https://app.example.test',SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'secret-test-pub',SUPABASE_SERVICE_ROLE_KEY:'secret-test-service',DATABASE_URL:'postgresql://user:secret-test-password@db.example.test/db',HOST:'0.0.0.0'};
 assert.equal(releaseConfiguration(good).errors.length,0);
 const result=releaseConfiguration({...good,APP_ORIGIN:'https://app.example.test/path',DATABASE_URL:'secret-test-bad',VYRA_PUBLIC_SIGNUP:'true',VYRA_CALLS_ENABLED:'true'});
 assert.equal(result.errors.length,2);assert.ok(result.warnings.some(s=>s.includes('billed')));assert.doesNotMatch(JSON.stringify(result),/secret-test/);
});
test('release health response exposes no configuration and signup gate blocks writes',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 const response=await localFetch('http://localhost/api/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});assert.equal(response.headers.get('cache-control'),'no-store');
 const previous=process.env.NODE_ENV, signup=process.env.VYRA_PUBLIC_SIGNUP;
 try { process.env.NODE_ENV='production';delete process.env.VYRA_PUBLIC_SIGNUP;
  await assert.rejects(auth('signup',{d:{query(){throw Error('unexpected db write');}},b:{}}),e=>e.status===503);
 } finally { if(previous===undefined) delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;if(signup===undefined) delete process.env.VYRA_PUBLIC_SIGNUP;else process.env.VYRA_PUBLIC_SIGNUP=signup; }
});

import {landingPage} from '../public/ui/landing.js';
test('closed registration landing removes signup CTA',()=>{const html=landingPage((en)=>en,()=>'',()=>'',null,false);assert.doesNotMatch(html,/href="#register"/);assert.match(html,/New registrations are temporarily closed/);assert.match(html,/href="#auth"/);});
