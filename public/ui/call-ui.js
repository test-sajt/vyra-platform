import {t,e,avatar,accountName,button,ico} from './common.js';
const transitions={idle:['outgoing-ringing','incoming-ringing'],'outgoing-ringing':['connecting','ended'],'incoming-ringing':['connecting','ended'],connecting:['connected','reconnecting','ended'],connected:['reconnecting','ended'],reconnecting:['connected','ended'],ended:[]};
export function transition(from,to){return transitions[from]?.includes(to)?to:from;}
export function ringView(account,video,incoming){
    const label=incoming?(video?t('Incoming video call','Dolazni video poziv'):t('Incoming audio call','Dolazni audio poziv')):t('Calling…','Pozivanje…');
    return '<section data-call class="call-stage"><div class="call-portrait">'+avatar(account)+'</div><h2>'+accountName(account)+'</h2><p role="status">'+e(label)+'</p><div class="call-actions">'+
       (incoming?button('pickup',ico(video?'camera':'phone')+t('Accept','Prihvati'),'','accept-call'):'')+button('hangup',ico('phone')+(incoming?t('Decline','Odbij'):t('Cancel','Otkaži')),'','danger')+'</div></section>';
}
export function liveView(account,video){
    return '<section class="call-stage in-call" data-call><video class="callvideo" id="remoteCall" autoplay playsinline></video>'+
      '<div class="call-identity">'+avatar(account)+accountName(account)+'</div><video class="callself" id="selfCall" muted autoplay playsinline '+(video?'':'hidden')+'></video>'+
      '<div class="call-hud"><p data-call-status aria-live="polite"></p><time data-call-clock></time><small data-quality></small><div class="call-actions">'+[
        ['muteCall',t('Mic','Mikrofon')],...(video?[['cameraCall',t('Camera','Kamera')],['flipCall',t('Flip','Okreni')]]:[]),['soundCall',t('Sound','Zvuk')]].map(([k,v])=>button(k,e(v),'aria-pressed="true"')).join('')+
      button('hangup',ico('phone')+t('End','Završi'),'','danger')+'</div></div></section>';
}
export function bindCall(c,active){
    const self=document.querySelector('#selfCall'),status=document.querySelector('[data-call-status]'),clock=document.querySelector('[data-call-clock]');
    const names={connecting:t('Connecting…','Povezivanje…'),connected:t('Connected','Veza uspostavljena'),reconnecting:t('Reconnecting…','Ponovno povezivanje…')};
    c.showStatus=()=>{status.textContent=names[c.stage]||'';};c.showStatus();
    c.clock=setInterval(()=>{if(c.connectedAt){const n=Math.floor((Date.now()-c.connectedAt)/1000);clock.textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}},1000);
    if(navigator.wakeLock?.request)navigator.wakeLock.request('screen').then(lock=>active()?c.wake=lock:lock.release()).catch(()=>{});
    self.onpointerdown=ev=>{self.setPointerCapture(ev.pointerId);self.onpointermove=p=>{const box=self.parentElement.getBoundingClientRect();self.style.left=Math.min(box.width-self.offsetWidth,Math.max(0,p.clientX-box.left-self.offsetWidth/2))+'px';self.style.top=Math.min(box.height-self.offsetHeight,Math.max(0,p.clientY-box.top-self.offsetHeight/2))+'px';self.style.right='auto';};};
    self.onpointerup=self.onpointercancel=()=>self.onpointermove=null;
}
