const root = document.documentElement;
const mobile = matchMedia('(max-width:760px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const density = {low:.5, normal:.75, high:1};
let state, layer, sheet, scope, observer, battery, frame, degraded, layout;

function stopFrameCheck() {
    cancelAnimationFrame(frame);
    frame = 0;
}

function watchFrames() {
    if (frame || degraded) return;
    let previous = 0, slow = 0;
    function sample(time) {
        const delta = time - previous;
        slow = previous && delta > 24 ? slow + delta : 0;
        previous = time;
        if (slow >= 1000) {
            degraded = true;
            frame = 0;
            sync();
        } else frame = requestAnimationFrame(sample);
    }
    frame = requestAnimationFrame(sample);
}

function sync() {
    if (!state) return;
    const paused = document.hidden || reduced.matches || root.dataset.motion === 'reduce' || root.dataset.data==='low' ||
        navigator.connection?.saveData || (battery && battery.level < .2) ||
        document.querySelector('dialog[open], .reelstream, .story-viewer');
    if (paused) {
        layer?.remove();
        layer = layout = undefined;
        stopFrameCheck();
        return;
    }
    const count = Math.floor((mobile.matches ? 24 : 48) * density[state.intensity] / (degraded ? 2 : 1));
    const key = state.effective + count;
    if (layout === key) return;
    layout = key;
    layer?.remove();
    layer = document.createElement('div');
    layer.className = 'season-particles';
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('i');
        const duration = 12 + Math.random() * 13;
        p.style.left = (100 * (i + Math.random()) / count) + '%';
        p.style.animationDuration = duration + 's';
        p.style.animationDelay = -Math.random() * duration + 's';
        p.style.setProperty('--drift', Math.round(Math.random() * 70 - 35) + 'px');
        if (i % 7 === 0 && state.effective === 'winter') {
            p.className = 'crystal';
            p.textContent = '❄';
        }
        layer.append(p);
    }
    document.body.prepend(layer);
    watchFrames();
}

export function show(next) {
    state = next;
    if (!scope) {
        const active = new AbortController();
        scope = active;
        sheet = document.createElement('link');
        sheet.rel = 'stylesheet';
        sheet.href = '/ui/season-pack.css';
        document.head.append(sheet);
        for (const [target, event] of [[mobile,'change'],[reduced,'change'],[navigator.connection,'change'],
            [document,'visibilitychange'],[window,'hashchange']])
            target?.addEventListener(event, sync, {signal:active.signal});
        observer = new MutationObserver(sync);
        observer.observe(root, {attributes:true, attributeFilter:['data-motion','data-data']});
        observer.observe(document.querySelector('#root'), {childList:true, subtree:true});
        observer.observe(document.querySelector('#dialog'), {attributes:true, attributeFilter:['open']});
        navigator.getBattery?.().then(value => {
            if (active.signal.aborted) return;
            battery = value;
            battery.addEventListener('levelchange', sync, {signal:active.signal});
            sync();
        }).catch(() => {});
    }
    sync();
}

export function stop() {
    scope?.abort();
    observer?.disconnect();
    stopFrameCheck();
    layer?.remove();
    sheet?.remove();
    scope = state = layer = layout = sheet = battery = undefined;
    degraded = false;
}
