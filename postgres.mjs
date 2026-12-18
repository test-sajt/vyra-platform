// Persistent LISTEN connections occasionally close during provider maintenance.
// Reconnect the listener only. Never replay a submitted transaction.
async function activityListener(pool, callback) {
    let current, timer, stopped=false, delay=1000;
    function retry(){
        if(stopped || timer)return;
        timer=setTimeout(()=>{
            timer=null;
            connect().catch(retry);
        },delay);
        timer.unref();
        delay=Math.min(delay*2,30000);
    }
    async function connect(){
        const c=await pool.connect();
        if(stopped){c.release();return;}
        function lost(){
            if(current!==c)return;
            current=null;
            c.removeListener('notification',notify);
            c.release(true);
            retry();
        }
        function notify(evt){if(!stopped && evt.channel==='vyra_activity')callback(evt.payload);}
        current=c;
        c.on('error',lost);
        c.once('end',lost);
        c.on('notification',notify);
        try {
            await c.query('LISTEN vyra_activity');
            delay=1000;
        } catch(err) {
            lost();
            throw err;
        }
    }
    try { await connect(); }
    catch(err) { stopped=true;clearTimeout(timer);throw err; }
    return async ()=>{
        stopped=true;clearTimeout(timer);
        const c=current;
        current=null;
        if(c)c.release(true);
    };
}

export async function postgres(connectionString) {
    const {default:pg}=await import('pg');
    const pool=new pg.Pool({
        connectionString,max:8,application_name:'vyra',
        options:'-c search_path=vyra,pg_catalog',connectionTimeoutMillis:15000,keepAlive:true
    });
    pool.on('error',err=>console.warn('PostgreSQL idle connection closed',err.code||err.name));
    try { await pool.query('CREATE SCHEMA IF NOT EXISTS vyra'); }
    catch(err){await pool.end();throw err;}
    const query=(sql,args=[])=>pool.query(sql,args);
    return {
        query,exec:query,
        async listen(channel,callback){
            if(channel!=='vyra_activity')throw Error('Unsupported channel');
            return activityListener(pool,callback);
        },
        close:()=>pool.end(),
        async transaction(fn){
            const c=await pool.connect();
            let broken=false;
            const lost=()=>{broken=true;};
            c.on('error',lost);
            try {
                await c.query('BEGIN');
                const txQuery=(sql,args=[])=>c.query(sql,args);
                const value=await fn({query:txQuery,exec:txQuery});
                await c.query('COMMIT');
                return value;
            } catch(err){
                if(!broken)try {await c.query('ROLLBACK');} catch {broken=true;}
                throw err;
            } finally {
                c.removeListener('error',lost);
                c.release(broken);
            }
        }
    };
}
