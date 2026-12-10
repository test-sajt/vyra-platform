import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {uuid,hash,digest,one} from '../src/core.mjs';
import {socketPath,localFetch} from './transport.mjs';
test('Suspension appeals: proof of identity, restricted capability, scope, expiry and review',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 const pass='synthetic-test-password';const user=uuid(),other=uuid(),owner=uuid();const ownerToken=uuid();
 for(const [id,name] of [[user,'appeal_user'],[other,'appeal_other'],[owner,'appeal_owner']])await app.db.query('INSERT INTO profiles(id,username,name,teen) VALUES($1,$2,$2,false)',[id,name]);
 await app.db.query('INSERT INTO credentials VALUES($1,$2,$3,true)',[user,'appeal@example.test',await hash(pass)]);
 await app.db.query('INSERT INTO credentials VALUES($1,$2,$3,true)',[other,'other@example.test',await hash(pass)]);
 await app.db.query("INSERT INTO user_roles(uid,role) VALUES($1,'owner')",[owner]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(ownerToken),owner]);
 const ownerCookie='vyra='+ownerToken;
 async function api(a,b,status=200,cookie=''){const r=await localFetch('http://localhost/api/'+a,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(b)});const data=await r.json();assert.equal(r.status,status,a+' '+JSON.stringify(data));return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 await api('staff/suspend',{target:user,state:true},200,ownerCookie);await api('staff/suspend',{target:other,state:true},200,ownerCookie);
 await api('signin',{email:'appeal@example.test',password:'wrong'},401);
 const login=()=>api('signin',{email:'appeal@example.test',password:pass});const first=await login();assert.equal(first.data.suspended,true);assert.equal(first.cookie,'vyra=');assert.ok(!first.data.me);
 await api('profile',{},401,first.cookie);await api('staff/dashboard',{},401,first.cookie);await api('suspensionAppeal',{token:'invalid',reason:'test'},401);
 const second=await login(),token=second.data.appealToken;await api('suspensionAppealHistory',{token:first.data.appealToken},401);
 const ticket=(await api('suspensionAppeal',{token,reason:'Please review',target:other})).data;
 assert.equal((await one(app.db,'SELECT actor FROM reports WHERE id=$1',[ticket.id])).actor,user);
 assert.equal((await api('suspensionAppeal',{token,reason:'Another appeal'})).data.id,ticket.id);
 const otherLogin=await api('signin',{email:'other@example.test',password:pass});assert.deepEqual((await api('suspensionAppealHistory',{token:otherLogin.data.appealToken})).data,[]);
 await api('staff/supportResolve',{id:ticket.id,resolution:'Decision reviewed'},200,ownerCookie);
 assert.equal((await api('suspensionAppealHistory',{token})).data[0].resolution,'Decision reviewed');
 await app.db.query("UPDATE tokens SET expires=now()-interval '1 second' WHERE digest=$1",[digest(token)]);await api('suspensionAppealHistory',{token},401);
 const last=(await login()).data.appealToken;await api('staff/suspend',{target:user,state:false},200,ownerCookie);await api('suspensionAppealHistory',{token:last},401);assert.ok((await login()).data.me);
});

test('Upgrade a synthetic pre-rebuild database from migration 009 to 021 without data loss',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const {mkdtemp,readFile,readdir,rm}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');const {database}=await import('../src/core.mjs');
 const dir=await mkdtemp(join(tmpdir(),'vyra-upgrade-'));let db;
 try{
  db=new PGlite(dir);await db.waitReady;await db.exec('CREATE TABLE vyra_migrations(id integer PRIMARY KEY)');
  const files=(await readdir(new URL('../migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort().slice(0,9);
  for(const [i,file] of files.entries()){await db.exec(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));await db.query('INSERT INTO vyra_migrations VALUES($1)',[i+1]);}
  const owner=uuid(),member=uuid(),media=uuid(),room=uuid();const payload=Buffer.from('synthetic media payload');
  await db.query("INSERT INTO profiles(id,username,name,teen,private) VALUES($1,'old_owner','Owner',false,false),($2,'old_member','Member',true,false)",[owner,member]);
  await db.query("INSERT INTO user_roles VALUES($1,'owner')",[owner]);await db.query("INSERT INTO account_verifications(uid,verified) VALUES($1,true)",[member]);
  await db.query("INSERT INTO media(id,owner,mime,bytes,payload) VALUES($1,$2,'image/png',$3,$4)",[media,member,payload.length,payload]);
  const post=await one(db,"INSERT INTO posts(author,kind,caption) VALUES($1,'post','old post') RETURNING id",[member]);await db.query('INSERT INTO post_media VALUES($1,$2,0)',[post.id,media]);
  await db.query('INSERT INTO rooms(id,creator) VALUES($1,$2)',[room,owner]);await db.query('INSERT INTO members(room,uid) VALUES($1,$2),($1,$3)',[room,owner,member]);await db.query("INSERT INTO messages(room,sender,body) VALUES($1,$2,'old message')",[room,member]);
  await db.query("INSERT INTO reports(actor,target,reason) VALUES($1,$2,'old report')",[owner,'profile:'+member]);
  await db.close();db=undefined;db=await database(dir);
  assert.equal((await one(db,'SELECT count(*)::int n FROM vyra_migrations')).n,21);assert.equal((await one(db,'SELECT private FROM profiles WHERE id=$1',[member])).private,true);
  assert.equal((await one(db,'SELECT role FROM user_roles WHERE uid=$1',[owner])).role,'owner');assert.equal((await one(db,'SELECT verified FROM account_verifications WHERE uid=$1',[member])).verified,true);
  assert.equal((await one(db,'SELECT caption FROM posts WHERE id=$1',[post.id])).caption,'old post');assert.deepEqual(Buffer.from((await one(db,'SELECT payload FROM media WHERE id=$1',[media])).payload),payload);
  assert.equal((await one(db,'SELECT body FROM messages WHERE room=$1',[room])).body,'old message');assert.equal((await one(db,"SELECT category FROM reports WHERE reason='old report'")).category,'other');
  assert.equal((await one(db,'SELECT count(*)::int n FROM pioneer_members')).n,0);assert.equal((await one(db,'SELECT started_at FROM pioneer_program')).started_at,null);
  await db.close();db=undefined;db=await database(dir);assert.equal((await one(db,'SELECT count(*)::int n FROM vyra_migrations')).n,21);
 }finally{if(db)await db.close();await rm(dir,{recursive:true,force:true});}
});
