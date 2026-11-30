import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,digest,one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Discovery: explicit opt-in, ranking, pagination, privacy, creator visibility and reset',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 async function user(name,teen=false,priv=false,kind='personal'){const id=uuid(),token=uuid();await app.db.query('INSERT INTO profiles(id,username,name,teen,private,kind) VALUES($1,$2,$2,$3,$4,$5)',[id,name,teen,teen||priv,kind]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);return {id,cookie:cookieName+'='+token};}
 async function api(action,b,u,status=200){const r=await localFetch('http://localhost/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Cookie:u.cookie},body:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,status,action+' '+JSON.stringify(x));return x;}
 const a=await user('discovery_a'),b=await user('discovery_b',false,false,'creator'),c=await user('discovery_c',false,false,'creator'),p=await user('discovery_p',false,true,'creator'),teen=await user('discovery_teen',true,false,'creator');
 const add=async(u,caption,days=0,sensitive=false,audience='followers')=>(await one(app.db,"INSERT INTO posts(author,kind,caption,published,sensitive,audience) VALUES($1,'post',$2,now()-($3::int*interval '1 day'),$4,$5) RETURNING id",[u.id,caption,days,sensitive,audience])).id;
 const topic=await add(b,'#science',2);const other=await add(c,'#art');const privatePost=await add(p,'#science');const teenPost=await add(teen,'#science');const sensitive=await add(b,'#science',0,true);const close=await add(b,'#science',0,false,'close');
 const ids=xs=>xs.map(x=>String(x.id));
 assert.deepEqual(ids(await api('feed',{mode:'home'},a)),[]);
 assert.deepEqual(ids(await api('feed',{mode:'explore'},a)),[String(other),String(topic)]);
 assert.deepEqual(await api('discoveryCreators',{},a),[]);
 await api('discoverySettings',{enabled:true,topics:['invalid']},a,400);
 await api('discoverySettings',{enabled:true,topics:['science','science']},a);
 assert.deepEqual(ids(await api('feed',{mode:'explore'},a)),[String(topic),String(other)]);
 assert.deepEqual(ids(await api('feed',{mode:'home'},a)),[String(topic),String(other)]);
 const creators=await api('discoveryCreators',{},a);assert.deepEqual(new Set(creators.map(x=>x.account.id)),new Set([b.id,c.id]));
 await api('discoverySettings',{enabled:true,topics:['science']},teen);assert.deepEqual(await api('discoveryCreators',{},teen),[]);
 await app.db.query('INSERT INTO follows(actor,target,accepted) VALUES($1,$2,true)',[a.id,c.id]);
 assert.deepEqual(ids(await api('feed',{mode:'following'},a)),[String(other)]);
 for(let i=0;i<21;i++) await add(b,'#science',1);
 const first=await api('feed',{mode:'explore'},a), second=await api('feed',{mode:'explore',cursor:first.at(-1).id},a);
 assert.equal(first.length,20);assert.equal(second.length,3);assert.equal(new Set([...ids(first),...ids(second)]).size,23);
 for(const bad of [privatePost,teenPost,sensitive,close]) assert.ok(![...ids(first),...ids(second)].includes(String(bad)));
 await api('relation',{target:b.id,kind:'mute'},a);assert.deepEqual(ids(await api('feed',{mode:'explore'},a)),[String(other)]);
 assert.ok(!(await api('discoveryCreators',{},a)).some(x=>x.account.id===b.id));
 await api('resetRecommendations',{},a);
 const saved=await one(app.db,'SELECT settings FROM profiles WHERE id=$1',[a.id]);assert.deepEqual(saved.settings.discoveryTopics,[]);assert.equal(saved.settings.recommendations,'off');
 assert.deepEqual(ids(await api('feed',{mode:'home'},a)),[String(other)]);
});
