import { database, rows } from '../src/core.mjs';
import { createMediaStorage, copyLegacy, releaseLegacy, cleanupObjects, usage } from '../src/storage.mjs';
const [action='status', raw='10', confirm]=process.argv.slice(2);
const limit=Number(raw);
if(!['status','copy','release','cleanup'].includes(action) || !Number.isInteger(limit) || limit<1 || limit>50) throw Error('Use status|copy|release|cleanup [1-50] [--confirmed-offline-backup]');
if(!process.env.DATABASE_URL) throw Error('Maintenance requires an explicitly configured isolated hosted database.');
if(action!=='status' && confirm!=='--confirmed-offline-backup') throw Error('Stop all app instances and workers, test DB and object backups, and explicitly confirm offline maintenance.');
const storage=createMediaStorage();
if(action!=='status' && !storage.configured) throw Error('Storage credentials required.');
if(action!=='status' && storage.mode==='supabase') await storage.privateBucket();
const db=await database('./data');
try {
    if(action==='copy'||action==='release') {
        const ids=await rows(db, 'SELECT id FROM media WHERE payload IS NOT NULL AND storage_key IS '+(action==='copy'?'NULL':'NOT NULL')+' ORDER BY id LIMIT $1',[limit]);
        let processed=0;
        for(const {id} of ids) if(await (action==='copy'?copyLegacy:releaseLegacy)(db,storage,id)) processed++;
        console.log(`${action}: ${processed}/${ids.length} processed.`);
    }
    if(action==='cleanup') console.log('Objects cleaned:',await cleanupObjects(db,storage,limit));
    console.log(await usage(db));
} finally { await db.close(); }
