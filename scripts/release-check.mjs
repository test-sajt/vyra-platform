import { releaseConfiguration, registrationAllowed, callsAllowed } from '../src/release.mjs';
const {errors,warnings}=releaseConfiguration();
try { await import('pg'); } catch { errors.push('PostgreSQL driver pg unavailable; verify hosted build installation.'); }
console.log('VYRA configuration preflight (no database or provider requests).');
console.log(`New app profiles: ${registrationAllowed()?'enabled':'closed'}; calls: ${callsAllowed()?'enabled':'closed'}.`);
for(const x of errors) console.error('FAIL: '+x);
for(const x of warnings) console.warn('REVIEW: '+x);
console.log(errors.length?'Configuration checks failed.':'Configuration shape checks passed; this is not production acceptance.');
process.exitCode=errors.length?1:0;
