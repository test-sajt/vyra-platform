import {callsAllowed} from './release.mjs';
import { createHmac } from 'node:crypto';
import { fail } from './core.mjs';
export const CALL_SECONDS = 1500;
export const TURN_TTL = 1800;
export const callsEnabled = () => callsAllowed();
export function credentialLimits() {
    const limit = (key, fallback, maximum) => {
        const n = Number(process.env[key] || fallback);
        return Number.isSafeInteger(n) && n > 0 && n <= maximum ? n : fallback;
    };
    return { user: limit('TURN_USER_DAILY_LIMIT', 12, 100), global: limit('TURN_GLOBAL_DAILY_LIMIT', 100, 1000) };
}
export async function issueIceServers(id, request = globalThis.fetch) {
    if (!callsEnabled()) fail(503, 'Private calls are temporarily disabled.');
    const key = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
    const secret = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
    if (key || secret) {
        if (!key || !/^[a-f0-9]{32}$/i.test(key) || !secret) fail(503, 'TURN service is not configured correctly.');
        try {
            const response = await request(`https://rtc.live.cloudflare.com/v1/turn/keys/${key}/credentials/generate-ice-servers`, {
                method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ttl: TURN_TTL }), signal: AbortSignal.timeout(8000), redirect: 'error'
            });
            if (!response.ok) throw Error('provider unavailable');
            const data = await response.json();
            if (!Array.isArray(data.iceServers)) throw Error('invalid response');
            const servers = data.iceServers.flatMap(s => {
                const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(u => typeof u === 'string' && /^(?:stun:stun\.cloudflare\.com|turns?:turn\.cloudflare\.com):\d+(?:\?transport=(?:udp|tcp))?$/.test(u) && !/:53(?:\?|$)/.test(u));
                if (!urls.length) return [];
                if (urls.some(u => u.startsWith('turn'))) {
                    if (typeof s.username !== 'string' || !s.username || typeof s.credential !== 'string' || !s.credential) throw Error('invalid relay credentials');
                    return [{ urls, username: s.username, credential: s.credential }];
                }
                return [{ urls }];
            });
            if (!servers.some(s => s.username)) throw Error('missing TURN server');
            return { iceServers: servers, maxSeconds: CALL_SECONDS };
        } catch {
            fail(503, 'Call relay is temporarily unavailable. Please try again later.');
        }
    }
    if (process.env.TURN_URL && process.env.TURN_SECRET) {
        const username = Math.floor(Date.now() / 1000 + TURN_TTL) + ':' + id;
        return { iceServers: [{ urls: process.env.TURN_URL, username, credential: createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64') }], maxSeconds: CALL_SECONDS };
    }
    return { iceServers: [], maxSeconds: CALL_SECONDS };
}
