const cache='vyra-shell-v312rc1';
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['/offline.html','/brand/vyra-icon.webp'])).catch(()=>{}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vyra-shell-')&&k!==cache).map(k=>caches.delete(k)))).catch(()=>{}).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')))});
self.addEventListener('push',e=>{
    let data={}; try { data=e.data?.json()||{}; } catch {}
    const call=data.type==='call' && data.expires>Date.now();
    const test=data.type==='test';
    const title=call?'VYRA · Dolazni poziv / Incoming call':test?'VYRA · Push test':'VYRA';
    const body=call?'Otvori VYRA da prihvatiš poziv / Open VYRA to answer':test?'Obaveštenja rade / Notifications are working':'Nova aktivnost / New activity';
    e.waitUntil(self.registration.showNotification(title,{body,icon:'/brand/icon-192.png',badge:'/brand/icon-192.png',...(call?{tag:'vyra-call',vibrate:[200,100,200],requireInteraction:true}:{}),data:{call}}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
    const path=e.notification.data?.call?'/#messages':'/#notifications';
    const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const client=list.find(c=>new URL(c.url).origin===self.location.origin);
    if(client) { if(e.notification.data?.call) { await client.focus(); client.postMessage({type:'vyra-call'}); return; } await client.navigate(path); await client.focus(); return; }
    await self.clients.openWindow(path);
})())});
