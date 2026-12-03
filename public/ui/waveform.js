import {t} from './common.js';
export async function showWave(button,audio){
    if(!audio || button.disabled)return;
    const AC=window.AudioContext || window.webkitAudioContext;if(!AC)return;
    button.disabled=true;
    const context=new AC(),abort=new AbortController();
    const cancel=()=>abort.abort();window.addEventListener('hashchange',cancel,{once:true});
    try{
        const response=await fetch(audio.currentSrc||audio.src,{signal:abort.signal});if(!response.ok)throw Error();
        const data=await context.decodeAudioData(await response.arrayBuffer());
        if(!button.isConnected)return;
        audio.dataset.duration=String(data.duration);
        audio.dispatchEvent(new Event('durationchange'));
        const pcm=data.getChannelData(0),canvas=document.createElement('canvas'),width=240,height=40;
        canvas.width=width;canvas.height=height;canvas.setAttribute('aria-label',t('Voice waveform','Talasni oblik snimka'));
        const ctx=canvas.getContext('2d');ctx.fillStyle=getComputedStyle(button).color;
        const bins=60,step=Math.max(1,Math.floor(pcm.length/bins));
        for(let i=0;i<bins;i++){let peak=0;for(let j=i*step;j<Math.min(pcm.length,(i+1)*step);j+=8)peak=Math.max(peak,Math.abs(pcm[j]));const h=Math.max(2,peak*height);ctx.fillRect(i*4,(height-h)/2,2,h);}
        button.replaceWith(canvas);
    }finally{window.removeEventListener('hashchange',cancel);await context.close();button.disabled=false;}
}
