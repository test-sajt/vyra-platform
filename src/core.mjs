import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir } from 'node:fs/promises';
import { randomUUID, randomBytes, createHash, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
export const uuid = randomUUID;
export const token = () => randomBytes(32).toString('base64url');
export const digest = s => createHash('sha256').update(s).digest('hex');
const scrypt = promisify(derive);
export async function hash(pass) {
    const salt = token();
    return salt + '.' + (await scrypt(pass, salt, 64)).toString('hex');
}
export async function matches(pass, value) {
    const [salt, h] = String(value || '').split('.');
    if (!salt || !/^[a-f0-9]{128}$/i.test(h || '')) return false;
    return timingSafeEqual(await scrypt(pass, salt, 64), Buffer.from(h, 'hex'));
}
export function fail(status, msg) {
    throw Object.assign(new Error(msg), { status });
}
export function str(v, max = 500, required = false) {
    if (v == null && !required)
        return '';
    if (typeof v !== 'string' || v.trim().length > max || (required && !v.trim()))
        fail(400, 'Check the required fields and character limits.');
    return v.trim();
}
export function url(v) {
    let s = str(v, 500);
    if (s) {
        try {
            const u = new URL(s);
            if (!['https:', 'http:'].includes(u.protocol))
                throw 0;
        }
        catch {
            fail(400, 'Enter a full HTTPS or HTTP link.');
        }
    }
    return s;
}
export function choice(v, list) {
    if (!list.includes(v))
        fail(400, 'Invalid selection.');
    return v;
}
export function mail(v) {
    const s = str(v, 254, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
        fail(400, 'Enter a valid email address.');
    return s;
}
export function username(v) {
    const s = str(v, 30, true).toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(s))
        fail(400, 'Use 3–30 letters, digits or underscores.');
    return s;
}
export function identifier(v) {
    if (typeof v!=='string' || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v))
        fail(400, 'Invalid account or resource ID.');
    return v;
}
export function number(v) {
    if (!/^\d{1,18}$/.test(String(v)))
        fail(400, 'Invalid item.');
    return String(v);
}
export const rows = async (d, q, a = []) => (await d.query(q, a)).rows;
export const one = async (d, q, a = []) => (await rows(d, q, a))[0];
export const roles = ['Head of Development Team', 'Deputy Head of Development', 'Full-Stack Developer', 'Frontend Developer', 'Backend Developer', 'Mobile Developer', 'UI/UX Designer', 'QA Tester'];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function database(dir) {
    if (!process.env.DATABASE_URL && dir !== 'memory://')
        await mkdir(resolve(dir), { recursive: true });
    const remote = Boolean(process.env.DATABASE_URL) && dir !== 'memory://';
    const db = remote ? await (await import('./postgres.mjs')).postgres(process.env.DATABASE_URL) : new PGlite(dir === 'memory://' ? undefined : resolve(dir));
    if (!remote)
        await db.waitReady;
    await db.exec('CREATE TABLE IF NOT EXISTS vyra_migrations(id integer PRIMARY KEY)');
    for (const [i, file] of ['001_platform.sql', '002_delivery.sql', '003_communication.sql', '004_privacy.sql', '005_activity.sql', '006_mail_and_sessions.sql', '007_incoming_calls.sql', '008_follow_request_activity.sql', '009_turn_budget.sql', '010_security_privacy.sql', '011_media_storage.sql', '012_staff_management.sql', '013_performance.sql', '014_founding_1000.sql', '015_exclusive.sql', '016_control_center.sql', '017_safety_support.sql','018_story_overlays.sql','019_chat_streaks.sql','020_media_variants.sql','021_cloud_media.sql','022_instant_photos.sql'].entries()) {
        await db.transaction(async (d) => {
            if (remote)
                await d.exec('SELECT pg_advisory_xact_lock(795113492)');
            if (await one(d, 'SELECT FROM vyra_migrations WHERE id=$1', [i + 1]))
                return;
            await d.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
            await d.query('INSERT INTO vyra_migrations VALUES($1)', [i + 1]);
        });
    }
    return db;
}
export const names = "jsonb_build_object('id',p.id,'username',p.username,'name',p.name,'avatar',p.avatar,'verified',coalesce((SELECT verified FROM account_verifications WHERE uid=p.id),false),'role',(SELECT role FROM user_roles WHERE uid=p.id AND role <> 'verified_creator'))";
export async function notify(d, to, actor, kind, ref = '') {
    if (to !== actor)
        await d.query('INSERT INTO notices(recipient,actor,kind,ref) SELECT $1,$2,$3,$4 WHERE NOT blocked($1,$2)', [to, actor, kind, String(ref)]);
}
export async function config(d, key, def) {
    return (await one(d, 'SELECT value FROM config WHERE key=$1', [key]))?.value ?? def;
}
export async function rate(d, key, max, minutes) {
    const row = await one(d, "INSERT INTO rate_limits VALUES($1,1,now()+$2::int*interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN rate_limits.expires<now() THEN 1 ELSE rate_limits.hits+1 END,expires=CASE WHEN rate_limits.expires<now() THEN now()+$2::int*interval '1 minute' ELSE rate_limits.expires END RETURNING hits", [digest(key), minutes]);
    if (row.hits > max)
        fail(429, 'Please try again later.');
}
