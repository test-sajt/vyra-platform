import readline from 'node:readline';
import { createApp } from '../src/server.mjs';
import { socketPath, localFetch } from './transport.mjs';
import { one } from '../src/core.mjs';
const app = await createApp({ dir: 'memory://', worker: false });
await new Promise(r => app.server.listen(socketPath, r));
const rl = readline.createInterface({ input: process.stdin });
for await (const line of rl) {
    const b = JSON.parse(line);
    try {
        let out;
        if (b.control === 'confirmation')
            out = { token: (await one(app.db, "SELECT html FROM delivery WHERE recipient=$1 ORDER BY created DESC LIMIT 1", [b.email])).html.match(/#confirm=([^"]+)/)[1] };
        else if (b.control === 'owner') {
            await app.db.query("INSERT INTO user_roles SELECT id,'owner' FROM profiles WHERE username=$1", [b.username]);
            out = { ok: true };
        }
        else {
            const res = await localFetch(b.url, { method: b.method, headers: b.headers, body: b.body ? Buffer.from(b.body, 'base64') : undefined });
            out = { status: res.status, headers: [...res.headers].filter(([k]) => !['transfer-encoding', 'connection', 'keep-alive', 'content-length'].includes(k)).map(([name, value]) => ({ name, value })), body: Buffer.from(await res.arrayBuffer()).toString('base64') };
        }
        console.log(JSON.stringify(out));
    }
    catch (e) {
        console.log(JSON.stringify({ error: e.message }));
    }
}
await app.close();
