import {featureEnabled,requireFeature} from './control.mjs';
import {one,rows,fail,names} from './core.mjs';

// Current aggregate counts only: reactions have no event timestamp, and views
// represent recorded unique account reactions, not impressions or watch time.
export async function creator(action,{d,b,me}) {
    const id=me.id;
    if(action==='creatorProgram') {
        if(typeof b.enabled!=='boolean'||Object.keys(b).some(k=>k!=='enabled')) fail(400,'Choose whether to join the creator program.');
        if(b.enabled) await requireFeature(d,'creator_program');
        const p=await one(d,'SELECT teen,private,kind FROM profiles WHERE id=$1 FOR UPDATE',[id]);
        if(b.enabled&&(p.teen||p.private||!['creator','professional'].includes(p.kind))) fail(403,'Public adult creator or professional account required.');
        await d.query('UPDATE profiles SET settings=settings || $2::jsonb WHERE id=$1',[id,JSON.stringify({creatorProgram:b.enabled?'on':'off'})]);
        return {enabled:b.enabled};
    }
    if(action==='creatorStudio') {
        // All queries are scoped to the authenticated author; client-supplied IDs are rejected.
        if(Object.keys(b).length) fail(400,'Invalid studio request.');
        const current=await one(d,`SELECT p.kind,p.private,p.teen,p.settings->>'creatorProgram'='on' enabled,
          EXISTS(SELECT FROM pioneer_members m WHERE m.uid=p.id) pioneer FROM profiles p WHERE p.id=$1`,[id]);
        const published='p.author=$1 AND p.published<=now() AND NOT p.archived';
        const metrics=await one(d,`SELECT (SELECT count(*) FROM posts p WHERE ${published}) published,
          (SELECT count(*) FROM posts p WHERE ${published} AND p.kind='reel') reels,
          (SELECT count(*) FROM posts p WHERE p.author=$1 AND p.published>now() AND NOT p.archived) scheduled,
          (SELECT count(*) FROM drafts WHERE actor=$1) drafts,
          (SELECT count(*) FROM follows WHERE target=$1 AND accepted AND NOT blocked($1,actor)) followers,
          count(*) FILTER(WHERE r.kind='view' AND p.kind IN ('reel','story')) recorded_views,
          count(*) FILTER(WHERE r.kind='like') likes,count(*) FILTER(WHERE r.kind='save') saves,
          (SELECT count(*) FROM comments c JOIN posts p ON p.id=c.post WHERE ${published} AND c.author<>$1 AND NOT blocked($1,c.author)) comments
          FROM posts p JOIN reactions r ON r.post=p.id WHERE ${published} AND r.actor<>$1 AND NOT blocked($1,r.actor)`,[id]);
        const content=await rows(d,`SELECT p.id,p.kind,left(p.caption,160) caption,p.published,
          (SELECT count(*) FROM reactions r WHERE r.post=p.id AND r.kind='like' AND r.actor<>$1 AND NOT blocked($1,r.actor)) likes,
          (SELECT count(*) FROM reactions r WHERE r.post=p.id AND r.kind='save' AND r.actor<>$1 AND NOT blocked($1,r.actor)) saves,
          CASE WHEN p.kind IN ('reel','story') THEN (SELECT count(*) FROM reactions r WHERE r.post=p.id AND r.kind='view' AND r.actor<>$1 AND NOT blocked($1,r.actor)) END recorded_views,
          (SELECT count(*) FROM comments c WHERE c.post=p.id AND c.author<>$1 AND NOT blocked($1,c.author)) comments
          FROM posts p WHERE ${published} ORDER BY p.published DESC,p.id DESC LIMIT 20`,[id]);
        const scheduled=await rows(d,`SELECT id,kind,left(caption,160) caption,published FROM posts WHERE author=$1 AND published>now() AND NOT archived ORDER BY published,id LIMIT 20`,[id]);
        const eligible=!current.teen&&!current.private&&['creator','professional'].includes(current.kind);
        return {metrics,content,scheduled,program:{eligible,enabled:eligible&&current.enabled===true,early:eligible&&current.enabled===true&&current.pioneer}};
    }
    if(action==='creatorSpotlight') {
        if(me.teen||me.settings?.recommendations!=='on'||!await featureEnabled(d,'creator_program')) return [];
        // Daily rotation of eligible opted-in creators. No paid/staff/Pioneer boost.
        return rows(d,`SELECT ${names} account FROM profiles p WHERE p.id<>$1 AND NOT p.teen AND NOT p.private AND p.active AND NOT p.suspended
          AND p.kind IN ('creator','professional') AND p.settings->>'creatorProgram'='on' AND permitted($1,p.id)
          AND NOT EXISTS(SELECT FROM follows WHERE actor=$1 AND target=p.id AND accepted)
          AND NOT EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind IN ('mute','restrict'))
          AND EXISTS(SELECT FROM posts x WHERE x.author=p.id AND x.kind<>'story' AND NOT x.archived AND NOT x.sensitive AND x.audience<>'close' AND x.published BETWEEN now()-interval '30 days' AND now() AND visible($1,x))
          ORDER BY md5(p.id::text || current_date::text),p.id LIMIT 6`,[id]);
    }
}
