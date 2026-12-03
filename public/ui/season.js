const root = document.documentElement;
const seasons = ['winter', 'spring', 'summer', 'autumn'];
const levels = ['low', 'normal', 'high'];
const cacheKey = 'vyra-season-v1';
let saved, preview, pack, poll, revision = 0, request;
const snowKey = 'vyra-snow-enabled';
function storedSnow() { try { return localStorage.getItem(snowKey) !== 'off'; } catch { return true; } }
root.dataset.snow = storedSnow() ? 'on' : 'off';
export function snowEnabled() { return root.dataset.snow !== 'off'; }
export function setSnowEnabled(enabled) {
    root.dataset.snow = enabled ? 'on' : 'off';
    try { localStorage.setItem(snowKey, root.dataset.snow); } catch {}
    document.dispatchEvent?.(new Event('vyra-snow-change'));
    void paint().catch(() => {});
}
window.addEventListener('storage', event => { if (event.key === snowKey) setSnowEnabled(storedSnow()); });

function valid(value) {
    return value?.v === 1 && (value.effective === null || seasons.includes(value.effective)) && levels.includes(value.intensity);
}

async function paint() {
    const current = ++revision;
    // Device preview takes priority over the local debug override.
    const forced = new URLSearchParams(window.location?.search).get('snow') === '1';
    const state = preview || (forced ? {effective:'winter', intensity:saved?.intensity || 'normal'} : saved);
    if (!state) return;
    root.dataset.season = state.effective || 'off';
    root.dataset.seasonIntensity = state.intensity;
    document.dispatchEvent?.(new Event('vyra-snow-change'));
    if (!state.effective) {
        pack?.stop();
        return;
    }
    const next = await import('./season-pack.js');
    if (current !== revision) return;
    pack = next;
    pack.show(state);
}

function schedule() {
    clearTimeout(poll);
    if (!document.hidden)
        poll = setTimeout(refresh, 300000);
}

function remember(state) {
    saved = {effective: state.effective, intensity: state.intensity, v: 1};
    try { localStorage.setItem(cacheKey, JSON.stringify(saved)); } catch {}
    void paint().catch(() => {});
    schedule();
}

export function applySavedSeason(state) {
    request?.abort();
    preview = undefined;
    remember(state);
}

export function previewSeason(state) {
    preview = state;
    void paint().catch(() => {});
}

async function refresh() {
    if (document.hidden || request) return;
    const active = new AbortController();
    request = active;
    try {
        const response = await fetch('/api/season', {credentials:'omit', cache:'no-cache', signal:active.signal});
        if (response.ok) {
            const value = await response.json();
            if (!active.signal.aborted && valid(value)) remember(value);
        }
    } catch {} finally {
        if (request === active) request = undefined;
        schedule();
    }
}

function start() {
    try {
        const old = JSON.parse(localStorage.getItem(cacheKey));
        if (!saved && valid(old)) remember(old);
    } catch {}
    if (!saved) {
        const month = Number(new Intl.DateTimeFormat('en', {month:'numeric', timeZone:'Europe/Belgrade'}).format(new Date()));
        saved = {effective:seasons[Math.floor(month % 12 / 3)], intensity:'normal', v:1};
        void paint().catch(() => {});
    }
    void refresh();
}
window.addEventListener('online', refresh);
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(poll);
    else void refresh();
});
if (document.body) start();
