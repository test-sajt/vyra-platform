import { one, rows, fail } from './core.mjs';
import { callsEnabled, issueIceServers, TURN_TTL } from './turn.mjs';
const GB = 1_000_000_000;
export const WARN_BYTES = 700 * GB, STOP_BYTES = 900 * GB;
const CACHE_MS = 45_000;
const day = d => d.toISOString().slice(0,10);
const cfConfigured = () => Boolean(process.env.CLOUDFLARE_TURN_KEY_ID || process.env.CLOUDFLARE_TURN_API_TOKEN);
// Use a verified invoice renewal day (1–28). Keep the preceding cycle through
// renewal day UTC, and overlap one date to cover timezone/reporting boundaries.
export function budgetPeriod(now = new Date(), renewal = process.env.TURN_BILLING_DAY) {
    const n = Number(renewal);
    if (!Number.isInteger(n) || n < 1 || n > 28) throw Error('billing day required');
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (now.getUTCDate() <= n ? 1 : 0), n));
    const from = new Date(start); from.setUTCDate(from.getUTCDate()-1);
    return { period: day(start), from: day(from), to: day(now) };
}
export async function readTurnUsage(request, range) {
    const id = process.env.CLOUDFLARE_ACCOUNT_ID?.trim(), token = process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
    if (!/^[a-f0-9]{32}$/i.test(id || '') || !token) throw Error('analytics configuration required');
    for (const value of [range.from, range.to]) if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error('invalid date');
    const query = `query { viewer { accounts(filter: {accountTag: "${id}"}) { callsTurnUsageAdaptiveGroups(limit: 1, filter: {date_geq: "${range.from}", date_leq: "${range.to}"}) { sum { egressBytes } } } } }`;
    const res = await request('https://api.cloudflare.com/client/v4/graphql', {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(8000),redirect:'error'});
    if (!res.ok) throw Error('analytics unavailable');
    const data = await res.json();
    const accounts = data?.data?.viewer?.accounts;
    if (data.errors?.length || !Array.isArray(accounts) || accounts.length !== 1) throw Error('analytics rejected');
    const groups = accounts[0].callsTurnUsageAdaptiveGroups;
    if (!Array.isArray(groups) || groups.length > 1) throw Error('invalid analytics');
    if (!groups.length) return 0;
    const bytes = groups[0]?.sum?.egressBytes;
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0 || bytes > Number.MAX_SAFE_INTEGER) throw Error('invalid usage');
    return Math.ceil(bytes);
}
export function createTurnBudget(db, {analyticsFetch = globalThis.fetch, turnFetch = globalThis.fetch, now = () => new Date()} = {}) {
    // One DB row serializes checks + issuance even across concurrent instances.
    async function check(d, force = false) {
        let state = await one(d,'SELECT * FROM turn_budget_state WHERE id=1 FOR UPDATE');
        if (!cfConfigured()) return { status: callsEnabled()?'not_cloudflare':'disabled', allowed:callsEnabled(), usedBytes:null, warnBytes:WARN_BYTES, stopBytes:STOP_BYTES };
        const time = now(); let range;
        try { range = budgetPeriod(time); } catch {}
        const configured = range && /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID || '') && process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
        const changed = configured && state.period !== range.period;
        if (changed) {
            await d.query("UPDATE turn_budget_state SET period=$1,high_bytes=0,measured_bytes=NULL,checked_at=NULL,status='checking',warned=false,stopped=false WHERE id=1",[range.period]);
            state = await one(d,'SELECT * FROM turn_budget_state WHERE id=1');
        }
        let status = state.status, high = Number(state.high_bytes), measured = state.measured_bytes == null ? null : Number(state.measured_bytes), checked = state.checked_at;
        if (!configured) status='unconfigured';
        else if (!callsEnabled()) status='disabled';
        else if (state.stopped) status='limit';
        else if (force || !checked || time-new Date(checked)>=CACHE_MS || time-new Date(checked)<0 || !['ok','warning','unavailable'].includes(status)) {
            try {
                measured = await readTurnUsage(analyticsFetch,range);
                high = Math.max(high,measured);
                status = high >= STOP_BYTES ? 'limit' : high >= WARN_BYTES ? 'warning' : 'ok';
            } catch { status='unavailable'; }
            checked=time.toISOString();
        }
        const stopped=Boolean(state.stopped || high>=STOP_BYTES);
        if (stopped && callsEnabled() && configured) status='limit';
        if (high>=WARN_BYTES && !state.warned) {
            await d.query("INSERT INTO notices(recipient,kind,ref) SELECT uid,'announcement',$1 FROM user_roles WHERE role='owner'",['VYRA TURN: 700 GB warning / upozorenje. Check Cloudflare Billing.']);
        }
        if (stopped && !state.stopped) {
            await d.query("INSERT INTO notices(recipient,kind,ref) SELECT uid,'announcement',$1 FROM user_roles WHERE role='owner'",['VYRA TURN: 900 GB safety stop / pozivi zaustavljeni. Check Cloudflare Billing.']);
        }
        await d.query('UPDATE turn_budget_state SET high_bytes=$1,measured_bytes=$2,checked_at=$3,status=$4,warned=$5,stopped=$6 WHERE id=1',[high,measured,checked,status,state.warned||high>=WARN_BYTES,stopped]);
        return {status,allowed:status==='ok'||status==='warning',usedBytes:configured&&measured!==null?high:null,measuredBytes:measured,checkedAt:checked,periodStart:range?.from||null,periodEnd:range?.to||null,warnBytes:WARN_BYTES,stopBytes:STOP_BYTES};
    }
    async function revoke(d) {
        // Keep retrying failed revocations until credential expiry. Never expose usernames in UI/logs.
        await d.query('DELETE FROM turn_budget_credentials WHERE expires_at <= $1',[now().toISOString()]);
        const key=process.env.CLOUDFLARE_TURN_KEY_ID, token=process.env.CLOUDFLARE_TURN_API_TOKEN;
        if (!key || !token) return;
        const active=await rows(d,'SELECT username FROM turn_budget_credentials WHERE key_id=$1 LIMIT 64',[key]);
        for (let i=0;i<active.length;i+=8) await Promise.all(active.slice(i,i+8).map(async ({username})=>{
            try {
                const r=await turnFetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${key}/credentials/${encodeURIComponent(username)}/revoke`,{method:'POST',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4000),redirect:'error'});
                if (r.status===204 || r.status===404) await d.query('DELETE FROM turn_budget_credentials WHERE key_id=$1 AND username=$2',[key,username]);
            } catch { /* retry on next poll */ }
        }));
    }
    async function status(force=false) {
        const result=await db.transaction(d=>check(d,force));
        return result;
    }
    let polling=false;
    async function poll() {
        if (polling || !cfConfigured()) return;
        polling=true;
        try {
            const s=await status();
            if (!s.allowed) await db.transaction(revoke);
            else await db.query('DELETE FROM turn_budget_credentials WHERE expires_at <= $1',[now().toISOString()]);
        } finally { polling=false; }
    }
    async function requireAllowed() {
        const s=await status();
        if (!s.allowed) fail(503,'Calls are paused by the usage protection. / Pozivi su pauzirani zbog zaštite potrošnje.');
        return s;
    }
    async function issue(id) {
        // Do not throw inside the transaction after a budget decision, or its latch would roll back.
        const result=await db.transaction(async d=>{
            const s=await check(d);
            if (!s.allowed) return null;
            const data=await issueIceServers(id,turnFetch);
            if (cfConfigured()) for (const username of new Set(data.iceServers.map(x=>x.username).filter(Boolean)))
                await d.query('INSERT INTO turn_budget_credentials(key_id,username,expires_at) VALUES($1,$2,$3) ON CONFLICT(key_id,username) DO UPDATE SET expires_at=excluded.expires_at',[process.env.CLOUDFLARE_TURN_KEY_ID,username,new Date(now().getTime()+TURN_TTL*1000).toISOString()]);
            return data;
        });
        if (!result) fail(503,'Calls are paused by the usage protection. / Pozivi su pauzirani zbog zaštite potrošnje.');
        return result;
    }
    return {status,poll,requireAllowed,issue};
}
