// Builds dist/ota.json from the shared presets plus ota-notices.json.
import { validateOta } from '../shared/ota-check.js';
// Stdlib only. Never commit dist/ota.json; commit ota-notices.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS } from '../shared/origin-check.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function fail(msg) {
  console.error('ota.mjs: ' + msg);
  process.exit(1);
}

let notices = null;
try {
  notices = JSON.parse(readFileSync(join(root, 'ota-notices.json'), 'utf8'));
} catch (e) {
  fail('cannot read ota-notices.json (' + e.message + ')');
}
const presets = PRESETS.filter(p => p.startsWith('https://'));
const out = validateOta({ v: 1, presets, notices });
if (!out) fail('Invalid release data.');
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'ota.json'), JSON.stringify(out, null, 2) + '\n');
console.log('wrote dist/ota.json (' + presets.length + ' presets, ' + notices.length + ' notices)');
