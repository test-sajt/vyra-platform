const root = document.documentElement;
const seasons = ['winter', 'spring', 'summer', 'autumn'];
const levels = ['low', 'normal', 'high'];
const cacheKey = 'vyra-season-v1';
let saved, preview, pack, poll, revision = 0, request;

function valid(value) {
    return value?.v === 1 && (value.effective === null || seasons.includes(value.effective)) && levels.includes(value.intensity);
}

async function paint() {
    const current = ++revision;
    const state = preview || saved;
    if (!state) return;
    root.dataset.season = state.effective || 'off';
    root.dataset.seasonIntensity = state.intensity;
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
    if (!document.hidden && (!saved || saved.effective !== null))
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
    void refresh();
}
window.addEventListener('online', refresh);
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(poll);
    else void refresh();
});
requestAnimationFrame(() => {
    if (window.requestIdleCallback) window.requestIdleCallback(start, {timeout:1200});
    else requestAnimationFrame(start);
});
