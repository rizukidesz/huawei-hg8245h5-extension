// Local bridge for the HG8245H5 Console extension: read-only Telnet (POST /telnet,
// display commands only), a speed test measured from the PC (POST /speed), and a
// release check plus server staging (POST /update).
// GET / is a JSON status probe. Loopback only, no dependencies.
// Run: node server.js (or double-click run.cmd).
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const VERSION = '0.4.0';
const PORT = parseInt(process.env.HGCONSOLE_PORT || '18745', 10) || 18745;
const TELNET_PORT = 23;
const ROUTER = process.env.ROUTER || '192.168.100.1';
// Test hooks: point the release check and zip download at a local mock.
// Production defaults are the public GitHub endpoints.
const REPO = 'rizukidesz/huawei-hg8245h5-extension';
const GH_API = String(process.env.HGCONSOLE_GH_API || 'https://api.github.com').replace(/\/+$/, '');
const GH_WEB = String(process.env.HGCONSOLE_GH_WEB || 'https://github.com').replace(/\/+$/, '');
if (process.env.QUIET === '1') console.log = function () {};
const NODE_MAJOR = parseInt(String(process.versions.node || '').split('.')[0], 10);
if (!NODE_MAJOR || NODE_MAJOR < 18) {
  console.error('Node 18 or newer is required. Found ' + process.versions.node + '.');
  process.exit(1);
}
function isPrivateHost(h){
  h = String(h || '').toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '[::1]') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return false;
  return (o[0] === 192 && o[1] === 168) || o[0] === 10 ||
    (o[0] === 172 && o[1] >= 16 && o[1] <= 31) ||
    (o[0] === 127 && o[1] === 0 && o[2] === 0 && o[3] === 1);
}
function telClean(s) {
  return String(s).replace(/ÿ[ûüýþ][\x00-\xff]/g, '').replace(/ÿ/g, '').replace(/[^\x20-\x7e\r\n\t]/g, '');
}

// Hard whitelist: display + 1-60 safe chars. Anything else is rejected.
// Keep in sync with the CLI check in content/shell.js.
function telValid(cmd) {
  return typeof cmd === 'string' && /^display [A-Za-z0-9 _-]{1,60}$/.test(cmd);
}

function telnetRun(cmd, password, host) {
  return new Promise((resolve) => {
    let done = false, stage = 0, acc = '';
    const sock = net.connect({ host: (host && isPrivateHost(host)) ? host : ROUTER, port: TELNET_PORT, timeout: 8000 });
    sock.on('connect', () => sock.setTimeout(0));
    const timer = setTimeout(() => finish({ ok: false, error: 'bridge timeout (45 s)' }), 45000);
    function finish(r) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.write('exit\n'); } catch (e) {}
      setTimeout(() => { try { sock.destroy(); } catch (e) {} }, 300);
      resolve(r);
    }
    sock.on('timeout', () => finish({ ok: false, error: 'Port 23 unreachable. Turn on Telnet LAN in Device Access Control.' }));
    sock.on('error', (e) => finish({ ok: false, error: 'telnet: ' + (e.code || 'connect failed') }));
    sock.on('close', () => finish({ ok: false, error: 'telnet connection dropped' }));
    sock.on('data', (d) => {
      acc += d.toString('binary');
      if (acc.length > 200000) acc = acc.slice(-200000);
      pump();
    });
    function pump() {
      const t = telClean(acc);
      if (stage === 0 && /login:/i.test(t)) { stage = 1; acc = ''; sock.write('root\n'); }
      else if (stage === 1 && /password:/i.test(t)) {
        stage = 2;
        acc = '';
        sock.write(password + '\n');
        setTimeout(() => {
          if (stage !== 2) return;
          const tail = telClean(acc).slice(-300);
          finish({ ok: false, error: (/login:|incorrect/i.test(tail) ? 'wrong root password' : 'login timeout') });
        }, 12000);
      }
      else if (stage === 2 && (/incorrect/i.test(t) || /login:\s*$/.test(t))) {
        finish({ ok: false, error: 'wrong root password' });
      }
      else if (stage === 2 && /WAP>\s*$/.test(t)) {
        stage = 3;
        acc = '';
        sock.write(cmd + '\n');
        // settle 4 s: some output (e.g. wifi neighbor) arrives async
        setTimeout(() => {
          const out = telClean(acc).replace(/WAP>\s*$/, '').trim();
          finish({ ok: true, output: out.slice(0, 64000) });
        }, 4000);
      }
    }
    setTimeout(() => { if (stage === 0) finish({ ok: false, error: 'login prompt did not appear' }); }, 10000);
  });
}

const CF_DOWN = 'https://speed.cloudflare.com/__down?bytes=';
const CF_UP = 'https://speed.cloudflare.com/__up';
let telnetBusy = false, speedBusy = false, updateBusy = false, authFails = 0;
const AUTH_MAX_FAILS = 5, AUTH_LOCK_MS = 10 * 60 * 1000;
let authLockedUntil = 0;
async function speedCheck(url, init, ms) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms || 8000) });
    try { await r.body.cancel(); } catch (e) {}
    return { ok: r.ok, status: r.status, cors: r.headers.has('access-control-allow-origin') };
  } catch (e) { return { ok: false, status: 0, cors: false }; }
}
async function speedProbe() {
  const down = await speedCheck(CF_DOWN + '10000000&probe=' + Date.now(), { cache: 'no-store' });
  const up = await speedCheck(CF_UP, { method: 'POST', body: Buffer.alloc(65536) });
  return { ok: true, down, up };
}
async function streamBytes(url, init, end, cap) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error('http');
  if (!r.body) { const b = await r.arrayBuffer(); return Math.min(b.byteLength, cap); }
  const rd = r.body.getReader();
  let n = 0;
  while (Date.now() < end && n < cap) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.byteLength;
  }
  try { await rd.cancel(); } catch (e) {}
  return Math.min(n, cap);
}
async function speedDown(secs) {
  const t0 = Date.now(), end = t0 + secs * 1000;
  let bytes = 0;
  while (Date.now() < end && bytes < 120e6) {
    bytes += await streamBytes(CF_DOWN + '10000000&x=' + Date.now() + Math.random(), { signal: AbortSignal.timeout(Math.max(1000, end - Date.now())) }, end, 120e6 - bytes);
  }
  return { ok: true, bytes, ms: Date.now() - t0 };
}
async function speedUp(secs) {
  const t0 = Date.now(), end = t0 + secs * 1000;
  let bytes = 0;
  const chunk = Buffer.alloc(256 * 1024);
  while (Date.now() < end && bytes < 40e6) {
    const r = await fetch(CF_UP, { method: 'POST', body: chunk, signal: AbortSignal.timeout(Math.max(1000, end - Date.now())) });
    if (!r.ok) throw new Error('http');
    try { await r.body.cancel(); } catch (e) {}
    bytes += chunk.length;
  }
  return { ok: true, bytes, ms: Date.now() - t0 };
}
function readJsonBody(req, res, headers, max) {
  let aborted = false;
  return new Promise((resolve) => {
    let body = '', tooBig = false, ended = false, settled = false;
    function settle(v) { if (!settled) { settled = true; clearTimeout(bodyTimer); v.isAborted = () => aborted; resolve(v); } }
    const bodyTimer = setTimeout(() => {
      if (ended) return;
      ended = true; tooBig = true; aborted = true;
      try { req.destroy(); } catch (e) {}
      settle({ tooBig: true });
    }, 10000);
    req.on('close', () => { clearTimeout(bodyTimer); if (!ended) { ended = true; tooBig = true; aborted = true; settle({ tooBig: true }); } });
    res.on('close', () => { if (!res.writableEnded) aborted = true; });
    req.on('data', (c) => {
      if (tooBig) return;
      body += c;
      if (body.length > max) {
        tooBig = true; ended = true;
        if (!aborted) { res.writeHead(413, Object.assign({ 'Content-Type': 'application/json' }, headers)); res.end(JSON.stringify({ ok: false, error: 'too big' })); }
        try { req.destroy(); } catch (e) {}
        settle({ tooBig: true });
      }
    });
    req.on('end', () => {
      ended = true;
      if (tooBig) { settle({ tooBig: true }); return; }
      let j = null;
      try { j = JSON.parse(body); } catch (e) {}
      settle({ json: j });
    });
  });
}
async function handleSpeed(req, res, headers) {
  if (speedBusy) { res.writeHead(429, headers); res.end(JSON.stringify({ ok: false, error: 'speed test already running' })); return; }
  speedBusy = true;
  res.on('error', () => {});
  const rb = await readJsonBody(req, res, headers, 1024);
  if (rb.tooBig) { speedBusy = false; return; }
  const isAborted = rb.isAborted;
  const j = rb.json;
  const op = j && j.op;
  console.log('speed: ' + op);
  try {
    let r;
    if (op === 'probe') r = await speedProbe();
    else if (op === 'down' || op === 'up') {
      const secs = j && j.secs;
      if (!Number.isInteger(secs) || secs < 1 || secs > 10) { if (!isAborted()) { res.writeHead(400, headers); res.end(JSON.stringify({ ok: false, error: 'secs must be 1 to 10' })); } return; }
      r = op === 'down' ? await speedDown(secs) : await speedUp(secs);
    }
    else { if (!isAborted()) { res.writeHead(400, headers); res.end(JSON.stringify({ ok: false, error: 'unknown op' })); } return; }
    if (isAborted()) return;
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
    res.end(JSON.stringify(r));
  } catch (e) {
    if (isAborted()) return;
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
    res.end(JSON.stringify({ ok: false, error: 'measurement failed' }));
  } finally { speedBusy = false; }
}
const ZIP_MAX = 1024 * 1024;
const CRC_T = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); CRC_T[n] = c; }
function zipCrc(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function verTag(v) { return /^v?\d+\.\d+\.\d+$/.test(String(v || '')); }
function stagedVer() {
  try {
    const src = fs.readFileSync(path.join(__dirname, 'server.js.new'), 'utf8');
    const m = /VERSION\s*=\s*['"]([^'"]+)['"]/.exec(src);
    return m ? m[1] : 'unknown';
  } catch (e) { return null; }
}
async function fetchLatest() {
  const r = await fetch(GH_API + '/repos/' + REPO + '/releases/latest', { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('release check failed');
  const j = await r.json();
  const tag = j && typeof j.tag_name === 'string' ? j.tag_name : '';
  if (!verTag(tag)) throw new Error('release check failed');
  return { tag: tag, ver: tag.replace(/^v/, '') };
}
async function readCapped(res, cap) {
  if (!res.body) { const b = Buffer.from(await res.arrayBuffer()); if (b.length > cap) throw new Error('too big'); return b; }
  const rd = res.body.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.byteLength;
    if (n > cap) { try { await rd.cancel(); } catch (e) {} throw new Error('too big'); }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
// Minimal zip reader (local headers only) for the server release asset.
// Accepts only entries whose basename is server.js or run.cmd.
function unzipServer(buf) {
  const files = {};
  let off = 0, total = 0;
  for (;;) {
    if (off + 30 > buf.length) break;
    if (buf.readUInt32LE(off) !== 0x04034b50) break;
    const flag = buf.readUInt16LE(off + 6), method = buf.readUInt16LE(off + 8);
    const crc = buf.readUInt32LE(off + 14), csize = buf.readUInt32LE(off + 18), usize = buf.readUInt32LE(off + 22);
    const nlen = buf.readUInt16LE(off + 26), elen = buf.readUInt16LE(off + 28);
    if (flag & 0x0001) throw new Error('zip is encrypted');
    if (flag & 0x0008) throw new Error('zip uses data descriptors');
    if (method !== 0 && method !== 8) throw new Error('zip method unsupported');
    const name = buf.toString('utf8', off + 30, off + 30 + nlen);
    const dataAt = off + 30 + nlen + elen;
    if (dataAt + csize > buf.length) throw new Error('zip is truncated');
    if (usize > ZIP_MAX) throw new Error('zip entry too big');
    if (!name || name.indexOf('\\') >= 0 || name.indexOf('..') >= 0 || name[0] === '/' || name[name.length - 1] === '/') throw new Error('zip entry rejected');
    const base = name.split('/').pop();
    if (base !== 'server.js' && base !== 'run.cmd') throw new Error('zip has unexpected entry');
    if (files[base]) throw new Error('zip has duplicate entry');
    const comp = buf.subarray(dataAt, dataAt + csize);
    let raw;
    // Capped inflate: a lying usize cannot force a huge allocation.
    if (method === 8) {
      try {
        raw = zlib.inflateRawSync(comp, { maxOutputLength: ZIP_MAX });
      } catch (e) {
        if (e && e.code === 'ERR_BUFFER_TOO_LARGE') throw new Error('zip entry too big');
        throw e;
      }
    } else raw = Buffer.from(comp);
    if (raw.length !== usize || zipCrc(raw) !== crc) throw new Error('zip entry corrupt');
    total += raw.length;
    if (total > ZIP_MAX) throw new Error('zip too big');
    files[base] = raw;
    off = dataAt + csize;
  }
  if (!files['server.js'] || !files['run.cmd']) throw new Error('zip must hold server.js and run.cmd');
  return files;
}
async function handleUpdate(req, res, headers) {
  if (updateBusy) { res.writeHead(429, headers); res.end(JSON.stringify({ ok: false, error: 'update already running' })); return; }
  updateBusy = true;
  res.on('error', () => {});
  const rb = await readJsonBody(req, res, headers, 1024);
  if (rb.tooBig) { updateBusy = false; return; }
  const isAborted = rb.isAborted;
  const op = rb.json && rb.json.op;
  console.log('update: ' + op);
  try {
    if (op !== 'check' && op !== 'apply') { if (!isAborted()) { res.writeHead(400, headers); res.end(JSON.stringify({ ok: false, error: 'unknown op' })); } return; }
    if (op === 'check') {
      const staged = stagedVer();
      let info;
      try { info = await fetchLatest(); }
      catch (e) {
        if (isAborted()) return;
        res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
        res.end(JSON.stringify({ ok: false, error: 'update check failed', current: VERSION, staged: staged }));
        return;
      }
      if (isAborted()) return;
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
      res.end(JSON.stringify({ ok: true, latest: info.ver, current: VERSION, url: GH_WEB + '/' + REPO + '/releases/tag/' + info.tag, staged: staged }));
      return;
    }
    const dir = __dirname;
    const stagedJs = path.join(dir, 'server.js.new'), stagedCmd = path.join(dir, 'run.cmd.new');
    const bakJs = path.join(dir, 'server.js.new.bak'), bakCmd = path.join(dir, 'run.cmd.new.bak');
    const tmpJs = path.join(dir, 'server.js.apply-tmp'), tmpCmd = path.join(dir, 'run.cmd.apply-tmp');
    const cleanTmp = () => { try { fs.unlinkSync(tmpJs); } catch (e) {} try { fs.unlinkSync(tmpCmd); } catch (e) {} };
    try {
      const info = await fetchLatest();
      const zipUrl = GH_WEB + '/' + REPO + '/releases/download/' + info.tag + '/hg8245h5-console-server-' + info.ver + '.zip';
      const r = await fetch(zipUrl, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) throw new Error('update file not found on release');
      if (!r.ok) throw new Error('update download failed');
      const len = parseInt(r.headers.get('content-length') || '', 10);
      if (len > ZIP_MAX) throw new Error('update file too big');
      let zip;
      try { zip = await readCapped(r, ZIP_MAX); }
      catch (e) { throw new Error('update file too big'); }
      const files = unzipServer(zip);
      try { fs.unlinkSync(bakJs); } catch (e) {}
      try { fs.unlinkSync(bakCmd); } catch (e) {}
      let keptJs = false, keptCmd = false;
      try { fs.renameSync(stagedJs, bakJs); keptJs = true; } catch (e) {}
      try { fs.renameSync(stagedCmd, bakCmd); keptCmd = true; } catch (e) {}
      try {
        fs.writeFileSync(tmpJs, files['server.js']);
        fs.writeFileSync(tmpCmd, files['run.cmd']);
        fs.renameSync(tmpJs, stagedJs);
        try { fs.renameSync(tmpCmd, stagedCmd); }
        catch (e) { try { fs.unlinkSync(stagedJs); } catch (x) {} throw e; }
        try { fs.unlinkSync(bakJs); } catch (e) {}
        try { fs.unlinkSync(bakCmd); } catch (e) {}
      } catch (e) {
        cleanTmp();
        try { fs.unlinkSync(stagedJs); } catch (x) {}
        try { fs.unlinkSync(stagedCmd); } catch (x) {}
        if (keptJs) { try { fs.renameSync(bakJs, stagedJs); } catch (x) {} }
        if (keptCmd) { try { fs.renameSync(bakCmd, stagedCmd); } catch (x) {} }
        throw e;
      }
      if (isAborted()) return;
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
      res.end(JSON.stringify({ ok: true, staged: info.ver }));
    } catch (e) {
      cleanTmp();
      if (isAborted()) return;
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
      const msg = e && typeof e.message === 'string' && /^(update|zip|release)/.test(e.message) ? e.message : 'update failed';
      res.end(JSON.stringify({ ok: false, error: msg }));
    }
  } catch (e) {
    if (isAborted()) return;
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
    res.end(JSON.stringify({ ok: false, error: 'update failed' }));
  } finally { updateBusy = false; }
}
function originOk(req) {
  const o = req.headers.origin;
  if (!o) return true;
  const m = /^https?:\/\/(\[[^\]]+\]|[^/:]+)(?::\d+)?$/.exec(o);
  return !!m && isPrivateHost(m[1]);
}
const server = http.createServer((req, res) => {
  res.on('error', () => {});
  const origin = req.headers.origin || '';
  const headers = {
    'Access-Control-Allow-Origin': originOk(req) && origin ? origin : 'http://127.0.0.1:' + PORT,
    'Access-Control-Allow-Private-Network': 'true',
    'Vary': 'Origin',
    'Cache-Control': 'no-store'
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(originOk(req) ? 204 : 403, Object.assign({ 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }, headers));
    res.end();
    return;
  }
  let p;
  try { p = decodeURIComponent(String(req.url || '/').split('?')[0]); }
  catch (e) { res.writeHead(400, headers); res.end('bad url'); return; }
  if (p.indexOf('\0') >= 0) { res.writeHead(400, headers); res.end('bad url'); return; }
  if (req.method === 'POST' && (p === '/telnet' || p === '/speed' || p === '/update') && !originOk(req)) {
    res.writeHead(403, headers); res.end(JSON.stringify({ ok: false, error: 'origin rejected' })); return;
  }
  if (req.method === 'POST' && (p === '/telnet' || p === '/speed' || p === '/update')) {
    const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (ct !== 'application/json') { res.writeHead(403, headers); res.end(JSON.stringify({ ok: false, error: 'content-type rejected' })); return; }
  }
  if (req.method === 'POST' && p === '/telnet') {
    if (authLockedUntil && Date.now() >= authLockedUntil) { authFails = 0; authLockedUntil = 0; }
    if (Date.now() < authLockedUntil) { res.writeHead(429, headers); res.end(JSON.stringify({ ok: false, error: 'Too many wrong passwords. Try again in 10 minutes.' })); return; }
    if (telnetBusy) { res.writeHead(429, headers); res.end(JSON.stringify({ ok: false, error: 'bridge busy. Try again shortly.' })); return; }
    telnetBusy = true;
    res.on('error', () => {});
    readJsonBody(req, res, headers, 8192).then(async (rb) => {
      if (rb.tooBig) { telnetBusy = false; return; }
      const isAborted = rb.isAborted;
      const j = rb.json;
      const cmd = j && typeof j.cmd === 'string' ? j.cmd.trim().replace(/\s+/g, ' ') : '';
      const pw = j && typeof j.password === 'string' ? j.password : '';
      const bad = (code, msg) => { telnetBusy = false; if (isAborted()) return; res.writeHead(code, headers); res.end(JSON.stringify({ ok: false, error: msg })); };
      if (!telValid(cmd)) return bad(400, 'Command rejected (display commands only)');
      if (!pw || !pw.trim() || pw.length > 64 || /[\r\n]/.test(pw)) return bad(400, 'password empty or invalid');
      const rawHost = j && typeof j.host === 'string' ? j.host : '';
      if (rawHost && !isPrivateHost(rawHost)) return bad(400, 'host must be a private LAN address');
      const effHost = rawHost && isPrivateHost(rawHost) ? rawHost : ROUTER;
      console.log('telnet: ' + cmd + ' @ ' + effHost);
      try {
        const r = await telnetRun(cmd, pw, effHost);
        if (!r.ok && r.error === 'wrong root password') {
          authFails++;
          console.error('telnet auth failed x' + authFails);
          if (authFails >= AUTH_MAX_FAILS) {
            authLockedUntil = Date.now() + AUTH_LOCK_MS;
            if (!isAborted()) {
              res.writeHead(429, Object.assign({ 'Content-Type': 'application/json' }, headers));
              res.end(JSON.stringify({ ok: false, error: 'Too many wrong passwords. Try again in 10 minutes.' }));
            }
            return;
          }
          await new Promise((rd) => setTimeout(rd, 2000));
        } else if (r.ok) {
          authFails = 0;
        }
        if (isAborted()) return;
        res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
        res.end(JSON.stringify(r));
      } catch (e) {
        if (isAborted()) return;
        res.writeHead(500, headers);
        res.end(JSON.stringify({ ok: false, error: 'bridge failed' }));
      } finally { telnetBusy = false; }
    });
    return;
  }
  if (req.method === 'POST' && p === '/speed') { handleSpeed(req, res, headers); return; }
  if (req.method === 'POST' && p === '/update') { handleUpdate(req, res, headers); return; }
  if (req.method === 'GET' && p === '/') {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, headers));
    res.end(JSON.stringify({ ok: true, version: VERSION }));
    return;
  }
  res.writeHead(404, headers); res.end('nf'); return;
});
server.on('error', (e) => {
  if (e && e.code === 'EADDRINUSE') console.error('Port ' + PORT + ' is already in use. Close the other Local server first.');
  else console.error('Local server failed: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log('Local server ' + VERSION + ' running, loopback only (Ctrl+C to stop): http://127.0.0.1:' + PORT);
});
