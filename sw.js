const cache='vyra-shell-v420';
const assets=cache+'-assets';
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['/offline.html','/brand/vyra-icon.webp'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vyra-reads-') || (k.startsWith('vyra-shell-')&&![cache,assets].includes(k))).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
    const request=e.request;if(request.method!=='GET')return;
    if(uPrivateRequest(request,e))return;
    if(request.mode==='navigate'){
        const closed=new URL(request.url);
        const network=fetch(request).then(async response=>{
            if(response.ok && closed.pathname==='/' && !closed.search && response.headers.get('Content-Type')?.includes('text/html')){
                try {const c=await caches.open(cache);await c.put('/__vyra_public_shell',response.clone());} catch {}
            }
            return response;
        });
        e.waitUntil(network.then(()=>{},()=>{}));
        e.respondWith((async()=>{
            const shell=await caches.match('/__vyra_public_shell').catch(()=>null);
            if(!shell || closed.search || closed.pathname!=='/')return network.catch(()=>caches.match('/offline.html'));
            let timer;
            try{return await Promise.race([network,new Promise(resolve=>{timer=setTimeout(()=>resolve(shell),1200);})]);}
            catch{return caches.match('/offline.html');}finally{clearTimeout(timer);}
        })());return;
    }
    const u=new URL(request.url);
    if(u.origin!==self.location.origin||!/^\/(ui|brand)\//.test(u.pathname)||!u.searchParams.has('v'))return;
    e.respondWith((async()=>{
        const c=await caches.open(assets).catch(()=>null);if(!c)return fetch(request);
        const cached=await c.match(request).catch(()=>null);
        if(cached)return cached;
        const r=await fetch(request);
        if(r.ok && (r.headers.get('cache-control')||'').includes('immutable')){
            try {await c.put(request,r.clone());const keys=await c.keys();
            for(const old of keys.slice(0,Math.max(0,keys.length-90)))await c.delete(old);} catch {}
        }return r;
    })());
});
self.addEventListener('push',e=>{
    let data={}; try { data=e.data?.json()||{}; } catch {}
    const call=data.type==='call' && data.expires>Date.now();
    const test=data.type==='test';
    const title=call?'VYRA · Dolazni poziv / Incoming call':test?'VYRA · Push test':'VYRA';
    const body=call?'Otvori VYRA da prihvatiš poziv / Open VYRA to answer':test?'Obaveštenja rade / Notifications are working':'Nova aktivnost / New activity';
    e.waitUntil(self.registration.showNotification(title,{body,icon:'/brand/icon-192.png',badge:'/brand/icon-192.png',...(call?{tag:'vyra-call',vibrate:[200,100,200],requireInteraction:true,actions:[{action:'accept',title:'Accept / Prihvati'},{action:'decline',title:'Decline / Odbij'}]}:{}),data:{call,expires:call?data.expires:0}}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
    const data=e.notification.data||{},isCall=data.call && data.expires>Date.now();
    const action=['accept','decline'].includes(e.action)?e.action:'open';
    const path=isCall?'/#messages':'/#notifications';
    const client=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>new URL(c.url).origin===self.location.origin);
    if(!isCall){if(client){await client.navigate(path);await client.focus();}else await self.clients.openWindow(path);return;}
    if(client){await client.focus();client.postMessage({type:'vyra-call',action,expires:data.expires});}
    else await self.clients.openWindow('/?callAction='+action+'&callExpiry='+data.expires+'#messages');
})())});

// Short-lived reads are isolated by the current tab and kept only in memory.
// Public assets may persist. Private reads disappear on logout or worker restart.
const scopes=new Map();
const lifetime=300000;
self.addEventListener('message',e=>{
    const client=e.source?.id,data=e.data||{};
    if(!client)return;
    if(data.type==='vyra-logout')scopes.clear();
    else if(data.type==='vyra-forget')scopes.delete(client);
    else if(data.type==='vyra-scope' && /^[a-f0-9-]{36}$/.test(data.token)){
        scopes.set(client,{token:data.token,items:new Map()});
        while(scopes.size>8)scopes.delete(scopes.keys().next().value);
    }
});
function uPrivateRequest(req,event){
    const url=new URL(req.url);
    if(url.origin!==self.location.origin || !['/api/feed','/api/profile'].includes(url.pathname))return false;
    const scope=scopes.get(event.clientId);
    if(!scope || scope.token!==req.headers.get('X-Vyra-Read-Scope'))return false;
    event.respondWith((async()=>{
        const items=scope.items;
        const active=()=>scopes.get(event.clientId)===scope;
        for(const [key,entry] of items)if(Date.now()-entry.at>=lifetime)items.delete(key);
        let live;
        try {live=await fetch(req);}
        catch(err){
            const old=items.get(req.url);
            if(active()&&old&&Date.now()-old.at<lifetime)return old.response.clone();
            throw err;
        }
        if(!active())return live;
        items.delete(req.url);
        if(live.status===401||live.status===403)items.clear();
        else if(live.ok){
            items.set(req.url,{at:Date.now(),response:live.clone()});
            if(items.size>8)items.delete(items.keys().next().value);
        }
        return live;
    })());
    return true;
}
