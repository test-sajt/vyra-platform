import {t,toast} from './common.js';
export function bindShutter(button,getStream,onVideo,onPhoto){
    const events=new AbortController(),opts={signal:events.signal};
    let hold,end,tick,recorder,chunks,cancelled=false,down=false;
    const initial=button.innerHTML;
    function stop(){clearTimeout(hold);clearTimeout(end);clearInterval(tick);button.innerHTML=initial;if(recorder?.state==='recording')recorder.stop();}
    button.addEventListener('pointerdown',ev=>{
        if(!getStream()||ev.button!==0)return;
        ev.preventDefault();down=true;button.setPointerCapture(ev.pointerId);
        hold=setTimeout(()=>{
            if(typeof MediaRecorder==='undefined')return;
            try{
                const type=['video/webm;codecs=vp8','video/mp4','video/webm'].find(MediaRecorder.isTypeSupported.bind(MediaRecorder));
                if(!type)return;
                const r=recorder=new MediaRecorder(getStream(),{mimeType:type});chunks=[];
                r.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data);};
                r.onstop=()=>{const mime=r.mimeType.split(';')[0];if(!cancelled && chunks.length)onVideo(new File(chunks,'VYRA-story.'+(mime==='video/mp4'?'mp4':'webm'),{type:mime}));recorder=null;};
                r.start();const start=Date.now();tick=setInterval(()=>{const seconds=Math.floor((Date.now()-start)/1000);button.textContent='● '+seconds+' / 15';button.style.setProperty('--capture-progress',seconds/15*360+'deg');},120);
                end=setTimeout(stop,15000);
            }catch{toast(t('Video recording unavailable.','Snimanje videa nije dostupno.'));}
        },320);
    },opts);
    button.addEventListener('pointerup',ev=>{if(!down)return;down=false;if(!recorder && getStream())void onPhoto();stop();},opts);
    button.addEventListener('pointercancel',()=>{down=false;stop();},opts);
    button.addEventListener('click',ev=>{ev.stopPropagation();ev.preventDefault();if(ev.detail===0 && getStream())void onPhoto();},opts);
    return ()=>{cancelled=true;down=false;stop();events.abort();};
}
