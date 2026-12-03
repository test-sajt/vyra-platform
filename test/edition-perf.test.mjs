import {test} from 'node:test';
import assert from 'node:assert/strict';
import {report} from '../scripts/perf-report.mjs';
test('hashed boot graph meets transfer budgets and sends immutable validators',async()=>{
    const perf=await report();
    assert.ok(perf.jsGzip>0 && perf.jsGzip<=60*1024,'boot JS '+perf.jsGzip);
    assert.ok(perf.cssGzip>0 && perf.cssGzip<=25*1024,'CSS '+perf.cssGzip);
    assert.ok(perf.bootModules.some(p=>p.includes('/ui/social.js?v=')));
    for(const url of perf.bootModules){
        const asset=perf.files.find(x=>x.path===url.split('?')[0]);
        assert.ok(asset?.etag && asset.cache.includes('immutable'),url);
    }
});
