import { fail, str } from './core.mjs';
function safeMedia(raw) {
    try {
        const u = new URL(raw);
        if (u.protocol === 'https:' && /^media\d*\.giphy\.com$/.test(u.hostname) && !u.username && !u.password && !u.port)
            return u.href;
    }
    catch {
    }
    return '';
}
async function request(path, params) {
    if (!process.env.GIPHY_API_KEY)
        fail(503, 'GIF search is not configured.');
    const u = new URL('https://api.giphy.com/v1/gifs/' + path);
    for (const [k, v] of Object.entries({ ...params, api_key: process.env.GIPHY_API_KEY }))
        u.searchParams.set(k, v);
    const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(6000) });
    if (!r.ok)
        fail(502, 'GIF provider is unavailable.');
    return (await r.json()).data;
}
function entry(g) {
    if (!g || g.rating !== 'g')
        return null;
    const url = safeMedia(g.images?.fixed_width?.url);
    return url ? { id: g.id, title: g.title || 'GIF', url } : null;
}
export async function gifs(q) {
    const data = await request('search', { q: str(q, 60, true), rating: 'g', limit: '12' });
    return data.map(entry).filter(Boolean);
}
export async function gif(id) {
    if (!/^[a-zA-Z0-9]{2,64}$/.test(id))
        fail(400, 'Invalid GIF.');
    const g = entry(await request(id, {}));
    if (!g)
        fail(400, 'GIF unavailable.');
    return g.url;
}
