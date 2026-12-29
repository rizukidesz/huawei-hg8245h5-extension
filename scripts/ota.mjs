// Builds dist/ota.json from the shared presets plus ota-notices.json.
// Run before each release, then upload ota.json as a release asset.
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
if (!Array.isArray(notices)) fail('ota-notices.json must hold an array');
if (notices.length > 5) fail('ota-notices.json holds more than 5 notices');
notices.forEach((n, i) => {
  const where = 'notice ' + i;
  if (!n || typeof n !== 'object' || Array.isArray(n)) fail(where + ' must be an object');
  if (!Object.keys(n).every((k) => k === 'id' || k === 'text' || k === 'url')) fail(where + ' allows only id, text, url');
  if (typeof n.id !== 'string' || !n.id || n.id.length > 64) fail(where + ' needs an id of 1 to 64 chars');
  if (typeof n.text !== 'string' || !n.text || n.text.length > 140) fail(where + ' needs text of 1 to 140 chars');
  if (n.url !== undefined) {
    if (typeof n.url !== 'string') fail(where + ' url must be a string');
    let u = null;
    try { u = new URL(n.url); } catch (e) { fail(where + ' url is not valid'); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') fail(where + ' url must be http or https');
  }
});

// Presets mirror PRESETS now, so suggestions stay empty until a new address ships.
const presets = PRESETS.filter((p) => p.startsWith('http://'));
const out = {
  v: 1,
  presets: presets,
  notices: notices.map((n) => (n.url === undefined ? { id: n.id, text: n.text } : { id: n.id, text: n.text, url: n.url }))
};
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'ota.json'), JSON.stringify(out, null, 2) + '\n');
console.log('wrote dist/ota.json (' + presets.length + ' presets, ' + notices.length + ' notices)');
