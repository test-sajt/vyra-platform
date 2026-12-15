import {state,t,e,ico,button,modal,close,dlg,toast,upload,api} from './common.js';
import {photoMime,photoTypes,isAnimatedPhoto,optimizeUploadPhoto,fitPhoto,encodePhoto} from './image-optimize.js';

export function chatStyle() {
    if (document.querySelector('#instantStyle')) return;
    const style=document.createElement('link');
    style.id='instantStyle';
    style.rel='stylesheet';
    style.href='/ui/instant.css';
    document.head.append(style);
}

const days=n=>n+' '+t(n===1?'day':'days',n%10===1 && n%100!==11?'dan':'dana');
function progressText(s) {
    if (s.mine && s.theirs) return t('Both sent today','Oboje ste poslali danas');
    if (s.mine) return t('Waiting for their photo','Čeka se druga strana');
    if (s.theirs) return t('Your turn today','Danas je tvoj red');
    if (s.warning) return t('Until midnight','Do ponoći');
    return s.count ? t('New day','Novi dan') : t('Start a streak','Započnite niz');
}
export function instantBar(r) {
    if (!r.direct) return '';
    const s=r.streak;
    const streak=s ? button('streakDetails','<span class="spark-count">'+(s.count?'🔥 '+e(s.count):'🔥')+'</span><span>'+e(progressText(s))+'</span>'+
        (s.mine && s.theirs ? ico('check') : s.warning ? ico('clock') : ''),'','spark-progress') : '';
    return '<div class="spark-bar">'+streak+button('chatCamera',ico('camera')+t('Instant','Trenutna'),'','instant-cta')+'</div>';
}
export function showStreak(s,peer) {
    const next=[3,7,14,30,60,100,180,365].find(n=>n>s.count) || (Math.floor(s.count/100)+1)*100;
    const who=(name,sent)=>'<li><span>'+e(name)+'</span><strong class="'+(sent?'done':'')+'">'+
        (sent?ico('check')+t('Sent','Poslato'):ico('clock')+t('Waiting','Čeka se'))+'</strong></li>';
    modal(t('Photo streak','Vatrice'),'<section class="spark-detail"><div class="spark-stats"><strong>🔥 '+days(s.count)+'</strong><span>'+
        t('Best','Rekord')+' · '+days(s.best)+'</span></div><progress value="'+s.count+'" max="'+next+'"></progress><small>'+
        t('Next milestone','Sledeći cilj')+' · '+days(next)+'</small><h3>'+t('Today','Danas')+'</h3><ul>'+
        who(t('You','Ti'),s.mine)+who(peer,s.theirs)+'</ul><p>'+
        t('Each of you sends a photo, an instant photo or a video before midnight in Belgrade. You earn one day together. Skipping a day resets the streak. Text and forwards do not count.',
          'Svako od vas treba da pošalje fotografiju, trenutnu ili video do ponoći po vremenu u Beogradu. Zajedno osvajate jedan dan. Ako preskočite dan, niz kreće ispočetka. Tekst i prosleđene poruke se ne računaju.')+
        '</p>'+button('chatCamera',ico('camera')+t('Send a photo','Pošalji sliku'),'','primary')+'</section>');
}

export function instantBubble(m) {
    const mine=m.sender===state.me.id, once=m.instant_limit===1;
    const expired=(!mine && !m.instant_remaining) || Date.parse(m.instant_expires)<=Date.now();
    const label=expired?t('Expired','Istekla'):mine?t('Photo sent','Slika poslata'):
        m.instant_remaining===m.instant_limit?t('Open photo','Otvori sliku'):t('View again','Pogledaj ponovo');
    const mode=once?t('View once','Bombica'):t('Two replays','Još 2 gledanja');
    const detail=expired?mode:mine?mode:once?t('Once · 10 s','Jednom · 10 s'):t('Views left','Preostalo')+' · '+m.instant_remaining+' × 10 s';
    const inner='<span class="instant-mark">'+(expired?ico('lock'):once?'💣':ico('camera'))+'</span><span><strong>'+label+'</strong><small>'+detail+'</small></span>';
    if (expired || mine) return '<div class="instant-card '+(expired?'used':'')+'">'+inner+'</div>';
    return button('openPhoto',inner,'data-id="'+e(m.id)+'"','instant-card');
}

// A caller, navigation or another modal can replace the dialog at any time.
function scope(box,finish) {
    const events=new AbortController(), opts={signal:events.signal};
    const live=()=>dlg.open && box.isConnected && !events.signal.aborted;
    const observer=new MutationObserver(()=>{if (!live()) dispose();});
    function dispose() {
        if (events.signal.aborted) return;
        events.abort(); observer.disconnect(); finish();
    }
    function dismiss() {
        if (live()) close();
        dispose();
    }
    observer.observe(dlg,{attributes:true,attributeFilter:['open'],childList:true});
    dlg.addEventListener('close',()=>{if(!live()) dispose();},opts);
    window.addEventListener('pagehide',dismiss,opts);
    window.addEventListener('hashchange',dismiss,opts);
    return {live,dismiss,opts};
}
const statusMessage=(code,msg)=>({
    403:t('Conversation unavailable.','Razgovor nije dostupan.'),
    410:t('This photo has expired.','Ova slika je istekla.'),
    413:t('Photo or account limit exceeded.','Prekoračen je limit za sliku ili nalog.'),
    429:t('Please try later.','Pokušaj kasnije.'),
    507:t('Media storage limit reached.','Dostignut je limit skladišta.')
}[code] || msg || t('Unable to load the photo.','Slika nije dostupna.'));

export function composeInstant(room,name,refresh) {
    const option=(value,icon,title,detail)=>'<label><input type="radio" name="life" value="'+value+'" '+(value==='once'?'checked':'')+'><span><b>'+icon+'</b><strong>'+title+'</strong><small>'+detail+'</small></span></label>';
    modal(t('Instant photo','Trenutna slika'),'<div id="instantCompose"><div class="photo-peer">'+t('To','Za')+' · <strong>'+e(name)+'</strong></div>'+
        '<div class="instant-stage"><div data-placeholder>'+ico('camera')+'<span>'+t('Take a photo or choose one','Slikaj se ili izaberi sliku')+'</span></div>'+
        '<video autoplay muted playsinline hidden></video><img hidden alt="'+t('Preview','Pregled')+'">'+
        '<div class="shutter-row" hidden><button type="button" data-shot aria-label="'+t('Take photo','Fotografiši')+'"></button><button type="button" data-flip>'+t('Flip','Okreni')+'</button></div></div>'+
        '<input type="file" accept="image/jpeg,image/webp,image/png" hidden data-file><input type="file" accept="image/*" capture="user" hidden data-native>'+
        '<div class="photo-tools"><button type="button" data-camera>'+ico('camera')+t('Camera','Kamera')+'</button><button type="button" data-gallery>'+ico('photo')+t('Gallery','Galerija')+'</button></div>'+
        '<fieldset class="instant-modes"><legend>'+t('How long will it stay?','Koliko dugo ostaje?')+'</legend>'+
        option('once','💣',t('View once','Bombica'),'1 × 10 s')+
        option('replay',ico('clock'),t('Two replays','Još 2 puta'),'3 × 10 s')+
        option('keep',ico('messages'),t('Keep','Sačuvaj'),t('In chat','U četu'))+
        '</fieldset><p class="photo-note"></p><p class="error" role="alert"></p><button type="button" data-submit disabled class="primary">'+ico('share')+'<span></span></button></div>');
    const box=dlg.querySelector('#instantCompose'), $=sel=>box.querySelector(sel);
    const video=$('video'), image=$('img'), error=$('.error'), send=$('[data-submit]'), shutter=$('.shutter-row');
    let photo,url,stream,busy=false,facing='user',revision=0;
    function stop() {
        stream?.getTracks().forEach(t=>t.stop());
        stream=null;video.srcObject=null;video.hidden=true;shutter.hidden=true;
    }
    function clear() {
        stop();
        photo=null;
        if(url) URL.revokeObjectURL(url);
        url=null; image.removeAttribute('src');image.hidden=true;
        $('[data-placeholder]').hidden=false;send.disabled=true;
    }
    const {live,dismiss,opts}=scope(box,()=>{
        clear();
        for (const input of box.querySelectorAll('input[type=file]')) input.value='';
    });
    const mode=()=>$('input[name=life]:checked').value;
    function labels() {
        const keep=mode()==='keep';
        $('.photo-note').textContent=keep?t('This photo will stay in the conversation.','Ova fotografija ostaje u razgovoru.'):
            t('Unused views expire after 24 h. Closing counts as a view. Screenshots are possible.',
              'Neiskorišćena otvaranja ističu za 24 h. Zatvaranje troši otvaranje. Moguć je snimak ekrana.');
        send.querySelector('span').textContent=keep?t('Send to chat','Pošalji u čet'):mode()==='once'?t('Send once','Pošalji bombicu'):t('Send with two replays','Pošalji sa 2 ponavljanja');
    }
    labels();
    $('.instant-modes').onchange=labels;
    async function preview(file) {
        if(!file || busy) return;
        const version=++revision;
        clear();error.textContent='';
        try {
            if(!photoTypes.includes(photoMime(file)) || !file.size || file.size>24*1024*1024 || await isAnimatedPhoto(file))
                throw Error(t('Choose a still JPEG, PNG or WebP up to 24 MiB.','Izaberi nepokretnu JPG, PNG ili WebP sliku do 24 MiB.'));
            const ready=await optimizeUploadPhoto(file,{maxEdge:1440,target:240*1024});
            if (!live() || version!==revision) return;
            url=URL.createObjectURL(ready);image.src=url;
            await image.decode();
            if (!live() || version!==revision) return;
            photo=ready;image.hidden=false;$('[data-placeholder]').hidden=true;send.disabled=false;
        } catch(ex) {
            if(live() && version===revision) {clear();error.textContent=ex.message;}
        }
    }
    for(const el of box.querySelectorAll('input[type=file]')) el.onchange=async()=>{
        const file=el.files[0];await preview(file);el.value='';
    };
    $('[data-gallery]').onclick=()=>$('[data-file]').click();
    async function camera() {
        if (busy) return;
        if (!navigator.mediaDevices?.getUserMedia) return $('[data-native]').click();
        const version=++revision;
        clear();error.textContent='';
        try {
            const cam=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1440},height:{ideal:1440}}});
            if (!live() || version!==revision || document.hidden) {cam.getTracks().forEach(t=>t.stop());return;}
            stream=cam;video.srcObject=stream;video.hidden=false;shutter.hidden=false;
            video.classList.toggle('selfie',facing==='user');
            $('[data-placeholder]').hidden=true;
            await video.play();
        } catch {
            if (!live() || version!==revision) return;
            clear();
            error.textContent=t('Camera unavailable. Choose Gallery or use the device camera.','Kamera nije dostupna. Izaberi galeriju ili kameru uređaja.');
            $('[data-camera]').onclick=()=>$('[data-native]').click();
        }
    }
    $('[data-camera]').onclick=camera;
    $('[data-flip]').onclick=()=>{facing=facing==='user'?'environment':'user';void camera();};
    $('[data-shot]').onclick=async()=>{
        if (!stream || !video.videoWidth) return;
        const version=++revision;
        const canvas=document.createElement('canvas');
        try {
            [canvas.width,canvas.height]=fitPhoto(video.videoWidth,video.videoHeight,1440);
            canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
            const blob=await encodePhoto(canvas);
            if (live() && version===revision) await preview(blob);
        } catch(ex) {error.textContent=ex.message;}
        finally {canvas.width=canvas.height=1;}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden && stream) {revision++;clear();}},opts);
    send.onclick=async()=>{
        if (busy || !photo || !live() || state.arg!==room) return;
        const chosen=mode();
        if(chosen!=='keep' && photo.size>2*1024*1024) {error.textContent=t('Choose a smaller photo.','Izaberi manju sliku.');return;}
        busy=true;error.textContent='';
        const controls=box.querySelectorAll('button,input');
        controls.forEach(el=>el.disabled=true);
        send.querySelector('span').textContent=t('Sending…','Šaljem…');
        try {
            if(chosen==='keep') {
                const saved=await upload(photo,undefined,{},opts.signal,{prepared:true});
                if(!live() || state.arg!==room) return;
                await api('message',{room,media:saved.id});
            } else {
                const q=new URLSearchParams({room,mode:chosen});
                const response=await fetch('/api/sendInstant?'+q,{method:'POST',headers:{'Content-Type':photo.type},body:photo,cache:'no-store',signal:AbortSignal.timeout(45000)});
                if(!response.ok) throw Error(statusMessage(response.status,(await response.json().catch(()=>({}))).error));
            }
        } catch(ex) {
            if(live()){error.textContent=ex.message;busy=false;controls.forEach(el=>el.disabled=false);labels();}
            return;
        }
        dismiss();
        if(state.arg===room) refresh().catch(ex=>toast(ex.message));
    };
}

let viewing=false;
export async function viewInstant(room,m,refresh) {
    if (viewing || !m?.instant_remaining || document.hidden || room!==state.arg) return;
    viewing=true;
    modal(m.instant_limit===1?t('View once','Bombica'):t('Instant photo','Trenutna slika'),
        '<div id="instantViewer"><progress max="1" value="1"></progress><div class="instant-frame"><span role="status">'+
        t('Opening…','Otvaram…')+'</span><img hidden draggable="false" alt="'+t('Instant photo','Trenutna slika')+
        '"></div><div class="instant-foot"><span></span><strong></strong></div></div>');
    const box=dlg.querySelector('#instantViewer'), image=box.querySelector('img');
    let url,tick,timeout,changed=false;
    const controller=new AbortController();
    const {live,dismiss,opts}=scope(box,()=>{
        clearInterval(tick);clearTimeout(timeout);
        controller.abort();image.removeAttribute('src');
        if(url) URL.revokeObjectURL(url);
        viewing=false;
    });
    timeout=setTimeout(()=>controller.abort(),30000);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)dismiss();},opts);
    image.oncontextmenu=ev=>ev.preventDefault();
    try {
        const res=await fetch('/api/openInstant',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({room,message:m.id}),cache:'no-store',signal:controller.signal});
        if (!res.ok) {
            if (res.status===410) {m.instant_remaining=0;changed=true;}
            throw Error(statusMessage(res.status,(await res.json().catch(()=>({}))).error));
        }
        const duration=Math.min(10000,Number(res.headers.get('x-vyra-duration')));
        const received=performance.now();
        m.instant_remaining=Number(res.headers.get('x-vyra-remaining'));
        changed=true;
        const photo=await res.blob();
        if (!live() || document.hidden || room!==state.arg) return dismiss();
        url=URL.createObjectURL(photo);image.src=url;
        await image.decode();
        if (!live() || document.hidden || room!==state.arg || !(duration>0)) return dismiss();
        clearTimeout(timeout);
        box.querySelector('[role=status]').remove();
        image.hidden=false;
        box.querySelector('.instant-foot span').textContent=m.instant_remaining ?
            t('Views left','Preostala otvaranja')+' · '+m.instant_remaining : t('Last view','Poslednje gledanje');
        const end=received+duration;
        if (end<=performance.now()) return dismiss();
        const draw=()=>{
            const left=Math.max(0,end-performance.now());
            if (!left) return dismiss();
            box.querySelector('progress').value=left/duration;
            box.querySelector('.instant-foot strong').textContent=Math.ceil(left/1000)+' s';
        };
        tick=setInterval(draw,60);
        timeout=setTimeout(dismiss,end-performance.now());
        draw();
    } catch(ex) {
        if(live()) {dismiss();toast(ex.message);}
    } finally {
        if (changed && room===state.arg) refresh(m);
    }
}
