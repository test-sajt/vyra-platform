import { uuid, fail, one, rows, esc, str, mail, choice, url, roles, config, identifier, names, number } from './core.mjs';
import { origin } from './auth.mjs';
export async function apply(d, b) {
    if (b.website || b.consent !== true)
        fail(400, 'Review the privacy notice and consent before submitting.');
    const position = choice(b.position, await config(d, 'positions', roles)), email = mail(b.email), id = uuid(), details = { name: str(b.name, 80, true), experience: str(b.experience, 2000, true), technologies: str(b.technologies, 500, true), portfolio: url(b.portfolio), availability: str(b.availability, 300, true), motivation: str(b.motivation, 2000, true), additional: str(b.additional, 1000), consent: true };
    await d.query('INSERT INTO applications(id,email,position,details) VALUES($1,$2,$3,$4)', [id, email, position, details]);
    const payload = { id, position, email, ...details, submitted: new Date().toISOString() };
    const html = '<div style="background:#101019;color:#fff;padding:32px;font:16px Arial"><img width="48" src="' + esc(origin) + '/brand/vyra-icon.png" alt="VYRA"><h1>Development team application</h1>' + Object.entries(payload).map(([k, v]) => '<p><strong>' + esc(k) + '</strong><br>' + esc(v) + '</p>').join('') + '</div>';
    await d.query('INSERT INTO delivery(id,application,recipient,subject,html) VALUES($1,$2,$3,$4,$5)', [uuid(), id, process.env.RECRUITMENT_EMAIL || '', '[VYRA Recruitment] New Application — ' + position, html]);
    return { id, stored: true };
}
export async function jobs(db, send = fetch) {
    await db.query("DELETE FROM applications WHERE created < now()-$1::int*interval '1 day'", [Math.max(1, Number(process.env.RETENTION_DAYS) || 90)]);
    await db.exec("DELETE FROM tokens WHERE expires<now(); DELETE FROM sessions WHERE expires<now(); DELETE FROM rate_limits WHERE expires<now(); DELETE FROM delivery WHERE application IS NULL AND notice IS NULL AND created<now()-interval '30 minutes'");
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
        return;
    await db.query(`INSERT INTO delivery(id,notice,recipient,subject,html)
       SELECT gen_random_uuid(),n.id,coalesce(e.email,c.email),'VYRA · Account activity','<p>You have new activity in VYRA. Sign in to review it.</p>'
       FROM notices n JOIN profiles p ON p.id=n.recipient LEFT JOIN contact_emails e ON e.uid=p.id LEFT JOIN credentials c ON c.id=p.id AND c.confirmed
       WHERE p.active AND NOT p.suspended AND p.settings->>'emailNotices'='on' AND NOT n.seen AND n.created>now()-interval '10 minutes'
       AND NOT blocked(n.recipient,n.actor) AND coalesce(e.email,c.email) IS NOT NULL ON CONFLICT(notice) DO NOTHING`);
    const list = await rows(db, "SELECT * FROM delivery WHERE status IN ('queued','retry') AND next_try<=now() ORDER BY created LIMIT 8");
    for (const x of list) {
        try {
            const to = x.recipient || process.env.RECRUITMENT_EMAIL;
            if (!to)
                throw Error('Missing recruitment destination');
            const u = await send('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': x.id }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject: x.subject, html: x.html }), signal: AbortSignal.timeout(8000) });
            const body = await u.json();
            if (!u.ok || !body.id)
                throw Error('Provider status ' + u.status);
            await db.query("UPDATE delivery SET status='provider_accepted',provider_id=$2,tries=tries+1,html=CASE WHEN application IS NULL THEN '' ELSE html END WHERE id=$1", [x.id, body.id]);
        }
        catch (e) {
            await db.query("UPDATE delivery SET status=CASE WHEN tries>=8 THEN 'failed' ELSE 'retry' END,tries=tries+1,last_error=$2,next_try=now()+least(720,power(2,tries+1)) * interval '1 minute' WHERE id=$1", [x.id, String(e.message).slice(0, 200)]);
        }
    }
}
export async function staff(action, c) {
    const { d, b, me } = c, id = me.id, owner = me.role === 'owner';
    if (!['owner', 'administrator', 'moderator'].includes(me.role))
        fail(403, 'Staff access required.');
    const ownerOnly = () => {
        if (!owner)
            fail(403, 'Only the platform owner can make this change.');
    };
    if (action === 'dashboard') {
        const stats = await one(d, `SELECT (SELECT count(*) FROM profiles) accounts,(SELECT count(DISTINCT uid) FROM sessions WHERE seen>now()-interval '1 day') active,(SELECT count(*) FROM profiles WHERE joined>now()-interval '1 day') new_accounts,(SELECT count(*) FROM posts WHERE kind='post') posts,(SELECT count(*) FROM posts WHERE kind='story' AND published>now()-interval '24 hours') stories,(SELECT count(*) FROM posts WHERE kind='reel') reels,(SELECT coalesce(sum(bytes),0) FROM media) bytes,(SELECT count(*) FROM account_verifications WHERE verified) verified,(SELECT coalesce(sum(pg_total_relation_size(c.oid)),0) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relkind='r') database_bytes`);
        return { stats, reports: await rows(d, 'SELECT * FROM reports ORDER BY id DESC LIMIT 100'), positions: await config(d, 'positions', roles), applications: me.role === 'moderator' ? [] : await rows(d, 'SELECT a.*,e.status delivery,e.last_error FROM applications a LEFT JOIN delivery e ON e.application=a.id ORDER BY a.created DESC LIMIT 200'), audit: owner ? await rows(d, 'SELECT * FROM verification_audit ORDER BY id DESC LIMIT 100') : [], features: await rows(d, 'SELECT * FROM features ORDER BY key'), log: owner ? await rows(d, 'SELECT * FROM admin_audit ORDER BY id DESC LIMIT 50') : [], config: await config(d, 'about', {}) };
    }
    if (action === 'accounts') {
        ownerOnly();
        const q = '%' + str(b.q, 80) + '%';
        return rows(d, `SELECT ${names} account,coalesce(r.role,'user') role,p.suspended FROM profiles p LEFT JOIN user_roles r ON r.uid=p.id WHERE (p.username ILIKE $1 OR p.name ILIKE $1 OR p.id::text ILIKE $1) AND ($2='all' OR coalesce((SELECT verified FROM account_verifications WHERE uid=p.id),false)=($2='verified')) ORDER BY p.username LIMIT 60`, [q, choice(b.filter || 'all', ['all', 'verified', 'unverified'])]);
    }
    if (action === 'verify') {
        ownerOnly();
        if (typeof b.state !== 'boolean')
            fail(400, 'Choose a verification state.');
        await d.query("SELECT set_config('vyra.actor',$1,true)", [id]);
        return one(d, 'SELECT verify_account($1,$2,$3) changed', [identifier(b.target), b.state, str(b.reason, 500)]);
    }
    if (action === 'application') {
        if (me.role === 'moderator')
            fail(403, 'Recruitment access required.');
        if (b.remove)
            await d.query('DELETE FROM applications WHERE id=$1', [identifier(b.target)]);
        else
            await d.query('UPDATE applications SET status=$2 WHERE id=$1', [identifier(b.target), choice(b.status, ['Pending', 'Under Review', 'Interview', 'Accepted', 'Rejected'])]);
    }
    else if (action === 'feature') {
        ownerOnly();
        await d.query('UPDATE features SET enabled=$2 WHERE key=$1', [choice(b.key, ['posts', 'reels', 'stories', 'messages']), b.state === true]);
    }
    else if (action === 'warn') {
        const target = identifier(b.target), reason = str(b.reason, 1000, true);
        if (await one(d, "SELECT FROM user_roles WHERE uid=$1 AND role='owner'", [target]))
            fail(403, 'Owner account is protected.');
        await d.query('INSERT INTO account_warnings(target,actor,reason) VALUES($1,$2,$3)', [target, id, reason]);
        await d.query("INSERT INTO notices(recipient,kind,ref) VALUES($1,'warning',$2)", [target, reason]);
    }
    else if (action === 'configure') {
        ownerOnly();
        const k = choice(b.key, ['positions', 'about', 'maintenance', 'announcement']);
        let v;
        if (k === 'positions') {
            if (!Array.isArray(b.value))
                fail(400, 'Choose open positions.');
            v = b.value.map(x => choice(x, roles));
        }
        else if (k === 'about') {
            v = { intro: str(b.value.intro, 3000), leadership: str(b.value.leadership, 600) };
        }
        else if (k === 'maintenance') {
            v = b.value === true;
        }
        else {
            v = str(b.value, 1000, true);
            await d.query("INSERT INTO notices(recipient,kind,ref) SELECT id,'announcement',$1 FROM profiles WHERE active", [v]);
        }
        await d.query('INSERT INTO config VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]);
    }
    else if (action === 'role' || action === 'suspend') {
        ownerOnly();
        const target = identifier(b.target);
        if (target === id)
            fail(400, 'Owner account is protected.');
        if (action === 'role') {
            await d.query('DELETE FROM user_roles WHERE uid=$1', [target]);
            if (b.role !== 'user')
                await d.query('INSERT INTO user_roles VALUES($1,$2)', [target, choice(b.role, ['administrator', 'moderator', 'development', 'verified_creator'])]);
        }
        else {
            await d.query('UPDATE profiles SET suspended=$2 WHERE id=$1', [target, b.state === true]);
            await d.query('DELETE FROM sessions WHERE uid=$1', [target]);
        }
    }
    else if (action === 'moderate') {
        const report = await one(d, 'SELECT * FROM reports WHERE id=$1', [number(b.report)]);
        if (!report)
            fail(404, 'Report unavailable.');
        if (b.remove && /^post:[0-9]+$/.test(report.target))
            await d.query('DELETE FROM posts WHERE id=$1', [report.target.slice(5)]);
        if (b.remove && /^comment:[0-9]+$/.test(report.target))
            await d.query('DELETE FROM comments WHERE id=$1', [report.target.slice(8)]);
        await d.query("UPDATE reports SET status='reviewed' WHERE id=$1", [report.id]);
    }
    else
        fail(404, 'Unknown staff action.');
    await d.query('INSERT INTO admin_audit(actor,action,target) VALUES($1,$2,$3)', [id, action, String(b.target || b.key || b.report || '')]);
    return { ok: true };
}
