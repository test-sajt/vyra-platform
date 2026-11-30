import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
import {one,uuid} from '../src/core.mjs';
import {socketPath,localFetch as fetch} from './transport.mjs';
import {landingPage} from '../public/ui/landing.js';

test('Founding 1000: owner launch, verified order, privacy, deletion, and cap',async t=>{
 const app=await createApp({dir:'memory://',worker:false});
 t.after(()=>app.close());
 await new Promise(r=>app.server.listen(socketPath,r));
 async function api(action,b,cookie='',status=200){
  const r=await fetch('http://localhost/api/'+action,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:b===undefined?undefined:JSON.stringify(b)});
  const data=await r.json();assert.equal(r.status,status,action+': '+JSON.stringify(data));return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 const password='test-passphrase-123';
 async function signup(username,confirm=true){
  const email=username+'@example.test';
  await api('signup',{username,email,password,age:'18+'});
  const row=await one(app.db,'SELECT html FROM delivery WHERE recipient=$1',[email]);
  const token=row.html.match(/#confirm=([^\"]+)/)[1];
  const {id}=await one(app.db,'SELECT id FROM profiles WHERE username=$1',[username]);
  if(!confirm)return {id,token,email};
  await api('confirm',{token});
  return {id,email,...await api('signin',{email,password})};
 }
 const owner=await signup('owner_pioneer');
 await app.db.query("INSERT INTO user_roles(uid,role) VALUES($1,'owner')",[owner.id]);
 const early=await signup('early_pioneer');
 const admin=await signup('admin_pioneer');
 await app.db.query("INSERT INTO user_roles(uid,role) VALUES($1,'administrator')",[admin.id]);
 const excluded=await signup('test_pioneer');
 const unconfirmed=await signup('pending_pioneer',false);
 assert.deepEqual((await api('bootstrap')).data.pioneer,{started:false,awarded:0,limit:1000,complete:false});
 assert.equal((await api('staff/pioneer',{},owner.cookie)).data.candidates.length,3);
 await api('staff/pioneer',{},admin.cookie,403);
 await api('staff/pioneerLaunch',{confirm:'FOUNDING 1000'},admin.cookie,403);
 await api('staff/pioneerLaunch',{confirm:'wrong'},owner.cookie,400);
 await api('staff/pioneerLaunch',{confirm:'FOUNDING 1000',exclude:uuid()},owner.cookie,400);
 const launch=(await api('staff/pioneerLaunch',{confirm:'FOUNDING 1000',exclude:excluded.id},owner.cookie)).data;
 assert.equal(launch.awarded,2);assert.equal(launch.members[0].uid,undefined); // returned profile id, not raw membership FK
 assert.equal(launch.members[0].id,early.id);
 assert.equal(launch.members[1].id,admin.id);
 await api('staff/pioneerLaunch',{confirm:'FOUNDING 1000'},owner.cookie,409);
 assert.equal((await api('bootstrap',undefined,owner.cookie)).data.myPioneer,null);
 assert.equal((await api('bootstrap',undefined,excluded.cookie)).data.myPioneer,null);
 assert.equal((await api('profile',{},early.cookie)).data.pioneer_number,1);
 assert.equal((await api('profile',{target:early.id},admin.cookie)).data.pioneer_number,null);
 await api('edit',{private:false},early.cookie);
 assert.equal((await api('profile',{target:early.id},admin.cookie)).data.pioneer_number,1);
 await api('pioneerVisibility',{visible:false},early.cookie);
 assert.equal((await api('profile',{target:early.id},admin.cookie)).data.pioneer_number,null);
 assert.equal((await api('profile',{},early.cookie)).data.pioneer_number,1);
 assert.equal((await api('profile',{},early.cookie)).data.pioneer_visible,false);
 await api('pioneerVisibility',{visible:true},early.cookie);
 await api('edit',{pioneer_number:99},early.cookie,400);
 await api('pioneerVisibility',{visible:true},excluded.cookie,404);
 await api('confirm',{token:unconfirmed.token});
 assert.equal((await one(app.db,'SELECT number FROM pioneer_members WHERE uid=$1',[unconfirmed.id])).number,3);
 await api('signin',{email:excluded.email,password});
 assert.equal((await api('bootstrap')).data.pioneer.awarded,3);
 await api('edit',{username:'renamed_pioneer'},early.cookie);
 await api('signin',{email:early.email,password});
 assert.equal((await api('profile',{},early.cookie)).data.pioneer_number,1);
 await api('accountState',{kind:'delete',confirm:'renamed_pioneer'},early.cookie);
 assert.equal((await one(app.db,'SELECT uid FROM pioneer_members WHERE number=1')).uid,null);
 const next=await signup('next_pioneer');
 assert.equal((await api('profile',{},next.cookie)).data.pioneer_number,4);
 // Fill synthetic tombstones to exercise the real final-slot transaction and constraints.
 await app.db.exec('INSERT INTO pioneer_members(number) SELECT generate_series(5,999)');
 const a=await signup('last_a',false), b=await signup('last_b',false);
 await Promise.all([api('confirm',{token:a.token}),api('confirm',{token:b.token})]);
 const last=await one(app.db,'SELECT uid FROM pioneer_members WHERE number=1000');
 assert.ok([a.id,b.id].includes(last.uid));
 const after=await signup('after_limit');
 assert.equal((await api('profile',{},after.cookie)).data.pioneer_number,null);
 assert.deepEqual((await api('bootstrap')).data.pioneer,{started:true,awarded:1000,limit:1000,complete:true});
 await assert.rejects(app.db.exec('INSERT INTO pioneer_members(number) VALUES(1001)'));
 await assert.rejects(app.db.exec('INSERT INTO pioneer_members(number) VALUES(1000)'));
});
test('landing uses only real aggregate counts and distinguishes planned, open and complete',()=>{
 const t=(en,sr)=>en, ico=()=>'', careers=()=>'';
 assert.match(landingPage(t,ico,careers),/IN DEVELOPMENT/);
 assert.match(landingPage(t,ico,careers,{started:true,awarded:42}),/42 \/ 1,000/);
 assert.match(landingPage(t,ico,careers,{started:true,awarded:1000}),/FIRST GENERATION COMPLETE/);
 assert.match(landingPage(t,ico,careers,{started:true,awarded:1001}),/IN DEVELOPMENT/);
});
