import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
test('service worker displays push immediately, with no network lookup',async()=>{
 const handlers={}, notices=[];
 const self={addEventListener:(type,handler)=>handlers[type]=handler,registration:{showNotification:async(title,opts)=>notices.push({title,opts})}};
 runInNewContext(source,{self,Date,fetch:()=>{throw Error('Unexpected network fetch')}});
 for(const data of [{type:'activity'},{type:'test'},{type:'call',expires:Date.now()+30000},null,{type:'call',expires:Date.now()-1000}]){
  let promise;handlers.push({data:data?{json:()=>data}:null,waitUntil:p=>promise=p});await promise;
 }
 assert.equal(notices.length,5);assert.match(notices[0].opts.body,/Nova aktivnost/);assert.match(notices[1].title,/Push test/);assert.match(notices[2].title,/Dolazni poziv/);assert.equal(notices[2].opts.data.call,true);assert.equal(notices[3].opts.data.call,false);assert.equal(notices[4].opts.data.call,false);
});
