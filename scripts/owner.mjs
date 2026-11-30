import { database, one, identifier } from '../src/core.mjs';
const uid = identifier(process.argv[2]);
const db = await database(process.env.DATA_DIR || './data');
try {
    await db.transaction(async (d) => {
        if (!await one(d, 'SELECT FROM profiles p WHERE id=$1 AND NOT EXISTS(SELECT FROM credentials c WHERE c.id=p.id AND NOT c.confirmed)', [uid]))
            throw Error('Register the real account first.');
        await d.query('SELECT singleton FROM pioneer_program WHERE singleton FOR UPDATE');
        if (await one(d,'SELECT number FROM pioneer_members WHERE uid=$1',[uid])) throw Error('A Pioneer account cannot be provisioned as owner.');
        await d.query("INSERT INTO user_roles VALUES($1,'owner') ON CONFLICT(uid) DO UPDATE SET role='owner'", [uid]);
        await d.query("INSERT INTO admin_audit(actor,action,target) VALUES($1,'owner provisioned',$2)", [uid, uid]);
    });
    console.log('Owner provisioned.');
}
finally {
    await db.close();
}
