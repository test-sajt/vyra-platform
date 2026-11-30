import {registrationAllowed} from './release.mjs';
import {submitReport} from './safety.mjs';
import {requireFeature} from './control.mjs';
import {awardPioneer} from './pioneer.mjs';
import { token, digest, hash, matches, uuid, fail, str, mail, username, choice, one, rows, esc, rate, notify } from './core.mjs';
export const hosted = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
export const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:4173';
export const cookieName = origin.startsWith('https:') ? '__Host-vyra' : 'vyra';
export function setCookie(res, value, age) {
    res.setHeader('Set-Cookie', cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (origin.startsWith('https:') ? '; Secure' : ''));
}
export function ageBand(v) {
    return choice(v, ['13-17', '18+']) === '13-17';
}
function password(v) {
    if (typeof v !== 'string' || v.length < 12 || v.length > 128)
        fail(400, 'Use a password between 12 and 128 characters.');
    return v;
}
const dummyHash = 'dummy.' + '00'.repeat(64);
export function requireStaffAssurance(ctx, requireMfa = hosted) {
    if (requireMfa && Number(ctx.assurance) !== 2)
        fail(403, 'Staff access requires two-factor authentication. Open Settings, configure an authenticator and sign in again.');
}
export async function issue(d, res, id, device, assurance = 1) {
    const raw = token();
    await d.query("INSERT INTO sessions(digest,uid,device,expires,assurance) VALUES($1,$2,$3,now()+interval '14 days',$4)", [digest(raw), id, device, assurance]);
    await d.query('INSERT INTO login_activity VALUES($1,$2,now())', [id, device]);
    await notify(d, id, null, 'login');
    setCookie(res, raw, 1209600);
}
export async function sendToken(d, id, email, purpose) {
    const raw = token();
    await d.query('DELETE FROM tokens WHERE uid=$1 AND purpose=$2', [id, purpose]);
    await d.query("INSERT INTO tokens VALUES($1,$2,$3,now()+interval '30 minutes')", [digest(raw), id, purpose]);
    const label = purpose === 'confirm' ? 'Confirm email' : 'Reset password';
    const href = origin + '/#' + purpose + '=' + raw;
    await d.query('INSERT INTO delivery(id,recipient,subject,html) VALUES($1,$2,$3,$4)', [uuid(), email, 'VYRA · ' + label, '<h1>VYRA</h1><p>' + label + ' within 30 minutes.</p><a href="' + esc(href) + '">' + label + '</a>']);
}
async function signedInProfile(d,id) {
    return one(d,"SELECT p.*,coalesce(r.role,'user') role,coalesce(v.verified,false) verified FROM profiles p LEFT JOIN user_roles r ON r.uid=p.id LEFT JOIN account_verifications v ON v.uid=p.id WHERE p.id=$1 AND p.active AND NOT p.suspended",[id]);
}
// A restricted appeal capability never creates an authenticated platform session.
async function suspendedAccess(d,res,id) {
    await d.query('SELECT id FROM profiles WHERE id=$1 FOR UPDATE',[id]);
    await d.query("DELETE FROM tokens WHERE uid=$1 AND purpose='suspension_appeal'",[id]);
    const raw=token();
    await d.query("INSERT INTO tokens(digest,uid,purpose,expires) VALUES($1,$2,'suspension_appeal',now()+interval '15 minutes')",[digest(raw),id]);
    setCookie(res,'',0);
    return {suspended:true,appealToken:raw};
}
export async function auth(action, c) {
    const { d, b, res, ip, device } = c;
    if (action === 'signup') {
        if (hosted)
            fail(400, 'Use the configured identity provider.');
        if (!registrationAllowed()) fail(503, 'New account registration is temporarily closed.');
        await requireFeature(d,'registration');
        const email = mail(b.email), u = username(b.username), teen = ageBand(b.age), pass = password(b.password), id = uuid();
        await d.query('INSERT INTO profiles(id,username,name,teen) VALUES($1,$2,$3,$4)', [id, u, str(b.name, 80) || u, teen]);
        await d.query('INSERT INTO credentials VALUES($1,$2,$3,false)', [id, email, await hash(pass)]);
        await sendToken(d, id, email, 'confirm');
        return { accepted: true };
    }
    if (action === 'signin') {
        if (hosted)
            fail(400, 'Use the configured identity provider.');
        await d.query('UPDATE profiles SET suspended=false,suspension_until=NULL WHERE suspended AND suspension_until<=now() AND id=(SELECT id FROM credentials WHERE email=$1)',[mail(b.email)]);
        const item = await one(d, 'SELECT c.*,p.suspended FROM credentials c JOIN profiles p USING(id) WHERE email=$1', [mail(b.email)]);
        if (typeof b.password !== 'string' || b.password.length > 128 || !await matches(b.password, item?.hash || dummyHash) || !item)
            fail(401, 'Email or password is incorrect.');
        if (!item.confirmed)
            fail(403, 'Confirm your email before signing in.');
        if(item.suspended) return suspendedAccess(d,res,item.id);
        await d.query('UPDATE profiles SET active=true WHERE id=$1', [item.id]);
        await awardPioneer(d,item.id);
        await issue(d, res, item.id, device);
        return { ok: true, me: await signedInProfile(d,item.id) };
    }
    if (action === 'recover' || action === 'resend') {
        if (hosted)
            fail(400, 'Use the configured identity provider.');
        const email = mail(b.email), r = await one(d, 'SELECT * FROM credentials WHERE email=$1', [email]);
        if (r && (action === 'recover' || !r.confirmed))
            await sendToken(d, r.id, email, action === 'recover' ? 'reset' : 'confirm');
        return { accepted: true };
    }
    if (action === 'confirm' || action === 'reset') {
        if (hosted)
            fail(400, 'Use the configured identity provider.');
        const t = await one(d, 'DELETE FROM tokens WHERE digest=$1 AND purpose=$2 AND expires>now() RETURNING uid', [digest(str(b.token, 100, true)), action]);
        if (!t)
            fail(400, 'Link has expired or was already used.');
        if (action === 'reset') {
            await d.query('UPDATE credentials SET hash=$2,confirmed=true WHERE id=$1', [t.uid, await hash(password(b.password))]);
            await d.query('DELETE FROM sessions WHERE uid=$1', [t.uid]);
        }
        else
            await d.query('UPDATE credentials SET confirmed=true WHERE id=$1', [t.uid]);
        await awardPioneer(d,t.uid);
        return { ok: true };
    }
    if (action === 'exchange') {
        if (!hosted)
            fail(400, 'Hosted sign-in is unavailable.');
        const reply = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + str(b.access, 16000, true) }, signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (!reply.ok)
            fail(401, 'Sign in again.');
        const u = await reply.json();
        const factor = u.factors?.find(x => x.status === 'verified' && x.factor_type === 'totp');
        if (factor) {
            let claims;
            try {
                claims = JSON.parse(Buffer.from(b.access.split('.')[1], 'base64url').toString());
            }
            catch {
                fail(401, 'Invalid identity token.');
            }
            if (claims.aal !== 'aal2')
                return { mfa: true, factor: factor.id };
        }
        if (!u.email_confirmed_at)
            fail(403, 'Confirm your email first.');
        await d.query('UPDATE profiles SET suspended=false,suspension_until=NULL WHERE id=$1 AND suspended AND suspension_until<=now()',[u.id]);
        let p = await one(d, 'SELECT * FROM profiles WHERE id=$1', [u.id]);
        if (!p) {
            if (!registrationAllowed()) fail(503, 'New account registration is temporarily closed.');
            await requireFeature(d,'registration');
            if (!b.username || !b.age)
                return { onboard: true };
            const name = username(b.username);
            await d.query('INSERT INTO profiles(id,username,name,teen) VALUES($1,$2,$3,$4)', [u.id, name, str(b.name, 80) || name, ageBand(b.age)]);
        }
        else if (p.suspended)
            return suspendedAccess(d,res,u.id);
        else
            await d.query('UPDATE profiles SET active=true WHERE id=$1', [u.id]);
        await d.query('INSERT INTO contact_emails VALUES($1,$2) ON CONFLICT(uid) DO UPDATE SET email=excluded.email', [u.id, mail(u.email)]);
        await awardPioneer(d,u.id);
        if (factor)
            await d.query('DELETE FROM sessions WHERE uid=$1 AND assurance<2', [u.id]);
        await issue(d, res, u.id, device, factor ? 2 : 1);
        return { ok: true, me: await signedInProfile(d,u.id) };
    }
    if (action === 'suspensionAppeal' || action === 'suspensionAppealHistory') {
        const capability=await one(d,"SELECT t.uid FROM tokens t JOIN profiles p ON p.id=t.uid WHERE t.digest=$1 AND t.purpose='suspension_appeal' AND t.expires>now() AND p.suspended AND (p.suspension_until IS NULL OR p.suspension_until>now()) FOR UPDATE OF p",[digest(str(b.token,100,true))]);
        if(!capability) fail(401,'Sign in again to access your appeal.');
        const id=capability.uid;
        if(action==='suspensionAppealHistory') return rows(d,"SELECT id,reason,status,created,resolution,reviewed_at FROM reports WHERE actor=$1 AND target=$2 ORDER BY id DESC LIMIT 20",[id,'appeal:'+id]);
        // At most one pending appeal per account, including across normal and restricted flows.
        const existing=await one(d,"SELECT id FROM reports WHERE actor=$1 AND target=$2 AND status='open' ORDER BY id DESC LIMIT 1",[id,'appeal:'+id]);
        if(existing) return {ok:true,id:existing.id};
        await rate(d,'suspended-appeal:'+id,3,1440);
        return submitReport(d,id,{reason:b.reason,category:'account'},'appeal');
    }
    if (action === 'logout') {
        await d.query('DELETE FROM sessions WHERE digest=$1', [c.session]);
        setCookie(res, '', 0);
        return { ok: true };
    }
}
export async function identity(d, req) {
    const raw = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1) || '';
    const session = digest(raw);
    const p = raw ? await one(d, "SELECT p.*,s.assurance AS session_assurance,coalesce(r.role,'user') role,coalesce(v.verified,false) verified FROM sessions s JOIN profiles p ON p.id=s.uid LEFT JOIN user_roles r ON r.uid=p.id LEFT JOIN account_verifications v ON v.uid=p.id WHERE s.digest=$1 AND s.expires>now() AND p.active AND NOT p.suspended", [session]) : null;
    const assurance = p?.session_assurance ?? 0;
    if (p) delete p.session_assurance;
    return { me: p || null, session, assurance };
}
