import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,digest,one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Control Center PRO: owner-only metrics, atomic controls, and server-side feature gates',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 async function user(name,role){const id=uuid(),token=uuid();await app.db.query("INSERT INTO profiles(id,username,name,teen,private,kind) VALUES($1,$2,$2,false,false,'creator')",[id,name]);if(role)await app.db.query('INSERT INTO user_roles(uid,role) VALUES($1,$2)',[id,role]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);return {id,cookie:cookieName+'='+token};}
 async function api(action,b,u,status=200){const r=await localFetch('http://localhost/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(u?{Cookie:u.cookie}:{})},body:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,status,action+' '+JSON.stringify(x));return x;}
 const owner=await user('control_owner','owner'),admin=await user('control_admin','administrator'),mod=await user('control_mod','moderator'),member=await user('control_member');
 for(const u of [admin,mod,member]){await api('staff/overview',{},u,403);await api('staff/featureBatch',{changes:{uploads:false}},u,403);}
 await api('creatorProgram',{enabled:true},member);
 const overview=await api('staff/overview',{},owner);assert.equal(overview.metrics.enabled_accounts,4);assert.equal(overview.metrics.enrolled_creators,1);assert.equal(overview.runtime.version,'3.0.0-rc.1');assert.equal(overview.features.length,9);assert.ok(!JSON.stringify(overview).includes(member.id));
 await api('staff/featureBatch',{changes:{uploads:false,invalid:true}},owner,400);assert.equal((await one(app.db,"SELECT enabled FROM features WHERE key='uploads'")).enabled,true);
 await api('staff/featureBatch',{changes:{uploads:false,registration:false,calls:false,recruitment:false,creator_program:false}},owner);
 await api('signup',{},null,503);await api('apply',{},null,503);await api('callIce',{},member,503);await api('signal',{type:'ring'},member,503);await api('creatorProgram',{enabled:true},member,503);assert.deepEqual(await api('creatorSpotlight',{},member),[]);
 const upload=await localFetch('http://localhost/api/upload',{method:'POST',headers:{'Content-Type':'image/png',Cookie:member.cookie},body:Buffer.alloc(30)});assert.equal(upload.status,503);
 const boot=await localFetch('http://localhost/api/bootstrap',{headers:{Cookie:member.cookie}});assert.equal((await boot.json()).callsEnabled,false);
 await api('creatorProgram',{enabled:false},member);await api('creatorStudio',{},member);
 const changes=await app.db.query("SELECT target,details FROM admin_audit WHERE action='feature'");assert.equal(changes.rows.length,5);assert.deepEqual(changes.rows[0].details,{previous:true,next:false});
 await api('staff/featureBatch',{changes:{uploads:true,registration:true,calls:true,recruitment:true,creator_program:true}},owner);
 await api('creatorProgram',{enabled:true},member);assert.equal((await api('staff/overview',{},owner)).metrics.enrolled_creators,1);
});
