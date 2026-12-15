import {one,rows,notify} from './core.mjs';
export const STREAK_TZ='Europe/Belgrade';
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:STREAK_TZ,year:'numeric',month:'2-digit',day:'2-digit'});
export function dayKey(date) {
    const parts=Object.fromEntries(dateFormat.formatToParts(new Date(date)).map(p=>[p.type,p.value]));
    return [parts.year,parts.month,parts.day].join('-');
}
export function previousDay(day) {
    const d=new Date(day+'T12:00:00Z');
    d.setUTCDate(d.getUTCDate()-1);
    return d.toISOString().slice(0,10);
}
export async function recordSend(d,room,people,sender,message,media,instantMime=null) {
    if (!room.pair || (!media && !instantMime) || people.length!==2) return;
    const type=instantMime || (await one(d,'SELECT mime FROM media WHERE id=$1',[media]))?.mime || '';
    const kind=type.startsWith('image/') && type!=='image/gif'?'photo':type.startsWith('video/')?'video':'';
    if (!kind || !(process.env.STREAK_QUALIFYING || 'photo,video').split(',').map(x=>x.trim()).includes(kind)) return;
    const today=dayKey(message.created);
    await d.query('INSERT INTO chat_streaks(room_id) VALUES($1) ON CONFLICT DO NOTHING',[room.id]);
    await d.query('SELECT room_id FROM chat_streaks WHERE room_id=$1 FOR UPDATE',[room.id]);
    const column=[...people.map(p=>p.id)].sort()[0]===sender?'last_day_a':'last_day_b';
    await d.query('UPDATE chat_streaks SET '+column+'=greatest('+column+',$2::date),updated_at=now() WHERE room_id=$1',[room.id,today]);
    await d.query(`UPDATE chat_streaks SET count=CASE WHEN last_completed_day=$2::date-1 THEN count+1 ELSE 1 END,
        best=greatest(best,CASE WHEN last_completed_day=$2::date-1 THEN count+1 ELSE 1 END),last_completed_day=$2::date
        WHERE room_id=$1 AND last_day_a=$2::date AND last_day_b=$2::date AND (last_completed_day IS NULL OR last_completed_day<$2::date)`,[room.id,today]);
}
// The first and second slots follow the sorted UUIDs used by recordSend.
export const streakFields = `CASE WHEN s.last_completed_day>=clock.today-1 THEN s.count ELSE 0 END AS count,
    coalesce(s.best,0) AS best, coalesce(s.last_day_a=clock.today,false) AS sent_a,
    coalesce(s.last_day_b=clock.today,false) AS sent_b,
    coalesce(s.count>0 AND s.last_completed_day=clock.today-1 AND clock.hour>=20,false) AS warning,
    clock.today::text AS day`;
export const streakClock = `CROSS JOIN (SELECT (now() AT TIME ZONE 'Europe/Belgrade')::date AS today,
    extract(hour FROM now() AT TIME ZONE 'Europe/Belgrade') AS hour) clock`;
export function streakProgress(s,uid,peer) {
    const [mine,theirs]=uid<peer ? [s.sent_a,s.sent_b] : [s.sent_b,s.sent_a];
    return {count:s.count,best:s.best,mine,theirs,warning:s.warning,day:s.day};
}
export async function currentStreak(d,room) {
    return one(d,`SELECT ${streakFields} FROM chat_streaks s ${streakClock}
        WHERE room_id=$1 AND count>0 AND last_completed_day>=clock.today-1`,[room]);
}
export async function roomProgress(d,room,uid,peer) {
    const s=await one(d,`SELECT ${streakFields},
        ((clock.today + CASE WHEN clock.hour<20 THEN interval '20 hours' ELSE interval '1 day' END)
            AT TIME ZONE 'Europe/Belgrade') AS next_change FROM rooms r LEFT JOIN chat_streaks s ON s.room_id=r.id
        ${streakClock} WHERE r.id=$1`,[room]);
    return s ? {...streakProgress(s,uid,peer),nextChange:s.next_change} : null;
}
export async function sweepStreaks(d) {
    const today=dayKey(new Date());
    await d.query('UPDATE chat_streaks SET count=0 WHERE count>0 AND last_completed_day<$1::date-1',[today]);
    await d.query('DELETE FROM streak_reminders WHERE day<$1::date',[today]);
    const due=await rows(d,`SELECT s.room_id,array_agg(m.uid ORDER BY m.uid) members,s.last_day_a::text,s.last_day_b::text
        FROM chat_streaks s JOIN members m ON m.room=s.room_id
        WHERE s.count>=1 AND s.last_completed_day=$1::date-1 AND extract(hour from now() at time zone 'Europe/Belgrade')>=20
        AND NOT EXISTS(SELECT FROM streak_reminders q WHERE q.room_id=s.room_id AND q.day=$1::date)
        GROUP BY s.room_id LIMIT 100`,[today]);
    for (const room of due) {
        if(room.members.length!==2)continue;
        if(!await one(d,'INSERT INTO streak_reminders VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING day',[room.room_id,today]))continue;
        for(const [index,uid] of room.members.entries()){
            if([room.last_day_a,room.last_day_b][index]===today)continue;
            if(await one(d,`SELECT FROM members m JOIN profiles p ON p.id=m.uid WHERE m.room=$1 AND m.uid=$2 AND NOT m.muted AND NOT m.pending AND p.active AND NOT p.suspended AND NOT blocked($2,$3) AND coalesce(p.settings->>'streaks','on')='on' AND p.settings->>'notices'='on'`,[room.room_id,uid,room.members[1-index]]))
                await notify(d,uid,room.members[1-index],'streak',room.room_id);
        }
    }
}
