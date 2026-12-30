// Builds deterministic release zips with the Node standard library only.
// Extension: manifest plus background/icons/options/popup/shared, the content
// scripts from shared/content-files.js, and LICENSE. Server: server.js and
// run.cmd. Deflated entries, sorted names, fixed mtime.
import { readFileSync, writeFileSync, readdirSync, lstatSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { crc32 } from './crc.mjs';
import { CONTENT_JS } from '../shared/content-files.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'dist');

const EXT_FILES = [
  'manifest.json', 'LICENSE', 'background/service-worker.js',
  'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png',
  'options/options.html', 'options/options.css', 'options/options.js',
  'popup/popup.html', 'popup/popup.css', 'popup/popup.js',
  'shared/content-files.js', 'shared/origin-check.js', 'shared/request.js', 'shared/ota-check.js',
  'content/dashboard.html', ...CONTENT_JS
];
const SERVER_FILES = ['server/server.js', 'server/run.cmd'];

function verifyInventory(names) {
  const dirs = new Set(names.filter(n => n.includes('/')).map(n => n.split('/')[0]));
  for (const dir of dirs) {
    const path = join(root, dir);
    if (!lstatSync(path).isDirectory()) throw new Error('Invalid package directory: ' + dir);
    for (const item of readdirSync(path, { withFileTypes: true })) {
      if (!item.isFile() || !names.includes(dir + '/' + item.name)) throw new Error('Unexpected package entry: ' + dir + '/' + item.name);
    }
  }
  if (new Set(names).size !== names.length || CONTENT_JS.some(n => !/^content\/[a-z-]+\.js$/.test(n))) {
    throw new Error('Invalid content inventory');
  }
}
function verifyManifest(m) {
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  if (m.manifest_version !== 3 || m.content_scripts || m.host_permissions || m.optional_permissions ||
      m.externally_connectable || m.web_accessible_resources ||
      !same(m.permissions, ['storage','scripting']) || !same(m.optional_host_permissions, ['http://*/*','https://*/*'])) {
    throw new Error('Unexpected extension permissions');
  }
  const refs = [m.background.service_worker,m.action.default_popup,m.options_ui.page,...Object.values(m.icons),...Object.values(m.action.default_icon)];
  if (!refs.every(n => EXT_FILES.includes(n))) throw new Error('Invalid manifest reference');
  const read = path => readFileSync(join(root,path), 'utf8');
  const scripts = [...read('content/dashboard.html').matchAll(/<script (type="module" )?src="([^"]+)"><\/script>/g)];
  if (!same(scripts.map(match => 'content/' + match[2]), CONTENT_JS) ||
      scripts.some((match,i) => Boolean(match[1]) !== (i === scripts.length - 1))) throw new Error('Dashboard script order mismatch');
  if (!/^\d+\.\d+\.\d+$/.test(m.version) ||
      !read('content/constants.js').includes("var CONSOLE_VER = '" + m.version + "';") ||
      !read('server/server.js').includes("const VERSION = '" + m.version + "';")) throw new Error('Version mismatch');
  for (const file of [...EXT_FILES,...SERVER_FILES].filter(n => /\.(js|html|cmd)$/.test(n))) {
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{36}|(?:uploadConfigXml|patchCfgSuperadmin|hwDecrypt|cgiWrite|telnetRun|onCrackStart|realLogin)\b/.test(read(file))) {
      throw new Error('Disallowed material: ' + file);
    }
  }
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
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const nameBuf = Buffer.from(arc, 'utf8');
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    locals.push(local, comp);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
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
    offset += local.length + comp.length;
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

function manifest() {
  return JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
}

function build(names, file) {
  for (const n of names) {
    if (!lstatSync(join(root, n), { throwIfNoEntry: false })?.isFile()) {
      throw new Error('missing allowlist entry: ' + n);
    }
  }
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, file);
  writeFileSync(out, zipBytes(names));
  console.log('wrote ' + relative(root, out) + ' (' + names.length + ' files)');
}

const m = manifest();
const ver = m.version;
verifyInventory([...EXT_FILES, ...SERVER_FILES]);
verifyManifest(m);
build(EXT_FILES, 'hg8245h5-console-ext-' + ver + '.zip');
build(SERVER_FILES, 'hg8245h5-console-server-' + ver + '.zip');
