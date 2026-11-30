
import { createInterface } from 'node:readline';

if (
    process.env.NODE_ENV === 'production' ||
    process.env.DATABASE_URL
)
    throw Error('Use npm start for a hosted deployment.');

// VYRA local server configuration
const host = '127.0.0.1';
const port = 4174;

process.env.HOST = host;
process.env.PORT = String(port);
process.env.APP_ORIGIN = `http://${host}:${port}`;

// Load modules after configuring the server
const { createApp } = await import('../src/server.mjs');
const { one, rows, identifier } = await import('../src/core.mjs');
const { origin, hosted } = await import('../src/auth.mjs');

const app = await createApp();

try {
    await new Promise((resolve, reject) => {
        app.server.once('error', reject);

        app.server.listen(port, host, () => {
            app.server.removeListener('error', reject);
            resolve();
        });
    });
} catch (error) {
    console.error(
        error.code === 'EADDRINUSE'
            ? `Port ${port} is already in use. Close the VYRA instance using it.`
            : error.message
    );

    await app.close();
    process.exit(1);
}

console.log(
    'VYRA: ' + origin +
    '\nDevelopment console: mail | accounts | owner <account UUID> | quit'
);

const rl = createInterface({
    input: process.stdin,
    output: process.stdout
});

rl.on('line', async (input) => {
    try {
        const [cmd, arg] = input.trim().split(/\s+/);

        if (cmd === 'mail') {
            if (hosted)
                throw Error(
                    'Supabase handles account email for this configuration.'
                );

            const list = await rows(
                app.db,
                "SELECT recipient,subject,html FROM delivery WHERE application IS NULL AND status='queued' AND created>now()-interval '30 minutes' ORDER BY created DESC LIMIT 15"
            );

            console.log(
                list.length
                    ? list.map(x =>
                        x.recipient + ' · ' + x.subject + '\n' +
                        x.html.match(/href="([^"]+)"/)?.[1]
                    ).join('\n')
                    : 'No pending local account mail.'
            );
        }

        else if (cmd === 'accounts') {
            console.table(
                await rows(
                    app.db,
                    'SELECT id,username,joined FROM profiles ORDER BY joined DESC LIMIT 100'
                )
            );
        }

        else if (cmd === 'owner') {
            const id = identifier(arg);

            await app.db.transaction(async (d) => {
                if (!await one(
                    d,
                    'SELECT FROM profiles p WHERE id=$1 AND NOT EXISTS(SELECT FROM credentials c WHERE c.id=p.id AND NOT c.confirmed)',
                    [id]
                ))
                    throw Error('Confirm this account first.');

                await d.query('SELECT singleton FROM pioneer_program WHERE singleton FOR UPDATE');
        if (await one(d,'SELECT number FROM pioneer_members WHERE uid=$1',[id])) throw Error('A Pioneer account cannot be provisioned as owner.');
        await d.query(
                    "INSERT INTO user_roles VALUES($1,'owner') ON CONFLICT(uid) DO UPDATE SET role='owner'",
                    [id]
                );

                await d.query(
                    "INSERT INTO admin_audit(actor,action,target) VALUES($1,'owner provisioned',$2)",
                    [id, id]
                );
            });

            console.log('Owner assigned. Refresh VYRA.');
        }

        else if (cmd === 'quit') {
            await app.close();
            rl.close();
            process.exit(0);
        }

        else {
            console.log(
                'mail | accounts | owner <account UUID> | quit'
            );
        }
    }

    catch (e) {
        console.error(e.message);
    }
});
