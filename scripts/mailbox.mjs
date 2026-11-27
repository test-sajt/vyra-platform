import { database, rows } from '../src/core.mjs';
if (process.env.NODE_ENV === 'production' || process.env.SUPABASE_URL)
    throw Error('Local development only.');
const db = await database(process.env.DATA_DIR || './data');
try {
    const list = await rows(db, "SELECT recipient,subject,html FROM delivery WHERE application IS NULL AND status='queued' AND created>now()-interval '30 minutes' ORDER BY created DESC LIMIT 15");
    for (const m of list)
        console.log(m.recipient, m.subject, m.html.match(/href="([^"]+)"/)?.[1]);
}
finally {
    await db.close();
}
