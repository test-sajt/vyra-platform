import http from 'node:http';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
export const socketPath = process.platform === 'win32' ? '\\\\.\\pipe\\vyra-' + randomUUID() : join(tmpdir(), 'vyra-' + randomUUID() + '.sock');
export function localFetch(url, init = {}) {
    return new Promise((ok, no) => {
        const u = new URL(url);
        const req = http.request({ socketPath, method: init.method || 'GET', path: u.pathname + u.search, headers: init.headers || {} }, res => {
            ok(new Response([204,205,304].includes(res.statusCode)||init.method==='HEAD' ? (res.resume(),null) : Readable.toWeb(res), { status: res.statusCode, headers: Object.entries(res.headers).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map(x => [k, x])) }));
        });
        req.on('error', no);
        req.end(init.body);
    });
}
