import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitPhoto,encodePhoto,budgetVariants,isAnimatedPhoto,optimizeUploadPhoto} from '../public/ui/image-optimize.js';
import {mediaLimits} from '../src/storage.mjs';

test('dimensions, quality ladder and derivative storage budget',async()=>{
    assert.deepEqual(fitPhoto(4000,3000,1440),[1440,1080]);
    assert.deepEqual(fitPhoto(100,200,1440),[100,200]);
    assert.throws(()=>fitPhoto(10000,10000,1440));
    const calls=[];
    const canvas={toBlob(cb,type,q){calls.push(q);cb(new Blob([new Uint8Array(q>.75?400000:200000)],{type}));}};
    assert.equal((await encodePhoto(canvas,240000)).size,200000);
    assert.deepEqual(calls,[.82,.72]);
    assert.deepEqual(budgetVariants([10,40,60,5].map(size=>({blob:{size}})),100).map(x=>x.blob.size),[10,40,5]);
    const png={toBlob(cb){cb(new Blob([new Uint8Array(123)],{type:'image/png'}));}};
    assert.equal((await encodePhoto(png)).type,'image/png');
});
test('generic animated images and non-images are not flattened',async()=>{
    const animation=new Blob([Buffer.from('RIFF0000WEBPANIM'),Buffer.alloc(4)],{type:'image/webp'});
    assert.equal(await isAnimatedPhoto(animation),true);
    assert.equal(await optimizeUploadPhoto(animation),animation);
    const video=new Blob(['example'],{type:'video/mp4'});
    assert.equal(await optimizeUploadPhoto(video),video);
});
test('explicit capacity can grow but unsafe configuration is rejected',()=>{
    assert.deepEqual(mediaLimits({}),{database:400000000,storage:800000000,account:536870912});
    assert.deepEqual(mediaLimits({MEDIA_DB_LIMIT_BYTES:'2000000000',MEDIA_STORAGE_LIMIT_BYTES:'50000000000',MEDIA_ACCOUNT_LIMIT_BYTES:'2000000000'}),{database:2000000000,storage:50000000000,account:2000000000});
    assert.throws(()=>mediaLimits({MEDIA_STORAGE_LIMIT_BYTES:'1000000000001'}));
    assert.throws(()=>mediaLimits({MEDIA_ACCOUNT_LIMIT_BYTES:'-1'}));
});
