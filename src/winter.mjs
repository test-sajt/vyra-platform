// One shared weather sample for the entire deployment; never use visitor location.
const SNOW = new Map([[71,'light'],[73,'medium'],[75,'heavy'],[77,'light'],[85,'medium'],[86,'heavy']]);
const TTL = 10 * 60_000, RETRY = 2 * 60_000;
export function createWinterWeather({env=process.env, fetchWeather=globalThis.fetch, now=Date.now}={}) {
    let sample={intensity:'off',expiresAt:0}, next=0, pending;
    const mode=env.VYRA_WINTER_MODE || 'auto';
    const latitude=Number(env.VYRA_WINTER_LAT || '44.0128'), longitude=Number(env.VYRA_WINTER_LON || '20.9114');
    const key=env.VYRA_WEATHER_API_KEY?.trim();
    return async function winter() {
        const time=now();
        if(mode==='on') return {intensity:'medium',expiresAt:time+TTL};
        if(mode!=='auto' || !Number.isFinite(latitude) || Math.abs(latitude)>90 || !Number.isFinite(longitude) || Math.abs(longitude)>180) return {intensity:'off',expiresAt:time+TTL};
        if(time<next) return sample;
        if(pending) return pending;
        pending=(async()=>{
            try {
                const url=new URL(key?'https://customer-api.open-meteo.com/v1/forecast':'https://api.open-meteo.com/v1/forecast');
                url.search=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),current:'weather_code',timeformat:'unixtime',timezone:'GMT'});
                if(key) url.searchParams.set('apikey',key);
                const response=await fetchWeather(url,{signal:AbortSignal.timeout(4500),redirect:'error'});
                if(!response.ok) throw Error('Weather unavailable');
                const current=(await response.json()).current;
                const stamp=current?.time*1000;
                if(!Number.isInteger(current?.weather_code)||!Number.isFinite(stamp)||Math.abs(now()-stamp)>60*60_000) throw Error('Weather sample invalid or stale');
                sample={intensity:SNOW.get(current.weather_code)||'off',expiresAt:now()+TTL};
                next=sample.expiresAt;
            } catch {
                // Never keep decorative snow indefinitely when the provider is down.
                sample={intensity:'off',expiresAt:now()+RETRY};
                next=sample.expiresAt;
            }
            return sample;
        })();
        try{return await pending;}finally{pending=undefined;}
    };
}
