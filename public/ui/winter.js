// Independent of the application router and authentication lifecycle.
const root=document.documentElement;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const mobile=matchMedia('(max-width:760px)');
const counts={light:[14,24],medium:[22,38],heavy:[30,52]};
const connection=navigator.connection;
let layer, intensity='off', expires=0, pollTimer, expiryTimer, fadeTimer, controller, rendered='off';
const eligible=()=>!document.hidden&&!reduce.matches&&root.dataset.motion!=='reduce'&&!connection?.saveData;
function remove(){layer?.remove();layer=undefined;rendered='off';}
function paint(){
    const target=eligible()&&Date.now()<expires&&Object.hasOwn(counts,intensity)?intensity:'off';
    if(target==='off'){
        clearTimeout(fadeTimer);
        if(layer){layer.classList.remove('is-snowing');if(!eligible())remove();else fadeTimer=setTimeout(remove,850);}
        return;
    }
    clearTimeout(fadeTimer);
    const layout=target+(mobile.matches?'-mobile':'-desktop');
    if(layer&&rendered===layout){layer.classList.add('is-snowing');return;}
    remove();
    layer=document.createElement('div');layer.className='vyra-winter';layer.setAttribute('aria-hidden','true');layer.inert=true;
    const number=counts[target][mobile.matches?0:1];
    for(let i=0;i<number;i++){
        const flake=document.createElement('span');const crystal=i%7===0;
        flake.className='vyra-winter-flake'+(crystal?' crystal':'');if(crystal)flake.textContent='❄';
        const random=Math.random, duration=12+random()*15;
        const values={x:(random()*100)+'%',size:(crystal?9+random()*6:2+random()*3.5)+'px',alpha:(.18+random()*.42).toFixed(2),duration:duration+'s',delay:(-random()*duration)+'s',sway:(random()*48-24)+'px',drift:(random()*85-42.5)+'px'};
        for(const [name,value] of Object.entries(values))flake.style.setProperty('--'+name,value);
        layer.append(flake);
    }
    document.body.append(layer);rendered=layout;
    const current=layer;requestAnimationFrame(()=>{if(layer===current)current.classList.add('is-snowing');});
}
function schedule(delay){clearTimeout(pollTimer);if(eligible())pollTimer=setTimeout(refresh,delay);}
async function refresh(){
    if(!eligible()||controller)return;
    const active=new AbortController();controller=active;
    const timeout=setTimeout(()=>active.abort(),6500);
    try{
        const response=await fetch('/api/winter-weather',{signal:active.signal,credentials:'omit',cache:'no-store'});
        if(!response.ok)throw Error('Weather unavailable');
        const data=await response.json();
        if(!['off','light','medium','heavy'].includes(data.intensity)||!Number.isFinite(data.expiresAt))throw Error('Invalid weather');
        // Server sample expiry is authoritative; cap the lifetime locally too.
        intensity=data.intensity;expires=Math.min(data.expiresAt,Date.now()+600000);
        clearTimeout(expiryTimer);expiryTimer=setTimeout(paint,Math.max(0,expires-Date.now())+50);
        paint();schedule(Math.max(15000,expires-Date.now()+100));
    }catch{intensity='off';expires=0;paint();schedule(120000);}
    finally{clearTimeout(timeout);if(controller===active)controller=undefined;}
}
function sync(){paint();if(!eligible()){clearTimeout(pollTimer);controller?.abort();return;}if(!controller&&Date.now()>=expires)void refresh();else schedule(Math.max(15000,expires-Date.now()+100));}
reduce.addEventListener('change',sync);mobile.addEventListener('change',paint);connection?.addEventListener?.('change',sync);
document.addEventListener('visibilitychange',sync);window.addEventListener('online',sync);
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-motion']});
sync();
