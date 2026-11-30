import {one, rows, fail, identifier} from './core.mjs';
const eligible = `NOT EXISTS(SELECT FROM user_roles r WHERE r.uid=p.id AND r.role='owner')
 AND NOT EXISTS(SELECT FROM pioneer_exclusions e WHERE e.uid=p.id)
 AND NOT EXISTS(SELECT FROM pioneer_members m WHERE m.uid=p.id)
 AND NOT p.suspended
 AND (EXISTS(SELECT FROM credentials c WHERE c.id=p.id AND c.confirmed) OR EXISTS(SELECT FROM contact_emails c WHERE c.uid=p.id))`;
export async function pioneerStatus(d) {
 const r=await one(d,'SELECT started_at,(SELECT count(*)::int FROM pioneer_members) awarded FROM pioneer_program WHERE singleton');
 return {started:!!r.started_at, awarded:r.awarded, limit:1000, complete:r.awarded===1000};
}
// Caller must hold the singleton row lock in the same transaction. Never recycle a number.
async function award(d,uid) {
 return one(d,`INSERT INTO pioneer_members(number,uid)
 SELECT n.next,p.id FROM profiles p CROSS JOIN (SELECT coalesce(max(number),0)+1 AS next FROM pioneer_members) n
 WHERE p.id=$1 AND n.next<=1000 AND ${eligible} RETURNING number`,[uid]);
}
export async function awardPioneer(d,uid) {
 const s=await one(d,'SELECT started_at FROM pioneer_program WHERE singleton FOR UPDATE');
 if(s.started_at) return award(d,uid);
}
export async function ownPioneer(d,uid) {
 return await one(d,'SELECT number,visible FROM pioneer_members WHERE uid=$1',[uid]) ?? null;
}
export async function pioneerVisibility(d,uid,visible) {
 if(typeof visible!=='boolean') fail(400,'Choose badge visibility.');
 const r=await one(d,'UPDATE pioneer_members SET visible=$2 WHERE uid=$1 RETURNING number,visible',[uid,visible]);
 if(!r) fail(404,'No Pioneer badge on this account.');
 return r;
}
export async function pioneerAdmin(d,b,actor,action) {
 const s=await one(d,'SELECT started_at FROM pioneer_program WHERE singleton FOR UPDATE');
 if(action==='pioneerLaunch') {
  if(s.started_at) fail(409,'The Pioneer program has already started.');
  if(b.confirm!=='FOUNDING 1000') fail(400,'Type FOUNDING 1000 to confirm.');
  if(!await one(d,"SELECT uid FROM user_roles WHERE uid=$1 AND role='owner'",[actor])) fail(403,'Owner required.');
  const excluded=String(b.exclude||'').trim().split(/[\s,]+/).filter(Boolean);
  if(excluded.length>1000) fail(400,'Too many exclusions.');
  for(const uid of new Set(excluded.map(identifier))) {
   if(!await one(d,'SELECT id FROM profiles WHERE id=$1',[uid])) fail(400,'Unknown excluded account ID.');
   await d.query('INSERT INTO pioneer_exclusions(uid) VALUES($1) ON CONFLICT DO NOTHING',[uid]);
  }
  // Backfill the earliest confirmed existing accounts, breaking ties deterministically.
  await d.query(`INSERT INTO pioneer_members(number,uid)
   SELECT row_number() OVER(ORDER BY p.joined,p.id)::int,p.id FROM profiles p WHERE ${eligible} ORDER BY p.joined,p.id LIMIT 1000`);
  await d.query('UPDATE pioneer_program SET started_at=now() WHERE singleton');
  await d.query("INSERT INTO admin_audit(actor,action,target) VALUES($1,'pioneer launch','founding1000')",[actor]);
 }
 const status=await pioneerStatus(d);
 const candidates=status.started?[]:await rows(d,`SELECT p.id,p.username,p.joined FROM profiles p WHERE ${eligible} ORDER BY p.joined,p.id LIMIT 1000`);
 const members=status.started?await rows(d,`SELECT m.number,m.awarded_at,m.visible,p.id,p.username FROM pioneer_members m LEFT JOIN profiles p ON p.id=m.uid ORDER BY m.number`):[];
 return {...status,candidates,members};
}
