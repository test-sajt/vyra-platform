import { generateKeyPairSync } from 'node:crypto';
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const j = privateKey.export({ format: 'jwk' });
console.log('VAPID_PUBLIC_KEY=' + Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url'));
console.log('VAPID_PRIVATE_KEY=' + j.d);
