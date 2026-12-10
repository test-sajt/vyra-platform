// Shared photo encoding: bounded dimensions and adaptive quality, no upscaling.
export const photoTypes=['image/jpeg','image/png','image/webp'];
export const photoMime=file=>file.type||(/\.png$/i.test(file.name||'')?'image/png':/\.webp$/i.test(file.name||'')?'image/webp':/\.jpe?g$/i.test(file.name||'')?'image/jpeg':'');
export function fitPhoto(width,height,maxEdge){
    if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width*height>40000000)throw Error('Invalid photo dimensions (maximum 40 megapixels).');
    const scale=Math.min(1,maxEdge/Math.max(width,height));
    return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
const encode=(canvas,type,quality)=>new Promise(resolve=>{try{canvas.toBlob(resolve,type,quality);}catch{resolve(null);}});
export async function encodePhoto(canvas,target=280*1024){
    let best;
    for(const quality of [.82,.72,.62]){
        const blob=await encode(canvas,'image/webp',quality);
        if(!blob?.size||!photoTypes.includes(blob.type))continue;
        if(!best||blob.size<best.size)best=blob;
        if(blob.size<=target||blob.type!=='image/webp')break;
    }
    // PNG fallback keeps transparency on browsers without WebP support.
    if(!best)best=await encode(canvas,'image/png');
    if(!best?.size||best.size>24*1024*1024)throw Error('Image export failed. Try a smaller photo.');
    return best;
}
// Preserve animations in generic uploads; the Studio editor is intentionally static.
export async function isAnimatedPhoto(file,mime=photoMime(file)){
    if(mime!=='image/png'&&mime!=='image/webp')return false;
    const view=new DataView(await file.arrayBuffer());
    const webp=mime==='image/webp';let offset=webp?12:8;
    while(offset+8<=view.byteLength){
        const type=String.fromCharCode(...new Uint8Array(view.buffer,offset+(webp?0:4),4));
        const size=view.getUint32(offset+(webp?4:0),webp);
        if(type===(webp?'ANIM':'acTL')||type==='ANMF')return true;
        if(type==='IDAT'||type==='VP8 '||type==='VP8L')return false;
        offset+=webp?8+size+(size%2):12+size;
    }
    return false;
}
export async function optimizeUploadPhoto(file,{maxEdge=1440,target=240*1024}={}){
    const mime=photoMime(file);
    if(!photoTypes.includes(mime)||file.size>24*1024*1024)return file;
    if(await isAnimatedPhoto(file,mime))return file.type?file:new Blob([file],{type:mime});
    let image,url,canvas;
    try{
        if(typeof createImageBitmap==='function')try{image=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
        if(!image){url=URL.createObjectURL(file);image=new Image();image.src=url;await image.decode();}
        const [w,h]=fitPhoto(image.width,image.height,maxEdge);
        canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
        ctx.drawImage(image,0,0,w,h);
        return await encodePhoto(canvas,target);
    }finally{image?.close?.();if(url)URL.revokeObjectURL(url);if(canvas)canvas.width=canvas.height=1;}
}
// Smaller derivatives should not cost more than the master they replace in delivery.
export function budgetVariants(variants,masterBytes){
    let remaining=Math.floor(masterBytes*.55);
    return variants.filter(v=>{if(v.blob.size>remaining)return false;remaining-=v.blob.size;return true;});
}
