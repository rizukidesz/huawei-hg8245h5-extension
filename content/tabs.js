// HG8245H5 Console content tabs.js: per-tab pages, QR, role, server and release checks, Telnet bridge.
// Part 6 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function tabOverview() {
  return (S.role && S.role.type !== '0' ? '<div class="warnbox">Signed in as ' + esc(S.role.user) + ' (limited). Some sections need a Support sign-in: ' + ADMIN_GATED.join(', ') + '.</div>' : '') + stripHtml() +
    '<h2 class="sec"><span class="n">01</span> Devices (' + S.devices.length + ')</h2>' +
    '<div class="panel"><div class="toolbar" role="group" aria-label="Device filter">' +
    ['all|All', 'wifi|WiFi', 'lan|Wired'].map(function (f) {
      var v = f.split('|');
      return '<button class="chip" data-filter="' + v[0] + '" aria-pressed="' + (S.filter === v[0]) + '">' + v[1] + '</button>';
    }).join('') +
    '<input class="search" id="dev-search" type="text" placeholder="Find name, IP, MAC" value="' + esc(S.qRaw || S.q) + '" aria-label="Find name, IP, or MAC"></div>' +
    '<div id="dev-list">' + deviceRowsHtml() + '</div><div class="msg" role="status" id="label-msg"></div></div>' + availSectionHtml();
}
var QR_EXP = new Array(512), QR_LOG = new Array(256);
(function () {
  var x = 1, i;
  for (i = 0; i < 255; i++) { QR_EXP[i] = x; QR_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (i = 255; i < 512; i++) QR_EXP[i] = QR_EXP[i - 255];
})();
function qrMul(a, b) { return (a === 0 || b === 0) ? 0 : QR_EXP[QR_LOG[a] + QR_LOG[b]]; }
function qrGenPoly(n) {
  var g = [1], i, j;
  for (i = 0; i < n; i++) {
    var ng = []; for (j = 0; j <= g.length; j++) ng[j] = 0;
    for (j = 0; j < g.length; j++) { ng[j] ^= qrMul(g[j], 1); ng[j + 1] ^= qrMul(g[j], QR_EXP[i]); }
    g = ng;
  }
  return g;
}
function qrRs(data, n) {
  var gen = qrGenPoly(n), res = [], i, j;
  for (i = 0; i < n; i++) res[i] = 0;
  for (i = 0; i < data.length; i++) {
    var f = data[i] ^ res[0];
    res.shift(); res.push(0);
    for (j = 0; j < n; j++) res[j] ^= qrMul(gen[j + 1], f);
  }
  return res;
}
var QR_VER = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]] };
var QR_ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
function qrDataCw(v) { var g = QR_VER[v][1], s = 0, i; for (i = 0; i < g.length; i++) s += g[i][0] * g[i][1]; return s; }
function qrPickVer(len) { var v; for (v = 1; v <= 10; v++) { var cci = v < 10 ? 8 : 16; if (4 + cci + 8 * len <= qrDataCw(v) * 8) return v; } throw new Error('qr-toolong'); }
function qrVerBits(v) { var d = v << 12, g = 0x1f25, i; for (i = 17; i >= 12; i--) if ((d >> i) & 1) d ^= g << (i - 12); return (v << 12) | (d & 0xfff); }
function qrMatrix(text) {
  var bytes = [], i, j, r, c;
  var en = new TextEncoder().encode(text);
  for (i = 0; i < en.length; i++) bytes.push(en[i]);
  var v = qrPickVer(bytes.length), size = 17 + v * 4;
  var bits = [];
  function pushBits(val, nb) { var k; for (k = nb - 1; k >= 0; k--) bits.push((val >> k) & 1); }
  pushBits(4, 4); pushBits(bytes.length, v < 10 ? 8 : 16);
  for (i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
  var cap = qrDataCw(v) * 8;
  for (i = 0; i < 4 && bits.length < cap; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  var padv = [0xec, 0x11], pi = 0;
  while (bits.length < cap) { pushBits(padv[pi % 2], 8); pi++; }
  var dcw = []; for (i = 0; i < bits.length; i += 8) { var b = 0; for (j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; dcw.push(b); }
  var ver = QR_VER[v], ecN = ver[0], groups = ver[1], blocks = [], pos = 0;
  for (i = 0; i < groups.length; i++) for (j = 0; j < groups[i][0]; j++) { var dd = dcw.slice(pos, pos + groups[i][1]); pos += groups[i][1]; blocks.push({ d: dd, e: qrRs(dd, ecN) }); }
  var maxD = 0; for (i = 0; i < blocks.length; i++) if (blocks[i].d.length > maxD) maxD = blocks[i].d.length;
  var cw = [];
  for (i = 0; i < maxD; i++) for (j = 0; j < blocks.length; j++) if (i < blocks[j].d.length) cw.push(blocks[j].d[i]);
  for (i = 0; i < ecN; i++) for (j = 0; j < blocks.length; j++) cw.push(blocks[j].e[i]);
  var m = [], fn = [];
  for (r = 0; r < size; r++) { m[r] = []; fn[r] = []; for (c = 0; c < size; c++) { m[r][c] = 0; fn[r][c] = false; } }
  function setf(rr, cc, val) { m[rr][cc] = val; fn[rr][cc] = true; }
  function finder(r0, c0) {
    var rr, cc, p, q2;
    for (p = -1; p <= 7; p++) for (q2 = -1; q2 <= 7; q2++) {
      rr = r0 + p; cc = c0 + q2; if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      var inSq = p >= 0 && p <= 6 && q2 >= 0 && q2 <= 6;
      var ring = (p === 0 || p === 6 || q2 === 0 || q2 === 6);
      var core = p >= 2 && p <= 4 && q2 >= 2 && q2 <= 4;
      setf(rr, cc, inSq && (ring || core) ? 1 : 0);
    }
  }
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (i = 8; i < size - 8; i++) { setf(6, i, i % 2 === 0 ? 1 : 0); setf(i, 6, i % 2 === 0 ? 1 : 0); }
  var ap = QR_ALIGN[v], last = ap.length - 1, dr, dc;
  for (i = 0; i < ap.length; i++) for (j = 0; j < ap.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
    for (dr = -2; dr <= 2; dr++) for (dc = -2; dc <= 2; dc++) { var rg = Math.max(Math.abs(dr), Math.abs(dc)); setf(ap[i] + dr, ap[j] + dc, (rg === 0 || rg === 2) ? 1 : 0); }
  }
  setf(size - 8, 8, 1);
  for (i = 0; i <= 8; i++) { fn[8][i] = true; fn[i][8] = true; }
  for (i = 0; i < 8; i++) { fn[8][size - 1 - i] = true; fn[size - 1 - i][8] = true; }
  if (v >= 7) for (i = 0; i < 6; i++) for (j = 0; j < 3; j++) { fn[size - 11 + j][i] = true; fn[i][size - 11 + j] = true; }
  var bitIdx = 0, total = cw.length * 8, col = size - 1, up = true;
  while (col > 0) {
    if (col === 6) col--;
    for (i = 0; i < size; i++) {
      var row = up ? size - 1 - i : i, cp;
      for (cp = 0; cp < 2; cp++) {
        var cc2 = col - cp; if (fn[row][cc2]) continue;
        var bit = bitIdx < total ? (cw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0; bitIdx++;
        if ((row + cc2) % 2 === 0) bit ^= 1;
        m[row][cc2] = bit;
      }
    }
    col -= 2; up = !up;
  }
  var fmt = 0x5412, fp = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  function fb(k) { return (fmt >> (14 - k)) & 1; }
  for (i = 0; i < 15; i++) m[fp[i][0]][fp[i][1]] = fb(i);
  for (i = 0; i < 7; i++) m[size - 1 - i][8] = fb(i);
  for (i = 7; i < 15; i++) m[8][size - 15 + i] = fb(i);
  m[size - 8][8] = 1;
  if (v >= 7) { var vi = qrVerBits(v); for (i = 0; i < 18; i++) { var vb = (vi >> i) & 1, a = Math.floor(i / 3), b2 = i % 3; m[size - 11 + b2][a] = vb; m[a][size - 11 + b2] = vb; } }
  return { size: size, m: m };
}
function wifiEsc(s) { return String(s == null ? '' : s).replace(/([\\;,:"])/g, '\\$1'); }
function wifiQrSvg(ssid, pass, open, wep) {
  var payload = 'WIFI:T:' + (open ? 'nopass' : (wep ? 'WEP' : 'WPA')) + ';S:' + wifiEsc(ssid) + ';' + (open ? '' : 'P:' + wifiEsc(pass) + ';') + ';';
  var qr = qrMatrix(payload), n = qr.size, q = 4, dim = n + 2 * q, cell = 8, rects = '', r, c;
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (qr.m[r][c]) rects += '<rect x="' + ((c + q) * cell) + '" y="' + ((r + q) * cell) + '" width="' + cell + '" height="' + cell + '"/>';
  var px = dim * cell;
  return '<svg viewBox="0 0 ' + px + ' ' + px + '" width="240" height="240" role="img" aria-label="WiFi QR code" style="max-width:100%;height:auto;background:#fff;border-radius:8px" shape-rendering="crispEdges"><g fill="#000">' + rects + '</g></svg>';
}
function onWifiQr(i) {
  var r = S.radios[i];
  if (!r) return;
  var box = document.getElementById('qr-box-' + i);
  if (!box) return;
  if (box.firstChild) { box.innerHTML = ''; if (box.__t) { try { clearTimeout(box.__t); } catch (e) {} box.__t = null; } return; }
  var ssid = String(field(i, 'ssid') || r.ssid || '');
  var pass = String(field(i, 'password') || '');
  var kind = wifiAuthKind(r);
  var wep = kind === 'wep';
  var open = kind === 'open';
  if (!ssid) { box.innerHTML = '<p class="msg err" role="alert">SSID is empty.</p>'; return; }
  if (!open && !pass) { box.innerHTML = '<p class="msg err" role="alert">Password unknown (hidden by the router). Enter it first to build a QR.</p>'; return; }
  try {
    box.innerHTML = '<div class="toolbar"><button class="btn small" data-qrclose="' + i + '">Close</button></div>' + wifiQrSvg(ssid, pass, open, wep) + '<p class="dim" style="font-size:12px;margin:6px 0 0">Scan with a phone camera to connect to ' + esc(ssid) + '. This QR holds the WiFi password, do not share it if the network is private.</p>';
    var cb = box.querySelector('[data-qrclose]');
    if (cb) cb.addEventListener('click', function () { box.innerHTML = ''; if (box.__t) { try { clearTimeout(box.__t); } catch (e2) {} box.__t = null; } });
    if (box.__t) { try { clearTimeout(box.__t); } catch (e3) {} }
    box.__t = setTimeout(function () { box.__t = null; var b2 = document.getElementById('qr-box-' + i); if (b2) b2.innerHTML = ''; }, 60000);
  } catch (e) { box.innerHTML = '<p class="msg err" role="alert">Failed to build QR (SSID or password too long).</p>'; }
}
function tabWifi() {
  var wifiHtml = S.radios.length ? S.radios.map(function (r, i) {
    return '<div class="panel radio"><h3>' + esc(r.ssid || '(no name)') + '</h3>' +
      '<div class="band">' + esc(r.band) + ' GHz · ' + esc(r.ifName) + ' · ' + esc(r.beaconType) + (r.partial ? ' · partial' : '') + '</div>' +
      '<div class="field"><label for="ssid' + i + '">WiFi name (SSID)</label>' +
      '<input type="text" id="ssid' + i + '" data-i="' + i + '" data-dom="' + esc(r.domain) + '" data-f="ssid" value="' + esc(r.ssid) + '"></div>' +
      '<div class="field"><label for="pw' + i + '">WiFi password</label>' +
      '<div class="pw-wrap"><input type="password" id="pw' + i + '" data-i="' + i + '" data-dom="' + esc(r.domain) + '" data-f="password" value="' + esc(r.password) + '" autocomplete="off" placeholder="' + (r.masked ? 'Hidden by router' : '') + '">' +
      '<button class="btn" data-eye="' + i + '" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div>' +
      (r.masked ? '<p class="dim" style="font-size:12px;margin:6px 0 0">The router hides the real password. Leave blank to keep it. <button type="button" class="linkbtn" data-reveal="' + i + '">Show from config</button></p>' : '') + '</div>' +
      '<div class="row2"><label class="check"><input type="checkbox" data-i="' + i + '" data-dom="' + esc(r.domain) + '" data-f="advertised"' + (r.advertised ? ' checked' : '') + '> Show SSID</label>' +
      '<label class="check"><input type="checkbox" data-i="' + i + '" data-dom="' + esc(r.domain) + '" data-f="enabled"' + (r.enabled ? ' checked' : '') + '> Radio on</label></div>' +
      (S.wps[r.instance] ? '<div class="band dim">WPS: ' + esc(S.wps[r.instance].method || '-') + '</div>' : '') +
      '<button class="btn primary" data-save="' + i + '">Save</button> <button class="btn" data-pbc="' + i + '">Start PBC</button> <button class="btn" data-qr="' + i + '">Show QR code</button>' +
      '<div id="qr-box-' + i + '" style="margin-top:10px"></div>' +
      '<div class="msg" role="status" id="msg' + i + '"></div></div>';
  }).join('') : '';
  var chanLine = S.wlaninfo && S.wlaninfo.chan
    ? '<div class="panel" style="margin-bottom:14px"><span class="mono dim">Channel: ' + esc(S.wlaninfo.chan) + '</span></div>' : '';
  var out = '';
  if (!S.radios.length) {
    out += emptyState('WiFi data not read', 'The router did not return the radio list. Choose Reload data to try again, or change via the Stock UI.');
  } else {
    out += chanLine + '<div class="wifi-grid">' + wifiHtml + '</div>';
  }
  var statRows = S.wlanStats.map(function (st) {
    var r = S.radios.filter(function (x) { return x.instance === st.inst; })[0];
    return '<tr><td data-h="SSID">' + esc(r ? r.ssid : 'SSID ' + st.inst) + '</td>' +
      '<td data-h="RX" class="mono">' + esc(fmtBytes(st.rxB)) + ' / ' + st.rxP + ' pkt</td>' +
      '<td data-h="RX err" class="mono">' + st.rxE + ' / ' + st.rxD + '</td>' +
      '<td data-h="TX" class="mono">' + esc(fmtBytes(st.txB)) + ' / ' + st.txP + ' pkt</td>' +
      '<td data-h="TX err" class="mono">' + st.txE + ' / ' + st.txD + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">st</span> Packet stats</h2><div class="panel">' +
    (statRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="WiFi traffic"><thead><tr><th>SSID</th><th>RX</th><th>RX err/drop</th><th>TX</th><th>TX err/drop</th></tr></thead><tbody>' + statRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>Packet stats were not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var staRows = S.sta.map(function (d) {
    return '<tr><td data-h="MAC" class="mono">' + esc(d.mac) + '</td>' +
      '<td data-h="Duration">' + fmtDur(Math.floor(d.uptime / 60)) + '</td>' +
      '<td data-h="Rate" class="mono nowrap">' + esc(d.rate ? d.rate + ' Mbps' : '-') + '</td>' +
      '<td data-h="Signal" class="nowrap">' + bars(parseInt(d.rssi, 10) || null) + ' <span class="mono">' + esc(d.rssi ? d.rssi + ' dBm' : '') + '</span></td>' +
      '<td data-h="Quality">' + esc(d.quality || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">sta</span> WiFi devices (STA)' + (S.staAt ? ' <span class="updated">scanned ' + esc(S.staAt) + '</span>' : '') + '</h2><div class="panel">' +
    '<div class="toolbar"><button class="btn" id="sta-scan">Scan WiFi devices</button></div><div class="msg" role="status" id="sta-msg"></div>' +
    (staRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="WiFi devices"><thead><tr><th>MAC</th><th>Duration</th><th>Rate</th><th>Signal</th><th>Quality</th></tr></thead><tbody>' + staRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not scanned yet</p><p>Choose Scan WiFi devices to refresh this list.</p></div>') + '</div>';
  var napRows = S.nap.map(function (d) {
    return '<tr><td data-h="SSID">' + esc(d.ssid || '-') + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(d.mac) + '</td>' +
      '<td data-h="Channel" class="mono">' + esc(d.channel) + '</td>' +
      '<td data-h="Signal" class="mono">' + esc(d.rssi ? d.rssi + ' dBm' : '-') + '</td>' +
      '<td data-h="Auth">' + esc(d.auth || '-') + '</td>' +
      '<td data-h="Mode">' + esc(d.mode || '-') + '</td>' +
      '<td data-h="Max" class="mono">' + esc(d.maxRate || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">nap</span> Nearby APs' + (S.napAt ? ' <span class="updated">scanned ' + esc(S.napAt) + '</span>' : '') + '</h2><div class="panel">' +
    '<div class="warnbox">Scanning nearby APs can briefly drop all STA connections.</div>' +
    '<div class="toolbar"><button class="btn" id="nap-scan">Scan nearby APs</button><button class="btn" id="sta-log">Download STA log</button></div><div class="msg" role="status" id="nap-msg"></div>' +
    (napRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Nearby APs"><thead><tr><th>SSID</th><th>MAC</th><th>Channel</th><th>Signal</th><th>Auth</th><th>Mode</th><th>Max</th></tr></thead><tbody>' + napRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not scanned yet</p><p>Choose Scan nearby APs to refresh this list.</p></div>') + '</div>';
  return out;
}
function diagChecks() {
  var out = [];
  var w = inet();
  if (!w) out.push(['bad', 'Internet connection', 'WAN status not read. Check the System tab or the Stock UI.']);
  else if (wanUp(w.status)) out.push(['ok', 'Internet connection', 'INTERNET connected' + ((w.ip || (w.addresses && w.addresses[0])) ? ', IP ' + (w.ip || w.addresses[0]) : '') + '.']);
  else out.push(['bad', 'Internet connection', 'INTERNET ' + w.status + '. Check the fiber and your bill.']);
  if (S.optic && S.optic.rx !== '') {
    var rx = parseFloat(S.optic.rx);
    if (isNaN(rx)) out.push(['warn', 'Optical RX', 'Value not read.']);
    else if (rx >= -25) out.push(['ok', 'Optical RX', rx + ' dBm, within normal range.']);
    else if (rx >= -28) out.push(['warn', 'Optical RX', rx + ' dBm, weak. Check the connector and fiber.']);
    else out.push(['bad', 'Optical RX', rx + ' dBm, too weak. Contact your ISP.']);
  } else out.push(['warn', 'Optical RX', 'Optics data not read.']);
  var online = S.devices.filter(function (d) { return d.online; }).length;
  out.push(online ? ['ok', 'Devices online', (online === 1 ? '1 device connected.' : online + ' devices connected.')] : ['warn', 'Devices online', 'No device detected.']);
  if (S.sys && S.sys.cpu != null) {
    out.push(S.sys.cpu < 90 ? ['ok', 'Router CPU', S.sys.cpu + '%.'] : ['warn', 'Router CPU', S.sys.cpu + '%, high.']);
  }
  return out;
}
function tabDiagnostics() {
  var rawChecks = diagChecks();
  var hasBad = rawChecks.some(function (c) { return c[0] === 'bad'; });
  var checks = rawChecks.map(function (c) {
    return '<div class="checkrow"><span class="dot ' + c[0] + '"></span><div><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + '</span></div></div>';
  }).join('');
  var self = '';
  if (S.selftest.length) {
    self = '<h2 class="sec"><span class="n">b</span> Device self-test</h2><div class="panel">' + S.selftest.map(function (t) {
      var v = String(t.value || '');
      var cls = /^(pass|ok|success|1)$/i.test(v) ? 'on' : (/^(fail|error|0)$/i.test(v) ? 'bad' : '');
      return '<div class="checkrow"><div style="flex:1"><b>' + esc(t.name) + '</b></div><span class="pill ' + cls + '">' + esc(v || '-') + '</span></div>';
    }).join('') + '</div>';
  } else {
    self = '<h2 class="sec"><span class="n">b</span> Device self-test</h2>' +
      emptyState('Self-test not read', 'This firmware returns no self-test result. No action needed.');
  }
  return '<h2 class="sec"><span class="n">a</span> Connection diagnostics</h2>' +
    '<div class="panel">' + checks + '<div class="toolbar" style="margin-top:12px"><button class="btn" id="notif-toggle">' + (notifOn() ? 'Turn off outage alerts' : 'Turn on outage alerts') + '</button></div><p class="dim" style="font-size:12px;margin:4px 0 0">Notify via the browser when the internet drops or the optical signal weakens, while the tab is open.</p><div class="msg" role="status" id="notif-msg"></div></div>' +
    (hasBad
      ? '<div class="panel"><div class="state left"><p class="t">Need a technician?</p><p>Include the WAN status and optical RX from the System tab when you report to your ISP. Use Report for ISP in Help > About.</p></div></div>'
      : '') + self +
    '<h2 class="sec"><span class="n">c</span> Speed test</h2><div class="panel"><div id="srv-ver-note">' + srvVerNoteHtml() + '</div>' +
    '<div class="toolbar"><button class="btn primary" id="speed-run">Run speed test</button><button class="btn" id="speed-probe">Check Local server</button></div><div class="msg" role="status" id="speed-msg"></div>' +
    '<p class="dim" style="font-size:12px">Measurement server: Cloudflare (speed.cloudflare.com) with jsDelivr fallback. When the Local server runs, the test measures from the PC instead.</p>' +
    '<div class="gauge" role="progressbar" aria-label="Download speed" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0"><svg viewBox="0 0 200 120" width="220" height="132" aria-hidden="true"><path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="var(--gaugetrack)" stroke-width="12" stroke-linecap="round"/><path id="gauge-arc" d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="var(--acc)" stroke-width="12" stroke-linecap="round" stroke-dasharray="251.2" stroke-dashoffset="251.2"/></svg><div class="gauge-num"><span id="gauge-val">0.0</span><small>Mbps</small></div></div>' +
    '<div class="msg" role="status" id="speed-live"></div><div id="speed-res">' + speedResHtml() + '</div><div id="speed-hist">' + histHtml() + '</div></div>' +
    '<h2 class="sec"><span class="n">d</span> Diagnostic log</h2><div class="panel">' +
    '<div class="toolbar"><button class="btn" id="debug-view">Load log</button><button class="btn" id="log-analyze">Analyze log</button><button class="btn" id="debug-dl">Download debug log</button>' +
    '<input class="search" id="log-filter" type="text" placeholder="Filter log" aria-label="Filter log"></div>' +
    '<div class="toolbar">' + ['Error', 'Down', 'PPP', 'DHCP', 'PLOAM'].map(function (k) { return '<button class="chip" data-dbgf="' + k + '">' + k + '</button>'; }).join('') + '</div><div class="msg" role="status" id="debug-msg"></div>' +
    '<pre id="log-view" class="term" style="display:none;max-height:320px"></pre><div id="log-analysis"></div>' +
    '<p class="dim" style="font-size:13px">User and firewall logs are in the Lab endpoint scan.</p></div>' +
    '<h2 class="sec"><span class="n">e</span> Stock One-Click</h2>' +
    '<div class="panel"><div class="state"><p class="t">Stock One-Click</p>' +
    '<p>The Stock diagnostics button (it interrupts traffic while running) is only in the Stock UI.</p>' +
    stockLink('index.asp', 'Open Stock One-Click Diagnosis') + '</div></div>';
}
function tabAdvanced() {
  var macRows = S.mac.list.map(function (e) {
    return '<tr><td data-h="MAC" class="mono">' + esc(e.mac) + '</td>' +
      '<td data-h="Name">' + esc(e.alias || '-') + '</td>' +
      '<td data-h="Action"><button class="btn small" data-unmac="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  var macMode = S.mac.whitelist
    ? '<div class="warnbox">Whitelist mode: only listed MACs may connect. Delete an entry and that device loses access.</div>'
    : '<p class="dim" style="font-size:13px;margin:0 0 8px">Blacklist mode: listed MACs are blocked. Deleting an entry unblocks it.</p>';
  var macHtml = '<h2 class="sec"><span class="n">a</span> MAC filter (' + S.mac.list.length + ')</h2>' +
    '<div class="panel">' + macMode +
    (macRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="MAC filter"><thead><tr><th>MAC</th><th>Name</th><th>Actions</th></tr></thead><tbody>' + macRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Empty list</p><p>No MAC filter entries.</p></div>') +
    '<div class="msg" role="status" id="mac-msg"></div></div>';
  var dhcpRows = S.dhcpStatic.map(function (e) {
    return '<tr><td data-h="IP" class="mono">' + esc(e.ip) + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(e.mac) + '</td>' +
      '<td data-h="Active"><span class="pill ' + (e.enabled ? 'on' : 'off') + '">' + (e.enabled ? 'Yes' : 'No') + '</span></td>' +
      '<td data-h="Action"><button class="btn small danger" data-undhcp="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  var leaseRows = S.dhcpLeases.map(function (e) {
    return '<tr><td data-h="Name">' + esc(e.host || '-') + '</td>' +
      '<td data-h="IP" class="mono">' + esc(e.ip) + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(e.mac) + '</td>' +
      '<td data-h="Lease">' + fmtLease(e.lease) + (e.type ? ' <span class="pill ' + (e.type === 'wifi' ? 'on' : '') + '">' + (e.type === 'wifi' ? 'WiFi' : 'Wired') + '</span>' : '') + '</td></tr>';
  }).join('');
  var dhcpHtml = '<h2 class="sec"><span class="n">b</span> Static DHCP (' + S.dhcpStatic.length + ')</h2>' +
    '<div class="panel">' +
    (dhcpRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="DHCP reservations"><thead><tr><th>IP</th><th>MAC</th><th>Active</th><th>Actions</th></tr></thead><tbody>' + dhcpRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No reservations yet</p><p>Add one so the device always gets the same IP.</p></div>') +
    '<div class="formline"><div class="field"><label for="dhcp-mac">MAC (AA:BB:CC:DD:EE:FF)</label><input type="text" id="dhcp-mac" placeholder="AA:BB:CC:DD:EE:FF"></div>' +
    '<div class="field"><label for="dhcp-ip">IP (192.168.100.x)</label><input type="text" id="dhcp-ip" placeholder="192.168.100.50"></div>' +
    '<button class="btn primary" id="dhcp-add">Add</button></div><div class="msg" role="status" id="dhcp-msg"></div></div>' +
    '<h2 class="sec"><span class="n">c</span> Active leases (' + S.dhcpLeases.length + ')</h2>' +
    '<div class="panel">' + (leaseRows
      ? '<div style="overflow-x:auto"><table class="grid" aria-label="DHCP leases"><thead><tr><th>Name</th><th>IP</th><th>MAC</th><th>Lease</th></tr></thead><tbody>' + leaseRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>The router did not return the lease list. Choose Reload data to try again.</p></div>') + '</div>';
  var dmzCur = S.dmz.length ? S.dmz[0] : null;
  var dmzHtml = '<h2 class="sec"><span class="n">d</span> DMZ</h2><div class="panel">' +
    kvHtml([['Status', dmzCur ? (dmzCur.enabled ? 'On' : 'Off') : '-'], ['Host', dmzCur ? (dmzCur.ip || '-') : '-']]) +
    '<div class="warnbox">DMZ opens every port to one host. Only for special cases.</div>' +
    '<div class="formline"><div class="field"><label for="dmz-ip">DMZ host IP</label><input type="text" id="dmz-ip" value="' + esc(dmzCur ? dmzCur.ip : '') + '" placeholder="192.168.100.10"></div>' +
    '<button class="btn primary" id="dmz-set">Save DMZ</button>' +
    (dmzCur && dmzCur.enabled ? '<button class="btn danger" id="dmz-off">Turn off DMZ</button>' : '') +
    '</div><div class="msg" role="status" id="dmz-msg"></div></div>';
  var infoRows = [];
  if (S.ont) { infoRows.push(['Mode PON', S.ont.pon || '-']); infoRows.push(['OLT registration', S.ont.reg || '-']); }
  if (S.dhcpSrv) { infoRows.push(['DNS 1', S.dhcpSrv.dns1 || '-']); infoRows.push(['DNS 2', S.dhcpSrv.dns2 || '-']); }
  if (S.firewall) infoRows.push(['Firewall level', S.firewall]);
  if (S.alg.length) infoRows.push(['Active ALG', S.alg.filter(function (a) { return a.on; }).map(function (a) { return a.name; }).join(', ') || '-']);
  if (S.tr069) { infoRows.push(['TR-069', S.tr069.enabled === '1' ? 'On' : 'Off']); infoRows.push(['ACS', S.tr069.url || '-']); }
  var infoHtml = '<h2 class="sec"><span class="n">e</span> Advanced info</h2><div class="panel">' +
    (infoRows.length ? kvHtml(infoRows) : '<div class="state"><p class="t">Not read</p><p>The advanced-info page was not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var fastHtml = '<h2 class="sec"><span class="n">f</span> Fast Setting</h2><div class="panel"><div class="state">' +
    '<p class="t">Service provisioning wizard</p><p>Choosing OLT/EMS/ACS/ONT-page mode changes how services are provisioned. Run it only if you know which mode you need.</p>' +
    stockLink(GUIDE_PAGE, 'Open Stock wizard') + '</div></div>';
  return macHtml + dhcpHtml + dmzHtml + infoHtml + fastHtml;
}
function wanCard(w) {
  var rows = [
    ['Name', w.name || '-'], ['Service', w.service], ['Status', w.status],
    ['Link', w.link || '-'], ['Type', w.connType + (w.addrType ? ' / ' + w.addrType : '')],
    ['IP', w.ip || '-'], ['Mask', w.mask || '-'], ['Gateway', w.gateway || '-'],
    ['DNS', w.dns.length ? w.dns.join(', ') : '-'], ['VLAN', w.vlan || '-'],
    ['MTU', w.mtu || '-'], ['Uptime', fmtUptime(w.uptime)],
    ['Drop reason', w.reason && w.reason !== 'ERROR_NONE' ? w.reason : '-']
  ];
  if (w.type === 'PPPoE') {
    rows.splice(12, 0, ['BRAS/AC', w.ac || '-']);
    rows.push(['User PPPoE', w.pppoe || '-']);
  }
  var cls = wanUp(w.status) ? 'on' : (/disconnect/i.test(w.status) ? 'bad' : 'warn');
  return '<div class="panel"><h3 style="margin:0 0 2px;font-size:16px">' + esc(w.name || w.service) +
    ' <span class="pill ' + cls + '">' + esc(w.status) + '</span></h3>' +
    '<div class="band mono dim">' + esc(w.type) + ' · ' + esc(w.service) + '</div>' + kvHtml(rows) + '</div>';
}
function tabNetwork() {
  var out = '';
  var d = S.dhcpSrvFull;
  var orig = loadDnsOrig();
  var profiles = loadProfiles();
  out += '<h2 class="sec"><span class="n">a</span> DNS and Adblock</h2><div class="panel">' +
    kvHtml([['DNS 1', d ? (d.dns1 || '-') : '-'], ['DNS 2', d ? (d.dns2 || '-') : '-'],
      ['ISP default', orig ? orig[0] + (orig[1] ? ', ' + orig[1] : '') : 'Recording…']]) +
    '<div class="toolbar" role="group" aria-label="Preset DNS">' +
    DNS_PRESETS.map(function (p, i) {
      return '<button class="chip" data-dnspreset="' + i + '">' + esc(p[0]) + '</button>';
    }).join('') + '</div>' +
    '<div class="formline"><div class="field"><label for="dns1">Custom DNS 1</label><input type="text" id="dns1" value="' + esc(d ? d.dns1 : '') + '" placeholder="94.140.14.14"></div>' +
    '<div class="field"><label for="dns2">Custom DNS 2</label><input type="text" id="dns2" value="' + esc(d ? d.dns2 : '') + '" placeholder="94.140.15.15"></div>' +
    '<button class="btn primary" id="dns-custom">Use custom</button>' +
    '<button class="btn" id="dns-restore">Restore ISP default</button>' +
    (orig ? '<button type="button" class="linkbtn" id="dns-orig-reset" title="Forget the recorded ISP default">reset</button>' : '') + '</div>' +
    '<p class="dim" style="font-size:13px">One click applies instantly. Devices need to renew DHCP (toggle WiFi). The ISP default is recorded automatically on first open.</p>' +
    '<div class="msg" role="status" id="dns-msg"></div></div>';
  out += '<h2 class="sec"><span class="n">b</span> DHCP server</h2><div class="panel">' +
    '<div class="warnbox">A wrong gateway or range makes clients lose their IP. Note the old values before saving.</div>' +
    '<div class="formline"><label class="check"><input type="checkbox" id="dhcp-enable"' + (d && d.enabled === '1' ? ' checked' : '') + '> DHCP on</label></div>' +
    '<div class="formline"><div class="field"><label for="dhcp-gw">Gateway (LAN IP)</label><input type="text" id="dhcp-gw" value="' + esc(d ? d.gw : '') + '"></div>' +
    '<div class="field"><label for="dhcp-mask">Subnet mask</label><input type="text" id="dhcp-mask" value="' + esc(d ? d.mask : '') + '"></div></div>' +
    '<div class="formline"><div class="field"><label for="dhcp-start">Start IP</label><input type="text" id="dhcp-start" value="' + esc(d ? d.start : '') + '"></div>' +
    '<div class="field"><label for="dhcp-end">End IP</label><input type="text" id="dhcp-end" value="' + esc(d ? d.end : '') + '"></div>' +
    '<div class="field"><label for="dhcp-lease">Lease (seconds)</label><input type="text" id="dhcp-lease" value="' + esc(d ? d.lease : '') + '"></div>' +
    '<button class="btn primary" id="dhcp-srv-save">Save DHCP</button></div><div class="msg" role="status" id="dhcpsrv-msg"></div></div>';
  var hostRows = S.dnsHosts.map(function (e) {
    return '<tr><td data-h="Domain" class="mono">' + esc(e.name) + '</td>' +
      '<td data-h="IP" class="mono">' + esc(e.ip) + '</td>' +
      '<td data-h="Action"><button class="btn small danger" data-undnshost="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">c</span> Static DNS (' + S.dnsHosts.length + '/20)</h2><div class="panel">' +
    (hostRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Static DNS"><thead><tr><th>Domain</th><th>IP</th><th>Actions</th></tr></thead><tbody>' + hostRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No entries yet</p><p>Add a domain-to-local-IP mapping.</p></div>') +
    '<div class="formline"><div class="field"><label for="host-name">Domain</label><input type="text" id="host-name" placeholder="server.lan"></div>' +
    '<div class="field"><label for="host-ip">IP</label><input type="text" id="host-ip" placeholder="192.168.100.50"></div>' +
    '<button class="btn primary" id="host-add">Add</button></div><div class="msg" role="status" id="host-msg"></div></div>';
  var pmRows = S.portmaps.map(function (e) {
    var ports = e.ports.length ? e.ports.map(function (p) { return p.proto + ' ' + p.exPort + '→' + p.inPort; }).join(', ') : '-';
    return '<tr><td data-h="Name">' + esc(e.desc || '-') + '</td>' +
      '<td data-h="Client" class="mono">' + esc(e.client) + '</td>' +
      '<td data-h="Port" class="mono">' + esc(ports) + '</td>' +
      '<td data-h="Active"><span class="pill ' + (e.enabled ? 'on' : 'off') + '">' + (e.enabled ? 'Yes' : 'No') + '</span></td>' +
      '<td data-h="Action"><button class="btn small danger" data-undpmap="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  var w = inet() || S.wan[0];
  out += '<h2 class="sec"><span class="n">d</span> Port mapping (' + S.portmaps.length + ')</h2><div class="panel">' +
    '<div class="warnbox">An open port is reachable from the internet. Do not forward router service ports.</div>' +
    (pmRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Port mappings"><thead><tr><th>Name</th><th>Client</th><th>Port</th><th>Active</th><th>Actions</th></tr></thead><tbody>' + pmRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No rules yet</p><p>Add one to expose a local service.</p></div>') +
    '<div class="formline"><div class="field"><label for="pm-desc">Name</label><input type="text" id="pm-desc" placeholder="server-game"></div>' +
    '<div class="field"><label for="pm-client">Client (LAN IP)</label><input type="text" id="pm-client" placeholder="192.168.100.50"></div></div>' +
    '<div class="formline"><div class="field"><label for="pm-proto">Protocol</label><select id="pm-proto" class="sel"><option>TCP</option><option>UDP</option></select></div>' +
    '<div class="field"><label for="pm-inport">Internal port</label><input type="text" id="pm-inport" placeholder="80"></div>' +
    '<div class="field"><label for="pm-export">External port</label><input type="text" id="pm-export" placeholder="8080"></div>' +
    '<button class="btn primary" id="pm-add">Add</button></div>' +
    '<p class="dim" style="font-size:13px">WAN: ' + esc(w ? (w.name || w.service) : '-') + '</p><div class="msg" role="status" id="pm-msg"></div></div>';
  var fw = S.firewallFull;
  out += '<h2 class="sec"><span class="n">e</span> Firewall</h2><div class="panel">' +
    kvHtml([['Status', fw ? (fw.enabled ? 'On' : 'Off') : '-'], ['Level', fw ? (fw.level || '-') : '-']]) +
    '<div class="formline"><div class="field"><label for="fw-level">Level</label><select id="fw-level" class="sel">' +
    ((fw && fw.level && ['High', 'Medium', 'Low'].indexOf(fw.level) < 0) ? '<option selected>' + esc(fw.level) + ' (current)</option>' : '') +
    ['High', 'Medium', 'Low'].map(function (l) { return '<option' + (fw && fw.level === l ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select></div>' +
    '<button class="btn primary" id="fw-set"' + ((fw && !fw.tr181) ? ' disabled title="Custom variant only via the Stock UI"' : '') + '>Save level</button></div>' + ((fw && !fw.tr181) ? '<p class="dim" style="font-size:12px">Custom variant: change it in the Stock UI.</p>' : '') + '<div class="msg" role="status" id="fw-msg"></div></div>';
  var advHtml = ['2G', '5G'].map(function (band) {
    var a = S.wlanAdv[band];
    if (!a) return '';
    return '<div class="panel"><h3 style="margin:0 0 2px;font-size:16px">' + band + ' advanced</h3>' +
      '<div class="formline"><label class="check"><input type="checkbox" id="wa-' + band + '-autoch"' + (a.autoch ? ' checked' : '') + '> Auto channel</label>' +
      '<div class="field"><label for="wa-' + band + '-channel">Channel</label><input type="text" id="wa-' + band + '-channel" value="' + esc(a.channel) + '"></div></div>' +
      '<div class="formline"><div class="field"><label for="wa-' + band + '-ht20">Bandwidth</label><select id="wa-' + band + '-ht20" class="sel">' +
      [['0', '20 MHz'], ['1', '40 MHz'], ['2', 'Auto 20/40'], ['3', 'Auto 20/40/80'], ['6', '80 MHz']].map(function (o) { return '<option value="' + o[0] + '"' + (a.ht20 === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="wa-' + band + '-power">Tx power</label><select id="wa-' + band + '-power" class="sel">' +
      ['100', '80', '60', '40', '20'].map(function (o) { return '<option' + (a.power === o ? ' selected' : '') + '>' + o + ' %</option>'; }).join('') + '</select></div></div>' +
      '<div class="formline"><div class="field"><label for="wa-' + band + '-std">Standard</label><input type="text" id="wa-' + band + '-std" value="' + esc(a.standard) + '" disabled title="Radio default"></div>' +
      '<div class="field"><label for="wa-' + band + '-regdom">Country</label><input type="text" id="wa-' + band + '-regdom" value="' + esc(a.regdom) + '"></div>' +
      '<button class="btn primary" data-wa-save="' + band + '">Save ' + band + '</button></div><div class="msg" role="status" id="wa-msg-' + band + '"></div></div>';
  }).join('');
  out += '<h2 class="sec"><span class="n">f</span> WiFi advanced</h2>' +
    (advHtml ? '<div class="wifi-grid">' + advHtml + '</div>' : emptyState('Advanced data not read', 'The WiFi advanced page was not returned. Choose Reload data to try again.'));
  var pc = S.parental;
  var pcRows = pc.rules.map(function (e) {
    var t = pc.templates.filter(function (x) { return x.id === e.tpl || x.domain === e.tpl; })[0];
    return '<tr><td data-h="MAC" class="mono">' + esc(e.mac) + '</td>' +
      '<td data-h="Name">' + esc(e.desc || '-') + '</td>' +
      '<td data-h="Template">' + esc(t ? t.name : e.tpl) + '</td>' +
      '<td data-h="Action"><button class="btn small danger" data-unparental="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">g</span> Parental control (' + pc.rules.length + ')</h2><div class="panel">' +
    (pcRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Parental rules"><thead><tr><th>MAC</th><th>Name</th><th>Template</th><th>Actions</th></tr></thead><tbody>' + pcRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No rules yet</p><p>Add a per-device limit.</p></div>') +
    (pc.templates.length ? '<div class="formline"><div class="field"><label for="parental-mac">MAC</label><input type="text" id="parental-mac" placeholder="AA:BB:CC:DD:EE:FF"></div>' +
      '<div class="field"><label for="parental-desc">Name</label><input type="text" id="parental-desc" placeholder="child-phone"></div>' +
      '<div class="field"><label for="parental-tpl">Template</label><select id="parental-tpl" class="sel">' +
      pc.templates.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name || t.id) + '</option>'; }).join('') + '</select></div>' +
      '<button class="btn primary" id="parental-add">Add</button></div>'
      : '<div class="warnbox">No schedule template. Create one in the Stock UI first, then rules can be added here.</div>') +
    '<div class="msg" role="status" id="parental-msg"></div></div>';
  var ddnsRows = S.ddns.map(function (e) {
    return '<tr><td data-h="Domain" class="mono">' + esc(e.name) + '</td>' +
      '<td data-h="Provider">' + esc(e.provider) + '</td>' +
      '<td data-h="User">' + esc(e.user || '-') + '</td>' +
      '<td data-h="Status">' + esc(e.status || '-') + '</td>' +
      '<td data-h="Action"><button class="btn small danger" data-unddns="' + esc(e.domain) + '">Delete</button></td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">h</span> DDNS (' + S.ddns.length + ')</h2><div class="panel">' +
    (ddnsRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="DDNS"><thead><tr><th>Domain</th><th>Provider</th><th>User</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + ddnsRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No DDNS yet</p><p>Add one so a dynamic address stays reachable.</p></div>') +
    '<div class="formline"><div class="field"><label for="ddns-provider">Provider</label><select id="ddns-provider" class="sel">' +
    DDNS_PROVIDERS.map(function (p) { return '<option>' + p + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="ddns-domain">Domain</label><input type="text" id="ddns-domain" placeholder="home.no-ip.org"></div></div>' +
    '<div class="formline"><div class="field"><label for="ddns-user">Username</label><input type="text" id="ddns-user"></div>' +
    '<div class="field"><label for="ddns-pass">Password</label>' +
    '<div class="pw-wrap"><input type="password" id="ddns-pass" autocomplete="off">' +
    '<button class="btn" data-eyetarget="ddns-pass" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div></div></div>' +
    '<div class="formline"><div class="field"><label for="ddns-host">Host</label><input type="text" id="ddns-host" placeholder="dynupdate.no-ip.com"></div>' +
    '<div class="field"><label for="ddns-wan">WAN</label><select id="ddns-wan" class="sel">' +
    S.wan.filter(function (w) { return w.domain; }).map(function (w) { return '<option value="' + esc(w.domain) + '">' + esc(w.name || w.service) + '</option>'; }).join('') + '</select></div>' +
    '<button class="btn primary" id="ddns-add">Add</button></div><div class="msg" role="status" id="ddns-msg"></div></div>';
  var up = S.upnp;
  out += '<h2 class="sec"><span class="n">i</span> UPnP</h2><div class="panel">' +
    kvHtml([['Status', up ? ((up.main || up.slv) ? 'On' : 'Off') : '-'], ['Active mappings', up ? String(up.maps) : '-']]) +
    '<div class="toolbar"><button class="btn" id="upnp-toggle">' + (up && (up.main || up.slv) ? 'Turn off UPnP' : 'Turn on UPnP') + '</button></div><div class="msg" role="status" id="upnp-msg"></div></div>';
  var oa = S.ontAuth;
  out += '<h2 class="sec"><span class="n">j</span> ONT Auth (read-only)</h2><div class="panel">' +
    (oa ? kvHtml([['Mode', oa.mode === '1' ? 'HW key' : (oa.mode === '0' ? 'LOID' : oa.mode)], ['LOID', oa.loid ? oa.loid.slice(0, 2) + '•••' : '-']]) +
      '<p class="dim" style="font-size:13px">A wrong value kills the internet entirely. This value is read-only here.</p><div class="toolbar"><button class="btn small" id="loid-eye" aria-pressed="false">Show LOID</button></div><div class="msg" role="status" id="loid-msg"></div>'
      : '<div class="state"><p class="t">Not read</p><p>The auth page was not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var profRows = profiles.map(function (p, i) {
    var dt = new Date(p.at);
    return '<tr><td data-h="Name">' + esc(p.name) + '</td>' +
      '<td data-h="Date" class="mono">' + dt.getFullYear() + '-' + (dt.getMonth() + 1) + '-' + dt.getDate() + '</td>' +
      '<td data-h="Action"><button class="btn small primary" data-prof-apply="' + i + '">Apply</button> <button class="btn small danger" data-prof-del="' + i + '">Delete</button></td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">k</span> Backup profiles</h2><div class="panel">' +
    '<p class="dim" style="font-size:13px;margin:0 0 8px">Profiles include DNS, DHCP, firewall, UPnP, WiFi advanced.</p>' +
    (profRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Backup profiles"><thead><tr><th>Name</th><th>Date</th><th>Actions</th></tr></thead><tbody>' + profRows + '</tbody></table></div>' : '') +
    '<div class="formline"><div class="field"><label for="profile-name">Profile name</label><input type="text" id="profile-name" placeholder="before-tinkering"></div>' +
    '<button class="btn primary" id="prof-save">Save current state</button>' +
    '<button class="btn" id="prof-export">Export</button>' +
    '<label class="btn" for="prof-file">Import</label><input type="file" id="prof-file" accept="application/json" style="display:none"></div>' +
    '<div class="msg" role="status" id="prof-msg"></div></div>';
  var ac = S.acl;
  out += '<h2 class="sec"><span class="n">l</span> Device access</h2><div class="panel">' +
    (ac ? kvHtml([['Telnet LAN', ac.telnetLan ? 'On' : 'Off'], ['HTTP WiFi', ac.httpWifi ? 'On' : 'Off'], ['Telnet WiFi', ac.telnetWifi ? 'On' : 'Off']]) +
      '<div class="toolbar"><button class="btn" id="acl-lan">' + (ac.telnetLan ? 'Turn off Telnet LAN' : 'Turn on Telnet LAN') + '</button>' +
      '<button class="btn" id="acl-wifi">' + (ac.telnetWifi ? 'Turn off Telnet WiFi' : 'Turn on Telnet WiFi') + '</button></div><div class="msg" role="status" id="acl-msg"></div>' +
      '<p class="dim" style="font-size:12px">HTTP WiFi is read-only (turning it off locks phones out of the router).</p>'
      : '<div class="state"><p class="t">Not read</p><p>The access page was not returned (signing in as Support may be required). Choose Reload data to try again.</p></div>') + '</div>';
  return out;
}
function tabSystem() {
  var out = '';
  out += '<h2 class="sec"><span class="n">1</span> Devices</h2>';
  out += S.sys ? '<div class="panel">' + kvHtml([
    ['Model', S.sys.model || S.model], ['Serial', S.sys.serial || '-'],
    ['Firmware', S.sys.fw || '-'], ['Hardware', S.sys.hw || '-'],
    ['Uptime', fmtUptime(S.sys.uptime)],
    ['CPU', S.sys.cpu == null ? '-' : S.sys.cpu + ' %'],
    ['Memory', S.sys.mem == null ? '-' : S.sys.mem + ' %']
  ]) + cpuMemHtml() + '</div>' : emptyState('Device data not read', 'The info page was not returned. Choose Reload data to try again.');
  out += '<h2 class="sec"><span class="n">2</span> WAN (' + S.wan.length + ' connection' + (S.wan.length === 1 ? '' : 's') + ')</h2>';
  out += S.wan.length ? S.wan.map(wanCard).join('') : emptyState('WAN data not read', 'The connection list was not returned. Choose Reload data to try again.');
  var o = S.optic;
  out += '<h2 class="sec"><span class="n">3</span> Optics</h2>';
  out += o ? '<div class="panel">' + kvHtml([
    ['Status', (o.status || '-') + (o.los !== '' ? ' (LOS ' + o.los + ')' : '')],
    ['RX', o.rx !== '' ? o.rx + ' dBm' : '-'],
    ['TX', o.tx !== '' ? o.tx + ' dBm' : '-'],
    ['Bias', o.bias !== '' ? o.bias + ' mA' : '-'],
    ['Temp', o.temp !== '' ? o.temp + ' C' : '-'],
    ['Volt', o.volt !== '' ? o.volt + ' mV' : '-'],
    ['Vendor', o.vendor || '-'], ['Module serial', o.serial || '-'],
    ['Wavelength', (o.txwl || '-') + ' / ' + (o.rxwl || '-') + ' nm'],
    ['Distance', o.range !== '' ? o.range + ' km' : '-'],
    ['Link', o.linkTime || '-'],
    ['PON TX/RX packets', (o.ponTx == null ? '-' : o.ponTx) + ' / ' + (o.ponRx == null ? '-' : o.ponRx)]
  ]) + opticTrendHtml() + '<p class="dim" style="font-size:13px">Custom alarm thresholds can only be changed in the Stock UI.</p>' +
    stockLink(OPTIC_PAGE, 'Open Stock optics page') + '</div>'
    : emptyState('Optics data not read', 'The optics page was not returned. Choose Reload data to try again.');
  out += '<h2 class="sec"><span class="n">4</span> Service provisioning</h2>';
  out += S.prov ? '<div class="panel">' + S.prov.map(function (c) {
    return '<div class="checkrow"><span class="dot ' + c[0] + '"></span><div><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + '</span></div></div>';
  }).join('') + '</div>' : (S.ontReg ? '<div class="panel">' + kvHtml([['ONU-ID', S.ontReg.id || '-'], ['Status', S.ontReg.status + (S.ontReg.status === 'O5' ? ' (registered)' : '')], ['PON', S.ontReg.pon || '-'], ['Match OLT', S.ontReg.match || '-']]) + '</div>' : emptyState('Provisioning data not read', 'Registration status was not returned. Choose Reload data to try again.'));
  var hasReg = S.voip.some(function (v) { return v.regtime; });
  var voipRows = S.voip.map(function (v) {
    var errId = VOIP_ERR_ID[v.regerr] != null ? VOIP_ERR_ID[v.regerr] : v.regerr;
    return '<tr><td data-h="No" class="mono">' + esc(v.no) + '</td>' +
      '<td data-h="URI" class="mono">' + esc(v.uri || '--') + '</td>' +
      '<td data-h="User">' + esc(v.user || '--') + '</td>' +
      '<td data-h="POTS" class="mono">' + esc(v.pots) + '</td>' +
      '<td data-h="Status"><span class="pill ' + (v.status === 'Up' ? 'on' : (/^Disabled?$/.test(v.status) ? 'off' : 'warn')) + '">' + esc(v.status || '-') + '</span></td>' +
      '<td data-h="Call">' + esc(v.call || '-') + '</td>' +
      '<td data-h="Error">' + esc(errId || '-') + '</td>' +
      (hasReg ? '<td data-h="RegTime" class="mono">' + esc(v.regtime || '-') + '</td>' : '') + '</tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">5</span> VoIP (' + S.voip.length + ' line' + (S.voip.length === 1 ? '' : 's') + ')</h2><div class="panel">' +
    '<div class="toolbar"><button class="btn danger" id="voip-restart">Restart VoIP</button></div><div class="msg" role="status" id="voip-msg"></div>' +
    (voipRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="VoIP lines"><thead><tr><th>No</th><th>URI</th><th>User</th><th>POTS</th><th>Status</th><th>Call</th><th>Error</th>' + (hasReg ? '<th>RegTime</th>' : '') + '</tr></thead><tbody>' + voipRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>The router did not return VoIP data. Choose Reload data to try again.</p></div>') + '</div>';
  var ethRows = S.eth.map(function (p) {
    return '<tr><td data-h="Port" class="mono">LAN' + esc(p.port) + '</td>' +
      '<td data-h="Mode">' + esc(p.mode ? p.mode + '-duplex' : '-') + '</td>' +
      '<td data-h="Link"><span class="pill ' + (p.link === 'Up' ? 'on' : '') + '">' + esc(p.link || '-') + '</span></td>' +
      '<td data-h="Speed" class="mono">' + esc(p.speed ? p.speed + (/\d$/.test(p.speed) ? ' Mbps' : '') : '-') + '</td>' +
      '<td data-h="RX" class="mono">' + esc(fmtBytes(p.rxB)) + ' / ' + p.rxP + ' pkt</td>' +
      '<td data-h="TX" class="mono">' + esc(fmtBytes(p.txB)) + ' / ' + p.txP + ' pkt</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">6</span> Ethernet ports</h2><div class="panel">' +
    (ethRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Ethernet ports"><thead><tr><th>Port</th><th>Mode</th><th>Link</th><th>Speed</th><th>RX</th><th>TX</th></tr></thead><tbody>' + ethRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>Port data was not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var hn = S.homenet;
  var hnHas = hn && (hn.aps.length || hn.ssids.length || hn.plc.length);
  var apRows = hn ? hn.aps.map(function (a) {
    return '<tr><td data-h="Type">' + esc(a.type || '-') + '</td>' +
      '<td data-h="SN" class="mono">' + esc(a.sn || '-') + '</td>' +
      '<td data-h="FW" class="mono">' + esc(a.sw || '-') + '</td>' +
      '<td data-h="Uptime">' + esc(a.uptime || '-') + '</td>' +
      '<td data-h="Channel" class="mono">' + esc(a.channel || '-') + '</td>' +
      '<td data-h="Online"><span class="pill ' + (a.online === '1' ? 'on' : '') + '">' + esc(a.online === '1' ? 'Yes' : '-') + '</span></td></tr>';
  }).join('') : '';
  var topoRows = S.topo.map(function (t) {
    return '<tr><td data-h="Type">' + esc(t.type || '-') + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(t.mac || '-') + '</td>' +
      '<td data-h="Level" class="mono">' + esc(t.level || '-') + '</td>' +
      '<td data-h="Speed" class="mono">' + esc(t.speed || '-') + '</td>' +
      '<td data-h="TX" class="mono">' + esc(t.tx || '-') + '</td>' +
      '<td data-h="RX" class="mono">' + esc(t.rx || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">7</span> HomeNet</h2><div class="panel">' +
    kvHtml([['Repeater mode', S.repeater ? (S.repeater.on === true ? 'On' + (S.repeater.ssid ? ' (' + S.repeater.ssid + ')' : '') : (S.repeater.on === false ? 'Off' : 'Unknown')) : 'Not read']]) +
    '<div class="toolbar"><button class="btn" id="topo-scan">Load topology</button></div><div class="msg" role="status" id="topo-msg"></div>' +
    (hnHas ? '<div style="overflow-x:auto"><table class="grid" aria-label="Mesh APs"><thead><tr><th>Type</th><th>SN</th><th>FW</th><th>Uptime</th><th>Channel</th><th>Online</th></tr></thead><tbody>' + apRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No external AP</p><p>Only the main ONT on this network.</p></div>') +
    (topoRows ? '<h3 class="h-sub">Topology</h3><div style="overflow-x:auto"><table class="grid" aria-label="Topology"><thead><tr><th>Type</th><th>MAC</th><th>Level</th><th>Speed</th><th>TX</th><th>RX</th></tr></thead><tbody>' + topoRows + '</tbody></table></div>' : '') + '</div>';
  var t = S.sntp;
  out += '<h2 class="sec"><span class="n">8</span> Time (SNTP)</h2>';
  out += t ? '<div class="panel">' + kvHtml([
    ['Auto sync', t.enabled ? 'On' : 'Off'],
    ['NTP 1', t.ntp1 || '-'], ['NTP 2', t.ntp2 || '-'], ['NTP 3', t.ntp3 || '-'], ['NTP 4', t.ntp4 || '-'],
    ['Time zone', t.tz || '-'], ['Sync interval', t.interval ? t.interval + ' seconds' : '-'],
    ['WAN SNTP', t.wan || '-'], ['DST', t.dst ? 'On' : 'Off']
  ]) +
    '<div class="warnbox">A wrong clock corrupts log timestamps and DHCP. Time zone and DST only via the Stock UI.</div>' +
    '<div class="formline"><label class="check"><input type="checkbox" id="sntp-enable"' + (t.enabled ? ' checked' : '') + '> Auto sync</label></div>' +
    ntpFieldHtml(1, t.ntp1) + ntpFieldHtml(2, t.ntp2) +
    '<div class="formline"><div class="field"><label for="sntp-ntp3">NTP 3</label><input type="text" id="sntp-ntp3" value="' + esc(t.ntp3) + '"></div>' +
    '<div class="field"><label for="sntp-ntp4">NTP 4</label><input type="text" id="sntp-ntp4" value="' + esc(t.ntp4) + '"></div></div>' +
    '<div class="formline"><div class="field"><label for="sntp-wan">WAN SNTP</label><input type="text" id="sntp-wan" value="' + esc(t.wan) + '"></div>' +
    '<button class="btn primary" id="sntp-save">Save SNTP</button></div><div class="msg" role="status" id="sntp-msg"></div></div>'
    : emptyState('SNTP data not read', 'The router did not return the time page. Choose Reload data to try again.');
  var arpRows = S.arp.map(function (e) {
    return '<tr><td data-h="Status"><span class="pill ' + (e.enabled ? 'on' : 'off') + '">' + (e.enabled ? 'On' : 'Off') + '</span></td>' +
      '<td data-h="WAN" class="mono">' + esc(e.wan || '-') + '</td>' +
      '<td data-h="Interval" class="mono">' + esc(e.interval ? e.interval + ' s' : '-') + '</td>' +
      '<td data-h="Repeat" class="mono">' + esc(e.repeat || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">9</span> ARP ping (' + S.arp.length + ')</h2><div class="panel">' +
    (arpRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="ARP ping"><thead><tr><th>Status</th><th>WAN</th><th>Interval</th><th>Repeat</th></tr></thead><tbody>' + arpRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">No entries yet</p><p>Run it once from the Stock UI, then choose Reload data.</p></div>') +
    '<div class="formline"><label class="check"><input type="checkbox" id="arp-enable" checked> Active</label>' +
    '<div class="field"><label for="arp-wan">WAN</label><select id="arp-wan" class="sel">' +
    S.wan.filter(function (w) { return w.domain; }).map(function (w) { return '<option value="' + esc(w.domain) + '">' + esc(w.name || w.service) + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="arp-interval">Interval (s)</label><input type="text" id="arp-interval" value="60"></div>' +
    '<div class="field"><label for="arp-repeat">Repeat</label><input type="text" id="arp-repeat" value="3"></div>' +
    '<button class="btn primary" id="arp-run">Run</button></div><div class="msg" role="status" id="arp-msg"></div>' +
    stockLink(ARPPING_PAGE, 'Open Stock ARP Ping') + '</div>';
  var userRows = S.users.map(function (u) {
    return '<tr><td data-h="Name">' + esc(u.name) + '</td>' +
      '<td data-h="Flag" class="mono">' + esc(u.f1 + ', ' + u.f2) + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">10</span> Accounts (' + S.users.length + ')</h2><div class="panel">' +
    (userRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Accounts"><thead><tr><th>Name</th><th>Flag</th></tr></thead><tbody>' + userRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>The account list was not returned. Choose Reload data to try again.</p></div>') +
    '<h3 class="h-sub">Prepare account password' + (S.role ? ' ' + esc(S.role.user) : '') + '</h3>' +
    '<div class="warnbox">The console validates the new password and copies it. Direct submission is disabled on purpose: how this firmware encodes the password (possibly base64 like login) and the account node are unverified, and a wrong value can lock the router until a factory reset. Finish it in the Stock UI below, the path known to be safe.</div>' +
    '<div class="formline"><div class="field"><label for="acc-old">Old password</label><div class="pw-wrap"><input type="password" id="acc-old" autocomplete="off"><button class="btn" data-eyetarget="acc-old" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div></div></div>' +
    '<div class="formline"><div class="field"><label for="acc-new">New password</label><div class="pw-wrap"><input type="password" id="acc-new" autocomplete="new-password" name="hgconsole-acc-new"><button class="btn" data-eyetarget="acc-new" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div></div>' +
    '<div class="field"><label for="acc-new2">Confirm new password</label><input type="password" id="acc-new2" autocomplete="new-password" name="hgconsole-acc-new2"></div>' +
    '<button class="btn primary" id="acc-pw-save">Validate and copy</button></div><div class="msg" role="status" id="acc-pw-msg"></div>' +
    '<p class="dim" style="font-size:12px;margin-top:10px">Or via the Stock UI:</p>' +
    stockLink(USERS_PAGE, 'Open account management') + '</div>';
  var fwFound = S.fwpage ? '<p>Current version: <b class="mono">' + esc(S.sys ? S.sys.fw : '-') + '</b>. Upgrade page detected: <span class="mono">' + esc(S.fwpage.path) + '</span>' + (S.fwpage.title ? ' (' + esc(S.fwpage.title) + ')' : '') + '.</p>' : '<p>Current version: <b class="mono">' + esc(S.sys ? S.sys.fw : '-') + '</b>.</p>';
  out += '<h2 class="sec"><span class="n">11</span> Firmware</h2><div class="panel"><div class="state left">' +
    fwFound +
    '<div class="warnbox">Upgrades run in the Stock UI (pick a version, Update, Restart). A .bin of the wrong model or version can brick it permanently.</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
    (S.fwpage ? stockLink(S.fwpage.path, 'Open Stock upgrade page') : stockLink('index.asp', 'Search in Stock UI')) +
    '</div></div></div>';
  out += '<h2 class="sec"><span class="n">12</span> Config file</h2><div class="panel"><div class="state left">' +
    '<p>Download a copy of the config as a backup. Safe: no restart needed.</p>' +
    '<div class="warnbox">The file contains plaintext WiFi/PPPoE passwords. Store it safely, do not share it.</div>' +
    '<button class="btn primary" id="cfg-dl">Download config</button><div class="msg" role="status" id="cfg-msg"></div>' +
    '<p class="dim" style="margin:12px 0 6px">Lab config (100% local in the browser, nothing is sent anywhere). Accepts plain XML or an encrypted config (type-1 or CFG container). Encrypted fields ($1/$2) are decrypted too.</p>' +
    '<div class="formline"><input type="file" id="cfg-file" accept=".xml,.cfg,.bin,text/xml,application/octet-stream" aria-label="Config file"><button class="btn" id="cfg-an">Analyze file</button><button class="btn primary" id="cfg-live">Audit from router</button></div><div class="msg" role="status" id="cfg-an-msg"></div>' +
    '<div id="cfg-an-out"></div>' +
    '<div id="cfg-patchrow" style="display:none"><div class="formline"><div class="field"><label for="cfg-target">Target account</label><input id="cfg-target" type="text" autocomplete="off" spellcheck="false" value="telecomadmin" placeholder="telecomadmin / Support / Admin"></div>' +
    '<div class="field"><label for="cfg-newpass">New password for <span id="cfg-newpass-x">telecomadmin</span></label><div class="pw-wrap"><input id="cfg-newpass" type="password" autocomplete="new-password" name="hgconsole-cfg-newpass" spellcheck="false" placeholder="min 4, letters/numbers/!@#$_.+-"><button class="btn" data-eyetarget="cfg-newpass" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div></div>' +
    '<button class="btn primary" id="cfg-patch">Build and download patch</button></div><div class="msg" role="status" id="cfg-patch-msg"></div></div>' +
    '<div id="cfg-uprow" style="display:none"><div class="warnbox">Upload restarts the router. A wrong file bricks it. You must have an original config backup.</div>' +
    '<div id="cfg-crackrow" style="display:none;margin-top:10px"><p class="dim" id="cfg-crack-tgt" style="margin:0 0 4px"></p>' +
    '<p class="dim mono" id="cfg-crack-hash" style="font-size:11px;word-break:break-all;margin:0 0 6px"></p>' +
    '<label style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="checkbox" id="cfg-crack-def" checked> Built-in list (' + CRACK_DEFAULTS.length + ')</label>' +
    '<textarea id="cfg-crack-words" rows="3" class="sel" style="padding:8px" placeholder="Custom passwords, one per line" aria-label="Custom passwords, one per line"></textarea>' +
    '<div class="toolbar" style="margin-top:8px"><button class="btn primary" id="cfg-crack-go">Start</button><button class="btn" id="cfg-crack-stop">Stop</button><button class="btn" id="cfg-crack-hc">Copy hashcat</button></div>' +
    '<div class="progress" style="margin-top:8px"><div class="bar" id="cfg-crack-bar" style="width:0%"></div></div>' +
    '<div class="msg" role="status" id="cfg-crack-msg"></div></div>' +
    '<label style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><input type="checkbox" id="cfg-backup"> I have saved the original config</label>' +
    '<div class="toolbar"><button class="btn danger" id="cfg-up-patch">Upload patched file</button><button class="btn" id="cfg-up-orig">Upload original file (restore)</button></div><div class="msg" role="status" id="cfg-up-msg"></div></div>' +
    '</div></div>';
  return out;
}
function pubIpHtml() {
  var p = S.pubip;
  if (!p) return '<span id="pubip-line" class="dim">Detecting IP…</span> <button type="button" class="linkbtn" id="pubip-check">Check public IP</button>';
  return '<span id="pubip-line">Public <b>' + esc(p.ip) + '</b>' + (p.org ? ' <span class="dim">' + esc(p.org) + '</span>' : '') + '</span> <button type="button" class="linkbtn" id="pubip-check">Re-check</button>';
}
async function loadPubIp() {
  if (S.pubip || S.pubipBusy) return;
  S.pubipBusy = true;
  var btn0 = document.getElementById('pubip-check');
  var btnTxt = btn0 ? btn0.textContent : '';
  if (btn0) { btn0.textContent = 'Checking…'; btn0.disabled = true; }
  async function get(url, ms) {
    var c = new AbortController();
    var to = setTimeout(function () { c.abort(); }, ms);
    try {
      var r = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: c.signal });
      clearTimeout(to);
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { clearTimeout(to); return null; }
  }
  var j = await get('https://ipapi.co/json/', 6000);
  var info = null;
  if (j && j.ip) info = { ip: j.ip, org: [j.org, j.city].filter(Boolean).join(', ') };
  else {
    var k = await get('https://api.ipify.org?format=json', 6000);
    if (k && k.ip) info = { ip: k.ip, org: '' };
  }
  var el = document.getElementById('pubip-line');
  var btn1 = document.getElementById('pubip-check');
  if (!info) {
    S.pubipBusy = false;
    if (btn1) { btn1.textContent = btnTxt || 'Check public IP'; btn1.disabled = false; }
    if (el) {
      var lbl = btn1 ? btn1.textContent : 'Check public IP';
      el.textContent = 'Public IP check failed. Choose ' + lbl + ' to try again.';
    }
    return;
  }
  S.pubip = info;
  S.pubipBusy = false;
  if (btn1) { btn1.textContent = 'Re-check'; btn1.disabled = false; }
  if (el) el.innerHTML = 'Public <b>' + esc(info.ip) + '</b>' + (info.org ? ' <span class="dim">' + esc(info.org) + '</span>' : '');
}
function tabHelp() {
  var ispHtml = '<h2 class="sec"><span class="n">a</span> Report for ISP</h2><div class="panel">' +
    '<p class="dim" style="margin:0 0 8px">Collect key info from the console and send it to your ISP when something breaks.</p>' +
    '<h3 class="h-sub">Outage report template</h3>' +
    '<pre class="term" style="max-height:none">' + esc(ISP_REPORT) + '</pre>' +
    '<div class="toolbar"><button class="btn" id="isp-report-copy">Copy template</button></div><div class="msg" role="status" id="isp-report-msg"></div>' +
    '<p class="dim" style="font-size:12px;margin-top:10px">Attach the WAN status and optical RX from the System tab, plus Report for ISP in Help &gt; About.</p></div>';
  var supHtml = '<h2 class="sec"><span class="n">b</span> Support</h2><div class="panel"><div class="state left">' +
    (S.support
      ? '<p>Support page detected: <span class="mono">' + esc(S.support.path) + '</span>' + (S.support.title ? ' (' + esc(S.support.title) + ')' : '') + '.</p>' + stockLink(S.support.path, 'Open support page')
      : '<p>Support page not found at common paths (possibly carrier-custom).</p>' + stockLink('index.asp', 'Search in Stock UI')) +
    '</div></div>';
  var attrHtml = '<h2 class="sec"><span class="n">e</span> Attribution (' + ATTRIBUTIONS.length + ')</h2><div class="panel">' +
    '<p class="dim" style="font-size:13px;margin:0 0 8px">Rizki Fadhilah built this console from the open-source research below.</p>' +
    ATTRIBUTIONS.map(function (a) {
      return '<div class="attr"><a href="' + esc(a[1]) + '" target="_blank" rel="noopener">' + esc(a[0]) + '</a><span>' + esc(a[2]) + '</span></div>';
    }).join('') + '</div>';
  var aboutHtml = '<h2 class="sec"><span class="n">f</span> About</h2><div class="panel">' +
    kvHtml([['Console', 'v' + CONSOLE_VER], ['Target', 'HG8245H5 V5R019C00S105 (reference firmware)'], ['Author', 'Rizki Fadhilah (rizukidesz)'], ['License', 'MIT'], ['Privacy', 'Router data stays local. Public IP lookup via ipapi.co with ipify (api.ipify.org) fallback.']]) +
      '<p style="font-size:13px">Project: <a href="https://github.com/rizukidesz/huawei-hg8245h5-extension" target="_blank" rel="noopener">rizukidesz/huawei-hg8245h5-extension</a></p>' +
    '<p class="dim" style="font-size:13px">Tip: press Ctrl+K anywhere to open Find page.</p>' +
    '<div id="rel-note"></div>' +
    '<div id="srv-note"></div>' +
    '<div id="ota-note"></div>' +
    '<div class="toolbar"><button class="btn primary" id="diag-report">Report for ISP</button><button class="btn" id="snap-dl">Download snapshot</button><button class="btn" id="snap-copy">Copy snapshot</button><button class="btn danger" id="reset-saved">Reset saved data</button></div><div class="msg" role="status" id="snap-msg"></div><p class="dim" style="font-size:12px">Report: a status summary for your ISP. Snapshot: raw data without passwords for debugging.</p></div>';
  var labHtml = '<h2 class="sec"><span class="n">c</span> Lab endpoint</h2><div class="panel">' +
    '<p class="dim" style="font-size:13px;margin:0 0 8px">Scan hidden pages with the active session (GET only, safe). Click Dump on each data row and include the dumps when reporting an issue.</p>' +
    '<div class="toolbar"><button class="btn primary" id="lab-run">Start scan (' + LAB_PATHS.length + ' path' + (LAB_PATHS.length === 1 ? '' : 's') + ')</button><button class="btn" id="lab-copy">Copy report</button></div>' +
    '<div class="msg" role="status" id="lab-msg"></div>' +
    '<div style="overflow-x:auto"><table class="grid" aria-label="Lab endpoints"><thead><tr><th>Path</th><th>Status</th><th>Bytes</th><th>Info</th><th></th></tr></thead><tbody id="lab-rows">' + labRowsHtml() + '</tbody></table></div></div>';
  var expertHtml = '<h2 class="sec"><span class="n">d</span> Expert mode</h2><div class="panel">' +
    '<p style="font-size:14px"><b>Official Telnet:</b> sign in as telecomadmin, open Advanced &gt; Security &gt; Device Access Control, New, allow Telnet from LAN. Verify: <span class="mono">telnet ' + esc(ROUTER_HOST) + '</span> then the Huawei Home Gateway banner. Turn Telnet off after use. Never allow it from WAN.</p>' +
    '<p style="font-size:14px"><b>Ping from router:</b> in the Stock UI under Maintenance (Target + WAN + Start).</p>' +
    '<div class="warnbox">Do not factory reset (physical button, restore menu, node reset): it wipes the PPPoE/VLAN config, internet stays down until reprovisioning.</div></div>';
  return ispHtml + supHtml + labHtml + expertHtml + attrHtml + aboutHtml;
}

function navIsOpen(k) {
  if (S.navOpen[k] !== undefined) return !!S.navOpen[k];
  return S.tab === k;
}
function navSave() {
  try { localStorage.setItem('hgconsole-nav', JSON.stringify(S.navOpen)); } catch (e) {}
}
function subBtnsHtml(k) {
  var subs = SUBS[k];
  if (!subs || S.tab !== k || !navIsOpen(k)) return '';
  var cur = S.sub[k] || subs[0][0];
  var subLabel = (TABS.filter(function (t) { return t[0] === k; })[0] || [])[1] || k;
  return '<div class="s-subs" role="group" aria-label="Subpages: ' + esc(subLabel) + '">' + subs.map(function (s) {
    return '<button class="sub-btn" data-sub="' + k + ':' + s[0] + '" aria-current="' + (cur === s[0]) + '">' + esc(s[1]) + '</button>';
  }).join('') + '</div>';
}
var ADMIN_GATED = ['Config file', 'Firewall', 'Time (SNTP)', 'ARP ping', 'ONT Auth'];
function isLimited() { return !!(S.role && S.role.type === '1'); }
function roleLabel() {
  if (!S.role) return 'Unknown';
  if (S.role.type === '0') return S.role.user + ' · Super-admin';
  if (S.role.type === '1') return S.role.user + ' · Limited';
  return S.role.user;
}
async function loadRole() {
  var myGen = S.tabGen || 0;
  try {
    var r = parseRole(await apiText('index.asp'));
    if (r && (!S.role || S.role.user !== r.user)) {
      S.role = r; S.telnetPw = '';
      if (S.tabGen !== myGen && S.tabGen) return;
      snapTab(S.tab); render(); restoreTab(S.tab);
    } else if (r) {
      S.role = r;
    }
  } catch (e) { if (e && e.expired) return boot(true); }
}
function serverBase() {
  return 'http://127.0.0.1:18745';
}
function srvVerNoteHtml() {
  if (S.contentOutdated && S.manifestVer) return '<div class="msg err" role="status">Console content v' + esc(CONSOLE_VER) + ' is outdated (extension v' + esc(S.manifestVer) + '). Reload this page in the browser.</div>';
  if (!S.serverVerBad) return '';
  return '<div class="msg err" role="status">Local server version ' + esc(S.serverVerBad) + ' does not match console ' + esc(CONSOLE_VER) + '. Stop run.cmd (Ctrl+C), then double-click it again, or reload this page.</div>';
}
var serverVerOk = false;
async function checkServerVer() {
  if (serverVerOk) return;
  if (typeof location !== 'undefined' && location.protocol === 'https:') return;
  if (offlineNow()) return;
  try {
    var r = await fetchT(serverBase() + '/', { cache: 'no-store' }, 5000);
    if (!r.ok) return;
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!j || j.ok !== true) return;
    if (j.version && j.version !== CONSOLE_VER) {
      S.serverVerBad = j.version;
      S.contentOutdated = false;
      S.manifestVer = null;
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
          var mv = chrome.runtime.getManifest().version;
          if (mv) {
            S.manifestVer = mv;
            if (mv !== CONSOLE_VER) S.contentOutdated = (j.version === mv);
          }
        }
      } catch (e) {}
      var n1 = document.getElementById('srv-ver-note');
      if (n1) n1.innerHTML = srvVerNoteHtml();
      var n2 = document.getElementById('srv-ver-note-super');
      if (n2) n2.innerHTML = srvVerNoteHtml();
    } else {
      serverVerOk = true;
      S.serverVerBad = null;
      S.contentOutdated = false;
      S.manifestVer = null;
      var c1 = document.getElementById('srv-ver-note');
      if (c1) c1.innerHTML = '';
      var c2 = document.getElementById('srv-ver-note-super');
      if (c2) c2.innerHTML = '';
    }
  } catch (e) {}
}
function isNewerVer(tag, cur) {
  var a = String(tag).split('.'), b = String(cur).split('.');
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    var x = parseInt(a[i], 10) || 0, y = parseInt(b[i], 10) || 0;
    if (x !== y) return x > y;
  }
  return false;
}
var GH_REPO_URL = 'https://github.com/rizukidesz/huawei-hg8245h5-extension';
function relBannerHtml(tag) {
  return '<div class="msg ok" role="status">Console v' + esc(tag) + ' is available. <a href="' + GH_REPO_URL + '/releases/tag/v' + esc(tag) + '" target="_blank" rel="noopener">Download it from the project Releases page.</a></div>';
}
function bridgeUpdate(op, ms) {
  if (typeof location !== 'undefined' && location.protocol === 'https:') return Promise.resolve(null);
  if (offlineNow()) return Promise.resolve(null);
  return fetchT(serverBase() + '/update', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op }) }, ms || 20000).then(function (r) {
    if (r.status === 429) return { ok: false, error: 'Local server is busy' };
    if (!r.ok) return null;
    return r.json().then(function (j) { return j && typeof j === 'object' ? j : null; }, function () { return null; });
  }, function () { return null; });
}
function srvStagedHtml(staged) {
  return '<div class="msg ok" role="status">Server update: staged ' + esc(staged) + ', restart run.cmd.</div>';
}
var srvStageTag = null;
function paintSrvBox(staged, showBtn) {
  var box = document.getElementById('srv-note');
  if (!box) return;
  var html = '<div id="srv-staged">' + (staged ? srvStagedHtml(staged) : '') + '</div>';
  if (showBtn) html += '<div class="toolbar"><button class="btn" id="stage-srv">Stage server update</button></div><div class="msg" role="status" id="stage-msg"></div>';
  box.innerHTML = html;
  srvCache = html;
  bindStageBtn();
}
function bindStageBtn() {
  var b = document.getElementById('stage-srv');
  if (b && srvStageTag) b.addEventListener('click', function () { onStageServer(srvStageTag); });
}
async function onStageServer(tag) {
  var msg = document.getElementById('stage-msg'), btn = document.getElementById('stage-srv');
  if (!confirm('Download and stage server ' + tag + '? Restart run.cmd after.')) return;
  if (btn) btn.disabled = true;
  if (msg) { msg.className = 'msg'; msg.textContent = 'Staging server ' + tag + '…'; }
  var j = await bridgeUpdate('apply', 60000);
  if (btn) btn.disabled = false;
  if (!msg) return;
  if (j && j.ok === true && typeof j.staged === 'string') {
    msg.className = 'msg ok';
    msg.textContent = 'Server ' + j.staged + ' staged. Restart run.cmd to use it.';
    var line = document.getElementById('srv-staged');
    if (line) line.innerHTML = srvStagedHtml(j.staged);
    var box = document.getElementById('srv-note');
    if (box) srvCache = box.innerHTML;
  } else {
    var err = j && typeof j.error === 'string' ? j.error : 'Local server unreachable. Make sure run.cmd is running.';
    msg.className = 'msg err';
    msg.textContent = 'Could not stage server update (' + err + '). Try again.';
  }
}
var relCache = null, srvCache = null;
async function checkRelease() {
  var box = document.getElementById('rel-note');
  if (!box) return;
  if (relCache !== null) {
    if (relCache) box.innerHTML = relCache;
    var sb = document.getElementById('srv-note');
    if (sb && srvCache) sb.innerHTML = srvCache;
    bindStageBtn();
    return;
  }
  var upd = await bridgeUpdate('check', 20000);
  if (upd && upd.ok === true) {
    var tag = typeof upd.latest === 'string' ? upd.latest.replace(/^v/, '') : '';
    var cur = typeof upd.current === 'string' ? upd.current : '';
    if (tag && isNewerVer(tag, CONSOLE_VER)) {
      relCache = relBannerHtml(tag);
      box.innerHTML = relCache;
    } else {
      relCache = '';
    }
    srvStageTag = (tag && cur && isNewerVer(tag, cur)) ? tag : null;
    paintSrvBox(typeof upd.staged === 'string' ? upd.staged : null, !!srvStageTag);
    return;
  }
  if (upd && typeof upd.staged === 'string') {
    srvStageTag = null;
    paintSrvBox(upd.staged, false);
  } else {
    srvCache = '';
  }
  try {
    var res = await fetchT('https://api.github.com/repos/rizukidesz/huawei-hg8245h5-extension/releases/latest', { cache: 'no-store' }, 8000);
    if (!res.ok) { console.warn('release check fallback failed'); return; }
    var j = await res.json();
    var dtag = j && typeof j.tag_name === 'string' ? j.tag_name.replace(/^v/, '') : '';
    if (dtag && isNewerVer(dtag, CONSOLE_VER)) {
      relCache = relBannerHtml(dtag);
      box.innerHTML = relCache;
    } else {
      relCache = '';
    }
  } catch (e) { console.warn('release check fallback failed'); }
}
var OTA_URL = GH_REPO_URL + '/releases/latest/download/ota.json';
var OTA_TTL_MS = 24 * 60 * 60 * 1000;
function otaIsPrivateHost(h) {
  h = String(h || '').toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '[::1]') return true;
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  var o = m.slice(1).map(Number);
  if (o.some(function (x) { return x > 255; })) return false;
  return (o[0] === 192 && o[1] === 168) || o[0] === 10 ||
    (o[0] === 172 && o[1] >= 16 && o[1] <= 31) ||
    (o[0] === 127 && o[1] === 0 && o[2] === 0 && o[3] === 1);
}
function otaValidPrivateOrigin(o) {
  var u;
  try {
    u = new URL(o);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!otaIsPrivateHost(u.hostname)) return null;
  } catch (e) { return null; }
  return u.origin;
}
function otaValidateNotice(n) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) return null;
  if (typeof n.id !== 'string' || !n.id || n.id.length > 64) return null;
  if (typeof n.text !== 'string' || !n.text || n.text.length > 140) return null;
  var url = null;
  if (n.url !== undefined && n.url !== null) {
    if (typeof n.url !== 'string') return null;
    var u;
    try { u = new URL(n.url); } catch (e) { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    url = u.href;
  }
  return { id: n.id, text: n.text, url: url };
}
// Mirrors shared/ota-check.js validateOta; keep both in sync.
function otaValidate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.v !== 1) return null;
  if (!Array.isArray(data.presets) || data.presets.length < 1 || data.presets.length > 50) return null;
  if (!Array.isArray(data.notices) || data.notices.length > 5) return null;
  var presets = [], notices = [], i, good;
  for (i = 0; i < data.presets.length; i++) {
    if (typeof data.presets[i] !== 'string') return null;
    good = otaValidPrivateOrigin(data.presets[i]);
    if (!good) return null;
    if (presets.indexOf(good) < 0) presets.push(good);
  }
  for (i = 0; i < data.notices.length; i++) {
    good = otaValidateNotice(data.notices[i]);
    if (!good) return null;
    notices.push(good);
  }
  return { presets: presets, notices: notices };
}
function otaReadCache() {
  var raw = null, at = 0;
  try {
    raw = localStorage.getItem('hgconsole-ota');
    at = parseInt(localStorage.getItem('hgconsole-ota-at') || '', 10) || 0;
  } catch (e) { return null; }
  if (!raw || !at) return null;
  var data = null;
  try { data = JSON.parse(raw); } catch (e) { return null; }
  var good = otaValidate(data);
  if (!good) return null;
  return { data: good, at: at };
}
function otaWriteCache(data) {
  try {
    localStorage.setItem('hgconsole-ota', JSON.stringify(data));
    localStorage.setItem('hgconsole-ota-at', String(Date.now()));
  } catch (e) {}
}
function otaWriteStore(data, at) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ otaSuggested: { presets: data.presets, at: (typeof at === 'number' && at) ? at : Date.now() } });
    }
  } catch (e) {}
}
function otaNoticesHtml(notices) {
  var html = '<h3 class="h-sub">Notices</h3>';
  notices.slice(0, 5).forEach(function (n) {
    html += '<p>' + esc(n.text) + (n.url ? ' <a href="' + esc(n.url) + '" target="_blank" rel="noopener">More info</a>' : '') + '</p>';
  });
  return html;
}
var otaTried = false, otaCache = null;
async function otaRender() {
  var box = document.getElementById('ota-note');
  if (!box) return;
  if (otaCache !== null) { if (otaCache) box.innerHTML = otaCache; return; }
  var cached = otaReadCache();
  if (cached && cached.at <= Date.now() && Date.now() - cached.at < OTA_TTL_MS) {
    otaWriteStore(cached.data, cached.at);
    otaCache = cached.data.notices.length ? otaNoticesHtml(cached.data.notices) : '';
    if (otaCache) box.innerHTML = otaCache;
    return;
  }
  if (otaTried || offlineNow()) return;
  otaTried = true;
  try {
    var res = await fetchT(OTA_URL, { cache: 'no-store' }, 8000);
    if (!res.ok) { console.warn('ota fetch failed'); return; }
    var len = parseInt(res.headers.get('content-length') || '', 10);
    // Missing length is rejected like an oversize one.
    if (!len || len > 65536) return;
    var txt = await res.text();
    if (txt.length > 65536) return;
    var good = null;
    try { good = otaValidate(JSON.parse(txt)); } catch (e) { return; }
    if (!good) return;
    otaWriteCache(good);
    otaWriteStore(good);
    otaCache = good.notices.length ? otaNoticesHtml(good.notices) : '';
    if (otaCache) {
      var live = document.getElementById('ota-note');
      if (live) live.innerHTML = otaCache;
    }
  } catch (e) { console.warn('ota fetch failed'); }
}
var CLI_QUICK = [['Version', 'display version'], ['System', 'display sysinfo'], ['CPU', 'display cpu info'], ['Memory', 'display memory info'], ['Optics', 'display optic'], ['WiFi clients', 'display wifi associate'], ['Signal', 'display wlan stainfo'], ['Neighbors', 'display wifi neighbor'], ['SN', 'display sn'], ['Device info', 'display deviceInfo'], ['ONU', 'display onu info'], ['Optical mode', 'display optmode'], ['Board temp', 'display board-temperatures']];
async function telnetRun(cmd) {
  if (typeof location !== 'undefined' && location.protocol === 'https:') {
    return { ok: false, code: 'https-blocked', error: 'Local server needs the router page over HTTP, not HTTPS.' };
  }
  var res;
  try {
    res = await fetchT(serverBase() + '/telnet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cmd: cmd, password: S.telnetPw, host: location.hostname }) }, 50000);
  } catch (e) { throw new Error('bridge-down'); }
  if (!res.ok && res.status === 404) throw new Error('bridge-old');
  var j = null;
  try { j = await res.json(); } catch (e) {}
  if (!j) throw new Error('bridge-down');
  return j;
}
function bridgeOldMsg(e) { return e && e.message === 'bridge-old' ? 'Local server is outdated. Stop run.cmd (Ctrl+C), then double-click it again.' : 'Local server unreachable. Make sure run.cmd is running.'; }
function bridgeErr(raw) {
  var m = String(raw == null ? '' : raw);
  if (m === 'Too many wrong passwords. Try again in 10 minutes.') return m;
  if (m.indexOf('telnet: ') === 0) return 'Telnet connection failed (' + m.slice(8) + '). Turn on Telnet LAN in Device Access Control, then try again.';
  if (m === 'telnet connection dropped') return 'Telnet connection dropped. Try again.';
  if (m === 'login timeout') return 'Router login timed out. Check the root password and try again.';
  if (m === 'login prompt did not appear') return 'No login prompt from the router. Check Telnet LAN and try again.';
  if (m === 'bridge timeout (45 s)') return 'Command timed out after 45 seconds. Try again.';
  if (m === 'bridge busy. Try again shortly.') return 'Local server is busy. Wait a moment, then try again.';
  if (m === 'wrong root password') return 'Wrong root password. Check the password and try again.';
  if (m === 'Command rejected (display commands only)') return 'That command is not allowed. Only display commands can run.';
  if (m.indexOf('Port 23 unreachable') === 0) return m;
  return 'Local server error (' + m + '). Restart run.cmd and try again.';
}
async function onCliRun(cmd) {
  var msg = document.getElementById('cli-msg'), out = document.getElementById('cli-out');
  if (!msg || !out) return;
  if (!S.telnetPw) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Enter the root password first.'; return; }
  if (S.wapBusy) { msg.className = 'msg'; msg.textContent = 'Already running…'; return; }
  S.wapBusy = true;
  var runBtn = document.getElementById('cli-run');
  if (runBtn) runBtn.disabled = true;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Running ' + cmd + '…'; out.style.display = 'none';
  var cp0 = document.getElementById('cli-copy'); if (cp0) cp0.style.display = 'none';
  try {
    var r = await telnetRun(cmd);
    msg = document.getElementById('cli-msg') || msg; out = document.getElementById('cli-out') || out;
    if (!msg.isConnected || !out.isConnected) { awayNote('super', !r.ok); return; }
    if (r.ok) {
      out.textContent = r.output || '(empty)';
      out.style.display = '';
      var cp = document.getElementById('cli-copy'); if (cp) cp.style.display = '';
      var outLen = (r.output || '').length;
      msg.className = 'msg ok'; msg.textContent = 'OK (' + outLen + ' byte' + (outLen === 1 ? '' : 's') + ').';
    } else { msg.className = 'msg err'; msg.textContent = r.error ? bridgeErr(r.error) : 'Command failed. Check that run.cmd is running, then try again.'; }
  } catch (e) {
    msg = document.getElementById('cli-msg') || msg;
    if (!msg.isConnected) { awayNote('super', true); return; }
    msg.className = 'msg err'; msg.textContent = bridgeOldMsg(e);
  } finally {
    S.wapBusy = false;
    var rb = document.getElementById('cli-run');
    if (rb) rb.disabled = false;
  }
}
async function onSignalLoad() {
  var msg = document.getElementById('signal-msg'), out = document.getElementById('signal-out');
  if (!msg || !out) return;
  if (!S.telnetPw) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Enter the root password in the WAP CLI section first.'; return; }
  if (S.wapBusy) { msg.className = 'msg'; msg.textContent = 'Already running…'; return; }
  S.wapBusy = true;
  var sigBtn = document.getElementById('signal-load');
  if (sigBtn) sigBtn.disabled = true;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Reading signal via Telnet…'; out.innerHTML = '';
  try {
    var r = await telnetRun('display wlan stainfo');
    msg = document.getElementById('signal-msg') || msg; out = document.getElementById('signal-out') || out;
    if (!msg.isConnected || !out.isConnected) { awayNote('super', !r.ok); return; }
    if (!r.ok) { msg.className = 'msg err'; msg.textContent = r.error ? bridgeErr(r.error) : 'Command failed. Check that run.cmd is running, then try again.'; return; }
    var rows = parseStainfo(r.output);
    if (!rows.length) { msg.className = 'msg err'; msg.textContent = 'No STA data read. Try again.'; return; }
    out.innerHTML = '<div style="overflow-x:auto"><table class="grid" aria-label="WiFi signal"><thead><tr><th>MAC</th><th>SSID</th><th>Band</th><th>RSSI</th><th>Quality</th><th>Tx</th></tr></thead><tbody>' +
      rows.map(function (s) {
        return '<tr><td data-h="MAC" class="mono">' + esc(s.mac) + '</td><td data-h="SSID">' + esc(s.ssid) + '</td><td data-h="Band" class="mono">' + esc(s.band) + '</td><td data-h="RSSI" class="mono">' + esc(s.rssi) + '</td><td data-h="Quality" class="mono">' + esc(s.quality) + '</td><td data-h="Tx" class="mono">' + esc(s.tx) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    msg.className = 'msg ok'; msg.textContent = (rows.length === 1 ? '1 device found, strongest first.' : rows.length + ' devices found, strongest first.');
  } catch (e) {
    msg = document.getElementById('signal-msg') || msg;
    if (!msg.isConnected) { awayNote('super', true); return; }
    msg.className = 'msg err'; msg.textContent = bridgeOldMsg(e);
  } finally {
    S.wapBusy = false;
    var sb = document.getElementById('signal-load');
    if (sb) sb.disabled = false;
  }
}
function tabSuper() {
  var rl = S.role ? esc(S.role.user) + ' · ' + (S.role.type === '0' ? 'Super-admin' : (S.role.type === '1' ? 'Limited' : '?')) : 'Unknown';
  var cli = '<h2 class="sec"><span class="n">a</span>WAP CLI</h2><div class="panel">' +
    '<p class="dim" style="margin-top:0">Web: <b>' + rl + '</b> · ' + stockLink('html/ssmp/accoutcfg/account.asp', 'Change password (Stock UI)') + '</p>' +
    '<p class="dim">display commands (read-only) via the Local server to root Telnet. The password stays in this tab only and is not stored.</p>' +
    '<p class="dim" style="font-size:12px">Output may include identifiers like the serial. Do not share screenshots.</p>' +
    '<div class="formline"><div class="field"><label for="cli-pw">Root password</label><input id="cli-pw" type="password" autocomplete="new-password" name="hgconsole-new-rootpw" value="' + esc(S.telnetPw) + '"></div></div>' +
    '<p class="dim" style="font-size:12px;margin:0 0 8px">Not the Support/Admin web UI password. This is the root Telnet account password. Forgot it? System &gt; Config &gt; Audit from router.</p>' +
    '<div class="toolbar" role="group" aria-label="Quick commands">' + CLI_QUICK.map(function (q, i) { return '<button class="btn small" data-cli="' + i + '">' + esc(q[0]) + '</button>'; }).join('') + '</div>' +
    '<div class="formline"><div class="field" style="flex:1"><label for="cli-cmd">Custom command (display …)</label><input id="cli-cmd" type="text" autocomplete="off" spellcheck="false" placeholder="display …"></div><button class="btn primary" id="cli-run">Run</button></div>' +
    '<div class="msg" role="status" id="cli-msg"></div><pre class="term" id="cli-out" style="display:none"></pre><div class="toolbar"><button class="btn small" id="cli-copy" style="display:none">Copy output</button></div></div>';
  var sig = '<h2 class="sec"><span class="n">b</span>WiFi signal</h2><div class="panel">' +
    '<p class="dim" style="margin-top:0">Per-device RSSI from Telnet (not available over the web).</p>' +
    '<div class="toolbar"><button class="btn primary" id="signal-load">Load signal</button></div><div class="msg" role="status" id="signal-msg"></div><div id="signal-out"></div></div>';
  return '<div id="srv-ver-note-super">' + srvVerNoteHtml() + '</div>' + cli + sig;
}
