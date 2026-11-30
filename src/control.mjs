import {one, rows, fail} from './core.mjs';
export const featureKeys=Object.freeze(['posts','reels','stories','messages','registration','uploads','calls','recruitment','creator_program']);
export async function featureEnabled(d,key) {
    return (await one(d,'SELECT enabled FROM features WHERE key=$1',[key]))?.enabled===true;
}
export async function requireFeature(d,key) {
    if(!await featureEnabled(d,key)) fail(503,'This feature is temporarily unavailable.');
}
export async function controlOverview(d,runtime) {
    const metrics=await one(d,`SELECT
      (SELECT count(*) FROM profiles WHERE active AND NOT suspended)::int enabled_accounts,
      (SELECT count(*) FROM profiles WHERE suspended)::int suspended_accounts,
      (SELECT count(DISTINCT s.uid) FROM sessions s JOIN profiles p ON p.id=s.uid WHERE p.active AND NOT p.suspended AND s.expires>now() AND s.seen>now()-interval '1 day')::int active_24h,
      (SELECT count(*) FROM profiles WHERE active AND NOT suspended AND NOT teen AND NOT private AND kind IN ('creator','professional') AND settings->>'creatorProgram'='on')::int enrolled_creators,
      (SELECT count(*) FROM pioneer_members)::int pioneer_issued,
      (SELECT count(*) FROM incoming_calls WHERE expires>now())::int ringing_calls,
      (SELECT count(*) FROM reports WHERE status='open' AND target NOT LIKE 'appeal:%')::int open_reports,
      (SELECT count(*) FROM reports WHERE status='open' AND target LIKE 'appeal:%')::int open_appeals,
      (SELECT count(*) FROM delivery WHERE status IN ('queued','retry'))::int queued_email,
      (SELECT count(*) FROM delivery WHERE status='failed')::int failed_email`);
    const log=await rows(d,'SELECT id,action,target,created FROM admin_audit ORDER BY id DESC LIMIT 20');
    return {metrics,log,runtime,features:await rows(d,'SELECT key,enabled FROM features ORDER BY key')};
}
