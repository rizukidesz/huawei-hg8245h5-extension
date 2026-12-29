// HG8245H5 Console content lab.js: lab endpoint probe, redaction, DNS origin reset.
// Part 9 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var LAB_PATHS = [
  'html/bbsp/upnp/upnp.asp', 'CustomApp/mainpage.asp',
  'html/ssmp/debuglog/debuglogview.asp', 'html/ssmp/userlog/userlogview.asp', 'html/ssmp/userlog/userlog.asp',
  'html/bbsp/userlog/userlog.asp', 'html/ssmp/firewalllog/firewalllogview.asp', 'html/bbsp/firewalllog/firewalllog.asp',
  'html/ssmp/maintenance/maintenance.asp', 'html/bbsp/maintenance/maintenance.asp', 'html/bbsp/maintenance/maintain.asp',
  'html/bbsp/diagnose/diagnose.asp', 'html/ssmp/diagnose/diagnose.asp', 'html/bbsp/ping/ping.asp',
  'html/amp/usbhost/usbhost.asp', 'html/bbsp/usb/usb.asp', 'html/ssmp/usb/usb.asp', 'html/amp/usb/usb.asp',
  'html/bbsp/voice/voipbasic.asp', 'html/bbsp/voice/voicebasic.asp', 'html/amp/voice/voice.asp', 'html/voip/config/voipbasic.asp',
  'html/bbsp/sntp/sntp.asp', 'html/ssmp/time/time.asp', 'html/bbsp/time/time.asp', 'html/amp/time/time.asp',
  'html/ssmp/indicator/indicator.asp', 'html/bbsp/indicator/indicator.asp', 'html/ssmp/led/led.asp',
  'html/amp/wlanbasic/wlanwps.asp', 'html/amp/wlanwps/wlanwps.asp', 'html/bbsp/wlan/wlanwps.asp',
  'html/ssmp/acl/acl.asp', 'html/bbsp/security/acl.asp', 'html/ssmp/security/acl.asp',
  'html/ssmp/accoutcfg/ontmngt.asp', 'html/ssmp/faultcollect/faultcollect.asp', 'html/bbsp/remotemirror/remotemirror.asp',
  'html/bbsp/speedtest/speedtest.asp', 'html/ssmp/speedtest/speedtest.asp',
  'html/bbsp/arp/arp.asp', 'html/bbsp/arpping/arpping.asp',
  'html/bbsp/media/media.asp', 'html/bbsp/mediaserver/mediaserver.asp',
  'html/bbsp/tr069/tr069.asp', 'html/bbsp/dnsconfiguration/dnsconfig.asp',
  'html/ssmp/log/log.asp', 'html/bbsp/log/log.asp', 'html/amp/log/log.asp',
  'html/bbsp/sntp/sntpcfg.asp', 'html/ssmp/sntp/sntp.asp', 'html/bbsp/ntp/ntp.asp', 'html/ssmp/time/sntp.asp',
  'html/bbsp/usb/usbdevice.asp', 'html/amp/usb/usbdevice.asp', 'html/bbsp/storage/storage.asp',
  'html/bbsp/wlan/wlanwpsconfig.asp', 'html/amp/wlanbasic/wlanwpsconfig.asp',
  'html/bbsp/firewall/acl.asp', 'html/ssmp/firewall/acl.asp', 'html/bbsp/acl/aclconfig.asp',
  'html/ssmp/maintain/maintain.asp', 'html/bbsp/maintain/maintain.asp',
  'html/bbsp/diagnosis/diagnosis.asp', 'html/ssmp/diagnosis/diagnosis.asp',
  'html/bbsp/voip/voip.asp', 'html/amp/voip/voip.asp', 'html/bbsp/voice/voice.asp',
  'html/bbsp/ddns/ddnsconfig.asp'
];
function labClassify(text) {
  var t = text || '';
  if (t.length < 200) return { st: 'empty', label: 'empty', info: '' };
  var ctors = {}, re = /new ([A-Za-z0-9_]+)\(/g, m;
  while ((m = re.exec(t))) ctors[m[1]] = 1;
  var names = Object.keys(ctors);
  var kws = [];
  ['wps', 'telnet', 'ssh', 'usb', 'syslog', 'sntp', 'ntp', 'indicator', 'led', 'acl', 'ping', 'mirror', 'fault', 'voip', 'sip'].forEach(function (k) {
    if (t.toLowerCase().indexOf(k) >= 0) kws.push(k);
  });
  if (names.length) return { st: 'data', label: 'data', info: names.slice(0, 5).join(', ') + (names.length > 5 ? ' +' + (names.length - 5) : '') };
  if (/var [A-Za-z0-9_]+ *=/.test(t)) return { st: 'vars', label: 'variables', info: kws.slice(0, 4).join(', ') };
  if (kws.length) return { st: 'page', label: 'page', info: kws.slice(0, 4).join(', ') };
  return { st: 'page', label: 'page', info: 'html' };
}
function labRowsHtml() {
  if (!S.lab.length) return '';
  return S.lab.map(function (r, i) {
    var cls = (r.st === 'data' || r.st === 'vars') ? 'on' : (r.st === 'empty' ? 'off' : (r.st === 'error' ? 'bad' : 'warn'));
    return '<tr><td data-h="Path" class="mono" style="word-break:break-all">' + esc(r.path) + '</td>' +
      '<td data-h="Status"><span class="pill ' + cls + '">' + esc(r.label) + '</span></td>' +
      '<td data-h="Bytes" class="mono">' + r.bytes + '</td>' +
      '<td data-h="Info" class="mono">' + esc(r.info || '-') + '</td>' +
      '<td data-h=""><button class="btn small" data-labprev="' + i + '">View</button> <button class="btn small" data-labdump="' + i + '">Dump</button></td></tr>' +
      '<tr id="labprev-' + i + '" style="display:none"><td colspan="5"><div class="toolbar"><button class="btn small" data-labcopy2="' + i + '">Copy content</button></div><pre id="labpre-' + i + '" class="term" style="max-height:240px">' + esc(r.sample || '') + '</pre></td></tr>';
  }).join('');
}
var LAB_SENSITIVE = { stPreSharedKey: { 1: 1 } };
function labRedactGeneric(s) {
  return String(s).replace(/\b(password|passwd|psk|pin|loid|hwonttoken|onttoken|token|sip[^\s,;:=]*pass)(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, function (m, k, sep) {
    return k + sep + '[redacted]';
  });
}
function labDump(sample) {
  var t = sample || '';
  var names = {}, re = /new ([A-Za-z0-9_]+)\(/g, m;
  while ((m = re.exec(t))) names[m[1]] = 1;
  var keys = Object.keys(names);
  if (!keys.length) return 'No new X() constructor in the sample.';
  var out = [];
  keys.slice(0, 12).forEach(function (nm) {
    var all = extractCalls(t, nm), calls = all.slice(0, 2);
    out.push('### ' + nm + ' (' + all.length + ' occurrences, showing ' + calls.length + ')');
    calls.forEach(function (body, ci) {
      out.push('[' + ci + ']');
      splitJsArgs(body).map(cleanArg).forEach(function (v, ai) {
        var s = String(v);
        if ((LAB_SENSITIVE[nm] && LAB_SENSITIVE[nm][ai]) || /\$[12]\$/.test(s)) s = '[redacted]';
        else s = labRedactGeneric(s);
        if (s.length > 120) s = s.slice(0, 120) + '…(' + s.length + ')';
        out.push('  a[' + ai + '] = ' + s);
      });
    });
  });
  return out.join('\n').replace(/\b[0-9a-fA-F]{64}\b/g, '[hash]');
}
function bindLabPrev(root) {
  function once(sel, fn) {
    Array.prototype.forEach.call((root || document).querySelectorAll(sel), function (b) {
      if (b.__bound) return;
      b.__bound = 1;
      b.addEventListener('click', function () { fn(b); });
    });
  }
  once('[data-labprev]', function (b) {
    var i = +b.getAttribute('data-labprev');
    var pre = document.getElementById('labpre-' + i);
    if (pre && S.lab[i]) pre.textContent = S.lab[i].sample || '';
    var row = document.getElementById('labprev-' + i);
    if (row) row.style.display = row.style.display === 'none' ? '' : 'none';
  });
  once('[data-labdump]', function (b) {
    var i = +b.getAttribute('data-labdump');
    if (!S.lab[i]) return;
    var dump = S.lab[i].dump || labDump(S.lab[i].sample);
    var pre = document.getElementById('labpre-' + i);
    if (pre) pre.textContent = dump;
    var row = document.getElementById('labprev-' + i);
    if (row) row.style.display = '';
    var lm = document.getElementById('lab-msg');
    if (lm) { lm.className = 'msg'; lm.textContent = 'Dump shown (credentials redacted). Choose Copy content if needed.'; }
  });
  once('[data-labcopy2]', function (b) {
    var i = +b.getAttribute('data-labcopy2');
    if (S.lab[i] == null) return;
    var dump = S.lab[i].dump || labDump(S.lab[i].sample);
    copyText(dump, document.getElementById('lab-msg'), 'Content copied (credentials redacted).');
  });
}
async function onLabRun() {
  if (S.labRunning) {
    S.labGen = (S.labGen || 0) + 1;
    var btnStop = document.getElementById('lab-run');
    if (btnStop) { btnStop.disabled = true; btnStop.textContent = 'Stopping…'; }
    return;
  }
  S.labRunning = true;
  S.labGen = (S.labGen || 0) + 1;
  var myGen = S.labGen;
  S.lab = [];
  var btn = document.getElementById('lab-run');
  if (btn) { btn.disabled = false; btn.textContent = 'Stop'; }
  var msg = document.getElementById('lab-msg');
  var tb = document.getElementById('lab-rows');
  if (tb) tb.innerHTML = '';
  try {
    for (var i = 0; i < LAB_PATHS.length; i++) {
      if (S.labGen !== myGen) break;
      if (msg) { msg.className = 'msg'; msg.textContent = 'Scanning ' + (i + 1) + '/' + LAB_PATHS.length + '…'; }
      try {
        var t = await fetchSmart(LAB_PATHS[i]);
        if (S.labGen !== myGen) break;
        var c = labClassify(t);
        S.lab.push({ path: LAB_PATHS[i], st: c.st, label: c.label, bytes: t.length, info: c.info, sample: labRedactGeneric(t.slice(0,2000)).replace(/value="[0-9a-fA-F]{16,128}"/g, 'value="[redacted]"'), dump: labDump(t) });
      } catch (e) {
        if (e && e.expired) {
          return boot(true);
        }
        S.lab.push({ path: LAB_PATHS[i], st: 'error', label: 'failed', bytes: 0, info: readErr(e), sample: '' });
      }
      if ((i + 1) % 10 === 0) {
        var live = document.getElementById('lab-rows');
        if (live) { live.innerHTML = labRowsHtml(); bindLabPrev(live); }
      }
      if (!document.getElementById('lab-run')) break;
      await sleep(400);
    }
    var liveEnd = document.getElementById('lab-rows');
    if (liveEnd) { liveEnd.innerHTML = labRowsHtml(); bindLabPrev(liveEnd); }
    if (msg) {
      if (S.labGen !== myGen) { msg.className = 'msg'; msg.textContent = 'Stopped.'; }
      else {
        var n = S.lab.filter(function (r) { return r.st === 'data' || r.st === 'vars'; }).length;
        msg.className = 'msg ok'; msg.textContent = 'Done. ' + n + ' of ' + LAB_PATHS.length + ' pages have data.';
      }
    }
  } finally {
    S.labRunning = false;
    var b2 = document.getElementById('lab-run');
    if (b2) { b2.disabled = false; b2.textContent = 'Start scan (' + LAB_PATHS.length + ' path' + (LAB_PATHS.length === 1 ? '' : 's') + ')'; }
  }
}
function onLabCopy() {
  var msg = document.getElementById('lab-msg');
  if (!S.lab.length) {
    if (msg) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'No results yet. Choose Start scan first.'; }
    return;
  }
  copyText(S.lab.map(function (r) { return r.path + ' | ' + r.label + ' | ' + r.bytes + ' | ' + (r.info || '-'); }).join('\n'), msg, S.lab.length + ' lines copied. Paste them into your report.');
}
async function onStaQuery() {
  var msg = document.getElementById('sta-msg');
  msg.className = 'msg'; msg.textContent = 'Searching…';
  try {
    var t = await fetchSmart(STA_QUERY_PAGE);
    var list = parseStaList(t);
    S.sta = list;
    S.staAt = now();
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('sta-msg');
    if (m2) {
      m2.className = list.length ? 'msg ok' : 'msg';
      m2.textContent = list.length ? list.length + ' STA found.' : 'No STA, or the query was rejected.';
    }
  } catch (e) {
    if (e && e.expired) return boot(true);
    var m3 = document.getElementById('sta-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = 'Query failed (' + readErr(e) + '). Try again.'; }
  }
}
async function onNapQuery() {
  try {
    var radar = await fetchSmart(RADAR_PAGE);
    var mode = jsVar(radar, 'WlanWorkMode');
    if (mode === '1' || mode === '2' || mode === '3') {
      var msg0 = document.getElementById('nap-msg');
      if (msg0) { msg0.className = 'msg err'; msg0.textContent = 'Radio busy (radar or scan). Wait a minute, then try again.'; }
      return;
    }
  } catch (e) { if (e && e.expired) return boot(true); }
  if (!confirm('Scan nearby APs? STA connections may drop briefly.')) return;
  var msg = document.getElementById('nap-msg');
  msg.className = 'msg'; msg.textContent = 'Scanning…';
  try {
    var t = await fetchSmart(NAP_QUERY_PAGE);
    var list = parseNapList(t);
    S.nap = list;
    S.napAt = now();
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('nap-msg');
    if (m2) {
      m2.className = list.length ? 'msg ok' : 'msg';
      m2.textContent = list.length ? list.length + ' AP found.' : 'No AP, or the query was rejected.';
    }
  } catch (e) {
    if (e && e.expired) return boot(true);
    var m3 = document.getElementById('nap-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = 'Scan failed (' + readErr(e) + '). Try again.'; }
  }
}
async function onStaLog() {
  var msg = document.getElementById('nap-msg');
  msg.className = 'msg'; msg.textContent = 'Downloading…';
  try {
    await downloadStaLog();
    msg.className = 'msg ok'; msg.textContent = 'staevent.log downloaded.';
  } catch (e) {
    if (e && e.expired) return boot(true);
    msg.className = 'msg err'; msg.textContent = 'Download failed (' + readErr(e) + '). Try again.';
  }
}
async function onTopoQuery() {
  var msg = document.getElementById('topo-msg');
  msg.className = 'msg'; msg.textContent = 'Loading…';
  try {
    var t = await fetchSmart(TOPO_PAGE);
    var list = parseTopo(t);
    S.topo = list;
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('topo-msg');
    if (m2) {
      m2.className = list.length ? 'msg ok' : 'msg';
      m2.textContent = list.length ? list.length + ' topology nodes.' : 'No topology (main ONT only).';
    }
  } catch (e) {
    if (e && e.expired) return boot(true);
    var m3 = document.getElementById('topo-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = 'Load failed (' + readErr(e) + '). Try again.'; }
  }
}
async function doSetDns(dns1, dns2) {
  dns1 = normIp(dns1);
  dns2 = dns2 ? normIp(dns2) : dns2;
  var myTab = S.tab;
  var msg = document.getElementById('dns-msg');
  if (!validDnsIp(dns1) || (dns2 && !validDnsIp(dns2))) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid DNS format.'; return;
  }
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Saving…';
  var dnsBtns = [];
  ['dns-custom', 'dns-restore'].forEach(function (id) { var b = document.getElementById(id); if (b) { b.disabled = true; dnsBtns.push(b); } });
  Array.prototype.forEach.call(document.querySelectorAll('[data-dnspreset]'), function (b) { b.disabled = true; dnsBtns.push(b); });
  function dnsEnable() { dnsBtns.forEach(function (b) { if (b.isConnected) b.disabled = false; }); ['dns-custom', 'dns-restore'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = false; }); Array.prototype.forEach.call(document.querySelectorAll('[data-dnspreset]'), function (b) { b.disabled = false; }); }
  savingOps++;
  try {
    var res = await setDns(dns1, dns2);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DHCPSRV_FULL_PAGE, 'dhcpmainst', parseDhcpServer).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = normIp(check.dns1) === normIp(dns1) && normIp(check.dns2 || '') === normIp(dns2 || '');
    S.dhcpSrvFull = check; S.dns = [check.dns1, check.dns2];
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render(); restoreTab(S.tab);
    var m2 = document.getElementById('dns-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'DNS active. Renew DHCP on the device (toggle WiFi).' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { dnsEnable(); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('dns-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    dnsEnable();
  } finally { savingOps--; }
}
async function onDnsPreset(i) {
  var p = DNS_PRESETS[i];
  await doSetDns(p[1], p[2]);
}
async function onDnsCustom() {
  var a = document.getElementById('dns1'), b = document.getElementById('dns2');
  await doSetDns((a.value || '').trim(), (b.value || '').trim());
}
async function onDnsRestore() {
  var msg = document.getElementById('dns-msg');
  var orig = loadDnsOrig();
  if (!orig) {
    msg.className = 'msg err'; msg.textContent = 'No ISP default recorded yet. It is recorded automatically when this tab opens with the original DNS.';
    return;
  }
  await doSetDns(orig[0], orig[1] || '');
}
function onDnsOrigReset() {
  try { localStorage.removeItem(DNS_ORIG_KEY); } catch (e) {}
  snapTab(S.tab);
  render();
  restoreTab(S.tab);
  var m = document.getElementById('dns-msg');
  if (m) { m.className = 'msg ok'; m.textContent = 'ISP default forgotten. It will be recorded again when this tab opens.'; }
}
async function onDhcpSrvSave() {
  var myTab = S.tab;
  var msg = document.getElementById('dhcpsrv-msg');
  var v = {
    enable: document.getElementById('dhcp-enable').checked,
    gw: val('dhcp-gw'), mask: val('dhcp-mask'), start: val('dhcp-start'),
    end: val('dhcp-end'), lease: val('dhcp-lease'),
    dns1: S.dhcpSrvFull ? S.dhcpSrvFull.dns1 : '', dns2: S.dhcpSrvFull ? S.dhcpSrvFull.dns2 : ''
  };
  if (!validIp(v.gw) || !validIp(v.mask) || !validIp(v.start) || !validIp(v.end)) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid IP format.'; return;
  }
  if (!/^\d+$/.test(v.lease) || +v.lease < 60 || +v.lease > 9999999) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Lease must be 60 to 9999999 seconds.'; return;
  }
  var srvBtn = document.getElementById('dhcp-srv-save');
  if (srvBtn) srvBtn.disabled = true;
  var freshDhcp = null;
  try {
    freshDhcp = await verifyRead(DHCPSRV_FULL_PAGE, 'dhcpmainst', parseDhcpServer).catch(rethrowExpired);
  } catch (e) {
    if (e && e.expired) { enableBtn('dhcp-srv-save', srvBtn); return boot(true); }
    freshDhcp = null;
  }
  if (S.tab !== myTab) { awayNote(myTab, false); return; }
  if (!freshDhcp) { msg.className = 'msg err'; msg.textContent = 'Could not read the current DHCP config. Reload data and try again.'; enableBtn('dhcp-srv-save', srvBtn); return; }
  S.dhcpSrvFull = freshDhcp;
  v.dns1 = freshDhcp.dns1; v.dns2 = freshDhcp.dns2;
  if (!confirm('Save DHCP config? A wrong gateway or range makes clients lose their IP.')) { enableBtn('dhcp-srv-save', srvBtn); return; }
  msg.className = 'msg'; msg.textContent = 'Saving…';
  savingOps++;
  try {
    var res = await setDhcpSrv(v);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DHCPSRV_FULL_PAGE, 'dhcpmainst', parseDhcpServer).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = normIp(check.start) === normIp(v.start) && normIp(check.end) === normIp(v.end) && normIp(check.gw) === normIp(v.gw) && normIp(check.mask) === normIp(v.mask) && String(check.enabled || '') === (v.enable ? '1' : '0') && normInt(check.lease) === normInt(v.lease) && normIp(check.dns1 || '') === normIp(v.dns1) && normIp(check.dns2 || '') === normIp(v.dns2);
    S.dhcpSrvFull = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render(); restoreTab(S.tab);
    var m2 = document.getElementById('dhcpsrv-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('dhcp-srv-save', srvBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('dhcpsrv-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('dhcp-srv-save', srvBtn);
  } finally { savingOps--; }
}
async function onDnsHostAdd() {
  var myTab = S.tab;
  var ipEl = document.getElementById('host-ip'), nmEl = document.getElementById('host-name');
  var msg = document.getElementById('host-msg');
  var ip = (ipEl.value || '').trim(), name = (nmEl.value || '').trim().toLowerCase();
  if (!validIp(ip)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid IP format.'; return; }
  if (name.length > 253 || (/^[0-9.]+$/.test(name) && name.indexOf('.') >= 0 && !validIp(name)) || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(name)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid domain format.'; return; }
  if (S.dnsHosts.length >= 20) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Static DNS list is full (max 20 entries). Delete one first.'; return; }
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Adding…';
  var hostBtn = document.getElementById('host-add');
  if (hostBtn) hostBtn.disabled = true;
  savingOps++;
  try {
    var res = await addDnsHost(ip, name, DNSHOSTS_PAGE);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code === 'http-404') res = await addDnsHost(ip, name, DNSHOSTS_ALT_PAGE);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DNSHOSTS_LIST_PAGE, 'DnsHostsItemClass', parseDnsHosts).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.some(function (e) { return String(e.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase() && normIp(e.ip) === normIp(ip); });
    S.dnsHosts = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('host-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('host-add', hostBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('host-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('host-add', hostBtn);
  } finally { savingOps--; }
}
async function onDnsHostDel(domain, btn) {
  var myTab = S.tab;
  if (!confirm('Delete this static DNS entry?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delDnsHost(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DNSHOSTS_LIST_PAGE, 'DnsHostsItemClass', parseDnsHosts, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.some(function (e) { return e.domain === domain; });
    S.dnsHosts = check;
    if (gone) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('host-msg');
    if (m2) {
      m2.className = gone ? 'msg ok' : 'msg err';
      m2.textContent = gone ? 'Deleted and verified.' : 'Router replied OK but the entry is still there. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { if (btn) btn.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m3 = document.getElementById('host-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
