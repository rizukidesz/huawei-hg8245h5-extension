// HG8245H5 Console content 30-crypto-net.js: sha256, AES, HW decrypt, CRC, audit, session, fetch layer, login.
// Part 3 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var SHA256_HK = null;
function sha256Tables() {
  if (SHA256_HK) return SHA256_HK;
  function isPrime(n) { if (n < 2) return false; for (var f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; }
  function fracBits(n, root) { var v = Math.pow(n, 1 / root); return ((v - Math.floor(v)) * 0x100000000) | 0; }
  var H = [], K = [], n = 2;
  while (K.length < 64) { if (isPrime(n)) { if (H.length < 8) H.push(fracBits(n, 2)); K.push(fracBits(n, 3)); } n++; }
  SHA256_HK = { H: H, K: K };
  return SHA256_HK;
}
function sha256Raw(msg) {
  var T = sha256Tables(), H = T.H.slice(), K = T.K;
  var bitLen = msg.length * 8, total = msg.length + 9;
  while (total % 64 !== 0) total++;
  var b = new Uint8Array(total);
  b.set(msg, 0);
  b[msg.length] = 128;
  var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
  b[total - 8] = (hi >>> 24) & 255; b[total - 7] = (hi >>> 16) & 255; b[total - 6] = (hi >>> 8) & 255; b[total - 5] = hi & 255;
  b[total - 4] = (lo >>> 24) & 255; b[total - 3] = (lo >>> 16) & 255; b[total - 2] = (lo >>> 8) & 255; b[total - 1] = lo & 255;
  var W = new Array(64), off, i;
  for (off = 0; off < total; off += 64) {
    var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      var w;
      if (i < 16) { w = ((b[off + i * 4] << 24) | (b[off + i * 4 + 1] << 16) | (b[off + i * 4 + 2] << 8) | b[off + i * 4 + 3]) | 0; W[i] = w; }
      else {
        var x0 = W[i - 15], x1 = W[i - 2];
        var s0 = (((x0 << 25) | (x0 >>> 7)) ^ ((x0 << 14) | (x0 >>> 18)) ^ (x0 >>> 3)) | 0;
        var s1 = (((x1 << 15) | (x1 >>> 17)) ^ ((x1 << 13) | (x1 >>> 19)) ^ (x1 >>> 10)) | 0;
        w = (s0 + W[i - 7] + s1 + W[i - 16]) | 0;
        W[i] = w;
      }
      var ch = (e & f) ^ (~e & g);
      var maj = (a & bb) ^ (a & c) ^ (bb & c);
      var S0 = (((a << 30) | (a >>> 2)) ^ ((a << 19) | (a >>> 13)) ^ ((a << 10) | (a >>> 22))) | 0;
      var S1 = (((e << 26) | (e >>> 6)) ^ ((e << 21) | (e >>> 11)) ^ ((e << 7) | (e >>> 25))) | 0;
      var t1 = (h + S1 + ch + K[i] + w) | 0;
      var t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  var out = new Uint8Array(32), k;
  for (k = 0; k < 8; k++) { out[k * 4] = (H[k] >>> 24) & 255; out[k * 4 + 1] = (H[k] >>> 16) & 255; out[k * 4 + 2] = (H[k] >>> 8) & 255; out[k * 4 + 3] = H[k] & 255; }
  return out;
}
function asciiBytes(s) { return new TextEncoder().encode(String(s)); }
function bytesToHex(u8) { var s = '', i; for (i = 0; i < u8.length; i++) { var h = u8[i].toString(16); s += h.length < 2 ? '0' + h : h; } return s; }
function hexToBytes(h) { h = String(h); var o = new Uint8Array(h.length / 2), i; for (i = 0; i < o.length; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; }
function sha256Hex(s) { return bytesToHex(sha256Raw(asciiBytes(s))); }
function hmacSha256(key, msg) {
  var k = key.length > 64 ? sha256Raw(key) : key;
  var kb = new Uint8Array(64); kb.set(k, 0);
  var ip = new Uint8Array(64), op = new Uint8Array(64), i;
  for (i = 0; i < 64; i++) { ip[i] = kb[i] ^ 54; op[i] = kb[i] ^ 92; }
  var inner = new Uint8Array(64 + msg.length); inner.set(ip, 0); inner.set(msg, 64);
  var ih = sha256Raw(inner);
  var outer = new Uint8Array(96); outer.set(op, 0); outer.set(ih, 64);
  return sha256Raw(outer);
}
function pbkdf2Sha256Hex(password, saltAscii, iters, dkLen) {
  var pw = asciiBytes(password), salt = asciiBytes(saltAscii);
  var out = new Uint8Array(dkLen), pos = 0, block = 1;
  while (pos < dkLen) {
    var msg = new Uint8Array(salt.length + 4);
    msg.set(salt, 0);
    msg[salt.length] = (block >>> 24) & 255; msg[salt.length + 1] = (block >>> 16) & 255; msg[salt.length + 2] = (block >>> 8) & 255; msg[salt.length + 3] = block & 255;
    var u = hmacSha256(pw, msg), t = u.slice(), i, j;
    for (i = 1; i < iters; i++) { u = hmacSha256(pw, u); for (j = 0; j < 32; j++) t[j] ^= u[j]; }
    var take = Math.min(32, dkLen - pos);
    for (j = 0; j < take; j++) out[pos++] = t[j];
    block++;
  }
  return bytesToHex(out);
}
var AES_SI = null;
function aesInvSbox() {
  if (AES_SI) return AES_SI;
  var d = [], i;
  for (i = 0; i < 256; i++) d[i] = i < 128 ? i << 1 : ((i << 1) ^ 283);
  var S = [], SI = [], x = 0, xi = 0;
  for (i = 0; i < 256; i++) {
    var sx = (xi ^ (xi << 1) ^ (xi << 2) ^ (xi << 3) ^ (xi << 4)) >>> 0;
    sx = (((sx >>> 8) ^ sx ^ 99)) & 255;
    S[x] = sx; SI[sx] = x;
    if (x === 0) { x = 1; xi = 1; }
    else {
      var x2 = d[x], x8 = d[d[d[x]]];
      x = x2 ^ d[d[d[x8 ^ x2]]];
      xi ^= d[d[xi]];
    }
  }
  AES_SI = { S: S, SI: SI };
  return AES_SI;
}
function aes256Expand(key) {
  var T = aesInvSbox(), RCON = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54], W = [], i;
  for (i = 0; i < 8; i++) W[i] = ((key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3]) | 0;
  for (i = 8; i < 60; i++) {
    var t = W[i - 1];
    if (i % 8 === 0) {
      t = ((t << 8) | (t >>> 24)) | 0;
      t = ((T.S[(t >>> 24) & 255] << 24) | (T.S[(t >>> 16) & 255] << 16) | (T.S[(t >>> 8) & 255] << 8) | T.S[t & 255]) | 0;
      t = (t ^ (RCON[i / 8] << 24)) | 0;
    } else if (i % 8 === 4) {
      t = ((T.S[(t >>> 24) & 255] << 24) | (T.S[(t >>> 16) & 255] << 16) | (T.S[(t >>> 8) & 255] << 8) | T.S[t & 255]) | 0;
    }
    W[i] = (W[i - 8] ^ t) | 0;
  }
  return W;
}
function aesGmul(a, b) {
  var p = 0, i;
  for (i = 0; i < 8; i++) { if (b & 1) p ^= a; var hi = a & 128; a = (a << 1) & 255; if (hi) a ^= 27; b >>>= 1; }
  return p;
}
function aes256DecryptBlock(W, ct) {
  var T = aesInvSbox(), s = [], i, r, c, round, t;
  for (i = 0; i < 16; i++) s[i] = ct[i];
  function addKey(rnd) { for (c = 0; c < 4; c++) { var w = W[rnd * 4 + c]; for (r = 0; r < 4; r++) s[r + 4 * c] ^= (w >>> ((3 - r) * 8)) & 255; } }
  function invShift() {
    t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  }
  function invSub() { for (i = 0; i < 16; i++) s[i] = T.SI[s[i]]; }
  addKey(14);
  for (round = 13; round >= 1; round--) {
    invShift(); invSub(); addKey(round);
    for (c = 0; c < 4; c++) {
      var a0 = s[4 * c], a1 = s[4 * c + 1], a2 = s[4 * c + 2], a3 = s[4 * c + 3];
      s[4 * c] = aesGmul(a0, 14) ^ aesGmul(a1, 11) ^ aesGmul(a2, 13) ^ aesGmul(a3, 9);
      s[4 * c + 1] = aesGmul(a0, 9) ^ aesGmul(a1, 14) ^ aesGmul(a2, 11) ^ aesGmul(a3, 13);
      s[4 * c + 2] = aesGmul(a0, 13) ^ aesGmul(a1, 9) ^ aesGmul(a2, 14) ^ aesGmul(a3, 11);
      s[4 * c + 3] = aesGmul(a0, 11) ^ aesGmul(a1, 13) ^ aesGmul(a2, 9) ^ aesGmul(a3, 14);
    }
  }
  invShift(); invSub(); addKey(0);
  return s;
}
function aes256CbcDecrypt(key, iv, ct) {
  var W = aes256Expand(key), out = new Uint8Array(ct.length), prev = iv, off, j;
  for (off = 0; off < ct.length; off += 16) {
    var blk = [];
    for (j = 0; j < 16; j++) blk[j] = ct[off + j];
    var dec = aes256DecryptBlock(W, blk);
    for (j = 0; j < 16; j++) out[off + j] = dec[j] ^ prev[j];
    prev = blk;
  }
  return out;
}
function hwTrim92(s) {
  s = String(s || '');
  if (s.length < 3 || s[0] !== '$' || s[1] !== '2' || s[s.length - 1] !== '$') return '';
  return s.slice(2, -1);
}
function hwRaw92(s) {
  var o = new Uint8Array(s.length), i, c;
  for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); o[i] = c === 126 ? 30 : c - 33; }
  return o;
}
function hwBin92(raw) {
  if (!raw || raw.length % 5 !== 0) return null;
  var o = new Uint8Array((raw.length / 5) * 4), w = 0, i, j;
  for (i = 0; i < raw.length; i += 5) {
    var v = 0, m = 1;
    for (j = 0; j < 5; j++) { v += raw[i + j] * m; m *= 93; }
    v = v >>> 0;
    o[w++] = v & 255; o[w++] = (v >>> 8) & 255; o[w++] = (v >>> 16) & 255; o[w++] = (v >>> 24) & 255;
  }
  return o;
}
function hwDecode92(s) {
  var t = hwTrim92(s);
  if (!t) return null;
  return hwBin92(hwRaw92(t));
}
var HW92_KEY = '6fc6e3436a53b6310dc09a475494ac774e7afb21b9e58fc8e58b5660e48e2498';
function hwDecryptStored92(stored) {
  var bin = hwDecode92(stored);
  if (!bin || bin.length < 32 || bin.length % 16 !== 0) return '';
  var data = bin.slice(0, bin.length - 16), iv = bin.slice(bin.length - 16);
  var pt = aes256CbcDecrypt(hexToBytes(HW92_KEY), iv, data), s = '', i;
  for (i = 0; i < pt.length; i++) s += String.fromCharCode(pt[i]);
  return /^[0-9a-f]{64}$/i.test(s) ? s.toLowerCase() : '';
}
var HW1_KEY = 'b8363c9b77daed4b9abb9f2f6df5f1d5cb64975d5d3bcee8827f2f42235f9229';
var HW1_OVR = [11, 17, 23, 29];
function hwDecryptField1(encoded) {
  if (encoded.length < 24 || encoded.length % 24 !== 0) return null;
  var count = encoded.length / 24, out = new Uint8Array(count * 16), baseKey = hexToBytes(HW1_KEY), i, n;
  for (i = 0; i < count; i++) {
    var off = i * 24;
    var ct = hwBin92(hwRaw92(encoded.slice(off, off + 20)));
    if (!ct || ct.length !== 16) return null;
    var key = new Uint8Array(32); key.set(baseKey);
    var ov = hwRaw92(encoded.slice(off + 20, off + 24));
    for (n = 0; n < 4; n++) key[HW1_OVR[n]] = ov[n];
    var dec = aes256DecryptBlock(aes256Expand(key), Array.prototype.slice.call(ct));
    for (n = 0; n < 16; n++) out[i * 16 + n] = dec[n];
  }
  return out;
}
function hwDecryptField2(encoded) {
  var bin = hwBin92(hwRaw92(encoded));
  if (!bin || bin.length < 32 || bin.length % 16 !== 0) return null;
  var data = bin.slice(0, bin.length - 16), iv = bin.slice(bin.length - 16);
  return aes256CbcDecrypt(hexToBytes(HW92_KEY), iv, data);
}
function hwFieldPlain(stored) {
  var t = String(stored == null ? '' : stored).trim();
  var m = /^\$([12])([\s\S]*)\$$/.exec(t);
  if (!m) return '';
  var encoded = unescapeHtml(m[2]), bytes;
  try { bytes = m[1] === '1' ? hwDecryptField1(encoded) : hwDecryptField2(encoded); } catch (e) { return ''; }
  if (!bytes) return '';
  var end = bytes.indexOf(0); if (end < 0) end = bytes.length;
  try { return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, end)); } catch (e) { return ''; }
}
var HW_CRC1 = null;
function hwCrc1Table() {
  if (HW_CRC1) return HW_CRC1;
  var t = new Uint32Array(256), i, j;
  for (i = 0; i < 256; i++) { var v = (i << 24) >>> 0; for (j = 0; j < 8; j++) v = ((v << 1) ^ ((v >>> 31) ? 0x04c11db7 : 0)) >>> 0; t[i] = v; }
  HW_CRC1 = t; return t;
}
function hwCrcCustom(bytes) {
  var tbl = hwCrc1Table(), crc = 0, offset, end, i;
  for (offset = 0; offset < bytes.length; offset += 1024) {
    end = Math.min(offset + 1024, bytes.length);
    for (i = offset; i < end; i++) crc = (((crc << 8) | bytes[i]) ^ tbl[crc >>> 24]) >>> 0;
    for (i = 0; i < 4; i++) crc = ((crc << 8) ^ tbl[crc >>> 24]) >>> 0;
  }
  return crc >>> 0;
}
var HW_CRC32 = null;
function hwCrc32Table() {
  if (HW_CRC32) return HW_CRC32;
  var t = new Uint32Array(256), i, j;
  for (i = 0; i < 256; i++) { var v = i; for (j = 0; j < 8; j++) v = ((v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0)) >>> 0; t[i] = v; }
  HW_CRC32 = t; return t;
}
function hwCrc32(bytes) {
  var tbl = hwCrc32Table(), crc = 0xffffffff, i;
  for (i = 0; i < bytes.length; i++) crc = ((crc >>> 8) ^ tbl[(crc ^ bytes[i]) & 255]) >>> 0;
  return (~crc) >>> 0;
}
function hwKdf8192(iv) {
  var key = new Uint8Array(32); key.set(iv.subarray ? iv.subarray(0, 16) : iv);
  var pass = asciiBytes('hex:13395537D2730554A176799F6D56A239'), i;
  for (i = 0; i < 8192; i++) { var msg = new Uint8Array(key.length + pass.length); msg.set(key, 0); msg.set(pass, key.length); key = sha256Raw(msg); }
  return key;
}
function hwContainerGzip(u8) {
  if (!u8 || u8.length < 8 + 32 + 32) throw new Error('file too small');
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 1) throw new Error('not an encrypted type-1 container');
  var payload = u8.subarray(8);
  if (hwCrcCustom(payload) !== dv.getUint32(4, true)) throw new Error('CRC mismatch, file corrupt');
  var iv = payload.subarray(0, 16), ct = payload.subarray(16, payload.length - 32), sig = payload.subarray(payload.length - 32);
  if (!ct.length || ct.length % 16 !== 0) throw new Error('invalid AES length');
  var key = hwKdf8192(iv), mac = hmacSha256(key, ct), ok = mac.length === 32, k;
  for (k = 0; k < 32; k++) if (mac[k] !== sig[k]) ok = false;
  if (!ok) throw new Error('HMAC failed, file corrupt or wrong key');
  var dec = aes256CbcDecrypt(key, iv, ct), pad = (16 - (iv[15] & 15)) & 15;
  var packed = dec.subarray(0, dec.length - pad);
  if (packed.length < 18 || packed[0] !== 0x1f || packed[1] !== 0x8b) throw new Error('content is not GZIP');
  return packed;
}
function hwDecryptContainerBytes(u8) {
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length >= 4 && dv.getUint32(0, true) === 1) return hwContainerGzip(u8);
  var magic = [0x67, 0x66, 0x63, 0x71];
  if (u8.length < 32 + 8 + 64 || magic.some(function (v, i) { return u8[i] !== v; })) throw new Error('not an encrypted XML/CFG container');
  var inner = u8.subarray(32);
  if (dv.getUint32(8, true) !== inner.length) throw new Error('CFG length mismatch');
  if (hwCrc32(inner) !== dv.getUint32(4, true)) throw new Error('outer CFG CRC failed');
  return hwContainerGzip(inner);
}
async function hwDecryptConfigXml(u8) {
  var gz = hwDecryptContainerBytes(u8);
  var ab = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new TextDecoder('utf-8', { fatal: false }).decode(ab);
}
function parseCfgCliUsers(xml) {
  var out = [], re = /<X_HW_CLIUserInfoInstance\b((?:\s+[A-Za-z0-9_:]+="[^"]*")*)\s*\/?>/g, m;
  while ((m = re.exec(xml))) out.push({ user: cfgAttr(m[0], 'Username'), stored: xmlUnesc(cfgAttr(m[0], 'Userpassword')), mode: cfgAttr(m[0], 'EncryptMode'), salt: cfgAttr(m[0], 'Salt'), hex: '' });
  return out;
}
function parseCfgTelnet(xml) {
  var m = /<X_HW_CLITelnetAccess\b[^>]*>/.exec(xml || '');
  return m ? { access: cfgAttr(m[0], 'Access'), port: cfgAttr(m[0], 'TelnetPort') } : null;
}
function auditFindings(users, cli, telnet, wifi, wpsOn) {
  var out = [];
  var known = { Admin: 1, Support: 1, telecomadmin: 1, root: 1, user: 1 };
  (users || []).forEach(function (u) {
    if (u.pwFound) out.push({ sev: 'high', text: 'Account ' + u.user + ' password is "' + u.pwFound + '" (in the common list). Change it in the Stock UI.' });
    else if (!u.locked && u.enabled !== '0') out.push({ sev: 'mid', text: 'Account ' + u.user + ' stored in plaintext in the config.' });
    if (!known[u.user] && u.enabled !== '0') out.push({ sev: 'mid', text: 'Unknown active account: ' + u.user + '.' });
  });
  (cli || []).forEach(function (c) {
    if (c.pwFound) out.push({ sev: 'high', text: 'CLI account ' + c.user + ' password is "' + c.pwFound + '" (in the common list).' });
  });
  var supers = (users || []).filter(function (u) { return u.level === '0' && u.enabled !== '0'; }).map(function (u) { return u.user; });
  if (supers.length) out.push({ sev: 'ok', text: 'Super-admin active: ' + supers.join(', ') + '.' });
  if (telnet && telnet.access === '1') {
    var rootWeak = (cli || []).some(function (c) { return c.user === 'root' && c.pwFound; });
    out.push({ sev: rootWeak ? 'high' : 'mid', text: 'Telnet active, port ' + (telnet.port || '23') + (rootWeak ? ' and root has a common password.' : '.') });
  }
  (wifi || []).forEach(function (w) {
    if (w.psk && w.psk.length < 8) out.push({ sev: 'high', text: 'WiFi password "' + (w.ssid || w.instance) + '" is short (' + w.psk.length + ' chars).' });
  });
  if (wpsOn) out.push({ sev: 'mid', text: 'WPS on. Turn it off when unused.' });
  return out;
}
function parseRole(src) {
  var u = /var UserName = '([^']*)'/.exec(src || '');
  if (!u) return null;
  var c = /var curUserType = '([^']*)'/.exec(src || '');
  return { user: u[1], type: c ? c[1] : '' };
}
function parseStainfo(text) {
  var out = [];
  String(text || '').split(/-+\s*STA\d+\s*-+/).forEach(function (seg) {
    var o = {};
    seg.split('\n').forEach(function (ln) {
      var m = /^\s*([A-Za-z]+)\s*:\s*(.+?)\s*$/.exec(ln);
      if (m) o[m[1]] = m[2];
    });
    if (!o.MAC) return;
    var rssi = parseInt(o.RSSI, 10);
    out.push({ mac: o.MAC, ssid: o.SSID || '', band: o.Band || '', time: o.Time || '', tx: o.TxRate || '', rx: o.RxRate || '', rssi: o.RSSI || '', noise: o.Noise || '', quality: o.SingalQuality || o.SignalQuality || '', rssiNum: isNaN(rssi) ? -999 : rssi });
  });
  out.sort(function (a, b) { return b.rssiNum - a.rssiNum; });
  return out;
}
function parseAcl(src) {
  var calls = callArgs(src, 'stAclInfo');
  if (!calls.length || calls[0].length < 4 || !calls[0][0]) return null;
  var a = calls[0];
  return { domain: a[0], telnetLan: a[1] === '1', httpWifi: a[2] === '1', telnetWifi: a[3] === '1' };
}
// ==PARSERS-END==

function SessionExpired() { this.expired = true; }
function hasLoginMarkers(text) {
  if (!text) return false;
  // The router login page carries var LoginTimes; the expired-session page carries Waiting... + a JS redirect.
  if (/var LoginTimes/.test(text)) return true;
  if (text.indexOf('login.cgi') >= 0 && text.indexOf('txt_Username') >= 0) return true;
  return text.indexOf('Waiting...') >= 0 && /top\.location\.replace/.test(text);
}
function looksLoggedOut(resp, text) {
  if (hasLoginMarkers(text)) return true;
  if (resp.redirected && /login\.asp/i.test(resp.url || '')) return true;
  return false;
}
function fetchT(url, opt, ms) {
  var c = new AbortController();
  var to = setTimeout(function () { try { c.abort(); } catch (e) {} }, ms || 20000);
  function clean() { clearTimeout(to); }
  return fetch(url, Object.assign({}, opt, { signal: c.signal })).then(function (r) { clean(); return r; }, function (e) {
    clean();
    if (e && e.name === 'AbortError') throw new Error('timeout');
    throw e;
  });
}
function readErr(e) {
  var m = e && e.message ? String(e.message) : 'network';
  return m;
}
function userErr(msg) {
  var m = String(msg == null ? 'network' : msg);
  if (m === 'verify-unreadable') return 'Sent, but the result could not be verified. Reload data and check.';
  if (m === 'no token') return 'Session token missing. Reload console and try again.';
  if (m === 'timeout') return 'The router took too long to answer. Try again.';
  if (m.indexOf('http-') === 0) return 'The router answered with an error (' + m + '). Try again.';
  if (m === 'bad config') return 'Not a valid config file. Pick a file exported by this console.';
  if (m === 'network') return 'Connection to the router failed. Check the cable or WiFi to the router, then try again.';
  return 'Failed (' + m + '). Try again.';
}
function readBody(resp, ms) {
  return Promise.race([
    resp.text(),
    new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms || 20000); })
  ]);
}
function offlineNow() {
  try { return typeof navigator !== 'undefined' && navigator.onLine === false; } catch (e) { return false; }
}
async function apiText(path, body, ms) {
  var opt = { method: body == null ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store' };
  if (body != null) {
    opt.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    opt.body = body;
  }
  var resp = await fetchT('/' + path, opt, ms || 20000);
  var text = await readBody(resp, 20000);
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) throw new Error('http-' + resp.status);
  return text;
}
async function fetchSmart(path) {
  var resp = await fetchT('/' + path, { credentials: 'same-origin', cache: 'no-store' });
  var text = await readBody(resp, 20000);
  if (hasLoginMarkers(text) || (resp.redirected && /login\.asp/i.test(resp.url || ''))) throw new SessionExpired();
  if (resp.status === 403 || resp.status === 401) {
    var r2 = await fetchT('/' + path, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: ''
    });
    var t2 = await readBody(r2, 20000);
    if (hasLoginMarkers(t2)) throw new SessionExpired();
    if (!r2.ok) throw new Error('http-' + r2.status);
    return t2;
  }
  if (!resp.ok) throw new Error('http-' + resp.status);
  return text;
}
async function pageToken(page) {
  // shortcut: global RAND_TOKEN_PAGE fallback needs device capture
  var t = '';
  try { t = parseOnttoken(await apiText(page)); } catch (e) { if (e && e.expired) throw e; }
  if (t) return t;
  var s2 = '';
  try { s2 = await apiText(RAND_TOKEN_PAGE); } catch (e) { if (e && e.expired) throw e; return ''; }
  var t2 = parseOnttoken(s2);
  if (t2) return t2;
  var bare = stripBom(s2).trim();
  return /^[0-9a-fA-F]{16,128}$/.test(bare) ? bare : '';
}
function rethrowExpired(e) { if (e && e.expired) throw e; return ''; }
function val(id) { return (document.getElementById(id).value || '').trim(); }
function enableBtn(id, ref) { var b = document.getElementById(id); if (b) b.disabled = false; if (ref) ref.disabled = false; }
async function cgiWrite(cgiUrl, params) {
  var body = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
  var resp = await fetchT(cgiUrl, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body
  });
  var text = await readBody(resp, 20000);
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) return { ok: false, code: 'http-' + resp.status, raw: text.slice(0, 120) };
  var err = parseErrCode(text);
  if (err === null) return { ok: false, code: 'unknown', raw: text.slice(0, 120) };
  return { ok: err === '0x0', code: err, raw: text.slice(0, 120) };
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function fetchToken() {
  var t = await apiText(RAND_PAGE, '');
  return stripBom(t).trim();
}
function b64(s) {
  var bytes = new TextEncoder().encode(s), bin = '';
  bytes.forEach(function (b) { bin += String.fromCharCode(b); });
  return btoa(bin);
}
function realLogin(username, password, token) {
  document.cookie = 'Cookie=body:Language:english:id=-1;path=/';
  var form = document.createElement('form');
  form.method = 'POST';
  form.action = '/login.cgi';
  [['UserName', username], ['PassWord', b64(password)], ['Language', 'english'], ['x.X_HW_Token', token]]
    .forEach(function (p) {
      var input = document.createElement('input');
      input.type = 'hidden'; input.name = p[0]; input.value = p[1];
      form.appendChild(input);
    });
  document.body.appendChild(form);
  form.submit();
}
async function doLogout() {
  if (S.speedRunning) { S.speedRunning = false; S.speedStopped = true; if (S.speedAbort) S.speedAbort(); }
  S.telnetPw = '';
  try { Object.keys(drafts).forEach(function (k) { delete drafts[k]; }); } catch (e) {}
  S.cfgText = ''; S.cfgPatched = ''; S.dbglog = null; S.dbgLines = null; S.lab = []; S.crackTarget = null;
  var token = '';
  try { token = await pageToken('html/logout.html'); } catch (e) { if (e && e.expired) { location.href = '/'; return; } token = ''; }
  if (!token) {
    try {
      token = parseOnttoken(await apiText(RAND_TOKEN_PAGE, null, 8000)) || stripBom(await apiText(RAND_PAGE, '', 8000)).trim();
    } catch (e) { if (e && e.expired) { location.href = '/'; return; } token = ''; }
  }
  var ok = false;
  try {
    var r = await fetchT('/logout.cgi?RequestFile=html/logout.html', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'x.X_HW_Token=' + encodeURIComponent(token)
    }, 8000);
    ok = !!(r && r.ok);
  } catch (e) { if (e && e.expired) { location.href = '/'; return; } }
  if (ok) { location.href = '/'; return; }
  clearInterval(reloadTimer);
  clearInterval(availTimer);
  var root = document.getElementById('hgconsole');
  if (!root) { location.href = '/'; return; }
  root.innerHTML = '<div class="panel"><div class="state"><p class="t">Log out may have failed</p><p>The router did not respond. Close the browser on a shared computer.</p><button class="btn primary" id="logout-goto">Open router page</button></div></div>';
  var g = document.getElementById('logout-goto');
  if (g) g.addEventListener('click', function () { location.href = '/'; });
}
