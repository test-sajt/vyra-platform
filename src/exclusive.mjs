import {one,rows,fail,str,url,choice,identifier,number,uuid,notify} from './core.mjs';
const themes=['default','royal','gold','ice','emerald','midnight'];
const kinds=['friends','family','dev','team'];
const eligible=`p.active AND NOT p.suspended AND NOT blocked($1,p.id) AND p.teen=(SELECT teen FROM profiles WHERE id=$1) AND EXISTS(SELECT FROM follows WHERE actor=$1 AND target=p.id AND accepted) AND EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$1 AND accepted)`;
async function contact(d,id,target){if(id===target || !await one(d,`SELECT p.id FROM profiles p WHERE p.id=$2 AND ${eligible}`,[id,target]))fail(403,'Choose an existing mutual contact in your age group.');}
export async function identityDetails(d,viewer,target){
 if(!await one(d,'SELECT 1 WHERE permitted($1,$2)',[viewer,target]))return null;
 const identity=await one(d,'SELECT theme,headline,skills,project,project_url FROM profile_identity WHERE uid=$1',[target]);
 const connections=await rows(d,`SELECT c.id,c.kind,p.id target,p.username,p.name FROM profile_connections c JOIN profiles p ON p.id=CASE WHEN c.requester=$2 THEN c.recipient ELSE c.requester END JOIN profiles subject ON subject.id=$2 WHERE (c.requester=$2 OR c.recipient=$2) AND c.accepted AND p.teen=subject.teen AND p.active AND NOT p.suspended AND NOT blocked($2,p.id) AND permitted($1,p.id) AND EXISTS(SELECT FROM follows WHERE actor=$2 AND target=p.id AND accepted) AND EXISTS(SELECT FROM follows WHERE actor=p.id AND target=$2 AND accepted) AND ($1=$2 OR $1=p.id OR (c.requester_public AND c.recipient_public AND NOT subject.teen AND NOT p.teen AND NOT subject.private AND NOT p.private)) ORDER BY c.created LIMIT 50`,[viewer,target]);
 return {identity:identity||{theme:'default'},connections};
}
async function circle(d,id,key,mode='read'){
 const c=await one(d,'SELECT * FROM private_circles WHERE id=$1 FOR UPDATE',[identifier(key)]);
 if(!c)fail(404,'Circle unavailable.');
 const m=await one(d,'SELECT * FROM circle_members WHERE circle=$1 AND uid=$2',[c.id,id]);
 if(!m || (mode!=='invite'&&!m.accepted))fail(404,'Circle unavailable.');
 if(mode==='owner'&&c.owner!==id)fail(403,'Circle owner required.');
 if(mode!=='exit' && await one(d,`SELECT 1 FROM circle_members m JOIN profiles p ON p.id=m.uid WHERE m.circle=$1 AND m.accepted AND (NOT p.active OR p.suspended OR blocked($2,p.id) OR p.teen<>(SELECT teen FROM profiles WHERE id=$2)) LIMIT 1`,[c.id,id]))fail(403,'Circle unavailable due to safety settings. You can leave it.');
 return c;
}
export async function exclusive(action,{d,b,me}){
 const id=me.id;
 if(action==='identityEdit'){
  const theme=choice(b.theme,themes), headline=str(b.headline,100),skills=str(b.skills,200),project=str(b.project,500),link=me.teen?'':url(b.project_url);
  await d.query('INSERT INTO profile_identity(uid,theme,headline,skills,project,project_url) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(uid) DO UPDATE SET theme=$2,headline=$3,skills=$4,project=$5,project_url=$6',[id,theme,headline,skills,project,link]);return {ok:true};
 }
 if(action==='connections')return rows(d,`SELECT c.id,c.kind,c.accepted,c.requester=$1 outgoing,CASE WHEN c.requester=$1 THEN c.requester_public ELSE c.recipient_public END public,p.id target,p.username,p.name FROM profile_connections c JOIN profiles p ON p.id=CASE WHEN c.requester=$1 THEN c.recipient ELSE c.requester END WHERE (c.requester=$1 OR c.recipient=$1) AND ${eligible} ORDER BY c.created DESC LIMIT 100`,[id]);
 if(action==='connectionRequest'){
  const target=identifier(b.target);await contact(d,id,target);const kind=choice(b.kind,kinds);
  if(Number((await one(d,'SELECT count(*) n FROM profile_connections WHERE requester=$1 OR recipient=$1',[id])).n)>=100)fail(409,'Connection limit reached.');
  const added=await one(d,'INSERT INTO profile_connections(id,requester,recipient,kind) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',[uuid(),id,target,kind]);if(added)await notify(d,target,id,'connection_request');return {ok:true};
 }
 if(action==='connectionAction'){
  const c=await one(d,'SELECT * FROM profile_connections WHERE id=$1 AND (requester=$2 OR recipient=$2) FOR UPDATE',[identifier(b.id),id]);if(!c)fail(404,'Connection unavailable.');
  if(b.kind==='remove'){await d.query('DELETE FROM profile_connections WHERE id=$1',[c.id]);return {ok:true};}
  await contact(d,id,c.requester===id?c.recipient:c.requester);
  if(b.kind==='accept'){if(c.recipient!==id)fail(403,'Only the recipient can accept.');await d.query('UPDATE profile_connections SET accepted=true WHERE id=$1',[c.id]);}
  else if(b.kind==='visibility'){if(!c.accepted||typeof b.public!=='boolean'||(me.teen&&b.public))fail(400,'Invalid visibility.');await d.query(`UPDATE profile_connections SET ${c.requester===id?'requester_public':'recipient_public'}=$2 WHERE id=$1`,[c.id,b.public]);}
  else fail(400,'Invalid connection action.');return {ok:true};
 }
 if(action==='circles')return rows(d,`SELECT c.id,c.kind,m.accepted,c.owner=$1 owned,CASE WHEN NOT blocked($1,c.owner) AND p.active AND NOT p.suspended THEN c.title ELSE 'Unavailable' END title FROM circle_members m JOIN private_circles c ON c.id=m.circle JOIN profiles p ON p.id=c.owner WHERE m.uid=$1 ORDER BY c.created DESC LIMIT 100`,[id]);
 if(action==='circleCreate'){
  if(Number((await one(d,'SELECT count(*) n FROM private_circles WHERE owner=$1',[id])).n)>=20)fail(409,'Circle limit reached.');
  const key=uuid();await d.query('INSERT INTO private_circles(id,owner,title,description,kind) VALUES($1,$2,$3,$4,$5)',[key,id,str(b.title,80,true),str(b.description,300),choice(b.kind,['circle','memories'])]);await d.query('INSERT INTO circle_members(circle,uid,accepted) VALUES($1,$2,true)',[key,id]);return {id:key};
 }
 if(action==='circleLeave'){
  // Always allow exiting even after block or suspension of a different member.
  const key=identifier(b.circle),c=await one(d,'SELECT c.* FROM private_circles c JOIN circle_members m ON m.circle=c.id WHERE c.id=$1 AND m.uid=$2 FOR UPDATE OF c',[key,id]);if(!c)fail(404,'Circle unavailable.');
  if(c.owner===id)await d.query('DELETE FROM private_circles WHERE id=$1',[key]);else {await d.query('DELETE FROM circle_entries WHERE circle=$1 AND author=$2',[key,id]);await d.query('DELETE FROM circle_members WHERE circle=$1 AND uid=$2',[key,id]);}return {ok:true};
 }
 if(action==='circleAccept'){
  const c=await circle(d,id,b.circle,'invite');await contact(d,id,c.owner);await d.query('UPDATE circle_members SET accepted=true,joined=now() WHERE circle=$1 AND uid=$2 AND NOT accepted',[c.id,id]);return {ok:true};
 }
 if(action==='circleRemoveMember'){
  const key=identifier(b.circle),c=await one(d,'SELECT * FROM private_circles WHERE id=$1 AND owner=$2 FOR UPDATE',[key,id]);if(!c)fail(403,'Circle owner required.');const target=identifier(b.target);if(target===id)fail(400,'Use delete circle.');await d.query('DELETE FROM circle_entries WHERE circle=$1 AND author=$2',[key,target]);await d.query('DELETE FROM circle_members WHERE circle=$1 AND uid=$2',[key,target]);return {ok:true};
 }
 if(action==='circleInvite'){
  const c=await circle(d,id,b.circle,'owner'),target=identifier(b.target);await contact(d,id,target);
  if(Number((await one(d,'SELECT count(*) n FROM circle_members WHERE circle=$1',[c.id])).n)>=20)fail(409,'Circle member limit reached.');
  if(await one(d,'SELECT 1 FROM circle_members WHERE circle=$1 AND blocked($2,uid)',[c.id,target]))fail(403,'Invitation unavailable.');
  const added=await one(d,'INSERT INTO circle_members(circle,uid) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING uid',[c.id,target]);if(added)await notify(d,target,id,'circle_invite');return {ok:true};
 }
 if(action==='circleDetail'){
  const c=await circle(d,id,b.circle);const members=await rows(d,'SELECT p.id,p.username,p.name,m.accepted FROM circle_members m JOIN profiles p ON p.id=m.uid WHERE m.circle=$1 AND (m.accepted OR $2::uuid=$3::uuid) AND p.active AND NOT p.suspended AND NOT blocked($2,p.id) ORDER BY p.username',[c.id,id,c.owner]);
  const entries=await rows(d,`SELECT e.id,e.author,p.username,e.body,e.post,e.created FROM circle_entries e JOIN profiles p ON p.id=e.author LEFT JOIN posts x ON x.id=e.post WHERE e.circle=$1 AND p.active AND NOT p.suspended AND NOT blocked($2,p.id) AND EXISTS(SELECT FROM circle_members m WHERE m.circle=e.circle AND m.uid=e.author AND m.accepted) AND (e.post IS NULL OR (x.id IS NOT NULL AND visible($2,x) AND NOT x.archived AND x.published<=now() AND x.kind<>'story')) ORDER BY e.created DESC,e.id DESC LIMIT 100`,[c.id,id]);return {...c,members,entries};
 }
 if(action==='circleAdd'){
  const c=await circle(d,id,b.circle);const body=str(b.body,1000),post=b.post?number(b.post):null;
  if(!body&&!post)fail(400,'Add text or an existing post.');
  if(c.kind==='memories'&&!post)fail(400,'Choose your own published photo or video post.');
  if(post&&!await one(d,"SELECT id FROM posts WHERE id=$1 AND author=$2 AND kind<>'story' AND NOT archived AND published<=now()",[post,id]))fail(403,'Only your own published posts can be shared.');
  if(Number((await one(d,'SELECT count(*) n FROM circle_entries WHERE circle=$1',[c.id])).n)>=500)fail(409,'Circle storage limit reached.');
  await d.query('INSERT INTO circle_entries(id,circle,author,body,post) VALUES($1,$2,$3,$4,$5)',[uuid(),c.id,id,body,post]);return {ok:true};
 }
 if(action==='circleRemoveEntry'){
  const c=await circle(d,id,b.circle);await d.query('DELETE FROM circle_entries WHERE id=$1 AND circle=$2 AND (author=$3 OR $4=$3)',[identifier(b.entry),c.id,id,c.owner]);return {ok:true};
 }
}
