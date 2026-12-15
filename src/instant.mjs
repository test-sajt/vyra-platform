import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';
import {fail, one, rows, number, identifier, notify} from './core.mjs';
import {identity} from './auth.mjs';
import {requireFeature} from './control.mjs';
import {storeContent} from './storage.mjs';
import {validateMedia} from './media.mjs';
import {recordSend} from './streaks.mjs';
import {roomAccess, callAccess, emit} from './chat.mjs';

export const instantMaxBytes = 2 * 1024 * 1024;
const unavailable = () => fail(410, 'This photo is no longer available.');
async function checkSession(d,req,id) {
    if ((await identity(d,req)).me?.id !== id) fail(401,'Sign in to continue.');
}
async function acceptedPair(d,id,room) {
    const r = await roomAccess(d,id,room);
    if (!r.pair || r.pending || !await one(d,`SELECT FROM members WHERE room=$1
        GROUP BY room HAVING count(*)=2 AND NOT bool_or(pending)`,[r.id]))
        fail(403,'An accepted private conversation is required.');
    return r;
}

export async function sendInstant(db,store,req,id,query,mime,buf) {
    const room = identifier(query.get('room')), mode = query.get('mode');
    if (mode !== 'once' && mode !== 'replay') fail(400,'Choose a viewing mode.');
    const limit = mode === 'once' ? 1 : 3;
    if (!['image/jpeg','image/png','image/webp'].includes(mime) || buf.length < 24)
        fail(415,'Choose a JPEG, PNG or WebP photo.');
    if (buf.length > instantMaxBytes) fail(413,'Instant photos must be 2 MiB or smaller.');
    validateMedia(buf,mime);
    // Use the same accepted-pair and contact rules as private calls, independent of TURN.
    await callAccess(db,id,room);
    const secret = randomBytes(32), iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm',secret,iv);
    const sealed = Buffer.concat([iv,cipher.update(buf),cipher.final(),cipher.getAuthTag()]);
    const result = await storeContent(db,store,id,sealed,'application/octet-stream',0,true,async(d,payload,key)=>{
        await checkSession(d,req,id);
        await requireFeature(d,'uploads');
        await requireFeature(d,'messages');
        const r = await callAccess(d,id,room);
        const people = await rows(d,'SELECT uid AS id, muted FROM members WHERE room=$1',[r.id]);
        const peer = people.find(p=>p.id!==id);
        const m = await one(d,'INSERT INTO messages(room,sender,instant_limit) VALUES($1,$2,$3) RETURNING id,created',[r.id,id,limit]);
        await d.query(`INSERT INTO instant_photos(message,recipient,remaining,expires,mime,bytes,secret,payload,storage_key)
             VALUES($1,$2,$3,now()+interval '24 hours',$4,$5,$6,$7,$8)`,
             [m.id,peer.id,limit,mime,sealed.length,secret,payload,key]);
        await recordSend(d,r,people,id,m,null,mime);
        if (!peer.muted) await notify(d,peer.id,id,'message',r.id);
        return {peer:peer.id,m};
    });
    emit(result.peer,'chat',{room,from:id});
    return result.m;
}

export async function openInstant(db,store,req,id,body) {
    const message=number(body.message), room=identifier(body.room);
    const r=await acceptedPair(db,id,room);
    // Fetch ciphertext before locking. Failed downloads never consume a view.
    const ref=await one(db,`SELECT i.storage_key,i.bytes,o.provider FROM instant_photos i
        JOIN messages m ON m.id=i.message LEFT JOIN media_storage_objects o ON o.id=i.storage_key
        WHERE i.message=$1 AND m.room=$2 AND i.recipient=$3 AND m.sender<>$3
        AND m.created>=$4 AND i.expires>clock_timestamp()`,[message,r.id,id,r.joined]);
    if (!ref) unavailable();
    const external=ref.storage_key ? await store.get(ref.storage_key,ref.bytes,ref.provider,db) : null;
    return db.transaction(async d=>{
        await checkSession(d,req,id);
        const current=await acceptedPair(d,id,room);
        const item=await one(d,`SELECT i.* FROM instant_photos i JOIN messages m ON m.id=i.message
            WHERE i.message=$1 AND m.room=$2 AND i.recipient=$3 AND m.sender<>$3 AND m.created>=$4
            FOR UPDATE OF i`,[message,current.id,id,current.joined]);
        if (!item || item.storage_key!==ref.storage_key) unavailable();
        const data=external || Buffer.from(item.payload);
        let photo;
        try {
            const decipher=createDecipheriv('aes-256-gcm',item.secret,data.subarray(0,12));
            decipher.setAuthTag(data.subarray(-16));
            photo=Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]);
        } catch { fail(503,'The photo could not be loaded.'); }
        // Row lock serializes all tabs and instances. Last view erases the key on commit.
        const change=item.remaining===1 ? 'DELETE FROM instant_photos' :
            'UPDATE instant_photos SET remaining=remaining-1';
        const taken=await one(d,change+` WHERE message=$1 AND expires>clock_timestamp()
            RETURNING least(10000, floor(extract(epoch from (expires-clock_timestamp()))*1000))::int AS duration`,[message]);
        if (!taken || taken.duration<=0) unavailable();
        return {photo,mime:item.mime,remaining:item.remaining-1,duration:taken.duration};
    });
}

// Time checks are enforced on every read, even if the maintenance worker is stopped.
export async function sweepInstants(db,store) {
    await db.query(`DELETE FROM instant_photos WHERE message IN
        (SELECT message FROM instant_photos WHERE expires<=now() ORDER BY expires LIMIT 500 FOR UPDATE SKIP LOCKED)`);
    if (!store.configured) return;
    const tasks=await rows(db,`UPDATE media_storage_objects SET state='garbage',owner=NULL,
        cleanup_after=now()+interval '10 minutes' WHERE id IN
        (SELECT id FROM media_storage_objects WHERE instant AND (state='garbage' OR
          (state='pending' AND created<now()-interval '1 hour'))
          AND (cleanup_after IS NULL OR cleanup_after<=now())
          ORDER BY created LIMIT 8 FOR UPDATE SKIP LOCKED) RETURNING id,provider`);
    for (const task of tasks) {
        try {
            await store.remove(task.id,task.provider,db);
            await db.query("DELETE FROM media_storage_objects WHERE id=$1 AND instant AND state='garbage'",[task.id]);
        } catch { console.warn('Temporary media cleanup deferred:',task.provider); }
    }
}
