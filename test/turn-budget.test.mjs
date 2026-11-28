import {test} from 'node:test';
import assert from 'node:assert/strict';
import {database,one} from '../src/core.mjs';
import {budgetPeriod,createTurnBudget,WARN_BYTES,STOP_BYTES} from '../src/turn-budget.mjs';
const env={CLOUDFLARE_TURN_KEY_ID:'a'.repeat(32),CLOUDFLARE_TURN_API_TOKEN:'turn-secret',CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),CLOUDFLARE_ANALYTICS_API_TOKEN:'read-only',TURN_BILLING_DAY:'27',VYRA_CALLS_ENABLED:'true'};
test('billing boundary retains old period on renewal date, including year boundary',()=>{
 assert.deepEqual(budgetPeriod(new Date('2027-01-27T23:59:00Z'),27),{period:'2026-12-27',from:'2026-12-26',to:'2027-01-27'});
 assert.equal(budgetPeriod(new Date('2027-01-28T00:00:00Z'),27).period,'2027-01-27');
 assert.throws(()=>budgetPeriod(new Date(),''));
});
test('persistent budget latch, failed analytics, credential revocation and safe reset',async t=>{
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 const db=await database('memory://');t.after(async()=>{await db.close();for(const [k,v] of Object.entries(old))v===undefined?delete process.env[k]:process.env[k]=v;});
 let time=new Date('2026-11-28T12:00:00Z'), usage=1000, failure=false, generated=0, revoked=0;
 const analyticsFetch=async(url,opts)=>{assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(opts.headers.Authorization,'Bearer read-only');assert.match(JSON.parse(opts.body).query,/callsTurnUsageAdaptiveGroups\(limit: 1/);return failure?Response.json({errors:[{message:'mock failure'}]}):Response.json({data:{viewer:{accounts:[{callsTurnUsageAdaptiveGroups:[{sum:{egressBytes:usage}}]}]}}});};
 const turnFetch=async(url,opts)=>{assert.equal(opts.headers.Authorization,'Bearer turn-secret');if(url.endsWith('/revoke')){revoked++;return new Response(null,{status:204});}generated++;return Response.json({iceServers:[{urls:['turn:turn.cloudflare.com:3478?transport=udp'],username:'u'+generated,credential:'ephemeral'}]});};
 const make=()=>createTurnBudget(db,{analyticsFetch,turnFetch,now:()=>time});let budget=make();
 delete process.env.CLOUDFLARE_ANALYTICS_API_TOKEN;
 assert.equal((await budget.status()).status,'unconfigured');await assert.rejects(budget.issue('user'),{status:503});assert.equal(generated,0);
 process.env.CLOUDFLARE_ANALYTICS_API_TOKEN=env.CLOUDFLARE_ANALYTICS_API_TOKEN;
 failure=true;assert.equal((await budget.status(true)).status,'unavailable');await assert.rejects(budget.issue('user'),{status:503});
 failure=false;assert.equal((await budget.status(true)).status,'ok');await budget.issue('user');assert.equal(generated,1);assert.equal(Number((await one(db,'SELECT count(*) n FROM turn_budget_credentials')).n),1);
 usage=WARN_BYTES;assert.equal((await budget.status(true)).status,'warning');
 usage=STOP_BYTES;time=new Date(time.getTime()+46000);await budget.poll();assert.equal(revoked,1);assert.equal((await budget.status()).status,'limit');assert.equal(Number((await one(db,'SELECT count(*) n FROM turn_budget_credentials')).n),0);
 usage=0;budget=make();assert.equal((await budget.status(true)).status,'limit');await assert.rejects(budget.issue('user'),{status:503});assert.equal(generated,1);
 time=new Date('2026-12-27T22:00:00Z');assert.equal((await budget.status()).status,'limit');time=new Date('2026-12-28T00:00:00Z');assert.equal((await budget.status()).status,'ok');await budget.issue('user');assert.equal(generated,2);
 failure=true;time=new Date(time.getTime()+46000);await budget.poll();assert.equal(revoked,2);assert.equal((await budget.status()).status,'unavailable');
});
