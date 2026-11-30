// Combine equivalent notifications without hiding unread status. The newest row
// is kept as the representative; no records are modified in the database.
export function groupNotices(data){
 const grouped=new Map();
 for(const n of data){
  const day=new Date(n.created).toDateString();
  const key=n.kind==='login'?'login/'+day:['like','message','story_like','comment_like'].includes(n.kind)?JSON.stringify([n.kind,n.account?.id,n.ref,day]):'id/'+n.id;
  const previous=grouped.get(key);
  if(previous){const latest=new Date(n.created)>new Date(previous.created)?n:previous;grouped.set(key,{...latest,total:previous.total+1,seen:previous.seen&&n.seen});}
  else grouped.set(key,{...n,total:1});
 }
 return [...grouped.values()].sort((a,b)=>new Date(b.created)-new Date(a.created));
}
