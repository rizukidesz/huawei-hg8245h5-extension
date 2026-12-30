// Offline CI entry point. No publishing, device access or remote releases.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { crc32 } from './crc.mjs';
import { validateOta } from '../shared/ota-check.js';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
const dirs = ['background','content','options','popup','scripts','server','shared','tests'];
const files = dirs.flatMap(dir => readdirSync(dir).filter(n => /\.m?js$/.test(n)).map(n => join(dir,n)));
for (const file of files) run('--check', file);
console.log('Syntax checked:', files.length);
const tests = files.filter(f => f.endsWith('.test.mjs'));
assert.ok(tests.length > 0, 'Missing test suite');
run('--test', ...tests);

const ver = JSON.parse(readFileSync('manifest.json')).version;
for (const doc of ['README.md','CHANGELOG.md']) assert.ok(readFileSync(doc, 'utf8').includes(ver), 'Missing version in ' + doc);
const names = ['ext','server'].map(type => 'dist/hg8245h5-console-' + type + '-' + ver + '.zip');
function build() {
  run('scripts/zip.mjs');
  run('scripts/ota.mjs');
  return [...names,'dist/ota.json'].map(file => readFileSync(file));
}
const first = build(), second = build();
assert.ok(validateOta(JSON.parse(first[2])));
first.forEach((data,i) => {
  assert.ok(data.equals(second[i]), 'Non-deterministic artifact');
  console.log(createHash('sha256').update(data).digest('hex'), names[i] || 'dist/ota.json');
});

// Verify both directory and local headers against a fresh decompression.
for (const [i, archive] of first.slice(0,2).entries()) {
  const end = archive.length - 22;
  assert.equal(archive.readUInt32LE(end),0x06054b50);
  const count = archive.readUInt16LE(end + 10);
  assert.equal(count, i ? 2 : 30);
  let cursor = archive.readUInt32LE(end + 16);
  const inventory = new Set();
  for (let entry = 0; entry < count; entry++) {
    assert.equal(archive.readUInt32LE(cursor),0x02014b50);
    const local = archive.readUInt32LE(cursor + 42);
    assert.equal(archive.readUInt32LE(local),0x04034b50);
    const len = archive.readUInt16LE(cursor + 28);
    const name = archive.toString('utf8',cursor + 46,cursor + 46 + len);
    assert.ok(!inventory.has(name) && !name.includes('..') && existsSync(name));
    inventory.add(name);
    assert.equal(archive.toString('utf8',local + 30,local + 30 + len),name);
    const offset = local + 30 + len;
    const bytes = inflateRawSync(archive.subarray(offset,offset + archive.readUInt32LE(cursor + 20)));
    assert.equal(crc32(bytes),archive.readUInt32LE(cursor + 16));
    assert.equal(bytes.length,archive.readUInt32LE(cursor + 24));
    assert.ok(bytes.equals(readFileSync(name)));
    cursor += 46 + len;
  }
  assert.equal(cursor,end);
  assert.ok(inventory.has(i ? 'server/run.cmd' : 'manifest.json'));
}
