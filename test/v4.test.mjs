import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createApp} from '../src/server.mjs';
import {one,uuid,digest} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath,localFetch} from './transport.mjs';
import {recordSend,dayKey,previousDay,currentStreak} from '../src/streaks.mjs';
import {validateLayers} from '../src/story-layers.mjs';
import {byteRange} from '../src/media-delivery.mjs';
test('streaks use Belgrade dates at midnight and on both DST changes',()=>{
 assert.equal(dayKey('2027-06-01T21:59:59Z'),'2027-06-01');assert.equal(dayKey('2027-06-01T22:00:00Z'),'2027-06-02');
 for(const [utc,date] of [['2027-03-28T01:00Z','2027-03-28'],['2027-10-31T01:00Z','2027-10-31']])assert.equal(dayKey(utc),date);
 assert.equal(previousDay('2028-03-01'),'2028-02-29');
});
test('story document bounds, style allowlists and byte ranges',async()=>{
 const item={type:'text',x:.5,y:.5,scale:1,rotation:0,font:2,color:'cyan',style:'pill',align:'center',text:'A new day'};
 const doc={v:1,background:'aurora',items:[item]};
 assert.deepEqual(await validateLayers(null,null,doc),doc);
 for(const change of [{x:-1},{type:'script'},{color:'url(x)'},{rotation:999},{text:'x'.repeat(281)}])
   await assert.rejects(validateLayers(null,null,{...doc,items:[{...item,...change}]}),{status:400});
 await assert.rejects(validateLayers(null,null,{...doc,items:Array(41).fill(item)}),{status:400});
 assert.deepEqual(byteRange('bytes=-3',6),{start:3,end:5});assert.equal(byteRange('bytes=6-9',6),false);
});
test('private variants, conditional requests, accepted photo streaks and duplicate sends',async t=>{
 const app=await createApp({dir:'memory://',worker:false});t.after(()=>app.close());await new Promise(r=>app.server.listen(socketPath,r));
 const users=[];
 for(let i=0;i<3;i++){
  const id=uuid(),token=uuid();await app.db.query("INSERT INTO profiles(id,username,name,teen,private) VALUES($1,$2,$2,false,true)",[id,'edition'+i]);await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(token),id]);users.push({id,cookie:cookieName+'='+token});
 }
 const [a,b,outsider]=users,room={id:uuid(),pair:'pair-test'},peers=[a,b],media=uuid();
 const bytes=await readFile(new URL('../public/brand/icon-192.png',import.meta.url));
 await app.db.query('INSERT INTO rooms(id,creator,pair) VALUES($1,$2,$3)',[room.id,a.id,room.pair]);
 for(const p of peers)await app.db.query('INSERT INTO members(room,uid) VALUES($1,$2)',[room.id,p.id]);
 await app.db.query("INSERT INTO media(id,owner,mime,bytes,payload) VALUES($1,$2,'image/png',$3,$4)",[media,a.id,bytes.length,bytes]);
 const date=dayKey(new Date()),y=previousDay(date),first=previousDay(y);
 const send=(user,day,key=media)=>app.db.transaction(d=>recordSend(d,room,peers,user.id,{created:day+'T12:00Z'},key));
 await send(a,first);assert.equal((await one(app.db,'SELECT count FROM chat_streaks')).count,0);
 await send(b,first);assert.equal((await one(app.db,'SELECT count FROM chat_streaks')).count,1);
 await send(a,y);await Promise.all([send(b,y),send(b,y)]);assert.equal((await currentStreak(app.db,room.id)).count,2);
 await send(a,date,null);await send(a,date);assert.equal((await currentStreak(app.db,room.id)).count,2);await send(b,date);assert.equal((await currentStreak(app.db,room.id)).count,3);
 await app.db.query("UPDATE chat_streaks SET last_completed_day=$1::date-3,last_day_a=NULL,last_day_b=NULL",[date]);assert.equal(await currentStreak(app.db,room.id),undefined);
 const api=(path,who,init={})=>localFetch('http://localhost'+path,{...init,headers:{Cookie:who.cookie,...init.headers}});
 const variant='/api/variant?id='+media+'&w=64&width=192&height=192';
 assert.equal((await api(variant,outsider,{method:'POST',headers:{'Content-Type':'image/png'},body:bytes})).status,404);
 assert.equal((await api(variant,a,{method:'POST',headers:{'Content-Type':'image/png'},body:bytes})).status,200);
 const url='/media/'+media+'?w=64',image=await api(url,a),tag=image.headers.get('etag');assert.ok(tag);assert.equal(image.headers.get('vary'),'Cookie');
 assert.equal((await api(url,a,{headers:{'If-None-Match':tag}})).status,304);
 assert.equal((await api(url,outsider,{headers:{'If-None-Match':tag}})).status,404);
 const r=await api(url,a,{headers:{Range:'bytes=0-7'}});assert.equal(r.status,206);assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes.subarray(0,8));
});
test('call transitions accept only legal edges',async()=>{
 globalThis.document={querySelector:()=>({addEventListener(){}}),addEventListener(){}};globalThis.localStorage={getItem:()=>null};
 const {transition}=await import('../public/ui/call-ui.js');
 for(const first of ['incoming-ringing','outgoing-ringing']){
  let s='idle';for(const next of [first,'connecting','connected','reconnecting','connected','ended']){s=transition(s,next);assert.equal(s,next);}
  assert.equal(transition(s,'connected'),'ended');
 }
 assert.equal(transition('idle','connected'),'idle');
});
