import { spawnSync } from 'node:child_process';
const bins = process.env.PYTHON ? [process.env.PYTHON] : process.platform === 'win32' ? ['py', 'python'] : ['python3', 'python'];
for (const bin of bins) {
    const result = spawnSync(bin, ['test/browser.py'], { stdio: 'inherit' });
    if (!result.error)
        process.exit(result.status ?? 1);
}
console.error('Set PYTHON to a Python 3 interpreter and BROWSER_PATH to a Chromium executable.');
process.exit(1);
