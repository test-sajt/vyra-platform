export async function encodeWidths(source,widths){
    if(window.Worker && window.OffscreenCanvas && window.createImageBitmap){
        let worker,bitmap;
        try{
            bitmap=await createImageBitmap(source);worker=new Worker('/ui/variants-worker.js');
            const result=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error('Image encoding failed')):resolve(e.data.result);worker.onerror=reject;worker.postMessage({bitmap,widths},[bitmap]);});
            return result;
        }catch{}finally{worker?.terminate();bitmap?.close();}
    }
    const entries=[];
    for(const w of widths.filter(w=>w<=source.width)){
        const h=Math.max(1,Math.round(source.height*w/source.width));
        if(h>4096)continue;
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0,w,h);
        const color=w===16?'#'+[...ctx.getImageData(8,Math.min(h-1,Math.floor(h/2)),1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''):null;
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
        if(blob && blob.size<=1048576)entries.push({w,blob,color});
        canvas.width=canvas.height=1;
    }
    return entries;
}
export async function sendWidths(id,{width,height,variants},signal) {
    for(const {w,blob,color} of variants){
        const q=new URLSearchParams({id,w,width,height,...(color?{color}:{})});
        const response=await fetch('/api/variant?'+q,{method:'POST',body:blob,signal});
        if(!response.ok)break;
    }
}

export async function uploadAvatar(file,upload){
    let img,url;
    try{
        try{img=await createImageBitmap(file,{imageOrientation:'from-image'});}
        catch{url=URL.createObjectURL(file);img=new Image();img.src=url;await img.decode();}
        const side=Math.min(img.width,img.height),size=Math.min(512,side);
        const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,size,size);
        const result=await encodeWidths(c,[16,64,128,256]);
        const master=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.85));if(!master)throw Error('Image unavailable.');
        const media=await upload(master);await sendWidths(media.id,{width:size,height:size,variants:result});return media.id;
    }finally{img?.close?.();if(url)URL.revokeObjectURL(url);}
}
