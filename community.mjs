import { one, rows, fail, names, str, number, identifier, choice, notify } from './core.mjs';
import { post, account } from './social.mjs';
import { requireStaffAssurance } from './auth.mjs';
export async function community(action, c) {
    const { d, b, me } = c, id = me.id;
    if (action === 'collab') {
        const item = await post(d, id, b.post);
        if (b.kind === 'invite') {
            if (item.author !== id || item.kind === 'story')
                fail(403, 'Only the post author can invite collaborators.');
            const target = identifier(b.target);
            if (target === id)
                fail(400, 'Choose a different collaborator.');
            await account(d, id, target);
            if (!await one(d, 'SELECT FROM posts p WHERE p.id=$1 AND visible($2,p) AND EXISTS(SELECT FROM follows WHERE actor=$2 AND target=$3 AND accepted)', [item.id, target, id]))
                fail(403, 'Invite an approved follower.');
            const row = await one(d, 'INSERT INTO collaborations(post,member) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING post', [item.id, target]);
            if (row)
                await notify(d, target, id, 'collaboration', item.id);
        }
        else {
            if (b.accept)
                await d.query('UPDATE collaborations SET accepted=true WHERE post=$1 AND member=$2', [item.id, id]);
            else
                await d.query('DELETE FROM collaborations WHERE post=$1 AND member=$2', [item.id, id]);
        }
        return { ok: true };
    }
    if (action === 'identityList') {
        const keys = Array.isArray(b.ids) ? b.ids.slice(0, 200).map(identifier) : [];
        return rows(d, "SELECT p.id,coalesce(v.verified,false) verified FROM profiles p LEFT JOIN account_verifications v ON v.uid=p.id WHERE p.id=ANY($2::uuid[]) AND permitted($1,p.id)", [id, keys]);
    }
    if (action === 'highlightEdit') {
        const s = await post(d, id, b.post);
        if (s.kind !== 'story' || s.author !== id)
            fail(403, 'Choose one of your stories.');
        const cover = b.cover ? identifier(b.cover) : null;
        if (cover && !await one(d, "SELECT FROM media WHERE id=$1 AND owner=$2 AND mime LIKE 'image/%'", [cover, id]))
            fail(400, 'Invalid cover.');
        await d.query("INSERT INTO reactions(post,actor,kind) VALUES($1,$2,'highlight') ON CONFLICT DO NOTHING", [s.id, id]);
        await d.query('UPDATE posts SET highlight_title=$2,highlight_cover=$3 WHERE id=$1', [s.id, str(b.title, 80), cover]);
        return { ok: true };
    }
    if (action === 'trends') {
        return rows(d, `SELECT lower(m[1]) tag,count(DISTINCT p.id) count FROM posts p CROSS JOIN LATERAL regexp_matches(translate(p.caption,'ČĆŠŽĐ','čćšžđ'),'#([[:alnum:]_čćšžđ]+)','g') m WHERE visible($1,p) AND NOT p.sensitive AND p.audience<>'close' AND EXISTS(SELECT FROM profiles author WHERE author.id=p.author AND NOT author.private AND NOT author.teen) AND NOT EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.author AND kind='mute') AND NOT EXISTS(SELECT FROM reactions WHERE post=p.id AND actor=$1 AND kind='hide') AND NOT p.archived AND p.published BETWEEN now()-interval '7 days' AND now() AND p.kind<>'story' AND length(m[1])<=79 GROUP BY lower(m[1]) ORDER BY count(DISTINCT p.id) DESC,tag LIMIT 8`, [id]);
    }
    if (action === 'collections')
        return rows(d, "SELECT collection,count(*) count FROM reactions r JOIN posts p ON p.id=r.post WHERE r.actor=$1 AND r.kind='save' AND visible($1,p) GROUP BY collection ORDER BY collection", [id]);
    if (action === 'resetRecommendations') {
        await d.query("DELETE FROM reactions WHERE actor=$1 AND kind='hide'", [id]);
        await d.query('DELETE FROM search_history WHERE actor=$1', [id]);
        await d.query("UPDATE profiles SET settings=settings || '{\"recommendations\":\"off\",\"discoveryTopics\":[]}'::jsonb WHERE id=$1",[id]);
        return { ok: true };
    }
    if (action === 'presence') {
        const keys = Array.isArray(b.ids) ? b.ids.slice(0, 16).map(identifier) : [];
        return rows(d, `SELECT p.id,max(s.seen) last_active,max(s.seen)>now()-interval '2 minutes' online FROM profiles p JOIN sessions s ON s.uid=p.id WHERE p.id=ANY($2::uuid[]) AND s.expires>now() AND NOT p.teen AND coalesce(p.settings->>'activity','off')='on' AND NOT blocked($1,p.id) AND p.active AND NOT p.suspended AND EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$1 AND accepted) GROUP BY p.id`, [id, keys]);
    }
    if (action === 'moderationLog') {
        if (!['owner', 'administrator'].includes(me.role))
            fail(403, 'Staff access required.');
        requireStaffAssurance(c);
        return me.role === 'owner' ? rows(d, 'SELECT * FROM admin_audit ORDER BY id DESC LIMIT 100') : rows(d, "SELECT id,actor,action,target,created FROM admin_audit WHERE action IN ('warn','moderate','temporarySuspend') ORDER BY id DESC LIMIT 100");
    }

}
