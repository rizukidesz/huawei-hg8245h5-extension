// Builds deterministic release zips with the Node standard library only.
// Extension: manifest plus background/content/icons/options/popup/shared and LICENSE.
// Server: server.js and run.cmd. Stored entries, sorted names, fixed mtime.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'dist');

const EXT_DIRS = ['background', 'content', 'icons', 'options', 'popup', 'shared'];
const EXT_FILES = ['manifest.json', 'LICENSE'];
const SERVER_FILES = ['server/server.js', 'server/run.cmd'];

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function collect(dir) {
  const out = [];
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = join(dir, e.name);
    const full = join(root, rel);
    if (e.isDirectory()) out.push(...collect(rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

function dosTime() {
  // Fixed date 2026-01-01 00:00:00 UTC for deterministic output.
  const time = (0 << 11) | (0 << 5) | 0;
  const date = ((2026 - 1980) << 9) | (1 << 5) | 1;
  return { time, date };
}

function zipBytes(names) {
  const sorted = [...names].sort();
  const { time, date } = dosTime();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const name of sorted) {
    const arc = name.split(sep).join('/');
    const data = readFileSync(join(root, name));
    const crc = crc32(data);
    const nameBuf = Buffer.from(arc, 'utf8');
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    locals.push(local, data);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const cdStart = offset;
  const cd = Buffer.concat(centrals);
  offset += cd.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(sorted.length, 8);
  end.writeUInt16LE(sorted.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(cdStart, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, end]);
}

function version() {
  const m = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
  return m.version;
}

function build(names, file) {
  for (const n of names) {
    if (!statSync(join(root, n), { throwIfNoEntry: false })?.isFile()) {
      throw new Error('missing allowlist entry: ' + n);
    }
  }
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, file);
  writeFileSync(out, zipBytes(names));
  console.log('wrote ' + relative(root, out) + ' (' + names.length + ' files)');
}

const ver = version();
const extNames = [...EXT_FILES, ...EXT_DIRS.flatMap(collect)];
build(extNames, 'hg8245h5-console-ext-' + ver + '.zip');
build(SERVER_FILES, 'hg8245h5-console-server-' + ver + '.zip');
