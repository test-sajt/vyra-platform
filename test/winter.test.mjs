import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWinterWeather} from '../src/winter.mjs';
const TTL=600000;
test('snow levels, cache, concurrent request deduplication and automatic clear',async()=>{
 let time=Date.UTC(2026,11,2),code=71,calls=0;
 const weather=createWinterWeather({env:{},now:()=>time,fetchWeather:async url=>{
  calls++;assert.equal(url.searchParams.get('latitude'),'44.0128');assert.equal(url.searchParams.get('current'),'weather_code');
  return Response.json({current:{weather_code:code,time:time/1000}});
 }});
 const results=await Promise.all([weather(),weather(),weather()]);
 assert.equal(calls,1);assert.ok(results.every(r=>r.intensity==='light'));
 code=73;time+=TTL-1;assert.equal((await weather()).intensity,'light');
 time++;assert.equal((await weather()).intensity,'medium');
 code=86;time+=TTL;assert.equal((await weather()).intensity,'heavy');
 code=0;time+=TTL;assert.equal((await weather()).intensity,'off');assert.equal(calls,4);
});
test('unavailable or stale forecast clears snow, retries, and does not expose keys',async()=>{
 let time=Date.UTC(2026,11,2),status='snow',calls=0;
 const weather=createWinterWeather({env:{VYRA_WEATHER_API_KEY:'example-test-key'},now:()=>time,fetchWeather:async url=>{
  calls++;assert.equal(url.hostname,'customer-api.open-meteo.com');assert.equal(url.searchParams.get('apikey'),'example-test-key');
  if(status==='error')throw Error('network');
  return Response.json({current:{weather_code:75,time:(time-(status==='stale'?7200000:0))/1000}});
 }});
 assert.deepEqual(await weather(),{intensity:'heavy',expiresAt:time+TTL});
 time+=TTL;status='error';assert.equal((await weather()).intensity,'off');
 await weather();assert.equal(calls,2);
 time+=120000;status='stale';assert.equal((await weather()).intensity,'off');
 time+=120000;status='snow';assert.equal((await weather()).intensity,'heavy');
});
test('disabled and invalid coordinates never call provider',async()=>{
 for(const env of [{VYRA_WINTER_MODE:'off'},{VYRA_WINTER_LAT:'100'}]){
  const weather=createWinterWeather({env,fetchWeather:()=>assert.fail('unexpected fetch')});
  assert.equal((await weather()).intensity,'off');
 }
});
