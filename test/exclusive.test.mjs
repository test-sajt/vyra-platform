import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,digest,one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Exclusive: identity, mutual connections, private spaces and post visibility',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 async function user(name,teen=false){const id=uuid(),token=uuid();await app.db.query('INSERT INTO profiles(id,username,name,teen,private) VALUES($1,$2,$2,$3,$3)',[id,name,teen]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);return {id,cookie:cookieName+'='+token};}
 async function api(action,b,u,status=200){const r=await localFetch('http://localhost/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Cookie:u?.cookie||''},body:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,status,action+' '+JSON.stringify(x));return x;}
 const a=await user('exclusive_a'),b=await user('exclusive_b'),c=await user('exclusive_c'),teen=await user('exclusive_teen');
 await app.db.query('UPDATE profiles SET teen=true,private=true WHERE id=$1',[teen.id]);
 const follow=async(x,y)=>{await app.db.query('INSERT INTO follows(actor,target,accepted) VALUES($1,$2,true),($2,$1,true)',[x.id,y.id]);};await follow(a,b);await follow(a,teen);
 await api('identityEdit',{theme:'gold',headline:'Build',skills:'JS',project:'Portfolio',project_url:'https://example.com'},a);
 assert.equal((await api('profile',{target:a.id},b)).exclusive.identity.theme,'gold');
 await api('identityEdit',{theme:'invalid'},a,400);await api('identityEdit',{theme:'royal',project_url:'javascript:alert(1)'},a,400);
 await api('connectionRequest',{target:c.id,kind:'friends'},a,403);await api('connectionRequest',{target:teen.id,kind:'friends'},a,403);
 await api('connectionRequest',{target:b.id,kind:'friends'},a);const conn=(await api('connections',{},b))[0];
 await api('connectionAction',{id:conn.id,kind:'accept'},a,403);await api('connectionAction',{id:conn.id,kind:'accept'},c,404);await api('connectionAction',{id:conn.id,kind:'accept'},b);
 assert.equal((await api('profile',{target:a.id},c)).exclusive.connections.length,0);
 await api('connectionAction',{id:conn.id,kind:'visibility',public:true},a);assert.equal((await api('profile',{target:a.id},c)).exclusive.connections.length,0);
 await api('connectionAction',{id:conn.id,kind:'visibility',public:true},b);assert.equal((await api('profile',{target:a.id},c)).exclusive.connections.length,1);
 await api('connectionAction',{id:conn.id,kind:'remove'},b);assert.equal((await api('connections',{},a)).length,0);
 const circle=(await api('circleCreate',{kind:'circle',title:'Private circle'},a)).id;
 await api('circleInvite',{circle,target:teen.id},a,403);await api('circleInvite',{circle,target:b.id},a);await api('circleDetail',{circle},b,404);await api('circleDetail',{circle},c,404);
 await api('circleAccept',{circle},b);await api('circleAdd',{circle,body:'Private entry'},b);assert.equal((await api('circleDetail',{circle},a)).entries[0].body,'Private entry');
 await api('circleInvite',{circle,target:c.id},b,403);
 const album=(await api('circleCreate',{kind:'memories',title:'Memories'},a)).id;await api('circleInvite',{circle:album,target:b.id},a);await api('circleAccept',{circle:album},b);
 const post=(await one(app.db,"INSERT INTO posts(author,kind,caption) VALUES($1,'post','memory') RETURNING id",[a.id])).id;
 await api('circleAdd',{circle:album,post},b,403);await api('circleAdd',{circle:album,post},a);assert.equal((await api('circleDetail',{circle:album},b)).entries.length,1);
 await app.db.query("UPDATE posts SET audience='close' WHERE id=$1",[post]);assert.equal((await api('circleDetail',{circle:album},b)).entries.length,0);
 await api('relation',{target:b.id,kind:'block'},a);await api('circleDetail',{circle},b,403);await api('circleLeave',{circle},b);assert.equal((await api('circleDetail',{circle},a)).entries.length,0);
});
