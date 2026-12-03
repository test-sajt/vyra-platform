import { state, t, e, field, check, form, button, ico, actions, forms, toast, api, upload, go, modal, close, person } from './common.js';
import {mountLayers,layerTools,blankLayers} from './story-layers.js';
import {bindShutter} from './capture.js';
let layers=blankLayers(),unbindShutter,storyPicks=[];
let chosen = [], already = [], resume = null, kind = 'post', urls = [], publishKey = null;
let active=0, step=0, stream=null, busy=false, reading=false, controller=null, generation=0, dirty=false, facing="environment";
const titleFor=()=>({post:t("New post","Nova objava"),story:t("New story","Nova priča"),reel:t("New Reel","Novi Reel")})[kind];
export function cleanup(){generation++;unbindShutter?.();unbindShutter=null;storyPicks=[]; stopCamera(); controller?.abort(); urls.forEach(URL.revokeObjectURL);urls=[];chosen=[];already=[];dirty=false;busy=false;reading=false;controller=null;}
function stopCamera(){stream?.getTracks().forEach(x=>x.stop());stream=null;const v=document.querySelector("#liveCamera");if(v){v.srcObject=null;v.hidden=true;}const controls=document.querySelector("#cameraControls");if(controls)controls.hidden=true;}
function draftsMarkup(drafts){return drafts.length?'<details class="accordion"><summary>'+t("Saved drafts","Sačuvani nacrti")+' ('+drafts.length+')</summary><div class="menu">'+drafts.map(d=>'<div class="row">'+button("draftLoad",e(d.body.caption||lab()[d.body.kind]),'data-id="'+e(d.id)+'"',"grow")+button("draftDelete",t("Delete","Obriši"),'data-id="'+e(d.id)+'"')+'</div>').join("")+'</div></details>':'';}

const lab = () => ({ post: t('Post', 'Objava'), story: t('Story', 'Priča'), reel: 'Reel' });
export async function studio(arg) {
    cleanup(); active=0;step=0;facing="environment";
    kind = ['story', 'reel'].includes(arg) ? arg : 'post';
    chosen = [];
    already = [];
    publishKey = crypto.randomUUID();
    const token=generation;const drafts = await api('drafts', {});if(token!==generation)return '';
    if(!arg&&!resume)return '<section class="create-launch stack"><div class="create-intro"><span class="eyebrow">VYRA / CREATE</span><h2>'+t("Make something yours.","Napravi nešto svoje.")+'</h2><p>'+t("Choose how to share your moment.","Izaberi kako želiš da podeliš trenutak.")+'</p></div>'+[["post","photo",t("Photos & videos","Fotografije i video")],["story","camera",t("A moment for 24 hours","Trenutak na 24 sata")],["reel","reels",t("Vertical video","Vertikalni video")]].map(([k,i,d])=>'<a class="create-choice" href="#create/'+k+'">'+ico(i)+'<span><strong>'+lab()[k]+'</strong><small>'+d+'</small></span>'+ico("arrow")+'</a>').join("")+draftsMarkup(drafts)+'</section>';
    let b = {};
    if (resume) {
        b = resume.body;
        kind = b.kind;
        already = b.media || [];
        resume = null;
    }
    layers=b.layers || blankLayers();
    const opt = (k) => ({ value: b[k] || '', required: false });
    const accept=kind==='reel'?'video/mp4,video/webm':'image/png,image/jpeg,image/webp,video/mp4,video/webm';
    const mediaInput = '<div class="composer-media"><div class="composer-stage '+kind+'" id="composerStage"><div id="preview"></div><video id="liveCamera" autoplay muted playsinline hidden></video><div id="cameraControls" hidden>'+button('chooseMedia',ico('photo'),'aria-label="'+t('Gallery','Galerija')+'"')+button('capturePhoto',ico('camera')+t('Capture','Fotografiši'),'','capture')+button('torch',t('Light','Svetlo'),'hidden aria-pressed="false"')+button('switchComposerCamera',t('Flip','Okreni'))+button('stopComposerCamera',t('Cancel','Otkaži'))+'</div></div><div class="media-toolbar"><span class="gallery-label">'+ico('photo')+t('Gallery','Galerija')+'</span><span id="selectionCount" aria-live="polite"></span>'+button('camera',ico('camera')+t('Camera','Kamera'))+button('chooseMedia',ico('create')+t('Add','Dodaj'))+''+'</div><input id="files" class="hidden" type="file" '+(kind!=='reel'?'multiple ':'')+'accept="'+accept+'"><input id="cameraFile" class="hidden" type="file" capture="environment" accept="'+(kind==='reel'?'video/*':'image/*')+'"><div id="mediaStrip" class="media-strip"></div>'+ (kind==='reel'?'<div id="trimVisual" class="trim-visual" hidden><strong>'+t('Trim video','Skrati video')+'</strong><label>'+t('Start','Početak')+'<input type="range" min="0" max="1" step=".1" data-trim="start"></label><label>'+t('End','Kraj')+'<input type="range" min="0" max="1" step=".1" data-trim="end"></label></div>':'') +'<p class="subtle">'+t('Select from your device. Only chosen files are visible to VYRA.','Izaberi sa uređaja. VYRA vidi samo izabrane fajlove.')+'</p></div>';
    return '<section class="composer stack" data-kind="'+kind+'"><div class="composer-head"><a class="iconbtn" href="#create" aria-label="'+t('Back','Nazad')+'">'+ico('back')+'</a><div><span class="eyebrow">VYRA / '+lab()[kind]+'</span><h2>'+titleFor()+'</h2></div><span id="stepLabel" class="mark">1 / 2</span></div>' + form('publish', mediaInput + (kind==='story'?layerTools():'') + '<div id="composerNext">'+button('composerNext',(kind==='story'?t('Next / text story','Dalje / tekstualna priča'):t('Next','Dalje'))+ico('arrow'),'','primary')+'</div><div id="composerDetails" class="stack" hidden><div class="row spread"><h3>'+t('Finish & share','Dovrši i podeli')+'</h3>'+button('composerBack',t('Back to media','Nazad na medije'))+'</div>'  + field('caption', kind==='story'?t('Story text','Tekst priče'):t('Write a caption','Napiši opis'), 'textarea', { ...opt('caption'), attrs: 'maxlength="2200"' }) + (kind === 'story' ? field('overlay', t('Text overlay or sticker', 'Tekst ili nalepnica'), 'text', opt('overlay')) + field('prompt', t('Question or poll', 'Pitanje ili anketa'), 'text', opt('prompt')) + field('options', t('Poll options, separated by |', 'Opcije ankete, odvojene znakom |'), 'text', { required: false, value: (b.options || []).join(' | ') }) + field('audience', t('Audience', 'Publika'), 'text', { value: b.audience || state.me.settings?.storyAudience || 'followers', options: [['followers', t('Profile audience', 'Publika profila')], ['close', t('Close friends', 'Bliski prijatelji')]] }) : '') + '<details class="accordion"><summary>' + t('Editing and publishing options', 'Uređivanje i opcije objave') + '</summary><div class="stack">' + field('alt', t('Alternative text', 'Alternativni tekst'), 'text', opt('alt')) + field('aspect', t('Image aspect ratio', 'Odnos stranica slike'), 'text', { options: [['original', t('Original', 'Original')], ['1', '1:1'], ['0.8', '4:5'], ['1.77778', '16:9']] }) + field('rotate', t('Image rotation', 'Rotacija slike'), 'text', { options: ['0', '90', '180', '270'] }) + field('filter', t('Image filter', 'Filter slike'), 'text', { options: [['none', t('Original colors', 'Originalne boje')], ['grayscale(1)', t('Black and white', 'Crno-belo')], ['sepia(.65)', t('Warm', 'Toplo')]] }) + field('brightness', t('Brightness (%)', 'Osvetljenje (%)'), 'range', { value: '100', attrs: 'min="50" max="150"' }) + field('contrast', t('Contrast (%)', 'Kontrast (%)'), 'range', { value: '100', attrs: 'min="50" max="150"' }) + (kind === 'reel' ? '<div class="twocol">' + field('trimStart', t('Start (seconds)', 'Početak (sekunde)'), 'number', { value: b.trimStart || 0, attrs: 'min="0" step=".1"' }) + field('trimEnd', t('End (seconds, optional)', 'Kraj (sekunde, opciono)'), 'number', { ...opt('trimEnd'), attrs: 'min="0" step=".1"' }) + '</div>' + field('audio', t('Original audio title', 'Naziv autorskog zvuka'), 'text', opt('audio')) : '') + button('tagPicker', t('Select people to tag', 'Izaberi ljude za označavanje')) + field('tags', t('Tag usernames, separated by commas', 'Korisnička imena odvojena zarezom'), 'text', { value: (b.tags || []).join(', '), required: false }) + field('location', t('Location label', 'Oznaka mesta'), 'text', opt('location')) + (state.me.kind !== 'personal' && kind !== 'story' ? field('schedule', t('Schedule publication', 'Zakaži objavu'), 'datetime-local', { required: false }) : '') + check('comments_on', t('Allow comments', 'Dozvoli komentare'), b.comments_on !== false) + check('sensitive', t('Label sensitive content', 'Označi osetljiv sadržaj'), b.sensitive) + check('hide_likes', t('Hide like counts', 'Sakrij broj sviđanja'), b.hide_likes) + '</div></details><p class="subtle" id="uploadStatus"></p>' + check('rights', t('I own this media or have permission to publish it.', 'Imam prava ili dozvolu za objavljivanje ovog sadržaja.'), false, true) + '<div class="row">'+button('draftSave',t('Save draft','Sačuvaj nacrt'))+'</div></div><div id="uploadTools" hidden><progress id="mediaProgress" max="100" value="0"></progress>'+button('cancelUpload',t('Cancel upload','Otkaži slanje'))+'</div>', t('Publish', 'Objavi')) + '</section>';
}
function preview() {
    urls.forEach(URL.revokeObjectURL);urls=[];
    const el=document.querySelector('#preview'),strip=document.querySelector('#mediaStrip');if(!el||!strip)return;
    active=Math.max(0,Math.min(active,already.length+chosen.length-1));
    const items=[...already.map(id=>({id})),...chosen.map(f=>{const src=URL.createObjectURL(f);urls.push(src);return {src,video:isVideo(f),name:f.name,file:f};})];
    const v=items[active];const trim=document.querySelector('#trimVisual');if(trim)trim.hidden=true;
    el.innerHTML=v?(v.id?'<div class="media-placeholder">'+ico('check')+'<strong>'+t('Saved attachment','Sačuvani prilog')+'</strong></div>':v.video?'<video id="selectedVideo" controls playsinline preload="metadata" src="'+v.src+'"></video>':'<img src="'+v.src+'" alt="'+e(v.name)+'">'):'<div class="media-placeholder">'+ico(kind==='reel'?'reels':'photo')+'<h3>'+t('Choose a '+(kind==='reel'?'video':'photo or video'),kind==='reel'?'Izaberi video':'Izaberi fotografiju ili video')+'</h3>'+'<p class="drop-hint">'+t('Drop files here or select from your device.','Prevuci fajlove ovde ili izaberi sa uređaja.')+'</p>'+button('chooseMedia',t('Open gallery','Otvori galeriju'),'','primary')+'</div>';
    strip.innerHTML=items.map((x,i)=>'<div class="media-thumb '+(active===i?'selected':'')+'">'+button('selectMedia',x.id?ico('check'):x.video?'<video muted playsinline preload="metadata" src="'+x.src+'#t=0.1"></video>':'<img src="'+x.src+'" alt="">','data-index="'+i+'" aria-label="'+t('Preview item','Pregled stavke')+' '+(i+1)+'" aria-pressed="'+(active===i)+'"')+'<span class="thumb-number">'+(i+1)+'</span>'+button('removeMedia',ico('close'),'data-index="'+i+'" aria-label="'+t('Remove item','Ukloni stavku')+'"','thumb-remove')+'</div>').join('');
    document.querySelector('#selectionCount').textContent=items.length+' / '+(kind==='post'?10:1);
    if(kind==='post'&&items.length>1 && strip.querySelectorAll){
        let source;strip.querySelectorAll('.media-thumb').forEach((tile,i)=>{tile.draggable=true;tile.ondragstart=()=>source=i;tile.ondragover=ev=>ev.preventDefault();tile.ondrop=ev=>{ev.preventDefault();if(source===undefined)return;active=source;actions.moveMedia({dataset:{dir:String(i-source)}});};});
    }
    if(kind==='post'&&items.length>1)strip.insertAdjacentHTML('beforeend','<div class="media-order">'+button('moveMedia',ico('back'),'data-dir="-1" aria-label="'+t('Move earlier','Pomeri ranije')+'"')+button('moveMedia',ico('arrow'),'data-dir="1" aria-label="'+t('Move later','Pomeri kasnije')+'"')+'</div>');
    if(kind==='story'&&storyPicks.length>1){
        strip.innerHTML=storyPicks.map((f,i)=>{const u=URL.createObjectURL(f);urls.push(u);return button('storyPick',isVideo(f)?'<video muted src="'+u+'"></video>':'<img src="'+u+'" alt="">','data-index="'+i+'" aria-label="'+e(f.name)+'" aria-pressed="'+(chosen[0]===f)+'"');}).join('');
    }
    if(kind==='story')el.insertAdjacentHTML('beforeend','<div class="story-editor-text" id="storyEditorText"></div>');
    if(kind==='reel'&&v?.video){const video=el.querySelector('video');video.addEventListener('loadedmetadata',()=>{const bar=document.querySelector('#trimVisual');if(!bar||!Number.isFinite(video.duration))return;bar.hidden=false;for(const input of bar.querySelectorAll('input'))input.max=String(video.duration);bar.querySelector('[data-trim=start]').value=document.querySelector('[name=trimStart]').value||0;bar.querySelector('[data-trim=end]').value=document.querySelector('[name=trimEnd]').value||video.duration;},{once:true});}else if(document.querySelector('#trimVisual'))document.querySelector('#trimVisual').hidden=true;
    // If the browser refuses a blob URL, retry the same private bytes as a data URL.
    const bySrc=new Map(items.filter(x=>x.file&&!x.video).map(x=>[x.src,x.file]));
    for(const img of [...(el.querySelectorAll?.('img')||[]),...(strip.querySelectorAll?.('img')||[])]){
        const file=bySrc.get(img.getAttribute('src'));if(!file)continue;
        const fallback=async()=>{try{const src=await imageDataUrl(file);if(img.isConnected)img.src=src;}catch{if(img.isConnected)toast(t('Photo preview unavailable. Choose the photo again.','Pregled slike nije dostupan. Izaberi fotografiju ponovo.'));}};
        img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)void fallback();
    }
    applyPreview();
}
const isVideo=f=>['video/mp4','video/webm'].includes(f.type)||(!f.type&&/\.(mp4|webm)$/i.test(f.name||''));
// Detach Android content-provider files while the picker still owns them.
// File([file]) and slice() alone can retain the original lazy provider reference.
export async function snapshotMedia(file) {
    const bytes=await file.arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>24*1024*1024) throw Error('Unreadable or oversized media');
    const type=file.type||(/\.webm$/i.test(file.name)?'video/webm':/\.mp4$/i.test(file.name)?'video/mp4':/\.png$/i.test(file.name)?'image/png':/\.webp$/i.test(file.name)?'image/webp':'image/jpeg');
    return new File([bytes],file.name,{type,lastModified:file.lastModified});
}
async function selectFiles(files){
    if(busy||reading)return;
    const valid=[...files].filter(f=>(kind==='reel'?isVideo(f):isVideo(f)||['image/jpeg','image/png','image/webp'].includes(f.type)||(!f.type&&/\.(jpe?g|png|webp)$/i.test(f.name||'')))&&f.size>0&&f.size<=24*1024*1024);
    if(valid.length!==files.length)toast(t('Some files are unreadable, unsupported or exceed 24 MiB.','Neki fajlovi nisu čitljivi, podržani ili prelaze 24 MiB.'));
    const limit=kind==='post'?10-already.length-chosen.length:kind==='story'?10:1;
    if(valid.length>limit)toast(t('Selection limit reached.','Dostignut je limit izbora.'));
    if(!valid.length||limit<=0)return;
    const token=generation;reading=true;
    const status=document.querySelector('#selectionCount');if(status)status.textContent=t('Reading media…','Učitavanje medija…');
    const ready=[];
    try {
        for(const file of valid.slice(0,limit)){
            try{ready.push(await snapshotMedia(file));}catch{if(token===generation)toast(t('Cannot read '+file.name+'. Select it again from local storage.','Ne mogu da pročitam '+file.name+'. Izaberi ga ponovo iz memorije telefona.'));}
            if(token!==generation)return;
        }
        if(!ready.length)return;
        if(kind==='post'){active=already.length+chosen.length;chosen.push(...ready);}else{already=[];if(kind==='story'){storyPicks=ready;chosen=[ready[0]];}else chosen=ready;active=0;}
        dirty=true;publishKey=crypto.randomUUID();
    } finally {if(token===generation){reading=false;preview();}}
}
function applyPreview(){const f=document.querySelector('[data-form=publish]'),img=document.querySelector('#preview img');if(!f)return;const text=document.querySelector('#storyEditorText');if(text)text.textContent=f.elements.overlay?.value||(!chosen.length&&!already.length?f.elements.caption?.value:'')||'';if(img){img.style.filter=f.elements.filter.value+' brightness('+f.elements.brightness.value+'%) contrast('+f.elements.contrast.value+'%)';img.style.transform='rotate('+f.elements.rotate.value+'deg)';const ratio=Number(f.elements.aspect.value);img.style.aspectRatio=ratio>0?String(ratio):'auto';img.style.objectFit=ratio>0?'cover':'contain';}}
function showStep(n){step=n;generation++;stopCamera();const f=document.querySelector('[data-form=publish]');if(!f)return;document.querySelector('#composerDetails').hidden=!n;document.querySelector('#composerNext').hidden=!!n;document.querySelector('#stepLabel').textContent=(n+1)+' / 2';f.querySelector('button[type=submit]').hidden=!n;document.querySelector('.composer').classList.toggle('details-step',!!n);if(n)document.querySelector('#composerDetails h3').scrollIntoView({block:'nearest'});}
export function mount(){const f=document.querySelector('#files'),c=document.querySelector('#cameraFile');if(!f||!c)return;state.composerCleanup=cleanup;state.composerGuard=next=>{if(!dirty&&!busy&&!reading)return true;if(reading){toast(t('Wait for the selected media to finish loading.','Sačekaj učitavanje izabranih medija.'));return false;}if(busy){toast(t('Cancel the upload before leaving.','Otkaži slanje pre izlaska.'));return false;}return window.confirm(t('Discard unsaved changes?','Odbaciti nesačuvane izmene?'));};for(const el of [f,c])el.onchange=async()=>{try{await selectFiles([...el.files]);}finally{el.value='';}};const form=document.querySelector('[data-form=publish]');form.addEventListener('input',ev=>{if(busy)return;if(ev.target.dataset.trim){const k=ev.target.dataset.trim==='start'?'trimStart':'trimEnd';form.elements[k].value=ev.target.value;const v=document.querySelector('#selectedVideo');if(v)v.currentTime=Number(ev.target.value);} dirty=true;publishKey=crypto.randomUUID();applyPreview();});form.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&step===0&&ev.target.tagName!=='TEXTAREA'&&ev.target.tagName!=='BUTTON')ev.preventDefault();});const zone=document.querySelector('#composerStage');if(zone){zone.addEventListener('dragover',ev=>{ev.preventDefault();if(!busy&&!reading)zone.classList.add('dragging');});zone.addEventListener('dragleave',ev=>{if(!zone.contains(ev.relatedTarget))zone.classList.remove('dragging');});zone.addEventListener('drop',ev=>{ev.preventDefault();zone.classList.remove('dragging');if(!busy&&!reading){generation++;stopCamera();selectFiles([...ev.dataTransfer.files]);}});}preview();showStep(0);if(kind==='story' && zone?.append && form.querySelector('.layer-tools')){const shutter=zone.querySelector('[data-do=capturePhoto]');
        if(shutter)unbindShutter=bindShutter(shutter,()=>stream,file=>{stopCamera();void selectFiles([file]);},()=>actions.capturePhoto());
        mountLayers(zone,form.querySelector('.layer-tools'),layers,()=>{dirty=true;publishKey=crypto.randomUUID();});if(!already.length && navigator.mediaDevices?.getUserMedia)void actions.camera();}}
actions.storyPick=el=>{const file=storyPicks[Number(el.dataset.index)];if(file){chosen=[file];already=[];active=0;dirty=true;publishKey=crypto.randomUUID();preview();}};
actions.chooseMedia=()=>{if(!busy&&!reading){generation++;stopCamera();document.querySelector('#files')?.click();}};
actions.selectMedia=el=>{if(!busy&&!reading){active=Number(el.dataset.index);preview();}};
actions.removeMedia=el=>{if(busy||reading)return;const i=Number(el.dataset.index);if(i<already.length)already.splice(i,1);else chosen.splice(i-already.length,1);dirty=true;publishKey=crypto.randomUUID();preview();};
actions.moveMedia=el=>{if(busy||reading)return;const arr=active<already.length?already:chosen,offset=arr===already?0:already.length,i=active-offset,j=i+Number(el.dataset.dir);if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];active=j+offset;dirty=true;publishKey=crypto.randomUUID();preview();};
actions.composerNext=()=>{if(reading){toast(t('Media is still loading.','Mediji se još učitavaju.'));return;}if(kind!=='story'&&!chosen.length&&!already.length){toast(t('Select media first.','Prvo izaberi medije.'));return;}showStep(1);};
actions.composerBack=()=>{if(!busy&&!reading)showStep(0);};
actions.camera=async()=>{if(busy||reading)return;if(kind==='reel'||!navigator.mediaDevices?.getUserMedia){document.querySelector('#cameraFile')?.click();return;}stopCamera();const token=++generation;try{const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing}},audio:false});if(token!==generation||!document.querySelector('#liveCamera')||state.page!=='create'){next.getTracks().forEach(x=>x.stop());return;}stream=next;const v=document.querySelector('#liveCamera');v.hidden=false;v.srcObject=stream;document.querySelector('#cameraControls').hidden=false;
        const torch=document.querySelector('[data-do=torch]');if(torch)torch.hidden=!next.getVideoTracks()[0]?.getCapabilities?.().torch;}catch{if(token===generation)toast(t('Camera unavailable. Use the device gallery or system camera.','Kamera nije dostupna. Koristi galeriju ili sistemsku kameru.'));}};
actions.torch=async el=>{const track=stream?.getVideoTracks()[0];if(!track?.getCapabilities?.().torch)return;const value=el.getAttribute('aria-pressed')!=='true';await track.applyConstraints({advanced:[{torch:value}]});el.setAttribute('aria-pressed',String(value));};
actions.switchComposerCamera=()=>{facing=facing==='environment'?'user':'environment';return actions.camera();};
actions.systemCamera=()=>{if(!busy&&!reading){generation++;stopCamera();document.querySelector('#cameraFile')?.click();}};
actions.stopComposerCamera=()=>{if(reading)return;generation++;stopCamera();};
actions.capturePhoto=async()=>{const v=document.querySelector('#liveCamera');if(!stream||!v?.videoWidth)return;const token=generation,c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.92));c.width=c.height=1;if(token!==generation||!blob)return;stopCamera();selectFiles([new File([blob],'VYRA-photo.jpg',{type:'image/jpeg'})]);};
window.addEventListener('pagehide',ev=>{if(ev.persisted)stopCamera();else cleanup();});
window.addEventListener('beforeunload',ev=>{if(dirty||busy||reading){ev.preventDefault();ev.returnValue='';}});
// Android browsers may reject a camera/gallery File in createImageBitmap even
// when the same image can be decoded by an ordinary HTML image element.
function imageDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error('Image read failed'));reader.onabort=()=>reject(Error('Image read cancelled'));reader.readAsDataURL(blob);});}
function loadPhoto(src,release=()=>{}){return new Promise((resolve,reject)=>{
    const im=new Image();const timer=setTimeout(()=>fail(),15000);
    function fail(){clearTimeout(timer);im.onload=im.onerror=null;im.src='';release();reject(Error('Image load failed'));}
    im.onload=()=>{if(!im.naturalWidth||!im.naturalHeight)return fail();clearTimeout(timer);resolve({im,width:im.naturalWidth,height:im.naturalHeight,release});};
    im.onerror=fail;im.src=src;
});}
async function decodePhoto(file){
    if(typeof createImageBitmap==='function'){try{const im=await createImageBitmap(file,{imageOrientation:'from-image'});return {im,width:im.width,height:im.height,release:()=>im.close()};}catch{}}
    const url=URL.createObjectURL(file);
    try{return await loadPhoto(url,()=>URL.revokeObjectURL(url));}catch{}
    try{return await loadPhoto(await imageDataUrl(file));}catch{}
    if(typeof createImageBitmap==='function'){try{const im=await createImageBitmap(file);return {im,width:im.width,height:im.height,release:()=>im.close()};}catch{}}
    throw Error(t('This photo could not be opened. Choose a readable JPEG, PNG or WebP image from your gallery.', 'Fotografija ne može da se učita. Izaberi ispravnu JPEG, PNG ili WebP sliku iz galerije.'));
}
import {encodeWidths,sendWidths} from './variants.js';
const imageSizes=new WeakMap();
async function edited(file, b) {
    if (!file.type.startsWith('image/') && !(!file.type && /\.(jpe?g|png|webp)$/i.test(file.name || '')))
        return !file.type&&isVideo(file)?new Blob([file],{type:/\.webm$/i.test(file.name)?'video/webm':'video/mp4'}):file;
    const decoded = await decodePhoto(file);
    const { im, width, height } = decoded;
    let canvas;
    try {
        const rot = [0, 90, 180, 270].includes(Number(b.rotate)) ? Number(b.rotate) : 0;
        const swap = rot === 90 || rot === 270, w = swap ? height : width, h = swap ? width : height;
        const requested = kind==='story'?9/16:Number(b.aspect), aspect = requested > 0 && Number.isFinite(requested) ? requested : w / h;
        const cw = Math.min(w, h * aspect), ch = cw / aspect, scale = Math.min(1, (kind==='story'?1920:1440) / Math.max(cw, ch));
        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(cw * scale));
        canvas.height = Math.max(1, Math.round(ch * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error(t('Image processing is unavailable on this device.', 'Obrada slike nije dostupna na ovom uređaju.'));
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(scale, scale);
        ctx.rotate(rot * Math.PI / 180);
        const filter = ['grayscale(1)', 'sepia(.65)'].includes(b.filter) ? b.filter + ' ' : '';
        const brightness = Math.min(150, Math.max(50, Number(b.brightness) || 100));
        const contrast = Math.min(150, Math.max(50, Number(b.contrast) || 100));
        ctx.filter = filter + 'brightness(' + brightness + '%) contrast(' + contrast + '%)';
        ctx.drawImage(im, -width / 2, -height / 2);
        // Re-encode instead of uploading raw originals (which may contain GPS/EXIF).
        // Browsers without WebP encoding may return PNG; accept its actual MIME.
        for (const type of ['image/webp', 'image/jpeg']) {
            const blob = await new Promise(resolve => {
                try { canvas.toBlob(resolve, type, .82); } catch { resolve(null); }
            });
            if (blob && blob.size && blob.size <= 24 * 1024 * 1024 && ['image/webp', 'image/png', 'image/jpeg'].includes(blob.type)) {
                const variants=await encodeWidths(canvas,[16,320,480,720,1080]);
                imageSizes.set(blob,{width:canvas.width,height:canvas.height,variants});
                return blob;
            }
        }
        throw Error(t('Image export failed. Try a smaller photo.', 'Obrada fotografije nije uspela. Pokušaj sa manjom slikom.'));
    } finally {
        decoded.release();
        if (canvas) { canvas.width = 1; canvas.height = 1; }
    }
}
async function payload(b) {
    if (chosen.length > 10)
        throw Error(t('Choose up to ten media files.', 'Izaberi najviše deset fajlova.'));
    if (kind === 'reel' && b.trimEnd && Number(b.trimEnd) <= Number(b.trimStart || 0))
        throw Error(t('End must be after the start.', 'Kraj mora biti posle početka.'));
    const status = document.querySelector('#uploadStatus');
    const token=generation;
    while (chosen.length) {
        if(controller?.signal.aborted||token!==generation)throw Error(t('Upload cancelled.','Slanje otkazano.'));
        const f = chosen[0];
        if (f.size > 24 * 1024 * 1024)
            throw Error(t('Each file must be under 24 MiB.', 'Svaki fajl mora biti manji od 24 MiB.'));
        const processed=await edited(f,b);if(token!==generation||controller?.signal.aborted)throw Error(t('Upload cancelled.','Slanje otkazano.'));
        const v = await upload(processed, pct => {
            if(status)status.textContent = t('Uploading', 'Slanje') + ' ' + f.name + ' · ' + Math.round(pct * 100) + '%';
            const progress=document.querySelector('#mediaProgress');if(progress)progress.value=Math.round(pct*100);
        }, { start: b.trimStart, end: b.trimEnd }, controller?.signal);
        if(token!==generation)throw Error(t('Upload cancelled.','Slanje otkazano.'));
        const sizes=imageSizes.get(processed);
        if(sizes)await sendWidths(v.id,sizes,controller?.signal);
        if (v.trimmed) {
            b.trimStart = 0;
            b.trimEnd = 0;
            const layout = document.querySelector('[data-form=publish]');
            if (layout?.elements.trimStart)
                layout.elements.trimStart.value = '0';
            if (layout?.elements.trimEnd)
                layout.elements.trimEnd.value = '';
        }
        already.push(v.id);
        chosen.shift();
    }
    if(status)status.textContent = '';
    if(controller?.signal.aborted)throw Error(t('Upload cancelled.','Slanje otkazano.'));
    return { kind, layers:kind==='story'?layers:undefined, caption: b.caption, alt: b.alt, location: b.location, overlay: b.overlay, prompt: b.prompt, options: (b.options || '').split('|').map(x => x.trim()).filter(Boolean), tags: (b.tags || '').split(',').map(x => x.trim().replace(/^@/, '')).filter(Boolean), trimStart: b.trimStart, trimEnd: b.trimEnd, audio: b.audio, audience: b.audience, media: already, comments_on: b.comments_on === 'on', sensitive: b.sensitive === 'on', hide_likes: b.hide_likes === 'on', schedule: b.schedule ? new Date(b.schedule).toISOString() : null, requestId: publishKey };
}
async function runUpload(task){if(busy)return;if(reading)throw Error(t('Media is still loading.','Mediji se još učitavaju.'));const token=generation;busy=true;controller=new AbortController();const f=document.querySelector('[data-form=publish]'),tools=document.querySelector('#uploadTools');if(tools)tools.hidden=false;const disabled=[...f.querySelectorAll('button,input,textarea,select')].filter(el=>!el.disabled&&el.dataset.do!=='cancelUpload');disabled.forEach(el=>el.disabled=true);try{await task();}finally{if(token===generation){busy=false;controller=null;if(tools){tools.hidden=true;tools.querySelector('button').disabled=false;}disabled.forEach(el=>el.disabled=false);preview();}}}
actions.cancelUpload=()=>controller?.abort();
forms.publish=async b=>{if(step!==1){actions.composerNext();return;}if(b.rights!=='on')throw Error(t('Confirm media rights first.','Prvo potvrdi prava na sadržaj.'));await runUpload(async()=>{const data=await payload(b);document.querySelector('[data-do=cancelUpload]').disabled=true;const result=await api('publish',data);dirty=false;busy=false;toast(t('Publication saved.','Objava je sačuvana.'));await go('item/'+result.id);});};
actions.draftSave=async()=>{const f=document.querySelector('[data-form=publish]');const b=Object.fromEntries(new FormData(f));if(chosen.length&&b.rights!=='on')throw Error(t('Confirm media rights first.','Prvo potvrdi prava na sadržaj.'));await runUpload(async()=>{const body=await payload(b);document.querySelector('[data-do=cancelUpload]').disabled=true;await api('draft',{body});dirty=false;busy=false;toast(t('Draft saved.','Nacrt je sačuvan.'));await go('create');});};
actions.draftLoad = async (el) => {
    resume = (await api('drafts', {})).find(d => String(d.id) === el.dataset.id);
    if(resume&&!['post','story','reel'].includes(resume.body?.kind)){resume=null;throw Error(t('Invalid draft.','Neispravan nacrt.'));}
    if(resume){if(dirty&&!window.confirm(t('Discard unsaved changes?','Odbaciti nesačuvane izmene?'))){resume=null;return;}dirty=false;await go('create/'+resume.body.kind);}
};
actions.draftDelete = async (el) => {
    await api('draft', { remove: el.dataset.id });
    await state.render();
};
actions.tagPicker = () => modal(t('Tag people', 'Označi ljude'), form('tagSearch', field('q', t('Find an account', 'Pronađi nalog'), 'search', { required: false }), t('Search', 'Pretraži')) + '<div class="list" id="tagResults"></div>');
forms.tagSearch = async (b) => {
    const list = await api('people', { q: b.q });
    document.querySelector('#tagResults').innerHTML = list.map(x => person(x.account, button('tagAccount', t('Add', 'Dodaj'), 'data-user="' + e(x.account.username) + '"'))).join('') || '<small>' + t('No results', 'Nema rezultata') + '</small>';
};
actions.tagAccount = el => {
    const input = document.querySelector('[name=tags]');
    const names = new Set(input.value.split(',').map(s => s.trim()).filter(Boolean));
    names.add(el.dataset.user);
    input.value = [...names].join(', ');
    dirty=true;publishKey=crypto.randomUUID();
    close();
};
