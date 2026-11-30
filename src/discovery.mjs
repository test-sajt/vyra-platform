import {one,rows,fail,names} from './core.mjs';
export const topics = ['art','gaming','music','science','technology','history','nature','books','sports','cooking','photography','education'];
export function discoveryTopics(value) {
    if (!Array.isArray(value) || value.length>topics.length || value.some(x=>!topics.includes(x))) fail(400,'Choose valid discovery topics.');
    return [...new Set(value)];
}
export async function discovery(action,{d,b,me}) {
    const id=me.id;
    if(action==='discoverySettings') {
        if (typeof b.enabled!=='boolean') fail(400,'Choose whether recommendations are enabled.');
        const interests=discoveryTopics(b.topics);
        const patch={recommendations:b.enabled?'on':'off',discoveryTopics:b.enabled?interests:[]};
        return (await one(d,'UPDATE profiles SET settings=settings || $2::jsonb WHERE id=$1 RETURNING settings',[id,JSON.stringify(patch)])).settings;
    }
    if(action==='discoveryCreators') {
        if(me.teen || me.settings?.recommendations!=='on') return [];
        // No behavioural tracking, no private/teen accounts, no staff privilege boost.
        return rows(d,`SELECT ${names} account FROM profiles p WHERE p.id<>$1 AND NOT p.teen AND NOT p.private AND p.active AND NOT p.suspended
          AND p.kind IN ('creator','professional') AND permitted($1,p.id)
          AND NOT EXISTS(SELECT FROM follows WHERE actor=$1 AND target=p.id)
          AND NOT EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind IN ('mute','restrict'))
          AND EXISTS(SELECT FROM posts x WHERE x.author=p.id AND x.kind<>'story' AND NOT x.archived AND NOT x.sensitive AND x.audience<>'close' AND x.published BETWEEN now()-interval '30 days' AND now() AND visible($1,x))
          ORDER BY (SELECT count(*) FROM follows f WHERE f.target=p.id AND f.accepted) ASC,p.joined DESC,p.id LIMIT 8`,[id]);
    }
}
