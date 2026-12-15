import {recordSend,roomProgress,streakProgress,streakClock,streakFields} from './streaks.mjs';
import {featureEnabled,requireFeature} from './control.mjs';
import { callsEnabled } from './turn.mjs';
import { gif } from './gifs.mjs';
import { one, rows, fail, str, identifier, number, uuid, names, notify } from './core.mjs';
export const streams = new Map();
export function emit(id, event, data) {
    for (const stream of streams.get(id) || [])
        stream.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
}
const accessible = `NOT EXISTS(SELECT FROM members mm JOIN profiles p ON p.id=mm.uid WHERE mm.room=r.id AND (blocked($1,mm.uid) OR NOT p.active OR p.suspended OR (p.teen AND p.id<>$1 AND NOT EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$1 AND accepted))))`;
export async function roomAccess(d, id, room) {
    room = identifier(room);
    const r = await one(d, `SELECT r.*,m.seen,m.pinned,m.muted,m.pending,m.joined FROM rooms r JOIN members m ON m.room=r.id WHERE r.id=$2 AND m.uid=$1 AND ${accessible}`, [id, room]);
    if (!r)
        fail(403, 'Conversation unavailable.');
    return r;
}
async function canContact(d, id, to, allowRequest = false) {
    if (!await one(d, `SELECT FROM profiles p WHERE id=$2 AND active AND NOT suspended AND NOT blocked($1,id) AND (NOT p.teen AND (coalesce(settings->>'messages','followers')='anyone' OR ($3::boolean AND settings->>'messages'='requests')) OR EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$1 AND accepted))`, [id, to, allowRequest]))
        fail(403, 'This account accepts messages from people it follows.');
}
export async function callAccess(d, id, room) {
    const r = await roomAccess(d, id, room);
    const people = await participants(d, id, r.id);
    if (!r.pair || people.length !== 2 || await one(d, 'SELECT FROM members WHERE room=$1 AND pending', [r.id]))
        fail(403, 'An accepted private conversation is required.');
    await canContact(d, id, people.find(x => x.id !== id).id, true);
    return r;
}
export async function incomingCall(d, id) {
    if (!callsEnabled() || !await featureEnabled(d,'calls')) return null;
    const list = await rows(d, `SELECT room,caller,video,expires FROM incoming_calls WHERE recipient=$1 AND expires>now() AND NOT blocked($1,caller) ORDER BY expires DESC LIMIT 10`, [id]);
    for (const c of list) {
        try {
            await callAccess(d, c.caller, c.room);
            await callAccess(d, id, c.room);
            const pref = await one(d, `SELECT NOT m.muted AND coalesce(p.settings->>'notices','on')='on' AS notify FROM members m JOIN profiles p ON p.id=m.uid WHERE m.room=$1 AND m.uid=$2`, [c.room,id]);
            return { notify: pref?.notify === true, room: c.room, from: c.caller, type: 'ring', data: { video: c.video }, expires: c.expires };
        } catch (e) { if (e.status !== 403) throw e; }
    }
    return null;
}
export async function chat(action, c) {
    const { d, b, me } = c, id = me.id;
    if (action === 'openRoom') {
        if (!Array.isArray(b.members) || b.members.length>16) fail(400,'Choose 1–15 other members.');
        const ids = [...new Set([id, ...b.members.map(v=>identifier(v).toLowerCase())])].sort();
        if (ids.length < 2 || ids.length > 16)
            fail(400, 'Choose 1–15 other members.');
        for (const u of ids.filter(x => x !== id))
            await canContact(d, id, u, ids.length === 2);
        for (const u of ids) {
            if (await one(d, 'SELECT FROM profiles WHERE id=ANY($1::uuid[]) AND blocked(id,$2)', [ids, u]))
                fail(403, 'Group unavailable.');
        }
        if (ids.length>2) for (const u of ids) for (const v of ids) if(u!==v && await one(d,'SELECT FROM profiles WHERE id=$1 AND teen AND NOT EXISTS(SELECT FROM follows WHERE actor=$1 AND target=$2 AND accepted)',[u,v])) fail(403,'Group privacy settings prevent this invitation.');
        const pair = ids.length === 2 ? ids.join('/') : null;
        const room = await one(d, 'INSERT INTO rooms(id,title,creator,pair) VALUES($1,$2,$3,$4) ON CONFLICT(pair) DO UPDATE SET pair=excluded.pair RETURNING id', [uuid(), pair ? '' : str(b.title, 80, true), id, pair]);
        for (const u of ids) {
            const r = await one(d, `INSERT INTO members(room,uid,pending) SELECT $1,id,(id<>$3 AND NOT teen AND settings->>'messages'='requests' AND NOT EXISTS(SELECT FROM follows WHERE actor=id AND target=$3 AND accepted)) IS TRUE FROM profiles WHERE id=$2 ON CONFLICT DO NOTHING RETURNING pending`, [room.id, u, id]);
            if (r?.pending)
                await notify(d, u, id, 'message_request', room.id);
        }
        return room;
    }
    if (action==='myStreaks') {
        if (me.settings?.streaks==='off') return [];
        return rows(d,`SELECT r.id,p.name,s.count FROM members m JOIN rooms r ON r.id=m.room
            JOIN chat_streaks s ON s.room_id=r.id JOIN members other ON other.room=r.id AND other.uid<>m.uid
            JOIN profiles p ON p.id=other.uid ${streakClock}
            WHERE m.uid=$1 AND r.pair IS NOT NULL AND NOT (m.pending OR other.pending)
            AND s.count>0 AND s.last_completed_day>=clock.today-1 AND ${accessible}
            ORDER BY s.count DESC,s.updated_at DESC LIMIT 100`,[id]);
    }
    if (action==='rooms') return inbox(d,me);
    if (!['messages', 'messageSearch', 'message', 'messageAction', 'typing', 'signal', 'roomEdit', 'roomRequest', 'groupMember'].includes(action))
        return;
    const r = await roomAccess(d, id, b.room);
    const people = await participants(d, id, r.id);
    const ping = (event, data) => {
        c.after.push(() => people.filter(p => p.id !== id).forEach(p => emit(p.id, event, { room: r.id, from: id, ...data })));
    };
    if (action === 'roomRequest') {
        if (!r.pending)
            fail(400, 'No pending request.');
        if (typeof b.accept!=='boolean') fail(400,'Choose accept or decline.');
        if (b.accept)
            await d.query('UPDATE members SET pending=false WHERE room=$1 AND uid=$2', [r.id, id]);
        else
            await d.query('DELETE FROM rooms WHERE id=$1 AND pair IS NOT NULL', [r.id]);
        ping('chat', {});
        return { ok: true };
    }
    if (action === 'groupMember') {
        if (r.pair || r.creator !== id)
            fail(403, 'Group administrator required.');
        const uid = identifier(b.target);
        if (uid === id)
            fail(400, 'Choose another member.');
        if (b.remove)
            await d.query('DELETE FROM members WHERE room=$1 AND uid=$2', [r.id, uid]);
        else {
            if (people.length >= 16)
                fail(400, 'Group is full.');
            for (const p of people) {
                await canContact(d, p.id, uid);
                if (await one(d, 'SELECT FROM profiles WHERE id=$1 AND teen AND NOT EXISTS(SELECT FROM follows WHERE actor=$1 AND target=$2 AND accepted)', [p.id, uid]))
                    fail(403, 'Group privacy settings prevent this invitation.');
            }
            await d.query('INSERT INTO members(room,uid) VALUES($1,$2) ON CONFLICT DO NOTHING', [r.id, uid]);
        }
        ping('chat', {});
        return { ok: true };
    }
    const waiting=!!await one(d, 'SELECT FROM members WHERE room=$1 AND pending', [r.id]);
    if (!['messages', 'roomEdit'].includes(action) && waiting)
        fail(403, 'The message request must be accepted first.');
    if (action === 'messages') {
        const ms = await rows(d, `SELECT m.*,
          CASE WHEN m.instant_limit IS NOT NULL AND m.sender<>$1 THEN coalesce(i.remaining,0) END AS instant_remaining,
          CASE WHEN m.instant_limit IS NOT NULL THEN m.created+interval '24 hours' END AS instant_expires,
          ${names.replace("'verified',coalesce", "'verified',permitted($1,p.id) AND coalesce").replace("'avatar',p.avatar", "'avatar',CASE WHEN permitted($1,p.id) THEN p.avatar END")} account,f.mime,(SELECT jsonb_agg(emoji) FROM message_reactions WHERE message=m.id) reactions,(SELECT count(*) FROM members mr JOIN profiles pr ON pr.id=mr.uid WHERE mr.room=m.room AND mr.uid<>m.sender AND mr.seen>=m.id AND mr.joined<=m.created AND coalesce(pr.settings->>'readReceipts','off')='on' AND coalesce((SELECT settings->>'readReceipts' FROM profiles WHERE id=$1),'off')='on') seen FROM messages m JOIN profiles p ON p.id=m.sender LEFT JOIN media f ON f.id=m.media
          LEFT JOIN instant_photos i ON i.message=m.id AND i.recipient=$1 AND i.expires>clock_timestamp()
          WHERE m.room=$2 AND m.created>=$4 AND m.id<$3 AND NOT blocked($1,p.id) ORDER BY m.id DESC LIMIT 80`, [id, r.id, number(b.cursor || '999999999999999999'), r.joined]);
        if (ms.length && !b.cursor)
            await d.query('UPDATE members SET seen=greatest(seen,$3) WHERE room=$1 AND uid=$2', [r.id, id, ms[0].id]);
        const peer=people.find(p=>p.id!==id);
        r.waiting=waiting;
        r.direct=!!(r.pair && !waiting && peer && people.length===2);
        r.streak=r.direct && me.settings?.streaks!=='off' ? await roomProgress(d,r.id,id,peer.id) : null;
        return { room: r, people, messages: ms.reverse() };
    }
    if (action === 'messageSearch') {
        const q = str(b.q, 120, true);
        return rows(d, `SELECT m.id,m.body,m.created,m.sender,${names.replace("'avatar',p.avatar", "'avatar',CASE WHEN permitted($1,p.id) THEN p.avatar END").replace("'verified',coalesce", "'verified',permitted($1,p.id) AND coalesce")} account FROM messages m JOIN profiles p ON p.id=m.sender WHERE m.room=$2 AND m.created>=$3 AND m.id<$4 AND NOT blocked($1,m.sender) AND strpos(lower(m.body),lower($5))>0 ORDER BY m.id DESC LIMIT 30`, [id,r.id,r.joined,number(b.cursor || '999999999999999999'),q]);
    }
    if (action === 'message') {
        if (!(await one(d, "SELECT enabled FROM features WHERE key='messages'"))?.enabled)
            fail(503, 'Messaging is paused.');
        for (const p of people.filter(x => x.id !== id))
            await canContact(d, id, p.id, true);
        if (r.pair && people.length!==2) fail(403,'Conversation unavailable.');
        if (b.instant || b.instant_limit) fail(400,'Use the instant photo sender.');
        const body = str(b.body, 4000), media = b.media ? identifier(b.media) : null;
        const gifUrl = b.gif ? await gif(b.gif) : '';
        if (!body && !media && !gifUrl)
            fail(400, 'Write a message or add media.');
        if (media && !await one(d, 'SELECT FROM media WHERE id=$1 AND owner=$2', [media, id])) {
            if (!b.forwardFrom)
                fail(400, 'Invalid attachment.');
            const source = await roomAccess(d, id, b.forwardFrom);
            if (!await one(d, 'SELECT FROM messages WHERE room=$1 AND media=$2 AND created>=$3', [source.id, media, source.joined]))
                fail(403, 'Attachment unavailable.');
        }
        const reply = b.reply ? number(b.reply) : null;
        if (reply && !await one(d, 'SELECT FROM messages WHERE id=$1 AND room=$2 AND created>=$3 AND NOT blocked($4,sender)', [reply, r.id,r.joined,id]))
            fail(400, 'Invalid reply.');
        const m = await one(d, 'INSERT INTO messages(room,sender,body,media,reply,gif_url) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,created', [r.id, id, body, media, reply, gifUrl]);
        if(!b.forwardFrom) await recordSend(d,r,people,id,m,media);
        for (const p of people.filter(p => p.id !== id && !p.muted))
            await notify(d, p.id, id, 'message', r.id);
        ping('chat', {});
        return m;
    }
    if (action === 'messageAction') {
        const m = await one(d, 'SELECT * FROM messages WHERE id=$1 AND room=$2 AND created>=$3 AND NOT blocked($4,sender)', [number(b.message), r.id,r.joined,id]);
        if (!m)
            fail(404, 'Message unavailable.');
        if (!['react','unreact','edit','unsend'].includes(b.kind)) fail(400,'Invalid message action.');
        if (m.instant_limit && b.kind==='edit') fail(400,'Instant photos cannot be edited.');
        if (b.kind === 'unreact')
            await d.query('DELETE FROM message_reactions WHERE message=$1 AND actor=$2',[m.id,id]);
        else if (b.kind === 'react')
            await d.query('INSERT INTO message_reactions VALUES($1,$2,$3) ON CONFLICT(message,actor) DO UPDATE SET emoji=excluded.emoji', [m.id, id, str(b.emoji, 16, true)]);
        else {
            if (m.sender !== id)
                fail(403, 'Only the sender can edit.');
            if (b.kind === 'unsend')
                await d.query('DELETE FROM messages WHERE id=$1', [m.id]);
            else
                await d.query('UPDATE messages SET body=$2 WHERE id=$1', [m.id, str(b.body, 4000, true)]);
        }
        ping('chat', {});
        return { ok: true };
    }
    if (action === 'typing') {
        ping('typing', {});
        return { ok: true };
    }
    if (action === 'signal') {
        if (!r.pair || people.length !== 2 || !['ring', 'accept', 'decline', 'offer', 'answer', 'ice', 'hangup'].includes(b.type))
            fail(400, 'Invalid private call.');
        if (!['hangup', 'decline'].includes(b.type)) {
            if (!callsEnabled()) fail(503, 'Private calls are temporarily disabled.');
            await requireFeature(d,'calls');
            await canContact(d, id, people.find(x => x.id !== id).id, true);
        }
        if (JSON.stringify(b.data || {}).length > 24000)
            fail(400, 'Call signal too large.');
        if (b.type === 'ring') {
            const target = people.find(x => x.id !== id);
            // Both sides must be eligible to participate, including teen privacy rules.
            await callAccess(d, target.id, r.id);
            await d.query('DELETE FROM incoming_calls WHERE expires<=now()');
            const inserted = await one(d, `INSERT INTO incoming_calls(room,caller,recipient,video,expires) VALUES($1,$2,$3,$4,now()+interval '45 seconds') ON CONFLICT(room) DO NOTHING RETURNING room`, [r.id,id,target.id,b.data?.video === true]);
            if (!inserted) fail(409, 'A call is already ringing in this conversation.');
            if (!target.muted) await notify(d,target.id,id,'call_ring',r.id);
        } else if (b.type === 'accept') {
            const accepted = await one(d, 'DELETE FROM incoming_calls WHERE room=$1 AND recipient=$2 AND expires>now() RETURNING room', [r.id,id]);
            if (!accepted) fail(409, 'This incoming call has ended.');
            await d.query("UPDATE notices SET seen=true WHERE kind='call_ring' AND ref=$1 AND recipient=$2",[r.id,id]);
        } else if (['decline','hangup'].includes(b.type)) {
            await d.query('DELETE FROM incoming_calls WHERE room=$1 AND (caller=$2 OR recipient=$2)', [r.id,id]);
            await d.query("UPDATE notices SET seen=true WHERE kind='call_ring' AND ref=$1 AND recipient=ANY($2::uuid[])",[r.id,people.map(p=>p.id)]);
        }
        ping('signal', { type: b.type, data: b.data || {} });
        return { ok: true };
    }
    if (action === 'roomEdit') {
        await d.query('UPDATE members SET pinned=$3,muted=$4 WHERE room=$1 AND uid=$2', [r.id, id, b.pinned ?? r.pinned, b.muted ?? r.muted]);
        if (b.avatar) {
            if (r.creator !== id || r.pair)
                fail(403, 'Group administrator required.');
            if (!await one(d, "SELECT FROM media WHERE id=$1 AND owner=$2 AND mime LIKE 'image/%'", [identifier(b.avatar), id]))
                fail(400, 'Choose your uploaded photo.');
            await d.query('UPDATE rooms SET avatar=$2 WHERE id=$1', [r.id, b.avatar]);
        }
        if (b.title != null) {
            if (r.creator !== id || r.pair)
                fail(403, 'Group administrator required.');
            await d.query('UPDATE rooms SET title=$2 WHERE id=$1', [r.id, str(b.title, 80, true)]);
        }
        return { ok: true };
    }
}
const participantFields = `p.id,${names.replace("'verified',coalesce", "'verified',permitted($1,p.id) AND coalesce").replace("'avatar',p.avatar", "'avatar',CASE WHEN permitted($1,p.id) THEN p.avatar END")} account,m.muted`;
async function participants(d,id,room) {
    return rows(d,`SELECT ${participantFields} FROM members m JOIN profiles p ON p.id=m.uid
        WHERE m.room=$2 AND NOT blocked($1,p.id) ORDER BY p.username`,[id,room]);
}

// Fetch all visible rooms and their members in two round trips, independent of inbox size.
async function inbox(d,me) {
    const list=await rows(d,`WITH recent AS (
        SELECT r.*,m.seen,m.pinned,m.muted,m.pending,m.joined,
           (SELECT max(id) FROM messages WHERE room=r.id AND created>=m.joined) AS latest
        FROM members m JOIN rooms r ON r.id=m.room WHERE m.uid=$1 AND ${accessible}
        ORDER BY m.pinned DESC,latest DESC NULLS LAST,r.created DESC LIMIT 100
    )
    SELECT r.*, ${streakFields},
        EXISTS(SELECT FROM members x WHERE x.room=r.id AND x.pending) AS waiting,
        CASE WHEN msg.id IS NOT NULL THEN jsonb_build_object('created',msg.created,'body',msg.body,
          'gif_url',msg.gif_url,'mime',f.mime,'instant_limit',msg.instant_limit,
          'expired',msg.instant_limit IS NOT NULL AND (msg.created+interval '24 hours'<=now() OR
          (msg.sender<>$1 AND NOT EXISTS(SELECT FROM instant_photos i WHERE i.message=msg.id AND i.expires>now())))) END AS last,
        (SELECT count(*) FROM messages WHERE room=r.id AND id>r.seen AND sender<>$1 AND created>=r.joined) unread,
        r.pair IS NOT NULL AND EXISTS(SELECT FROM members z JOIN posts x ON x.author=z.uid WHERE z.room=r.id
            AND z.uid<>$1 AND x.kind='story' AND NOT x.archived AND x.published BETWEEN now()-interval '24 hours'
            AND now() AND visible($1,x)) AS story
        FROM recent r LEFT JOIN messages msg ON msg.id=r.latest LEFT JOIN media f ON f.id=msg.media
        LEFT JOIN chat_streaks s ON s.room_id=r.id ${streakClock}
        ORDER BY r.pinned DESC,r.latest DESC NULLS LAST,r.created DESC`,[me.id]);
    if (!list.length) return [];
    const members=await rows(d,`SELECT m.room,${participantFields} FROM members m JOIN profiles p ON p.id=m.uid
        WHERE m.room=ANY($2::uuid[]) AND NOT blocked($1,p.id) ORDER BY p.username`,[me.id,list.map(r=>r.id)]);
    const groups=new Map();
    for (const {room,...p} of members) {
        if(!groups.has(room)) groups.set(room,[]);
        groups.get(room).push(p);
    }
    const result=[];
    for (const row of list) {
        const {latest,count,best,sent_a,sent_b,warning,day,...r}=row;
        const people=groups.get(r.id)||[], peer=people.find(x=>x.id!==me.id);
        if (r.pair && (!peer || people.length!==2)) continue;
        const streak=r.pair && !r.waiting && me.settings?.streaks!=='off' && count>0
            ? streakProgress(row,me.id,peer.id) : null;
        result.push({...r,people,streak});
    }
    return result;
}
