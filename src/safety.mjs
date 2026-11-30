import {choice,fail,identifier,number,one,rows,str} from './core.mjs';
const categories=['other','account','technical','privacy','harassment','spam','safety','copyright'];
const supportFilter="(target='support' OR target LIKE 'appeal:%')";
const publicColumns='id,target,reason,category,status,created,resolution,reviewed_at';
export async function submitReport(d,id,b,kind='report') {
    const target=kind==='support'?'support':kind==='appeal'?'appeal:'+id:str(b.target,100,true);
    if(kind==='report' && target!=='support') {
        const [type,key,...rest]=target.split(':');
        if(rest.length || !key) fail(400,'Invalid report target.');
        let found;
        if(type==='profile') found=await one(d,'SELECT id FROM profiles WHERE id=$1 AND id<>$2',[identifier(key),id]);
        else if(type==='post') found=await one(d,'SELECT p.id FROM posts p WHERE p.id=$2 AND visible($1,p)',[id,number(key)]);
        else if(type==='comment') found=await one(d,'SELECT c.id FROM comments c JOIN posts p ON p.id=c.post WHERE c.id=$2 AND visible($1,p) AND NOT blocked($1,c.author)',[id,number(key)]);
        else if(type==='message') found=await one(d,'SELECT m.id FROM messages m JOIN members mm ON mm.room=m.room AND mm.uid=$1 WHERE m.id=$2 AND m.created>=mm.joined',[id,number(key)]);
        else if(type==='circle-entry') found=await one(d,'SELECT x.id FROM circle_entries x JOIN circle_members m ON m.circle=x.circle AND m.uid=$1 AND m.accepted WHERE x.id=$2',[id,identifier(key)]);
        else fail(400,'Invalid report target.');
        if(!found) fail(404,'Report target unavailable.');
    }
    const reason=str(b.reason,kind==='appeal'?1600:1000,true),category=choice(b.category||'other',categories);
    const existing=await one(d,"SELECT id FROM reports WHERE actor=$1 AND target=$2 AND reason=$3 AND status='open' ORDER BY id DESC LIMIT 1",[id,target,reason]);
    if(existing) return {ok:true,id:existing.id};
    const item=await one(d,'INSERT INTO reports(actor,target,reason,category) VALUES($1,$2,$3,$4) RETURNING id',[id,target,reason,category]);
    return {ok:true,id:item.id};
}
export async function safety(action,c) {
    const {d,b,me}=c;
    if(action==='supportRequest') return submitReport(d,me.id,b,'support');
    if(action==='appeal') return submitReport(d,me.id,b,'appeal');
    if(action==='report') return submitReport(d,me.id,b);
    if(action==='myReports') return rows(d,`SELECT ${publicColumns} FROM reports WHERE actor=$1 ORDER BY id DESC LIMIT 100`,[me.id]);
}
export async function safetyStaff(action,c) {
    const {d,b,me}=c;
    if(!['owner','administrator','support'].includes(me.role)) fail(403,'Support access required.');
    const filter=me.role==='support'?"target='support'":supportFilter;
    if(action==='supportQueue') return rows(d,`SELECT ${publicColumns},actor FROM reports WHERE ${filter} AND actor IS NOT NULL ORDER BY (status='open') DESC,id DESC LIMIT 100`);
    if(action==='supportResolve') {
        const id=number(b.id),resolution=str(b.resolution,1600,true);
        const item=await one(d,`UPDATE reports SET status='reviewed',resolution=$2,reviewed_at=now(),reviewed_by=$3 WHERE id=$1 AND ${filter} AND actor IS NOT NULL AND status='open' RETURNING id`,[id,resolution,me.id]);
        if(!item) fail(404,'Open request unavailable.');
        await d.query("INSERT INTO admin_audit(actor,action,target) VALUES($1,'supportResolve',$2)",[me.id,id]);
        return {ok:true};
    }
    fail(404,'Unknown support action.');
}
