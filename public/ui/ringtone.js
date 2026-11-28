let context, active = false, interval, nodes = [];
function stopNodes() { for (const node of nodes) { try { node.stop(); } catch {} } nodes = []; }
function tone() {
    if (!active || context?.state !== 'running') return;
    stopNodes();
    const start = context.currentTime;
    for (const delay of [0, 0.32]) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.type = 'sine'; osc.frequency.value = delay ? 660 : 520;
        osc.connect(gain); gain.connect(context.destination);
        const t = start + delay;
        gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(0.10,t+0.025);
        gain.gain.setValueAtTime(0.10,t+0.20); gain.gain.linearRampToValueAtTime(0,t+0.28);
        osc.start(t); osc.stop(t+0.29); nodes.push(osc);
    }
}
export async function unlock() {
    try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context ||= new Audio();
        if (context.state !== 'running') await context.resume();
        if (active) tone();
        return context.state === 'running';
    } catch {}
}
// Browser policy requires a real user gesture. Install before the first app click.
document.addEventListener('pointerdown', unlock, { passive: true });
document.addEventListener('keydown', unlock);
document.addEventListener('click', unlock, {capture:true});
document.addEventListener('touchend', unlock, {passive:true});
export function startRingtone() { stopRingtone(); active = true; tone(); interval = setInterval(tone, 2200); }
export function stopRingtone() { active = false; clearInterval(interval); stopNodes(); }

export async function testRingtone() {
    const ready=await unlock();
    if(!ready) throw Error('Browser audio is blocked / Pregledač blokira zvuk.');
    if(active) return;
    startRingtone(); setTimeout(()=>stopRingtone(),1500);
}
