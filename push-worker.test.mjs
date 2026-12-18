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

test('private read fallback is per tab, expires and is cleared on logout',async()=>{
    const handlers={}, token='12345678-1234-1234-1234-123456789abc', origin='https://vyra.example';
    let online=true,now=1000;
    const self={location:{origin},addEventListener:(type,handler)=>handlers[type]=handler};
    runInNewContext(source,{self,URL,Date:{now:()=>now},fetch:async()=>{
        if(!online)throw Error('Offline');
        return Response.json({ok:true});
    }});
    const signal=(type,id='c')=>handlers.message({data:{type,token},source:{id}});
    const get=(clientId='c')=>{
        let result;
        const request=new Request(origin+'/api/feed?mode=home',{headers:{'X-Vyra-Read-Scope':token}});
        handlers.fetch({request,clientId,respondWith:p=>result=p});
        return result;
    };
    signal('vyra-scope');
    assert.deepEqual(await (await get()).json(),{ok:true});
    online=false;
    assert.deepEqual(await (await get()).json(),{ok:true});
    assert.equal(get('other'),undefined);
    now+=300001;
    await assert.rejects(get(),/Offline/);
    online=true;
    await get();
    signal('vyra-logout','other');
    online=false;
    assert.equal(get(),undefined);
});
