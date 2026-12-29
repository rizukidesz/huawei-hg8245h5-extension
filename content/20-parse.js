// HG8245H5 Console content 20-parse.js: string and JS arg utils, ASP page parsers, config XML helpers.
// Part 2 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function $(sel, root) { return (root || document).querySelector(sel); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function plainObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function stockLink(path, label) {
  return '<a class="btn" href="/' + esc(path) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
}

// ==PARSERS-START==
function stripBom(s) { return String(s).replace(/^﻿/, ''); }
function decodeHex(s) {
  return String(s).replace(/(?:\\x[0-9a-fA-F]{2})+/g, function (seq) {
    var bytes = seq.match(/\\x([0-9a-fA-F]{2})/g).map(function (x) { return parseInt(x.slice(2), 16); });
    try { return new TextDecoder('utf-8').decode(new Uint8Array(bytes)); }
    catch (e) { return seq; }
  });
}
function unescapeHtml(s) {
  return String(s).replace(/&(amp|lt|gt|quot|apos|nbsp|#(\d+)|#x([0-9a-fA-F]+));/g, function (_, n, d, x) {
    if (d) return String.fromCharCode(parseInt(d, 10));
    if (x) return String.fromCharCode(parseInt(x, 16));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n] || _;
  });
}
function cleanArg(s) { return decodeHex(unescapeHtml(s)); }
function splitJsArgs(s) {
  s = s || '';
  var out = [], cur = '', qc = null, bs = false;
  for (var i = 0; i < s.length; i++) {
    var c = s[i];
    if (qc) {
      if (bs) { cur += c; bs = false; }
      else if (c === '\\') { cur += c; bs = true; }
      else if (c === qc) { qc = null; cur += c; }
      else { cur += c; }
    } else {
      if (c === '"' || c === "'") { qc = c; cur += c; }
      else if (c === ',') { out.push(cur.trim()); cur = ''; }
      else { cur += c; }
    }
  }
  if (cur.trim() !== '' || s.slice(-1) === ',') out.push(cur.trim());
  return out.map(function (a) {
    if (a.length >= 2 && (a[0] === '"' || a[0] === "'") && a.slice(-1) === a[0]) {
      return a.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    }
    return a;
  });
}
function extractCalls(src, name) {
  src = src || '';
  var out = [], tag = 'new ' + name + '(', at = 0;
  while (true) {
    var i = src.indexOf(tag, at);
    if (i < 0) break;
    var j = i + tag.length, depth = 1, qc = null, bs = false;
    while (j < src.length && depth > 0) {
      var c = src[j];
      if (qc) {
        if (bs) bs = false;
        else if (c === '\\') bs = true;
        else if (c === qc) qc = null;
      } else {
        if (c === '"' || c === "'") qc = c;
        else if (c === '(') depth++;
        else if (c === ')') depth--;
      }
      j++;
    }
    if (depth > 0) { at = i + tag.length; continue; }
    out.push(src.slice(i + tag.length, j - 1));
    at = j;
  }
  return out;
}
function callArgs(src, name) {
  return extractCalls(src, name).map(function (body) {
    return splitJsArgs(body).map(cleanArg);
  });
}
function jsVar(src, name) {
  var re = new RegExp("var " + name + "\\s*=\\s*(?:'([^']*)'|\"([^\"]*)\"|([^;\\s]+))", "g");
  var s = src || '', m, last = '';
  while ((m = re.exec(s)) !== null) {
    last = m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : (m[3] || ''));
  }
  return last;
}
var WAN_SERVICES = ['INTERNET', 'VOICE', 'IPTV', 'MANAGEMENT', 'TR069', 'MOBILE BACKUP'];
function wanService(a, indexed) {
  if (WAN_SERVICES.indexOf(indexed) >= 0) return indexed;
  for (var i = 0; i < a.length; i++) {
    if (WAN_SERVICES.indexOf(a[i]) >= 0) return a[i];
  }
  var pool = [indexed].concat(a).join(' ');
  var m = /_(INTERNET|VOICE|IPTV|TR069|MANAGEMENT)_/.exec(pool) || /^(INTERNET|VOICE|IPTV|TR069|MANAGEMENT)_/.exec(pool);
  if (m) return m[1];
  return 'UNKNOWN';
}
function parseDevices(src) {
  var calls = callArgs(src, 'USERDeviceNew');
  if (!calls.length) calls = callArgs(src, 'USERDevice');
  var out = [];
  calls.forEach(function (a) {
    if (a.length < 10) return;
    var mac = normMac(a[2]);
    if (!mac) return;
    var host = a[9] || '', alias = a[13] || '';
    var online = String(a[6] || '').toLowerCase() === 'online';
    var link = a[7] || '';
    out.push({
      ip: normIp(a[1]), mac: mac, port: a[3] || '', link: link,
      online: online, wifi: /wifi|ssid|wlan|wl[01]/i.test(link + ' ' + (a[3] || '')),
      name: alias || (host && host !== '--' ? host : mac)
    });
  });
  var idx = {}, ded = [];
  out.forEach(function (d) {
    if (!Object.prototype.hasOwnProperty.call(idx, d.mac)) { idx[d.mac] = ded.length; ded.push(d); }
    else if (d.online && !ded[idx[d.mac]].online) ded[idx[d.mac]] = d;
  });
  return ded;
}
function parseDevStats(src) {
  // shortcut: duration arithmetic assumes mm:ss tail; needs firmware sample to confirm hour layout
  var map = {};
  callArgs(src, 'USERDev').forEach(function (a) {
    if (a.length < 12) return;
    var mac = normMac(a[2]);
    if (!mac) return;
    var online = String(a[6] || '').toLowerCase() === 'online';
    var rssi = parseInt(a[10], 10), rate = parseInt(a[11], 10);
    var parts = String(a[8] || '').split(':');
    var minutes = parts.length >= 2
      ? (parseInt(parts[parts.length - 2], 10) || 0) * 60 + (parseInt(parts[parts.length - 1], 10) || 0)
      : (parseInt(parts[0], 10) || 0);
    map[mac] = {
      rssi: online && rssi ? rssi : null,
      rate: online && rate ? rate : null,
      minutes: minutes, port: a[3] || ''
    };
  });
  return map;
}
function parseWlan(src) {
  var keys = {};
  callArgs(src, 'stPreSharedKey').forEach(function (a) {
    if (a.length >= 2 && a[0] && a[1]) keys[a[0]] = a[1];
  });
  var out = [];
  callArgs(src, 'stWlan').forEach(function (a) {
    if (a.length < 8) return;
    var domain = a[0] || '';
    if (domain.indexOf('WLANConfiguration.') < 0) return;
    var partial = a.length < 24;
    var beacon = a[7] || '', auth = a[17] || '', enc = a[16] || '';
    if (beacon === '11i') { auth = a[15] || ''; enc = a[14] || ''; }
    else if (beacon === 'WPA') { auth = a[13] || ''; enc = a[12] || ''; }
    var inst = String(domain).split('.').pop();
    // WLAN instance convention: .1 is 2.4 GHz, .2 is 5 GHz; else guess from the interface name.
    var band = inst === '2' ? '5G' : inst === '1' ? '2.4G' : (/\.2$/.test(a[23] || '') || /wl1|5[gG]/i.test(a[1] || '') ? '5G' : '2.4G');
    var pw = keys[domain + '.PreSharedKey.1'] || '';
    var masked = /^\*+$/.test(pw);
    out.push({
      domain: domain, instance: domain.split('.').pop(), partial: partial,
      band: band, ifName: a[1] || '', enabled: a[2] === '1', ssid: normSsid(a[3]),
      advertised: a[4] === '1', deviceNum: a[5] || '', wmm: a[6] || '',
      beaconType: beacon, authMode: auth, encModes: enc,
      rekey: a[18] || '', password: masked ? '' : pw, masked: masked
    });
  });
  var seen = {}, ded = [];
  out.forEach(function (r) {
    if (!seen[r.domain]) { seen[r.domain] = r; ded.push(r); }
    else if (!seen[r.domain].password && r.password) {
      var i = ded.indexOf(seen[r.domain]);
      seen[r.domain] = r;
      ded[i] = r;
    }
  });
  return ded;
}
function canonWanStatus(s) {
  var t = String(s || '').trim();
  if (/^connected$/i.test(t)) return 'Connected';
  if (/^disconnected$/i.test(t)) return 'Disconnected';
  if (/^connecting$/i.test(t)) return 'Connecting';
  if (/^up$/i.test(t)) return 'Up';
  if (/^down$/i.test(t)) return 'Down';
  if (/^enabled$/i.test(t)) return 'Enabled';
  if (/^disabled$/i.test(t)) return 'Disabled';
  return t || 'Unknown';
}
function wanIpOk(v) { return !v || v === '-' || v === 'N/A' || validIp(v); }
function wanUp(s) { return /^(Connected|Up)$/i.test(String(s || '').trim()); }
function normMac(s) { return String(s || '').trim().replace(/-/g, ':').toUpperCase(); }
function normIp(s) {
  var t = String(s == null ? '' : s).trim();
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(t);
  if (!m) return t;
  return m.slice(1).map(function (o) { return String(parseInt(o, 10)); }).join('.');
}
function normSsid(s) { return String(s == null ? '' : s).trim(); }
function normInt(s) {
  var t = String(s == null ? '' : s).trim();
  if (!/^-?\d+$/.test(t)) return t;
  return String(parseInt(t, 10));
}
function wifiAuthKind(r) {
  var bcn = (r && r.beaconType) || '', auth = (r && r.authMode) || '', enc = (r && r.encModes) || '';
  if (/11i|WPA/i.test(bcn)) return 'wpa';
  if (/WEP|Basic/i.test(bcn + ' ' + auth + ' ' + enc)) return 'wep';
  return 'open';
}
function logTs(l) {
  var m = /(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/.exec(String(l || ''));
  return m ? m[1] : String(l || '').slice(0, 40);
}
function maskWiderThan24(mask) {
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(mask || '').trim());
  if (!m) return false;
  var bits = m.slice(1).map(Number);
  if (bits.some(function (x) { return x > 255; })) return false;
  var n = ((bits[0] << 24) | (bits[1] << 16) | (bits[2] << 8) | bits[3]) >>> 0;
  var prefix = 0;
  for (var i = 31; i >= 0; i--) {
    if ((n >>> i) & 1) prefix++;
    else break;
  }
  var expect = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  if (n !== expect) return false;
  return prefix < 24;
}
function parseWan(src) {
  var out = [];
  function shift(a) {
    if (/^(Connected|Disconnected|Connecting|Down|Up|Disabled|Enabled)\b/i.test(a[3] || '')) return 0;
    if (/^(Connected|Disconnected|Connecting|Down|Up|Disabled|Enabled)\b/i.test(a[5] || '')) return 2;
    return 0;
  }
  callArgs(src, 'WanPPP').forEach(function (a) {
    if (a.length < 24) return;
    var s = shift(a);
    var ips = a.filter(function (v) {
      return validIp(v) && v !== '0.0.0.0' && v.indexOf('255.') !== 0;
    });
    var user = null;
    a.forEach(function (v) { if (v.indexOf('@') >= 0) user = v; });
    var up = parseInt(a[38 + s], 10);
    var ePpp = {
      domain: a[0] || '', service: wanService(a, a[25 + s]), type: 'PPPoE',
      status: canonWanStatus(a[3 + s]), name: a[6 + s] || '', link: a[10 + s] || '',
      connType: a[11 + s] || '', ip: a[12 + s] || '', gateway: a[13 + s] || '',
      nat: a[14 + s] || '', dns: (a[16 + s] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean),
      vlan: a[21 + s] || '', mtu: a[35 + s] || '', ac: a[36 + s] || '',
      uptime: isNaN(up) ? null : up, reason: a[4 + s] || '',
      addresses: ips, pppoe: user
    };
    if (!wanIpOk(ePpp.ip)) return;
    if (!wanIpOk(ePpp.gateway)) return;
    out.push(ePpp);
  });
  callArgs(src, 'WanIP').forEach(function (a) {
    if (a.length < 24) return;
    var s = shift(a);
    var ips = a.filter(function (v) {
      return validIp(v) && v !== '0.0.0.0' && v.indexOf('255.') !== 0;
    });
    var user = null;
    a.forEach(function (v) { if (v.indexOf('@') >= 0) user = v; });
    var up = parseInt(a[41 + s], 10);
    var eIp = {
      domain: a[0] || '', service: wanService(a, a[24 + s]), type: 'IP',
      status: canonWanStatus(a[3 + s]), name: a[6 + s] || '', link: a[10 + s] || '',
      connType: a[11 + s] || '', addrType: a[12 + s] || '', ip: a[13 + s] || '',
      mask: a[14 + s] || '', gateway: a[15 + s] || '', nat: a[16 + s] || '',
      dns: (a[18 + s] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean),
      vlan: a[19 + s] || '', mtu: a[33 + s] || '', ac: '',
      uptime: isNaN(up) ? null : up, reason: a[4 + s] || '',
      addresses: ips, pppoe: user
    };
    if (!wanIpOk(eIp.ip)) return;
    if (!wanIpOk(eIp.gateway)) return;
    if (!wanIpOk(eIp.mask)) return;
    out.push(eIp);
  });
  return out;
}
function parseWanStats(src) {
  var best = null, bestSum = -1;
  callArgs(src, 'WANStats').forEach(function (a) {
    if (a.length < 9) return;
    var up = parseInt(a[2], 10) || 0, down = parseInt(a[6], 10) || 0;
    if (up + down > bestSum) { bestSum = up + down; best = { up: up, down: down }; }
  });
  return best;
}
function parseOptic(src) {
  var o = { status: '', tx: '', rx: '', volt: '', temp: '', bias: '', vendor: '', serial: '', date: '', txwl: '', rxwl: '', range: '', los: '', linkTime: '', ponTx: null, ponRx: null };
  var calls = callArgs(src, 'stOpticInfo');
  if (calls.length && calls[0].length >= 6) {
    var a = calls[0];
    var v1raw = a[1] || '';
    var v1 = (v1raw === '-' || v1raw === 'N/A') ? '' : v1raw;
    var gen2 = a.length >= 16 && (!/^-?\d/.test(v1) && /[a-zA-Z]/.test(v1));
    var i = gen2 ? 1 : 0;
    if (gen2) o.status = (a[1] || '').trim();
    o.tx = (a[i + 1] || '').trim(); o.rx = (a[i + 2] || '').trim();
    o.volt = (a[i + 3] || '').trim(); o.temp = (a[i + 4] || '').trim();
    o.bias = (a[i + 5] || '').trim();
    o.vendor = (a[i + 8] || '').trim(); o.serial = (a[i + 9] || '').trim();
    o.date = (a[i + 10] || '').trim(); o.txwl = (a[i + 11] || '').trim();
    o.rxwl = (a[i + 12] || '').trim(); o.range = (a[i + 13] || '').trim();
    o.los = (a[i + 14] || '').trim();
    if (!gen2) {
      var rxNum = /^-?\d+(\.\d+)?/.test((o.rx || '').trim());
      o.status = o.los === '0' ? 'Up' : (rxNum ? 'Up' : '');
    }
  }
  o.linkTime = jsVar(src, 'LinkTime');
  var tx = jsVar(src, 'PONTxPackets') || (/GetPONTxPackets\(\)\s*\{[^}]*return\s*'(\d+)'/.exec(src || '') || [])[1];
  var rx = jsVar(src, 'PONRxPackets') || (/GetPONRxPackets\(\)\s*\{[^}]*return\s*'(\d+)'/.exec(src || '') || [])[1];
  if (tx) o.ponTx = parseInt(tx, 10);
  if (rx) o.ponRx = parseInt(rx, 10);
  return o;
}
function parseSysInfo(src) {
  var s = { serial: '', hw: '', fw: '', model: '', uptime: null, cpu: null, mem: null };
  var calls = callArgs(src, 'stDeviceInfo');
  if (calls.length && calls[0].length >= 5) {
    s.serial = calls[0][1] || ''; s.hw = calls[0][2] || ''; s.fw = calls[0][3] || ''; s.model = calls[0][4] || '';
  }
  var up = jsVar(src, 'dev_uptime') || (/uptime='(\d+)'/.exec(src || '') || [])[1];
  if (up) { var un = parseInt(up, 10); s.uptime = isNaN(un) ? null : un; }
  var cpu = (jsVar(src, 'cpuUsed') || '').replace('%', '');
  if (cpu) { var cn = parseInt(cpu, 10); s.cpu = isNaN(cn) ? null : cn; }
  var mem = (jsVar(src, 'memUsed') || '').replace('%', '');
  if (mem) { var mn = parseInt(mem, 10); s.mem = isNaN(mn) ? null : mn; }
  if (!s.serial) s.serial = (/"SerialNumber"\s*=\s*"([^"]+)"/.exec(src || '') || [])[1] || '';
  return s;
}
function parseEth(src) {
  var ports = Object.create(null);
  callArgs(src, 'GEInfo').forEach(function (a) {
    if (!a[0]) return;
    var port = String(a[0]).split('.').pop();
    if (port === '__proto__') return;
    var e = ports[port] || { port: port };
    if (a.length <= 4) {
      e.mode = a[1] === '1' ? 'Full' : (a[1] === '0' ? 'Half' : '');
      e.speed = a[2] === '2' ? '1G' : (a[2] === '1' ? '100M' : (a[2] === '0' ? '10M' : ''));
      e.link = a[3] === '1' ? 'Up' : (a[3] === '0' ? 'Down' : '');
    } else {
      var labels = { 0: '-', 1: '10M', 2: '100M', 3: '1G', 4: '2.5G', 5: '10G' };
      var code = parseInt(a[2], 10);
      e.speed = labels[code] != null ? labels[code] : '';
      e.link = a[1] === '1' ? 'Up' : (a[1] === '0' ? 'Down' : '');
      e.mode = '';
    }
    ports[port] = e;
  });
  callArgs(src, 'LANStats').forEach(function (a) {
    if (!a[0]) return;
    var port = String(a[0]).split('.').pop();
    if (port === '__proto__') return;
    var e = ports[port] || { port: port };
    if (a.length >= 13) {
      e.txP = parseInt(a[1], 10) || 0; e.txB = parseInt(a[3], 10) || 0;
      e.rxP = parseInt(a[7], 10) || 0; e.rxB = parseInt(a[9], 10) || 0;
    } else if (a.length >= 5) {
      e.txP = parseInt(a[1], 10) || 0; e.txB = parseInt(a[2], 10) || 0;
      e.rxP = parseInt(a[3], 10) || 0; e.rxB = parseInt(a[4], 10) || 0;
    }
    ports[port] = e;
  });
  return Object.keys(ports).sort().map(function (p) {
    var e = ports[p];
    return {
      port: p, mode: e.mode || '', speed: e.speed || '', link: e.link || '',
      txB: e.txB || 0, txP: e.txP || 0, rxB: e.rxB || 0, rxP: e.rxP || 0
    };
  });
}
function parseWlanInfo(src) {
  return {
    radio24: jsVar(src, 'radioEnable1'),
    radio5: jsVar(src, 'wlanEnbl'),
    chip24: jsVar(src, 'wlanChipType2G') || jsVar(src, 'wlanChipType'),
    chip5: jsVar(src, 'wlanChipType5G'),
    chan: jsVar(src, 'ChanInfo')
  };
}
function parseWlanStats(src) {
  var map = Object.create(null);
  callArgs(src, 'stPacketInfo').forEach(function (a) {
    if (!a[0]) return;
    var inst = String(a[0]).split('.').pop();
    if (inst === '__proto__') return;
    var e = map[inst] || { inst: inst };
    e.txB = parseInt(a[1], 10) || 0; e.txP = parseInt(a[2], 10) || 0;
    e.rxB = parseInt(a[3], 10) || 0; e.rxP = parseInt(a[4], 10) || 0;
    map[inst] = e;
  });
  callArgs(src, 'stStats').forEach(function (a) {
    if (!a[0]) return;
    var parts = String(a[0]).split('.');
    var inst = parts[parts.length - 2] || '';
    if (inst === '__proto__') return;
    var e = map[inst] || { inst: inst };
    e.txE = parseInt(a[1], 10) || 0; e.rxE = parseInt(a[2], 10) || 0;
    e.txD = parseInt(a[3], 10) || 0; e.rxD = parseInt(a[4], 10) || 0;
    map[inst] = e;
  });
  return Object.keys(map).sort().map(function (k) {
    var e = map[k];
    return {
      inst: k, txB: e.txB || 0, txP: e.txP || 0, rxB: e.rxB || 0, rxP: e.rxP || 0,
      txE: e.txE || 0, rxE: e.rxE || 0, txD: e.txD || 0, rxD: e.rxD || 0
    };
  });
}
function parseStaList(src) {
  var out = [], seen = {};
  callArgs(src, 'stAssociatedDevice').forEach(function (a) {
    if (a.length < 10 || !a[1]) return;
    var mac = normMac(a[1]);
    if (seen[mac]) return;
    seen[mac] = 1;
    out.push({
      mac: mac, uptime: parseInt(a[2], 10) || 0, rate: a[3] || '',
      rssi: a[5] || '', noise: a[6] || '', snr: a[7] || '', quality: a[8] || '',
      antenna: a[15] || ''
    });
  });
  return out;
}
function parseNapList(src) {
  var out = [];
  callArgs(src, 'stNeighbourAP').forEach(function (a) {
    if (a.length < 10 || !a[1]) return;
    out.push({
      ssid: normSsid(a[1]), mac: normMac(a[2]), type: a[3] || '', channel: a[4] || '',
      rssi: a[5] || '', noise: a[6] || '', dtim: a[7] || '', beacon: a[8] || '',
      auth: a[9] || '', mode: a[10] || '', maxRate: a[11] || ''
    });
  });
  return out;
}
function parseMacFilter(src) {
  var list = [], seen = Object.create(null);
  callArgs(src, 'stMacFilter').forEach(function (a) {
    if (a.length < 2 || !a[0]) return;
    if (a[0] === '__proto__' || seen[a[0]]) return;
    seen[a[0]] = 1;
    list.push({ domain: a[0], mac: normMac(a[1]), alias: a[2] || '' });
  });
  var wl = jsVar(src, 'WhiteList') || ((/var WhiteList\s*=\s*['"]?(\d)/.exec(src || '') || [])[1] || '');
  return { list: list, whitelist: wl === '1' };
}
function parseDhcpStatic(src) {
  var out = [];
  callArgs(src, 'stDhcp').forEach(function (a) {
    if (a.length >= 4 && a[0]) out.push({ domain: a[0], enabled: a[1] === '1', ip: normIp(a[2]), mac: normMac(a[3]) });
  });
  return out;
}
function parseDhcpLeases(src) {
  var out = [];
  callArgs(src, 'DHCPInfo').forEach(function (a) {
    if (a.length >= 4) out.push({ host: a[1] || '', ip: normIp(a[2]), mac: normMac(a[3]), lease: a[4] || '', type: /802/i.test(a[6] || '') ? 'wifi' : (a[6] ? 'lan' : '') });
  });
  return out;
}
function parseDmz(src) {
  var out = [];
  callArgs(src, 'stDMZInfo').forEach(function (a) {
    if (a.length >= 3 && a[0]) out.push({ domain: a[0], enabled: a[1] === '1', ip: normIp(a[2]) });
  });
  return out;
}
function parseSelfTest(src) {
  var labels = ['SD5113', 'WiFi', 'ExtLsw', 'Codec', 'Optics'];
  var out = [];
  var calls = callArgs(src, 'SelfTestResultClass');
  if (!calls.length) return out;
  var a = calls[0];
  for (var i = 1; i < a.length && i <= 8; i++) {
    out.push({ name: labels[i - 1] || ('Item ' + i), value: a[i] || '' });
  }
  return out;
}
function parseOntState(src) {
  var m = /new OntStateInfo\((.*?)\)/.exec(src || '');
  var pon = jsVar(src, 'PonMode'), reg = '';
  if (m) {
    var a = splitJsArgs(m[1]).map(cleanArg);
    a.forEach(function (v) { if (/^O\d+$/.test(v)) reg = v; });
  }
  return { pon: pon, reg: reg };
}
function parseDhcpSrv(src) {
  // shortcut: dns2 fallback across d1/d2 indexes needs sample to confirm slot order
  var out = { dns1: '', dns2: '' };
  var calls = callArgs(src, 'dhcpmainst');
  if (calls.length && calls[0].length >= 19) {
    var d1 = (calls[0][16] || '').split(','), d2 = (calls[0][18] || '').split(',');
    out.dns1 = normIp(d1[0]); out.dns2 = normIp(d1[1] || d2[1] || '');
  }
  return out;
}
function parseFirewall(src) {
  return jsVar(src, 'FltsecLevelx') || jsVar(src, 'Tr181FltsecLevelx') || jsVar(src, 'AdvancedLevelValue');
}
function parseAlg(src) {
  var names = ['FTP', 'TFTP', 'H323', 'PPTP', 'L2TP', 'IPSec', 'SIP', 'RTSP', 'RTCP'];
  var out = [];
  var calls = callArgs(src, 'stAlg');
  if (!calls.length) return out;
  var a = calls[0];
  for (var i = 1; i < a.length && i <= names.length; i++) {
    out.push({ name: names[i - 1], on: a[i] === '1' });
  }
  return out;
}
function parseTr069(src) {
  var t = { enabled: '', url: '', interval: '' };
  callArgs(src, 'stCWMP').forEach(function (a) {
    if (a.length >= 8) {
      t.enabled = a[1] || ''; t.interval = a[3] || ''; t.url = a[5] || '';
    }
  });
  return t;
}
function parseProvisioning(csv) {
  var b = String(csv || '').split(',');
  var dev = (b[1] || '').trim(), olt = (b[2] || '').trim(), ems = (b[3] || '').trim(), acs = (b[4] || '').trim();
  if (dev === '' && olt === '' && ems === '' && acs === '') return null;
  var rows = [];
  rows.push(dev === '0'
    ? ['ok', 'ONT registration', 'ONT registered to OLT.']
    : ['bad', 'ONT registration', 'OLT registration timeout. Check the fiber and PON port.']);
  var oltLow = String(olt || '').toLowerCase();
  if (oltLow === '0x0') rows.push(['ok', 'OLT service config', 'OLT configured.']);
  else if (oltLow === '0xffffffff') rows.push(['warn', 'OLT service config', 'Waiting for OLT.']);
  else rows.push(['bad', 'OLT service config', 'Failed.']);
  if (ems === '0') rows.push(['ok', 'EMS config', 'Configured.']);
  else if (ems === '1') rows.push(['warn', 'EMS config', 'Applying config.']);
  else if (ems === '2') rows.push(['dim', 'EMS config', 'No XML configuration.']);
  else rows.push(['bad', 'EMS config', 'Failed.']);
  if (acs === '0') rows.push(['ok', 'ACS registration', 'Registered to the ACS server.']);
  else if (acs === '1') rows.push(['dim', 'ACS registration', '--.']);
  else if (acs === '2') rows.push(['warn', 'ACS registration', 'Registering.']);
  else rows.push(['bad', 'ACS registration', 'Failed.']);
  return rows;
}
function parseVoip(src) {
  var uris = {}, users = {};
  callArgs(src, 'stLineURI').forEach(function (a) {
    if (a[0]) uris[a[0].split('.').slice(0, -1).join('.')] = a[1] || '';
  });
  callArgs(src, 'stAuth').forEach(function (a) {
    if (a[0]) users[a[0].split('.').slice(0, -1).join('.')] = a[1] || '';
  });
  var regtimes = {};
  var m = /AllCodeAndReason\s*=\s*['"]([^'"]*)['"]/.exec(src || '');
  if (m) {
    m[1].split('|').forEach(function (part, i) {
      var seg = part.split('<');
      if (seg[1] && /\d/.test(seg[1])) regtimes[i + 1] = seg[1].trim();
    });
  }
  var out = [];
  callArgs(src, 'stLine').forEach(function (a) {
    if (a.length < 6 || !a[0]) return;
    var key = a[0];
    var user = users[key] || '';
    user = user.replace(/^[^:]*:/, '').replace(/@.*$/, '');
    var no = (key.match(/Line\.(\d+)/) || [])[1] || String(out.length + 1);
    out.push({
      no: no, uri: uris[key + '.SIP'] || uris[key] || '', user: user,
      pots: a[2] || no, status: a[3] || '', call: a[4] || '', regerr: a[5] || '',
      regtime: regtimes[parseInt(no, 10)] || ''
    });
  });
  return out;
}
function parseTopo(src) {
  var out = [];
  callArgs(src, 'stMenuData').forEach(function (a) {
    if (a.length >= 9) out.push({
      inst: a[0] || '', type: a[1] || '', level: a[2] || '', mac: normMac(a[4]),
      speed: a[6] || '', tx: a[7] || '', rx: a[8] || ''
    });
  });
  return out;
}
function parseHomeNet(src) {
  var aps = [];
  callArgs(src, 'stApDevice').forEach(function (a) {
    if (a.length >= 6 && a[0]) aps.push({
      domain: a[0], type: a[1] || '', sn: a[2] || '', hw: a[3] || '', sw: a[4] || '',
      uptime: a[5] || '', channel: a[6] || '', online: a[8] || '', band: a[9] || ''
    });
  });
  var ssids = [];
  callArgs(src, 'stApSsid').forEach(function (a) {
    if (a.length >= 4 && a[0]) ssids.push({ domain: a[0], ssid: normSsid(a[1]), band: a[2] || '', channel: a[3] || '' });
  });
  var plc = [];
  callArgs(src, 'stPlcAdptInfos').forEach(function (a) {
    if (a.length >= 8 && a[0]) plc.push({
      domain: a[0], name: a[1] || '', vendor: a[2] || '', sn: a[4] || '',
      hw: a[5] || '', sw: a[6] || '', mac: normMac(a[7])
    });
  });
  return { aps: aps, ssids: ssids, plc: plc };
}
function parseMainPageToken(src) {
  var m = /MainPageToken\s*=\s*"([^"]+)"/.exec(src || '');
  return m ? m[1] : null;
}
function parseRandCnt(src) {
  var m = /GetRandCnt\(\)\s*\{\s*return\s*'([0-9a-fA-F]{32})'/.exec(src || '');
  return m ? m[1] : null;
}
function parseOnttoken(src) {
  var m = /id="hwonttoken"[^>]*value="([0-9a-fA-F]+)"/.exec(src || '') ||
    /name="onttoken"[^>]*value="([0-9a-fA-F]+)"/.exec(src || '');
  return m ? m[1] : null;
}
function pageTitle(src) {
  var m = /<title>([^<]*)<\/title>/i.exec(src || '');
  return m ? m[1].trim() : '';
}
function parseLoginVars(src) {
  return { fail: jsVar(src, 'FailStat'), times: jsVar(src, 'LoginTimes'), lockLeft: jsVar(src, 'LockLeftTime'), model: jsVar(src, 'ProductName') };
}
function parseErrCode(src) {
  var m = /ErrCode\s*=\s*["']([^"']+)["']/.exec(src || '');
  if (m) return m[1];
  m = /"result"\s*:\s*(\d+)/.exec(src || '');
  if (m) return '0x' + parseInt(m[1], 10).toString(16);
  return null;
}
var ERR_TEXT = { '0x0': 'ok', '0x1': 'rejected, no change made' };
function errText(code) {
  if (code === '0x0') return ERR_TEXT['0x0'];
  if (code === '0x1') return ERR_TEXT['0x1'];
  if (!/^0x[0-9a-f]+$/i.test(String(code))) return String(code);
  return 'rejected (' + code + '), no change made';
}
function parseDhcpServer(src) {
  var o = { domain: '', enabled: '', start: '', end: '', lease: '', dns1: '', dns2: '', gw: '', mask: '' };
  callArgs(src, 'dhcpmainst').forEach(function (a) {
    if (a.length < 19 || !a[0]) return;
    o.domain = a[0]; o.enabled = a[1] || ''; o.start = normIp(a[2]); o.end = normIp(a[3]);
    o.lease = normInt(a[4]);
    var d1 = (a[16] || '').split(','), d2 = (a[18] || '').split(',');
    o.dns1 = normIp(d1[0]); o.dns2 = normIp(d1[1] || d2[1] || '');
  });
  callArgs(src, 'stipaddr').forEach(function (a) {
    if (a.length >= 4 && a[0] && !o.gw) { o.gw = normIp(a[2]); o.mask = normIp(a[3]); }
  });
  return o.domain || o.dns1 ? o : null;
}
function parseDnsHosts(src) {
  var out = [];
  callArgs(src, 'DnsHostsItemClass').forEach(function (a) {
    if (a.length >= 3 && a[0]) out.push({ domain: a[0], ip: normIp(a[1]), name: String(a[2] || '').trim().toLowerCase() });
  });
  return out;
}
function parsePortMap(src) {
  var ports = {};
  callArgs(src, 'stPortMappingPortList').forEach(function (a) {
    if (a.length < 5 || !a[0]) return;
    var key = String(a[0]).replace(/\.X_HW_Portlist\.\d+$/, '');
    var list = ports[key] || [];
    list.push({ proto: String(a[1] || '').trim(), inPort: normInt(a[2]), exPort: normInt(a[3]), exSrc: a[4] || '' });
    ports[key] = list;
  });
  var out = [];
  callArgs(src, 'stPortMap').forEach(function (a) {
    if (a.length < 8 || !a[0]) return;
    out.push({
      domain: a[0], enabled: a[1] === '1', remote: a[2] || '', remoteRange: a[3] || '',
      client: normIp(a[5]), desc: String(a[6] || '').trim(), extIp: normIp(a[7]), ports: ports[a[0]] || []
    });
  });
  return out;
}
function parseFirewallFull(src) {
  var en = jsVar(src, 'Tr181FltsecEnable'), lv = jsVar(src, 'Tr181FltsecLevelx');
  if (en !== '' || lv !== '') return { tr181: true, enabled: en === '1', level: lv.replace(/^X_HW_/, '') };
  var legacy = jsVar(src, 'FltsecLevelx');
  if (legacy !== '') return { tr181: false, enabled: legacy !== 'Disable', level: legacy };
  return null;
}
function parseWlanAdv(src) {
  var out = [];
  callArgs(src, 'stWlanWifi').forEach(function (a) {
    if (a.length < 10 || !a[0]) return;
    out.push({
      domain: a[0], name: a[1] || '', enabled: a[2] === '1', standard: a[4] || '',
      channel: normInt(a[5]), power: normInt(a[6]), regdom: String(a[7] || '').trim(),
      autoch: a[8] === '1', ht20: normInt(a[9])
    });
  });
  return out;
}
function parseParental(src) {
  var rules = [], templates = [];
  callArgs(src, 'ChildListClass').forEach(function (a) {
    if (a.length >= 4 && a[0]) rules.push({ domain: a[0], mac: normMac(a[1]), desc: String(a[2] || '').trim(), tpl: a[3] || '' });
  });
  callArgs(src, 'TemplatesListClass').forEach(function (a) {
    if (a.length >= 2 && a[0]) templates.push({ domain: a[0], id: String(a[0]).split('.').pop(), name: a[1] || '' });
  });
  return { rules: rules, templates: templates };
}
function parseDdns(src) {
  var out = [];
  callArgs(src, 'stDdns').forEach(function (a) {
    if (a.length >= 6 && a[0]) out.push({
      domain: a[0], enabled: a[1] === '1', provider: normSsid(a[2]), user: normSsid(a[3]),
      port: normInt(a[4]), name: normSsid(a[5]), host: normSsid(a[6]),
      status: a[8] || '', err: a[9] || '', updated: a[10] || ''
    });
  });
  return out;
}
function parseUpnp(src) {
  var main = jsVar(src, 'enblMainUpnp'), slv = jsVar(src, 'enblSlvUpnp');
  var maps = callArgs(src, 'stUpnpPortMapping').length;
  if (main === '' && slv === '' && !maps) return null;
  return { main: main === '1', slv: slv === '1', maps: maps, hasMain: main !== '', hasSlv: slv !== '' };
}
function parseOntAuth(src) {
  function inp(name) {
    var m = new RegExp('name="' + name + '"[^>]*value="([^"]*)"').exec(src || '');
    return m ? m[1] : '';
  }
  var mode = inp('Authmode');
  if (mode === '' && inp('LOIDValue') === '') return null;
  var loid = inp('LOIDValue');
  return { mode: mode,   loid: loid };
}
function parseSntp(src) {
  var calls = callArgs(src, 'stTimeInfo');
  if (!calls.length || calls[0].length < 6) return null;
  var a = calls[0];
  return {
    domain: a[0] || '', enabled: a[1] === '1', ntp1: normSsid(a[2]), ntp2: normSsid(a[3]),
    ntp3: normSsid(a[4]), ntp4: normSsid(a[5]), tz: a[6] || '', interval: a[7] || '',
    wan: normSsid(a[8]), dst: a[9] === '1', dstStart: a[10] || '', dstEnd: a[11] || '',
    dstStartM: a[12] || '', dstEndM: a[13] || ''
  };
}
function parseArpPing(src) {
  var out = [];
  callArgs(src, 'ArpPingItem').forEach(function (a) {
    if (!a.some(function (v) { return v !== ''; })) return;
    if (a.some(function (v) { return /get(CheckVal|SelectVal|Value)\(|getElementById|document\.|function\s*\(/.test(v); })) return;
    out.push({ domain: a[0] || '', enabled: a[1] === '1', wan: String(a[2] || '').trim(), interval: normInt(a[3]), repeat: normInt(a[4]) });
  });
  return out;
}
function parseUsers(src) {
  var out = [];
  callArgs(src, 'stNormalUserInfo').forEach(function (a) {
    if (a.length >= 1 && a[0]) out.push({ name: a[0], f1: a[1] || '', f2: a[2] || '' });
  });
  return out;
}
function parseRepeater(src) {
  // shortcut: no flag index proven in reviewed code; heuristic kept until hardware confirms the layout
  var calls = callArgs(src, 'stRepeaterInfo');
  if (!calls.length) return null;
  var a = calls[0];
  var on = a.some(function (v) { return v !== '' && v !== '0'; });
  return { ssid: a[0] || '', on: on ? true : null };
}
function parseOntReg(src) {
  var m = /new ONTInfo\((.*?)\)/.exec(src || '');
  var ponm = /var ontPonMode\s*=\s*'([^']*)'/.exec(src || '');
  var matchm = /var ontMatchOLTStatus\s*=\s*'([^']*)'/.exec(src || '');
  if (!m && !ponm) return null;
  var id = '', status = '';
  if (m) { var a = splitJsArgs(m[1]).map(cleanArg); id = a[1] || ''; status = (a[2] || '').toUpperCase(); }
  return { id: id, status: status, pon: ponm ? ponm[1].toUpperCase() : '', match: matchm ? matchm[1] : '' };
}
function parseWps(src) {
  var map = {};
  callArgs(src, 'stWpsPin').forEach(function (a) {
    if (!a[0]) return;
    var mm = /WLANConfiguration\.(\d+)/.exec(a[0]);
    if (mm) map[mm[1]] = { method: a[1] || '', flag: a[4] || '' };
  });
  return map;
}
function cfgAttr(tag, name) {
  var m = new RegExp('(?:\\s|")' + name + '\\s*=\\s*"([^"]*)"').exec(tag);
  return m ? m[1] : '';
}
function xmlUnesc(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function xmlEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function parseCfgUsers(xml) {
  var out = [], re = /<X_HW_WebUserInfoInstance\b((?:\s+[A-Za-z0-9_:]+="[^"]*")*)\s*\/?>/g, m;
  while ((m = re.exec(xml))) {
    var pm = cfgAttr(m[0], 'PassMode');
    out.push({ user: cfgAttr(m[0], 'UserName'), level: cfgAttr(m[0], 'UserLevel'), enabled: cfgAttr(m[0], 'Enable'), passmode: pm, locked: pm !== '0', pw: pm === '0' ? xmlUnesc(cfgAttr(m[0], 'Password')) : '', stored: xmlUnesc(cfgAttr(m[0], 'Password')), salt: cfgAttr(m[0], 'Salt'), hex: '' });
  }
  return out;
}
function cfgWifiList(xml) {
  var text = String(xml || ''), out = [];
  var re = /<WLANConfigurationInstance\b((?:\s+[A-Za-z0-9_:]+="[^"]*")*)\s*\/?>/g, m;
  while ((m = re.exec(text))) {
    var inst = cfgAttr(m[0], 'InstanceID'), ssid = xmlUnesc(cfgAttr(m[0], 'SSID'));
    var nxt = text.indexOf('<WLANConfigurationInstance', m.index + 10);
    var seg = text.slice(m.index, nxt > m.index ? Math.min(nxt, m.index + 16000) : m.index + 16000);
    var pskTag = /<PreSharedKeyInstance\b[^>]*>/.exec(seg);
    var raw = pskTag ? xmlUnesc(cfgAttr(pskTag[0], 'PreSharedKey')) : '', kp = pskTag ? xmlUnesc(cfgAttr(pskTag[0], 'KeyPassphrase')) : '';
    var plain = '';
    try { plain = raw ? (hwFieldPlain(raw) || '') : ''; } catch (e) {}
    out.push({ instance: inst, ssid: ssid, psk: plain, kp: kp });
  }
  return out;
}
function patchCfgSuperadmin(xml, user, newpass) {
  if (!/^[A-Za-z0-9!@#$_.+-]{4,32}$/.test(newpass || '')) return { ok: false, err: 'Password 4-32 chars: letters/digits/!@#$_.+-' };
  var count = 0;
  var patched = String(xml).replace(/<X_HW_WebUserInfoInstance\b((?:\s+[A-Za-z0-9_:]+="[^"]*")*)\s*\/?>/g, function (tag) {
    if (cfgAttr(tag, 'UserName') !== user || !/\sPassword\s*=/.test(tag) || !/\sPassMode\s*=/.test(tag)) return tag;
    count++;
    var t = tag.replace(/\sPassword\s*=\s*"[^"]*"/, ' Password="' + xmlEsc(newpass) + '"');
    t = t.replace(/\sSalt\s*=\s*"[^"]*"/, '');
    t = t.replace(/\sPassMode\s*=\s*"[^"]*"/, ' PassMode="0"');
    return t;
  });
  if (count !== 1) return { ok: false, err: 'Account ' + user + ' not found / format not supported' };
  if (patched.indexOf('InternetGatewayDevice') < 0) return { ok: false, err: 'Marker missing after patch' };
  return { ok: true, text: patched };
}
