import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
// Never pass hosted credentials or provider configuration to test workers.
if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL) {
  console.error('Refusing to test in a hosted/production environment. Use a separate local checkout.');
  process.exit(1);
}
const env = {...process.env};
const template = await readFile(new URL('../env.example', import.meta.url), 'utf8');
for (const line of template.split(/\r?\n/)) {
  const key = /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1];
  if (key) delete env[key];
}
const args = process.argv[2] === 'browser' ? ['scripts/browser-test.mjs'] : ['--test','--test-concurrency=2','test/platform.test.mjs','test/push-worker.test.mjs','test/startup.test.mjs','test/turn-budget.test.mjs','test/foundation.test.mjs','test/security.test.mjs','test/storage.test.mjs','test/cloud-storage.test.mjs','test/image-optimize.test.mjs','test/performance.test.mjs','test/redesign.test.mjs','test/pioneer.test.mjs','test/social-experience.test.mjs','test/exclusive.test.mjs','test/discovery.test.mjs','test/creator.test.mjs','test/control.test.mjs','test/safety.test.mjs','test/qa.test.mjs','test/release.test.mjs','test/product-ui.test.mjs','test/season.test.mjs','test/v4.test.mjs','test/edition-perf.test.mjs','test/winter.test.mjs','test/instant.test.mjs','test/instant-ui.test.mjs','test/library.test.mjs'];
const result = spawnSync(process.execPath, args, {env,stdio:'inherit'});
process.exit(result.status ?? 1);
