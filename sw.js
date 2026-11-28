const cache='vyra-shell-v2';
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['/offline.html','/brand/vyra-icon.webp'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vyra-shell-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')))});
self.addEventListener('push',e=>e.waitUntil((async()=>{
    let call = null;
    try { const r=await fetch('/api/incomingCall',{credentials:'same-origin',cache:'no-store'}); if(r.ok) call=(await r.json()).call; } catch {}
    const data = (()=>{try{return e.data?.json()||{}}catch{return {}}})();
    if(call?.notify && new Date(call.expires).getTime()>Date.now()) {
        await self.registration.showNotification('VYRA · Incoming call / Dolazni poziv', {body:call.data.video?'Video call / Video poziv':'Audio call / Audio poziv',icon:'/brand/icon-192.png',tag:'vyra-call',data:{call:true},vibrate:[200,100,200]});
    } else {
        await self.registration.showNotification('VYRA',{body:data.body||'New activity',icon:'/brand/icon-192.png',data:{call:false}});
    }
})()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
    if(e.notification.data?.call) {
        const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
        const client=list.find(c=>new URL(c.url).origin===self.location.origin);
        if(client) { await client.focus(); client.postMessage({type:'vyra-call'}); return; }
        await self.clients.openWindow('/#messages');
    } else await self.clients.openWindow('/#notifications');
})())});
