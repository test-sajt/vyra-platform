import { config, fail, one, rate } from './core.mjs';

const defaults = Object.freeze({mode: 'auto', intensity: 'normal'});
const modes = ['auto', 'winter', 'spring', 'summer', 'autumn', 'off'];
const levels = ['low', 'normal', 'high'];
const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function resolveSeason(now, cfg = defaults) {
    const parts = Object.fromEntries(calendar.formatToParts(now).map(p => [p.type, p.value]));
    const month = Number(parts.month);
    const automatic = ['winter', 'spring', 'summer', 'autumn'][Math.floor(month % 12 / 3)];
    const effective = cfg.mode === 'auto' ? automatic : cfg.mode === 'off' ? null : cfg.mode;
    return {...cfg, effective, date: [parts.year, parts.month, parts.day].join('-')};
}

export async function seasonState(d) {
    return resolveSeason(new Date(), await config(d, 'season', defaults));
}

export function publicSeason({effective, intensity}) {
    return {effective, intensity, v: 1};
}

export async function seasonDashboard(d) {
    const lastChange = await one(d, `SELECT coalesce(p.username, a.actor::text) AS actor, a.created
        FROM admin_audit a LEFT JOIN profiles p ON p.id=a.actor
        WHERE a.action='season' ORDER BY a.id DESC LIMIT 1`);
    return {...await seasonState(d), lastChange: lastChange ?? null};
}

// The staff transaction already serializes owner writes, including the first config insert.
export async function saveSeason(d, actor, input) {
    if (Object.keys(input).length !== 2 || !modes.includes(input.mode) || !levels.includes(input.intensity))
        fail(400, 'Invalid seasonal atmosphere settings.');
    const next = {mode: input.mode, intensity: input.intensity};
    const record = await one(d, "SELECT value FROM config WHERE key='season' FOR UPDATE");
    const previous = record?.value ?? defaults;
    if (previous.mode !== next.mode || previous.intensity !== next.intensity) {
        await rate(d, 'staff:season:' + actor, 30, 5);
        await d.query("INSERT INTO config(key,value) VALUES('season',$1::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [JSON.stringify(next)]);
        await d.query("INSERT INTO admin_audit(actor,action,target,details) VALUES($1,'season',$2,$3)", [actor, next.mode + '/' + next.intensity, {previous, next}]);
    }
    return seasonDashboard(d);
}
