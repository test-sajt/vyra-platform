import { one, fail, identifier, choice } from './core.mjs';
import { saveMedia } from './storage.mjs';
import { roomAccess } from './chat.mjs';
const types = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'audio/webm', 'audio/ogg', 'audio/mp4'];
export function validateMedia(buf, mime) {
    choice(mime, types);
    const head = buf.subarray(0, 64);
    const ascii = head.toString('latin1');
    const match = { 'image/png': head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && ascii.slice(12, 16) === 'IHDR', 'image/jpeg': head[0] === 255 && head[1] === 216 && head[2] === 255, 'image/webp': ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP', 'video/mp4': ascii.slice(4, 8) === 'ftyp', 'audio/mp4': ascii.slice(4, 8) === 'ftyp', 'video/webm': head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3, 'audio/webm': head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3, 'audio/ogg': ascii.startsWith('OggS') };
    if (!match[mime])
        fail(415, 'File contents do not match the selected media type.');
}
export async function upload(db, store, id, buf, mime, thumb = null) {
    if (buf.length < 24) fail(415, 'Invalid media file.');
    validateMedia(buf, mime);
    return saveMedia(db, store, id, buf, mime, thumb);
}
export async function allowedMedia(d, id, key, metadataOnly=false) {
    const fields=(metadataOnly?'id,owner,mime,bytes,storage_key,payload IS NOT NULL AS has_payload,octet_length(thumb) AS thumb_size,substring(thumb FROM 1 FOR 12) AS thumb_header':'*')+', (SELECT provider FROM media_storage_objects WHERE id=media.storage_key) AS storage_provider';
    identifier(key);
    const m = await one(d, `SELECT owner,mime,bytes FROM media WHERE id=$2 AND (owner=$1 OR EXISTS(SELECT FROM profiles WHERE avatar=$2 AND permitted($1,id)) OR EXISTS(SELECT FROM posts h WHERE h.highlight_cover=$2 AND visible($1,h)) OR EXISTS(SELECT FROM post_media t JOIN posts p ON p.id=t.post WHERE t.media=$2 AND visible($1,p)))`, [id, key]);
    if (!m) {
        const rooms = await d.query('SELECT DISTINCT m.room FROM messages m JOIN members s ON s.room=m.room AND s.uid=$1 WHERE m.media=$2 AND m.created>=s.joined UNION SELECT r.id FROM rooms r JOIN members s ON s.room=r.id WHERE r.avatar=$2 AND s.uid=$1', [id, key]);
        for (const r of rooms.rows) {
            try {
                await roomAccess(d, id, r.room);
                return one(d, 'SELECT '+fields+' FROM media WHERE id=$1', [key]);
            }
            catch (e) {
                if (e.status !== 403)
                    throw e;
            }
        }
        fail(404, 'Media unavailable.');
    }
    return one(d, 'SELECT '+fields+' FROM media WHERE id=$1', [key]);
}
