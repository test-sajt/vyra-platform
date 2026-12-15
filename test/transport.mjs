import http from 'node:http';
import { Readable } from 'node:stream';
// An OS-assigned loopback port works in environments without Unix socket support.
let port;
const host = '127.0.0.1';
export async function listenLocal(server) {
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, host, () => {
            server.off('error', reject);
            port = server.address().port;
            resolve();
        });
    });
}
export function localFetch(url, init = {}) {
    return new Promise((ok, no) => {
        const u = new URL(url);
        const req = http.request({ host, port, agent:false, method: init.method || 'GET', path: u.pathname + u.search, headers: init.headers || {} }, res => {
            ok(new Response([204,205,304].includes(res.statusCode)||init.method==='HEAD' ? (res.resume(),null) : Readable.toWeb(res), { status: res.statusCode, headers: Object.entries(res.headers).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map(x => [k, x])) }));
        });
        req.on('error', no);
        req.end(init.body);
    });
}
