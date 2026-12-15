const root = document.documentElement;
const compact = matchMedia('(max-width:760px), (pointer:coarse) and (max-height:600px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const immersive = 'dialog[open] :is(#storyStage,.story-viewer,[data-call],#instantViewer,#instantCompose), .story-viewer:not([hidden])';
let state, layer, sheet, scope, observer, battery, layout, frame, sampled, slow, nativeReel;

function samplePerformance() {
    if (sampled || frame || reduced.matches || root.dataset.motion === 'reduce') return;
    let start, last, total = 0, misses = 0;
    function sample(now) {
        frame = 0;
        if (!layer || layer.hidden) return;
        start ??= now;
        if (last !== undefined) {
            total++;
            if (now - last > 46) misses++;
        }
        last = now;
        if (now - start < 1400) frame = requestAnimationFrame(sample);
        else {
            sampled = true;
            slow = total > 0 && misses / total > .65;
            if (slow) sync();
        }
    }
    frame = requestAnimationFrame(sample);
}

function updateFlakes(count) {
    const key = state.effective + ':' + count;
    if (layout === key) return;
    layout = key;
    const next = document.createElement('div');
    next.className = 'season-particles';
    next.inert = true;
    next.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
        const p = document.createElement('i');
        const depth = i % 3;
        const length = 23 - depth * 6 + Math.random() * 5;
        p.style.left = (100 * (i + Math.random()) / count) + '%';
        p.style.setProperty('--size', (2 + depth * 1.65 + Math.random() * 1.5).toFixed(2) + 'px');
        p.style.setProperty('--fall', length + 's');
        p.style.setProperty('--phase', -Math.random() * length + 's');
        p.style.setProperty('--sway', (3 + Math.random() * 4) + 's');
        p.style.setProperty('--drift', (9 + Math.random() * 23) + 'px');
        p.style.setProperty('--rest', Math.random() * 100 + '%');
        if (state.effective === 'winter' && i % 17 === 2) {
            p.className = 'crystal';
            p.textContent = '❄';
        }
        next.append(p);
    }
    layer?.remove();
    document.body.prepend(next);
    layer = next;
}

function sync() {
    if (!state) return;
    const mobile = compact.matches;
    const area = window.innerWidth * window.innerHeight;
    const base = mobile ? Math.max(40, Math.min(60, Math.round(area / 7200))) :
        Math.max(80, Math.min(120, Math.round(area / 12000)));
    const economy = root.dataset.data === 'low' || navigator.connection?.saveData || battery?.level < .2;
    const intensity = {low:.8, normal:1, high:1.2}[state.intensity];
    const normal = Math.max(mobile ? 40 : 80, Math.min(mobile ? 60 : 120, Math.round(base * intensity)));
    const winter = state.effective === 'winter';
    const count = Math.round(normal * (economy || slow ? .65 : 1) * (winter ? (mobile ? .55 : .65) : .55));
    updateFlakes(count);
    layer.hidden = !!((winter && (root.dataset.snow === 'off' || reduced.matches || root.dataset.motion === 'reduce')) || document.hidden || nativeReel?.isConnected || document.querySelector(immersive) || (document.fullscreenElement || document.webkitFullscreenElement)?.closest('.reel,.reelstream'));
    if (layer.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
    } else samplePerformance();
}

export function show(next) {
    state = next;
    if (!scope) {
        scope = new AbortController();
        const signal = scope.signal;
        sheet = document.createElement('link');
        sheet.rel = 'stylesheet';
        sheet.href = '/ui/season-pack.css';
        document.head.append(sheet);
        for (const [target, event] of [[compact,'change'],[reduced,'change'],[navigator.connection,'change'],
            [document,'visibilitychange'],[document,'fullscreenchange'],[document,'webkitfullscreenchange'],[window,'pageshow'],[window,'resize']])
            target?.addEventListener(event, sync, {signal});
        // iPhone's native video player can bypass the document Fullscreen API.
        document.addEventListener('webkitbeginfullscreen', event => {
            nativeReel = event.target.closest?.('.reel');
            sync();
        }, {signal, capture:true});
        document.addEventListener('webkitendfullscreen', () => { nativeReel = undefined; sync(); }, {signal, capture:true});
        // Coalesce DOM bursts and avoid layout/particle work on every mutation.
        let queued = false;
        observer = new MutationObserver(() => {
            if (queued) return;
            queued = true;
            queueMicrotask(() => { queued = false; if (!signal.aborted) sync(); });
        });
        observer.observe(root, {attributes:true, attributeFilter:['data-motion','data-data','data-snow']});
        observer.observe(document.querySelector('#root'), {childList:true, subtree:true});
        observer.observe(document.querySelector('#dialog'), {childList:true, subtree:true, attributes:true, attributeFilter:['open']});
        navigator.getBattery?.().then(value => {
            if (signal.aborted) return;
            battery = value;
            battery.addEventListener('levelchange', sync, {signal});
            sync();
        }).catch(() => {});
    }
    sync();
}

export function stop() {
    scope?.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
    layer?.remove();
    sheet?.remove();
    scope = state = layer = layout = sheet = battery = nativeReel = undefined;
    frame = 0;
    sampled = slow = false;
}
