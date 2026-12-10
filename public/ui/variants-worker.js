self.onmessage=async({data:{bitmap,widths}})=>{
    try{
        const result=[];
        for(const w of widths.filter(w=>w<=bitmap.width)){
            const h=Math.max(1,Math.round(bitmap.height*w/bitmap.width));if(h>4096)continue;
            const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,w,h);
            const color=w===16?'#'+[...ctx.getImageData(8,Math.floor(h/2),1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''):null;
            let blob=await c.convertToBlob({type:'image/webp',quality:w<=320?.72:.76});
            if(blob.type!=='image/webp')blob=await c.convertToBlob({type:'image/jpeg',quality:w<=320?.72:.76});
            if(blob.size<=1048576)result.push({w,blob,color});
        }
        self.postMessage({result});
    }catch{self.postMessage({error:true});}finally{bitmap.close();}
};
