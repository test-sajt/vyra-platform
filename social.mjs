import {topics as availableTopics} from './discovery.mjs';
import {identityDetails} from './exclusive.mjs';
import { one, rows, fail, str, url, username, identifier, choice, number, names, notify } from './core.mjs';
const brief = names.replace("'verified',coalesce", "'verified',permitted($1,p.id) AND coalesce").replace("'avatar',p.avatar", "'avatar',CASE WHEN permitted($1,p.id) THEN p.avatar END");
export async function account(d, id, target) {
    const p = await one(d, `SELECT ${brief} account,CASE WHEN permitted($1,p.id) THEN (SELECT number FROM pioneer_members WHERE uid=p.id AND (visible OR p.id=$1)) END pioneer_number,CASE WHEN p.id=$1 THEN (SELECT visible FROM pioneer_members WHERE uid=p.id) END pioneer_visible,p.private,permitted($1,p.id) allowed,(SELECT accepted FROM follows WHERE actor=$1 AND target=p.id) following,CASE WHEN permitted($1,p.id) THEN jsonb_build_object('bio',p.bio,'link',p.link,'kind',p.kind,'followers',(SELECT count(*) FROM follows WHERE target=p.id AND accepted AND NOT blocked($1,actor)),'following',(SELECT count(*) FROM follows WHERE actor=p.id AND accepted AND NOT blocked($1,target)),'posts',(SELECT count(*) FROM posts x WHERE author=p.id AND kind<>'story' AND NOT archived AND published<=now())) END details FROM profiles p WHERE (p.id::text=$2 OR lower(p.username)=lower($2)) AND NOT blocked($1,p.id) AND p.active AND NOT p.suspended`, [id, str(target, 80, true)]);
    if (!p)
        fail(404, 'Account unavailable.');
    p.early_creator = p.allowed && Boolean((await one(d,`SELECT 1 FROM profiles p JOIN pioneer_members m ON m.uid=p.id WHERE p.id=$2 AND NOT p.teen AND NOT p.private AND p.kind IN ('creator','professional') AND p.settings->>'creatorProgram'='on' AND (m.visible OR p.id=$1)`,[id,p.account.id])));
    p.exclusive = p.allowed ? await identityDetails(d,id,p.account.id) : null;
    return p;
}
const card = `SELECT x.*, (SELECT doc FROM story_overlays WHERE post=x.id) layers, ${names} account,coalesce((SELECT jsonb_agg(${brief.replaceAll('p.', 'co.')}) FROM collaborations col JOIN profiles co ON co.id=col.member WHERE col.post=x.id AND col.accepted AND NOT blocked($1,co.id)),'[]'::jsonb) collaborators,coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'mime',m.mime,'thumbnail',m.thumb IS NOT NULL,'width',m.width,'height',m.height,'color',m.color,'blur',m.blur,'widths',(SELECT jsonb_agg(w ORDER BY w) FROM media_variants WHERE media=m.id)) ORDER BY t.seq) FROM post_media t JOIN media m ON m.id=t.media WHERE t.post=x.id),'[]'::jsonb) media,
CASE WHEN NOT x.hide_likes OR x.author=$1 THEN (SELECT count(*) FROM reactions WHERE post=x.id AND kind='like' AND NOT blocked($1,actor)) END likes,
(SELECT count(*) FROM comments WHERE post=x.id AND NOT blocked($1,author)) comments,
(SELECT count(*) FROM reactions WHERE post=x.id AND kind='view') views,
EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='like') liked,
EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='save') saved,
(SELECT collection FROM reactions WHERE post=x.id AND actor=$1 AND kind='save') save_collection,
EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='view') seen,
EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=x.author AND kind='highlight') highlighted
FROM posts x JOIN profiles p ON p.id=x.author WHERE visible($1,x)`;
export async function post(d, id, key) {
    const v = await one(d, card + ' AND x.id=$2', [id, number(key)]);
    if (!v)
        fail(404, 'Content unavailable.');
    return v;
}
export async function feed(d, id, b) {
    const mode = choice(b.mode || 'home', ['home', 'following', 'favorites', 'explore', 'profile', 'saved', 'liked', 'archive', 'reels', 'stories', 'highlights', 'tagged', 'scheduled']);
    let clause = { home: "x.kind<>'story'", following: "x.kind<>'story' AND EXISTS(SELECT FROM follows WHERE actor=$1 AND target=p.id AND accepted)", favorites: "x.kind<>'story' AND EXISTS(SELECT FROM follows WHERE actor=$1 AND target=p.id AND accepted AND favorite)", explore: "x.kind<>'story'", profile: "x.kind<>'story'", liked: "x.kind<>'story' AND EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='like')", saved: "EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='save' AND ($4='' OR collection=$4))", archive: "x.author=$1 AND (x.archived OR (x.kind='story' AND x.published<now()-interval '24 hours'))", reels: "x.kind='reel'", stories: "x.kind='story' AND x.published>now()-interval '24 hours'", highlights: "x.kind='story' AND EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=x.author AND kind='highlight')", tagged: "x.extras->'tags' ? $4", scheduled: "x.author=$1 AND x.published>now()" }[mode];
    if (!['archive', 'scheduled', 'saved'].includes(mode))
        clause += ' AND NOT x.archived AND x.published<=now()';
    if (['home', 'following', 'favorites', 'explore', 'stories', 'reels'].includes(mode))
        clause += " AND NOT EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind='mute') AND NOT EXISTS(SELECT FROM reactions WHERE post=x.id AND actor=$1 AND kind='hide')";
    if (['home', 'explore', 'reels', 'stories'].includes(mode))
        clause += ` AND (NOT x.sensitive OR (x.author=$1 OR EXISTS(SELECT FROM profiles self WHERE self.id=$1 AND NOT self.teen AND self.settings->>'sensitive'='show')))`;
    // Discovery surfaces use explicitly chosen topics, never inferred private activity.
    if (['home','explore','reels','following','favorites'].includes(mode)) {
        const prefs = await one(d,'SELECT settings,teen FROM profiles WHERE id=$1',[id]);
        const personalized = prefs?.settings?.recommendations === 'on' && !prefs?.teen && ['home','explore','reels'].includes(mode) && !b.q;
        // New accounts get a chronological, non-personalized public discovery feed.
        // Explicit opt-out stays in force; Following and Favorites remain strict.
        const publicHome = mode==='home' && prefs?.settings?.recommendations !== 'off' && !b.q;
        const selected = personalized && Array.isArray(prefs.settings.discoveryTopics) ? prefs.settings.discoveryTopics.filter(x=>availableTopics.includes(x)) : [];
        const follows = 'EXISTS(SELECT FROM follows f WHERE f.actor=$1 AND f.target=x.author AND f.accepted)';
        if(mode==='home' && !publicHome) clause += ` AND (x.author=$1 OR ${follows})`;
        if(publicHome) clause += ` AND (x.author=$1 OR ${follows} OR (NOT x.sensitive AND NOT EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=x.author AND kind='restrict')))`;
        // Never recommend strangers' private profiles, teen profiles or close-friend posts.
        if (['home','explore','reels'].includes(mode) && !b.q)
            clause += ` AND (x.author=$1 OR ${follows} OR (NOT p.private AND NOT p.teen AND x.audience<>'close'))`;
        const score = personalized ? `((CASE WHEN EXISTS(SELECT FROM regexp_matches(lower(x.caption),'#([[:alnum:]_]+)','g') m WHERE m[1]=ANY($5::text[])) THEN 2 ELSE 0 END) + CASE WHEN ${follows} THEN 1 ELSE 0 END)` : publicHome ? `(CASE WHEN x.author=$1 OR ${follows} THEN 1 ELSE 0 END + cardinality($5::text[]))` : '(0 + cardinality($5::text[]))';
        const cursor = b.cursor ? number(b.cursor) : null;
        const target = b.target ? identifier(b.target) : null, term = str(b.q,100);
        // Hashtags match the whole token. Other queries are literal text, including _ and %.
        const lookup = mode==='explore' && /^#[\p{L}\p{N}_]+$/u.test(term)
            ? `EXISTS (SELECT 1 FROM regexp_matches(lower(translate(x.caption,'ČĆŠŽĐ','čćšžđ')),'#([[:alnum:]_čćšžđ]+)','g') m WHERE m[1]=lower(translate(substr($4::text,2),'ČĆŠŽĐ','čćšžđ')))`
            : `($4::text='' OR strpos(lower(x.caption),lower($4))>0 OR strpos(lower(x.extras->>'audio'),lower($4))>0)`;
        const filter = `(${clause}) AND ($3::uuid IS NULL OR p.id=$3) AND ${lookup}`;
        let previous = 4, date = '9999-12-31T00:00:00Z';
        if(cursor) {
            const anchor = await one(d,`SELECT ${score} tier,x.published::text published FROM posts x JOIN profiles p ON p.id=x.author WHERE x.id=$2 AND visible($1,x) AND ${filter}`,[id,cursor,target,term,selected]);
            if(!anchor) return [];
            previous=anchor.tier; date=anchor.published;
        }
        const feedCard = mode==='home' ? card.replace('SELECT x.*,', `SELECT x.*, (x.author<>$1 AND NOT ${follows}) AS recommended,`) : card;
        return rows(d,feedCard+` AND ${filter} AND (${score},x.published,x.id)<($6::int,$7::timestamptz,$2::bigint) ORDER BY ${score} DESC,x.published DESC,x.id DESC LIMIT 20`,[id,cursor||'999999999999999999',target,term,selected,previous,date]);
    }
    const personal = ['saved','liked'].includes(mode);
    const tier = mode === 'profile' ? '(x.pinned)::int' : '0::int';
    const cursor = b.cursor ? number(b.cursor) : null;
    let previous = mode==='profile' ? 1 : 0;
    if (cursor && mode === 'profile')
        previous = (await one(d, 'SELECT ' + tier + ' tier FROM posts x WHERE x.id=$2 AND visible($1,x)', [id,cursor]))?.tier ?? 0;
    const target = !personal && b.target ? identifier(b.target) : null;
    const term = str(b.q,100), needle=personal ? str(b.needle,80) : '';
    return rows(d, card + ` AND (${clause}) AND (${tier},x.id)<=($6::int,$2::bigint-1)
        AND ($3::uuid IS NULL OR p.id=$3 OR ($7::boolean AND EXISTS(SELECT FROM collaborations co WHERE co.post=x.id AND co.member=$3 AND co.accepted)))
        AND ($4::text='' OR $5::boolean OR strpos(lower(x.caption),lower($4))>0 OR strpos(lower(x.extras->>'audio'),lower($4))>0)
        AND ($8::text='' OR strpos(lower(x.caption),lower($8))>0 OR strpos(lower(p.username),lower($8))>0
             OR strpos(lower(p.name),lower($8))>0 OR strpos(lower(x.location),lower($8))>0)
        ORDER BY ${tier} DESC,x.id DESC LIMIT 20`,
        [id,cursor||'999999999999999999',target,term,['tagged','saved'].includes(mode),previous,mode==='profile',needle]);

}
import {validateLayers} from './story-layers.mjs';
export async function social(action, c) {
    const { d, b, me } = c, id = me.id;
    if (action === 'profile')
        return account(d, id, b.target || id);
    if (action === 'edit') {
        const allowed = ['username', 'name', 'bio', 'link', 'private', 'kind', 'avatar'];
        if (Object.keys(b).some(k => !allowed.includes(k)))
            fail(400, 'Unknown profile field.');
        if (b.avatar) {
            if (!await one(d, "SELECT FROM media WHERE id=$1 AND owner=$2 AND mime LIKE 'image/%'", [identifier(b.avatar), id]))
                fail(400, 'Choose your uploaded image.');
        }
        ;
        await d.query('UPDATE profiles SET username=$2,name=$3,bio=$4,link=$5,private=$6,kind=$7,avatar=$8,settings=CASE WHEN $6::boolean OR $7::text=\'personal\' OR teen THEN settings || \'{"creatorProgram":"off"}\'::jsonb ELSE settings END WHERE id=$1', [id, username(b.username ?? me.username), str(b.name ?? me.name, 80, true), str(b.bio ?? me.bio, 500), url(b.link ?? me.link), me.teen ? true : (b.private ?? me.private), choice(b.kind || me.kind, ['personal', 'creator', 'professional']), b.avatar || me.avatar]);
        return { ok: true };
    }
    if (action === 'follow' || action === 'relation') {
        const target = identifier(b.target);
        if (target === id)
            fail(400, 'Choose another account.');
        if (action === 'relation' && b.kind === 'block' && b.state === false) {
            await d.query("DELETE FROM boundaries WHERE actor=$1 AND target=$2 AND kind='block'", [id, target]);
            return { ok: true };
        }
        const a = await account(d, id, target);
        if (action === 'follow') {
            if (b.state === false) {
                await d.query('DELETE FROM follows WHERE actor=$1 AND target=$2',[id,target]);
                await d.query('DELETE FROM profile_connections WHERE (requester=$1 AND recipient=$2) OR (requester=$2 AND recipient=$1)',[id,target]);
                await d.query("UPDATE notices SET kind='follow_request_closed',seen=true WHERE recipient=$1 AND actor=$2 AND kind='follow_request'",[target,id]);
            }
            else {
                const row = await one(d, 'INSERT INTO follows(actor,target,accepted) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING accepted', [id, target, !a.private]);
                if (row)
                    await notify(d, target, id, a.private ? 'follow_request' : 'follow');
            }
            return { ok: true };
        }
        const k = choice(b.kind, ['accept', 'remove', 'block', 'mute', 'restrict', 'close', 'favorite']);
        if (k === 'accept') {
            const r = await one(d, 'UPDATE follows SET accepted=true WHERE actor=$1 AND target=$2 AND NOT accepted RETURNING actor', [target, id]);
            if(r) await notify(d,target,id,'accepted');
            const current=r || await one(d,'SELECT actor FROM follows WHERE actor=$1 AND target=$2 AND accepted',[target,id]);
            await d.query("UPDATE notices SET kind=$3,seen=true WHERE recipient=$1 AND actor=$2 AND kind='follow_request'",[id,target,current?'follow_request_accepted':'follow_request_closed']);
        }
        else if(k==='remove'){
            await d.query('DELETE FROM follows WHERE actor=$1 AND target=$2',[target,id]);
            await d.query("UPDATE notices SET kind='follow_request_closed',seen=true WHERE recipient=$1 AND actor=$2 AND kind='follow_request'",[id,target]);
        }
        else if (k === 'favorite')
            await d.query('UPDATE follows SET favorite=$3 WHERE actor=$1 AND target=$2 AND accepted', [id, target, b.state === true]);
        else if (b.state === false)
            await d.query('DELETE FROM boundaries WHERE actor=$1 AND target=$2 AND kind=$3', [id, target, k]);
        else {
            await d.query('INSERT INTO boundaries VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [id, target, k]);
            if(k==='block'){
                await d.query('DELETE FROM profile_connections WHERE (requester=$1 AND recipient=$2) OR (requester=$2 AND recipient=$1)',[id,target]);
                await d.query('DELETE FROM follows WHERE (actor=$1 AND target=$2) OR (actor=$2 AND target=$1)',[id,target]);
                await d.query("UPDATE notices SET kind='follow_request_closed',seen=true WHERE kind='follow_request' AND ((recipient=$1 AND actor=$2) OR (recipient=$2 AND actor=$1))",[id,target]);
            }
        }
        return { ok: true };
    }
    if (action === 'people') {
        const group = choice(b.group || 'search', ['search', 'followers', 'following', 'requests', 'blocks', 'muted', 'restricted', 'close']);
        const subject = b.target ? identifier(b.target) : id;
        if (subject !== id && !(await account(d, id, subject)).allowed)
            fail(403, 'Private account.');
        const parts = { search: 'TRUE', followers: 'EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$3 AND accepted)', following: 'EXISTS(SELECT FROM follows WHERE actor=$3 AND target=p.id AND accepted)', requests: 'EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$1 AND NOT accepted)', blocks: "EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind='block')", muted: "EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind='mute')", restricted: "EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind='restrict')", close: "EXISTS(SELECT FROM boundaries WHERE actor=$1 AND target=p.id AND kind='close')" };
        return rows(d, `SELECT ${brief} account FROM profiles p WHERE p.active AND NOT p.suspended AND p.id<>$1 AND ($3::uuid IS NOT NULL) AND ${group === 'blocks' ? 'true' : 'NOT blocked($1,p.id)'} AND ${parts[group]} AND (strpos(lower(p.username),lower($2))>0 OR strpos(lower(p.name),lower($2))>0)
        ORDER BY (lower(p.username)=lower($2)) DESC,p.username LIMIT 50`, [id, str(b.q, 80).replace(/^@/, ''), subject]);
    }
    if (action === 'feed')
        return feed(d, id, b);
    if (action === 'item')
        return post(d, id, b.post);
    if (action === 'publish') {
        const request = b.requestId ? identifier(b.requestId) : null;
        if (request) {
            const prev = await one(d, 'SELECT post id FROM publish_requests WHERE actor=$1 AND key=$2', [id, request]);
            if (prev)
                return prev;
        }
        const kind = choice(b.kind, ['post', 'story', 'reel']), caption = str(b.caption, 2200), media = Array.isArray(b.media) ? b.media.map(identifier) : [];
        const layers=kind==='story' && b.layers ? await validateLayers(d,id,b.layers) : null;
        if (media.length > 10 || new Set(media).size !== media.length || (!media.length && (kind !== 'story' || (!caption && !layers?.items.length))))
            fail(400, 'Select media or write a text story.');
        if (!(await one(d, 'SELECT enabled FROM features WHERE key=$1', [{ post: 'posts', story: 'stories', reel: 'reels' }[kind]]))?.enabled)
            fail(503, 'This publishing format is temporarily paused.');
        const list = await rows(d, 'SELECT id,mime FROM media WHERE owner=$1 AND id=ANY($2::uuid[])', [id, media]);
        if (list.length !== media.length || list.some(x => x.mime.startsWith('audio/')) || (kind === 'reel' && (list.length !== 1 || !list[0].mime.startsWith('video/'))))
            fail(400, 'Choose valid media for this format.');
        if (b.schedule && (me.kind === 'personal' || kind === 'story' || !(Date.parse(b.schedule) > Date.now())))
            fail(400, 'Choose a future time on a professional account.');
        const tags = Array.isArray(b.tags) ? b.tags.slice(0, 15).map(username) : [], extras = { tags, prompt: str(b.prompt, 150), options: Array.isArray(b.options) ? b.options.slice(0, 4).map(s => str(s, 70, true)) : [], overlay: str(b.overlay, 160), audio: str(b.audio, 80), trimStart: Math.max(0, Number(b.trimStart) || 0), trimEnd: Math.max(0, Number(b.trimEnd) || 0) };
        const x = await one(d, 'INSERT INTO posts(author,kind,caption,location,alt,published,comments_on,hide_likes,extras,audience) VALUES($1,$2,$3,$4,$5,coalesce($6::timestamptz,now()),$7,$8,$9,$10) RETURNING id', [id, kind, caption, str(b.location, 100), str(b.alt, 500), b.schedule || null, b.comments_on !== false, b.hide_likes === true, extras, choice(b.audience || 'followers', ['followers', 'close'])]);
        for (const [i, m] of media.entries())
            await d.query('INSERT INTO post_media VALUES($1,$2,$3)', [x.id, m, i]);
        for (const u of new Set([...tags, ...Array.from(caption.matchAll(/@([a-z0-9_]{3,30})/gi), m => m[1].toLowerCase())])) {
            const p = await one(d, 'SELECT id FROM profiles WHERE username=$1 AND permitted(id,$2)', [u, id]);
            if (p) {
                const k = tags.includes(u) ? 'tags' : 'mentions';
                const permission = await one(d, `SELECT coalesce(settings->>$3,'following') pref,EXISTS(SELECT FROM follows WHERE actor=$1 AND target=$2 AND accepted) follows FROM profiles WHERE id=$1`, [p.id, id, k]);
                if (permission.pref === 'everyone' || (permission.pref === 'following' && permission.follows) || p.id === id)
                    await notify(d, p.id, id, k === 'tags' ? 'tag' : 'mention', x.id);
                else if (k === 'tags')
                    tags.splice(tags.indexOf(u), 1);
            }
        }
        await d.query("UPDATE posts SET extras=jsonb_set(extras,'{tags}',$2::jsonb),sensitive=$3 WHERE id=$1", [x.id, JSON.stringify(tags), b.sensitive === true]);
        if(layers) await d.query('INSERT INTO story_overlays(post,doc,v) VALUES($1,$2,1)',[x.id,layers]);
        if (request)
            await d.query('INSERT INTO publish_requests VALUES($1,$2,$3)', [id, request, x.id]);
        return x;
    }
    if (action === 'reaction') {
        const x = await post(d, id, b.post), kind = choice(b.kind, ['like', 'save', 'hide', 'view', 'highlight']);
        if (kind === 'highlight' && (x.author !== id || x.kind !== 'story'))
            fail(403, 'Choose one of your stories.');
        if (b.state === false)
            await d.query('DELETE FROM reactions WHERE post=$1 AND actor=$2 AND kind=$3', [x.id, id, kind]);
        else {
            const r = await one(d, 'INSERT INTO reactions VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING actor', [x.id, id, kind, str(b.collection, 80)]);
            if (kind === 'save')
                await d.query("UPDATE reactions SET collection=$3 WHERE post=$1 AND actor=$2 AND kind='save'", [x.id, id, str(b.collection, 80)]);
            if (r && kind === 'like')
                await notify(d, x.author, id, x.kind === 'story' ? 'story_like' : 'like', x.id);
        }
        return { ok: true };
    }
    if (action === 'postEdit') {
        const x = await post(d, id, b.post);
        if (x.author !== id)
            fail(403, 'Only the author can change this.');
        if (b.remove)
            await d.query('DELETE FROM posts WHERE id=$1', [x.id]);
        else
            await d.query('UPDATE posts SET caption=$2,archived=$3,pinned=$4,comments_on=$5,hide_likes=$6 WHERE id=$1', [x.id, str(b.caption ?? x.caption, 2200), b.archived ?? x.archived, b.pinned ?? x.pinned, b.comments_on ?? x.comments_on, b.hide_likes ?? x.hide_likes]);
        return { ok: true };
    }
    if (action === 'comments' || action === 'comment' || action === 'commentAction') {
        const x = await post(d, id, b.post);
        if (action === 'comments')
            return rows(d, `SELECT c.*, ${brief} account,(SELECT count(*) FROM comment_likes WHERE comment=c.id) likes,EXISTS(SELECT FROM comment_likes WHERE comment=c.id AND actor=$1) liked FROM comments c JOIN profiles p ON p.id=c.author WHERE c.post=$2 AND NOT blocked($1,p.id) AND (c.author=$1 OR xrestrict(c.author,$3)=false) ORDER BY c.pinned DESC,c.id LIMIT 200`.replace('xrestrict(c.author,$3)=false', "NOT EXISTS(SELECT FROM boundaries WHERE actor=$3 AND target=c.author AND kind='restrict')"), [id, x.id, x.author]);
        if (action === 'comment') {
            if (!x.comments_on)
                fail(403, 'Comments are closed.');
            const pref = await one(d, `SELECT coalesce(settings->>'comments','audience') policy,EXISTS(SELECT FROM follows WHERE actor=$1 AND target=$2 AND accepted) follows FROM profiles WHERE id=$2`, [id, x.author]);
            if (x.author !== id && ((pref.policy === 'following' && !pref.follows) || pref.policy === 'off'))
                fail(403, 'Comment permissions prevent this reply.');
            const parent = b.parent ? await one(d, 'SELECT * FROM comments WHERE id=$1 AND post=$2 AND NOT blocked($3,author)', [number(b.parent), x.id, id]) : null;
            if (b.parent && !parent)
                fail(404, 'Reply unavailable.');
            const comm = await one(d, 'INSERT INTO comments(post,author,parent,body) VALUES($1,$2,$3,$4) RETURNING id', [x.id, id, parent?.id || null, str(b.body, 1500, true)]);
            await notify(d, parent?.author || x.author, id, parent ? 'reply' : 'comment', x.id);
            return comm;
        }
        const comm = await one(d, 'SELECT * FROM comments WHERE id=$1 AND post=$2 AND NOT blocked($3,author)', [number(b.comment), x.id, id]);
        if (!comm)
            fail(404, 'Comment unavailable.');
        if (!['pin','like','remove','edit'].includes(b.kind)) fail(400,'Invalid comment action.');
        if (b.kind === 'remove') {
            if (comm.author!==id && x.author!==id) fail(403,'Only the comment or post author can remove this.');
            await d.query('DELETE FROM comments WHERE id=$1',[comm.id]);
        } else if (b.kind === 'edit') {
            if (comm.author!==id) fail(403,'Only the comment author can edit.');
            await d.query('UPDATE comments SET body=$2 WHERE id=$1',[comm.id,str(b.body,1500,true)]);
        } else if (b.kind === 'pin') {
            if (x.author !== id)
                fail(403, 'Only the author can pin.');
            await d.query('UPDATE comments SET pinned=$2 WHERE id=$1', [comm.id, b.state === true]);
        }
        else if (b.state === false)
            await d.query('DELETE FROM comment_likes WHERE comment=$1 AND actor=$2', [comm.id, id]);
        else if (await one(d, 'INSERT INTO comment_likes VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING actor', [comm.id, id]))
            await notify(d, comm.author, id, 'comment_like', x.id);
        return { ok: true };
    }
    if (action === 'viewers' || action === 'answer') {
        const x = await post(d, id, b.post);
        if (x.kind !== 'story')
            fail(400, 'Choose a story.');
        if (action === 'viewers') {
            if (x.author !== id)
                fail(403, 'Only the author can view this list.');
            return rows(d, `SELECT ${brief} account,a.answer FROM reactions r JOIN profiles p ON p.id=r.actor LEFT JOIN story_answers a ON a.post=r.post AND a.actor=p.id WHERE r.post=$2 AND r.kind='view' AND NOT blocked($1,p.id)`, [id, x.id]);
        }
        const a = str(b.answer, 200, true);
        if (!x.extras.prompt || (x.extras.options?.length && !x.extras.options.includes(a)))
            fail(400, 'Choose a valid answer.');
        if(x.extras.options?.length) await d.query('INSERT INTO story_votes VALUES($1,$2,$3) ON CONFLICT(post,voter) DO UPDATE SET option_index=excluded.option_index',[x.id,id,x.extras.options.indexOf(a)]);
        await d.query('INSERT INTO story_answers VALUES($1,$2,$3) ON CONFLICT(post,actor) DO UPDATE SET answer=excluded.answer', [x.id, id, a]);
        return { ok: true };
    }
    if (action === 'drafts')
        return rows(d, 'SELECT * FROM drafts WHERE actor=$1 ORDER BY id DESC LIMIT 50', [id]);
    if (action === 'draft') {
        if(!b.remove && b.body?.layers)b.body.layers=await validateLayers(d,id,b.body.layers);
        if (b.remove)
            await d.query('DELETE FROM drafts WHERE id=$1 AND actor=$2', [number(b.remove), id]);
        else
            await d.query('INSERT INTO drafts(actor,body) VALUES($1,$2)', [id, b.body]);
        return { ok: true };
    }
    if (action === 'notices')
        return rows(d, `SELECT n.id,CASE WHEN n.kind='follow_request' AND NOT EXISTS(SELECT 1 FROM follows f WHERE f.actor=n.actor AND f.target=n.recipient AND NOT f.accepted) THEN CASE WHEN EXISTS(SELECT 1 FROM follows f WHERE f.actor=n.actor AND f.target=n.recipient AND f.accepted) THEN 'follow_request_accepted' ELSE 'follow_request_closed' END ELSE n.kind END kind,n.ref,n.seen,n.created,CASE WHEN p.id IS NOT NULL THEN ${brief} END account FROM notices n LEFT JOIN profiles p ON p.id=n.actor WHERE n.recipient=$1 AND (p.id IS NULL OR (p.active AND NOT p.suspended AND NOT blocked($1,p.id))) ORDER BY n.id DESC LIMIT 100`, [id]);
    if (action === 'readNotices') {
        await d.query('UPDATE notices SET seen=true WHERE recipient=$1', [id]);
        return { ok: true };
    }
    if (action === 'history') {
        if (b.clear)
            await d.query('DELETE FROM search_history WHERE actor=$1', [id]);
        else if (b.remove !== undefined)
            await d.query('DELETE FROM search_history WHERE actor=$1 AND term=$2',[id,str(b.remove,100,true)]);
        else if (b.term)
            await d.query('INSERT INTO search_history(actor,term) VALUES($1,$2) ON CONFLICT(actor,term) DO UPDATE SET created=now()', [id, str(b.term, 100, true)]);
        return rows(d, 'SELECT term FROM search_history WHERE actor=$1 ORDER BY created DESC LIMIT 10', [id]);
    }
    if (action === 'analytics') {
        return one(d, "SELECT count(DISTINCT p.id) posts,count(r.post) FILTER(WHERE r.kind='view') views,count(r.post) FILTER(WHERE r.kind='like') likes,count(r.post) FILTER(WHERE r.kind='save') saves FROM posts p LEFT JOIN reactions r ON r.post=p.id WHERE p.author=$1", [id]);
    }
}
