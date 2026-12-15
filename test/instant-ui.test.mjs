import {resolveObjectURL} from 'node:buffer';
import {test} from 'node:test';
import assert from 'node:assert/strict';

// Unit-level rendering and state checks. No browser, camera or external account is used.
const dialog=Object.assign(new EventTarget(),{open:false,innerHTML:'',showModal(){this.open=true;},close(){this.open=false;this.dispatchEvent(new Event('close'));}});
const nodes={'#dialog':dialog,'#instantStyle':{}};
globalThis.document=Object.assign(new EventTarget(),{hidden:false,documentElement:{dataset:{}},querySelector:s=>nodes[s]||null});
globalThis.window=new EventTarget();
globalThis.localStorage={getItem:()=>null};
globalThis.location={origin:'http://127.0.0.1:4173',hash:'#room/room'};
const {state,actions}=await import('../public/ui/common.js');
const {instantBar,instantBubble,showStreak}=await import('../public/ui/instant.js');
// Do not keep this test process open for the app's periodic wellbeing timer.
const interval=globalThis.setInterval;
globalThis.setInterval=(...args)=>interval(...args).unref();
const {room,messages}=await import('../public/ui/messages.js');
globalThis.setInterval=interval;
state.me={id:'mine',settings:{}};
state.arg='room';state.page='room';
const account={id:'peer',name:'Nina <test>',username:'nina'};
const people=[{id:'peer',account},{id:'mine',account:state.me}];
const streak={count:1,mine:true,theirs:true,best:4};
const direct={id:'room',pair:'pair',direct:true,streak,people};
const item={sender:'peer',id:42,account,instant_limit:3,instant_remaining:2,body:'',created:new Date().toISOString()};
let data;
globalThis.fetch=async url=>{
    if(url==='/api/presence')return Response.json([]);
    if(url==='/api/messages')return Response.json(data);
    if(url==='/api/rooms')return Response.json([{...direct,last:{instant_limit:1,created:item.created}}]);
    assert.fail('Unexpected request '+url);
};
test('instant cards never embed a source URL and show only allowed actions in both languages',async()=>{
    for (const lang of ['sr','en']) {
        state.lang=lang;
        const card=instantBubble(item);
        assert.match(card,/data-do="openPhoto"/);assert.doesNotMatch(card,/src=|href="(?!\/ui\/icons\.svg#)|blob:/);
        assert.match(card,lang==='sr'?/Pogledaj ponovo/:/View again/);
        for(const changed of [{instant_remaining:0},{sender:'mine'},{instant_expires:'2000-01-01T00:00:00Z'}])
            assert.doesNotMatch(instantBubble({...item,...changed}),/openPhoto/);
        assert.equal(instantBar({...direct,direct:false}),'');
        assert.doesNotMatch(instantBar({...direct,streak:null}),/streakDetails/);
        assert.match(instantBar(direct),/🔥 1/);
        showStreak(streak,account.name);
        assert.match(dialog.innerHTML,/Nina &lt;test&gt;/);assert.match(dialog.innerHTML,/· 4/);
        dialog.close();
    }
});
test('conversation, inbox and request rendering preserve ordinary attachments and hide unsupported instant actions',async()=>{
    state.lang='sr';
    data={room:direct,people,messages:[item]};
    const html=await room('room');
    assert.match(html,/Otvori|Pogledaj ponovo/);
    assert.match(html,/data-do="streakDetails"/);assert.match(html,/data-form="send"/);
    assert.match(html,/data-do="attach"/);
    actions.messageOptions({dataset:{id:'42'}});
    assert.doesNotMatch(dialog.innerHTML,/forwardMsg|editMsg/);
    assert.match(dialog.innerHTML,/data-do="report"/);
    dialog.close();
    data={room:direct,people,messages:[{...item,sender:'mine'}]};
    await room('room');actions.messageOptions({dataset:{id:'42'}});
    assert.doesNotMatch(dialog.innerHTML,/forwardMsg|editMsg/);assert.match(dialog.innerHTML,/unsendMsg/);
    dialog.close();
    data={room:{...direct,pending:true,waiting:true,direct:false},people,messages:[]};
    const pending=await room('room');
    assert.match(pending,/roomRequest/);assert.doesNotMatch(pending,/chatCamera|data-form="send"|callStart/);
    const inbox=await messages();
    assert.match(inbox,/data-kind="flames"/);assert.match(inbox,/Bombica/);assert.match(inbox,/@nina/);
});

test('viewers release temporary URLs on close and timeout without re-fetching',async()=>{
    const {viewInstant}=await import('../public/ui/instant.js');
    const stop=globalThis.fetch;
    const oldObserver=globalThis.MutationObserver;
    globalThis.MutationObserver=class{observe(){}disconnect(){}};
    let reads=0;
    const image={hidden:true,async decode(){},removeAttribute(){this.src='';}};
    const meter={},text={},time={};
    const box={isConnected:true,querySelector:s=>({
        'img':image,'progress':meter,'.instant-foot span':text,'.instant-foot strong':time,'[role=status]':{remove(){}}
    }[s])};
    dialog.querySelector=()=>box;
    globalThis.fetch=async(url,init)=>{
        assert.equal(url,'/api/openInstant');assert.equal(init.method,'POST');assert.equal(init.cache,'no-store');
        reads++;
        return new Response(new Blob(['test']),{headers:{'X-Vyra-Remaining':String(2-reads),'X-Vyra-Duration':'60'}});
    };
    try {
        const photo={...item,instant_remaining:2};
        await viewInstant('room',photo,()=>{});
        assert.equal(photo.instant_remaining,1);assert.equal(dialog.open,true);
        const url=image.src;
        assert.match(url,/^blob:/);
        dialog.close();
        assert.equal(image.src,'');assert.equal(resolveObjectURL(url),undefined);
        await viewInstant('room',photo,()=>{});
        assert.equal(photo.instant_remaining,0);
        await new Promise(r=>setTimeout(r,100));
        assert.equal(dialog.open,false);assert.equal(image.src,'');
        await viewInstant('room',photo,()=>{});
        assert.equal(reads,2);
    } finally {
        globalThis.fetch=stop;globalThis.MutationObserver=oldObserver;
    }
});

test('composer sends a single optimized photo to the selected room and never uses ordinary upload for instant modes',async()=>{
    const {composeInstant}=await import('../public/ui/instant.js');
    const before=globalThis.fetch, observer=globalThis.MutationObserver;
    globalThis.MutationObserver=class{observe(){}disconnect(){}};
    const sent=[];
    const blob=new Blob(['synthetic photo fixture'],{type:'image/jpeg'});
    globalThis.createImageBitmap=async()=>({width:120,height:60,close(){}});
    document.createElement=tag=>{assert.equal(tag,'canvas');return {getContext:()=>({drawImage(){}}),toBlob:cb=>cb(blob)};};
    globalThis.fetch=async(url,init)=>{
        sent.push(url);assert.equal(init.method,'POST');assert.equal(init.body,blob);return Response.json({id:42});
    };
    try {
        for(const mode of ['once','replay']) {
            const controls=new Map();
            const $=selector=>{
                if(!controls.has(selector)) controls.set(selector,{value:'',querySelector:$,removeAttribute(){},async decode(){}});
                return controls.get(selector);
            };
            const file=$('[data-file]');
            const box={isConnected:true,querySelector:$,querySelectorAll:s=>s==='input[type=file]'?[file]:[$('[data-submit]')]};
            dialog.querySelector=()=>box;
            $('input[name=life]:checked').value=mode;
            composeInstant('room','Nina',async()=>{});
            assert.match(dialog.innerHTML,/value="once" checked/);assert.match(dialog.innerHTML,/value="keep"/);
            file.files=[blob];await file.onchange();
            const send=$('[data-submit]');
            assert.equal(send.disabled,false);
            await Promise.all([send.onclick(),send.onclick()]);
            assert.equal(dialog.open,false);
        }
        assert.deepEqual(sent,['/api/sendInstant?room=room&mode=once','/api/sendInstant?room=room&mode=replay']);
    } finally {
        globalThis.fetch=before;globalThis.MutationObserver=observer;delete globalThis.createImageBitmap;
    }
});
