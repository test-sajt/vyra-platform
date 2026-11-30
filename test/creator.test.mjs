import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,digest,one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Creator Studio: private metrics, consent, Pioneer visibility and safe Spotlight',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 async function user(name,teen=false,priv=false,kind='creator'){const id=uuid(),token=uuid();await app.db.query('INSERT INTO profiles(id,username,name,teen,private,kind) VALUES($1,$2,$2,$3,$4,$5)',[id,name,teen,teen||priv,kind]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);return {id,cookie:cookieName+'='+token};}
 async function api(action,b,u,status=200){const r=await localFetch('http://localhost/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Cookie:u.cookie},body:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,status,action+' '+JSON.stringify(x));return x;}
 const a=await user('creator_a'),b=await user('creator_b'),p=await user('creator_private',false,true),teen=await user('creator_teen',true),viewer=await user('creator_viewer',false,false,'personal');
 const add=async(u,kind,caption,days=0,archived=false)=>(await one(app.db,"INSERT INTO posts(author,kind,caption,published,archived) VALUES($1,$2,$3,now()+($4::int*interval '1 day'),$5) RETURNING id",[u.id,kind,caption,days,archived])).id;
 const reel=await add(a,'reel','my reel'),post=await add(a,'post','my post'),scheduled=await add(a,'post','future',1),archived=await add(a,'post','archive',0,true),foreign=await add(b,'post','other');
 await add(p,'post','private');await add(teen,'post','teen');
 for(const [id,actor,kind] of [[reel,viewer.id,'view'],[reel,viewer.id,'like'],[reel,a.id,'view'],[post,viewer.id,'save'],[archived,viewer.id,'like'],[foreign,viewer.id,'like']]) await app.db.query('INSERT INTO reactions(post,actor,kind) VALUES($1,$2,$3)',[id,actor,kind]);
 await app.db.query("INSERT INTO comments(post,author,body) VALUES($1,$2,'test')",[post,viewer.id]);
 await app.db.query('INSERT INTO follows(actor,target,accepted) VALUES($1,$2,true)',[b.id,a.id]);
 await app.db.query("INSERT INTO drafts(actor,body) VALUES($1,'{}')",[a.id]);
 await api('creatorStudio',{target:a.id},b,400);
 const r=await api('creatorStudio',{},a);assert.deepEqual(Object.fromEntries(Object.entries(r.metrics).map(([k,v])=>[k,Number(v)])),{published:2,reels:1,scheduled:1,drafts:1,followers:1,recorded_views:1,likes:1,saves:1,comments:1});
 assert.deepEqual(r.scheduled.map(x=>String(x.id)),[String(scheduled)]);assert.equal(r.content.length,2);assert.equal(r.content.find(x=>String(x.id)===String(post)).recorded_views,null);assert.ok(!JSON.stringify(r).includes(viewer.id));
 assert.equal(Number((await api('creatorStudio',{},b)).metrics.published),1);
 await api('creatorProgram',{enabled:true},teen,403);await api('creatorProgram',{enabled:true},p,403);await api('creatorProgram',{enabled:true},viewer,403);await api('creatorProgram',{enabled:true,early:true},a,400);
 assert.deepEqual(await api('creatorSpotlight',{},viewer),[]);
 await api('discoverySettings',{enabled:true,topics:[]},viewer);
 assert.deepEqual(await api('creatorSpotlight',{},viewer),[]);
 await api('creatorProgram',{enabled:true},a);await api('creatorProgram',{enabled:true},b);
 assert.deepEqual(new Set((await api('creatorSpotlight',{},viewer)).map(x=>x.account.id)),new Set([a.id,b.id]));
 await app.db.query('INSERT INTO pioneer_members(number,uid) VALUES(1,$1)',[a.id]);
 assert.equal((await api('profile',{target:a.id},viewer)).early_creator,true);
 await api('pioneerVisibility',{visible:false},a);assert.equal((await api('profile',{target:a.id},viewer)).early_creator,false);
 await api('discoverySettings',{enabled:true,topics:[]},teen);assert.deepEqual(await api('creatorSpotlight',{},teen),[]);
 await api('relation',{target:a.id,kind:'mute'},viewer);assert.deepEqual((await api('creatorSpotlight',{},viewer)).map(x=>x.account.id),[b.id]);
 await api('creatorProgram',{enabled:false},b);assert.deepEqual(await api('creatorSpotlight',{},viewer),[]);
 await api('edit',{private:true},a);assert.equal((await api('creatorStudio',{},a)).program.enabled,false);
 await api('edit',{private:false},a);assert.equal((await api('creatorStudio',{},a)).program.enabled,false);
 await api('settings',{language:'sr'},a);assert.equal((await api('creatorStudio',{},a)).program.enabled,false);
});
