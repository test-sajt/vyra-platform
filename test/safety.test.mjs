import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,digest,one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Safety and support: scoped queues, report validation, private history and audited resolutions',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 async function user(name,role){const id=uuid(),token=uuid();await app.db.query("INSERT INTO profiles(id,username,name,teen,private) VALUES($1,$2,$2,false,true)",[id,name]);if(role)await app.db.query('INSERT INTO user_roles(uid,role) VALUES($1,$2)',[id,role]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);return {id,cookie:cookieName+'='+token};}
 async function api(action,b,u,status=200){const r=await localFetch('http://localhost/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(u?{Cookie:u.cookie}:{})},body:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,status,action+' '+JSON.stringify(x));return x;}
 const owner=await user('safe_owner','owner'),admin=await user('safe_admin','administrator'),mod=await user('safe_mod','moderator'),helper=await user('safe_helper','support'),a=await user('safe_member'),b=await user('safe_other');
 const req=await api('supportRequest',{category:'technical',reason:'Example issue'},a);const duplicate=await api('supportRequest',{category:'technical',reason:'Example issue'},a);assert.equal(req.id,duplicate.id);
 const appeal=await api('appeal',{reason:'Please reconsider my warning'},a);
 await api('report',{target:'appeal:'+b.id,reason:'fake'},a,400);
 await api('report',{target:'post:99999',reason:'fake'},a,404);
 const post=await one(app.db,"INSERT INTO posts(author,kind,caption) VALUES($1,'post','private') RETURNING id",[b.id]);await api('report',{target:'post:'+post.id,reason:'fake'},a,404);
 const report=await api('report',{target:'profile:'+b.id,reason:'Example report',category:'spam'},a);
 assert.equal((await api('myReports',{},a)).length,3);assert.deepEqual(await api('myReports',{},b),[]);
 for(const u of [a,b,mod]){await api('staff/supportQueue',{},u,403);await api('staff/supportResolve',{id:req.id,resolution:'test'},u,403);}
 const q=await api('staff/supportQueue',{},helper);assert.deepEqual(q.map(x=>x.id),[req.id]);await api('staff/supportResolve',{id:appeal.id,resolution:'test'},helper,404);await api('staff/dashboard',{},helper,403);
 assert.equal((await api('staff/supportQueue',{},admin)).length,2);assert.equal((await api('staff/dashboard',{},mod)).reports.length,1);
 await api('staff/moderate',{report:req.id},mod,404);await api('staff/moderate',{report:appeal.id},admin,404);
 await api('staff/supportResolve',{id:req.id,resolution:'Fixed'},helper);await api('staff/supportResolve',{id:req.id,resolution:'Overwrite'},owner,404);
 await api('staff/supportResolve',{id:appeal.id,resolution:'Reviewed decision'},admin);
 await api('staff/moderate',{report:report.id,resolution:'Reviewed report'},mod);
 const history=await api('myReports',{},a);assert.ok(history.every(x=>x.status==='reviewed'&&x.reviewed_at&&!('reviewed_by' in x)));assert.equal(history.find(x=>x.id===req.id).resolution,'Fixed');
 assert.equal((await one(app.db,"SELECT count(*)::int n FROM admin_audit WHERE action='supportResolve'")).n,2);
 await api('staff/configure',{key:'maintenance',value:true},owner);await api('myReports',{},a);await api('staff/supportQueue',{},helper);
});
