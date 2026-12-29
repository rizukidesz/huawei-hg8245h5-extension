// HG8245H5 Console content handlers.js: save handlers, availability, snapshots, history, debug log.
// Part 8 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function withCoverFailed(res) {
  return !res.ok && (res.code === 'unknown' || String(res.code).indexOf('http-') === 0);
}
async function startPbc(r) {
  // Same instance convention as parseWlan: .1 is 2G, .2 is 5G.
  var inst = String(r.domain || '').split('.').pop();
  var freq = inst === '2' ? '5G' : inst === '1' ? '2G' : (r.band === '5G' ? '5G' : '2G');
  var token = '';
  try { token = await pageToken(WLAN_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var resp = await fetchT('/html/amp/wlanbasic/WpsPBC.cgi?freq=' + freq + '&RequestFile=' + WLAN_PAGE, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'x.X_HW_Token=' + encodeURIComponent(token)
  });
  var text = await resp.text();
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) return 'http-' + resp.status;
  return parseErrCode(text);
}
async function onPbc(i, btn) {
  var myTab = S.tab;
  var r = S.radios[i];
  if (!r) return;
  if (!confirm('Start WPS PBC on ' + r.ssid + '? The pairing window lasts about 2 minutes.')) return;
  var msg = document.getElementById('msg' + i);
  if (!msg) return;
  btn.disabled = true;
  savingOps++;
  msg.className = 'msg'; msg.textContent = 'Sending…';
  try {
    var err = await startPbc(r);
    if (S.tab !== myTab) { awayNote(myTab, err !== '0x0'); return; }
    msg = document.getElementById('msg' + i) || msg;
    if (err === '0x0') msg.className = 'msg ok', msg.textContent = 'PBC active for about 2 minutes. Pair from the device now.';
    else if (err === '0x1') msg.className = 'msg err', msg.textContent = 'Rejected by the router (permissions or WPS off). Check WPS on this radio or try another account.';
    else if (err) msg.className = 'msg err', msg.textContent = errText(err) + '. Try again.';
    else msg.className = 'msg err', msg.textContent = 'Unknown response. Try pairing for 2 minutes; if it fails, WPS is off on this radio.';
  } catch (e) {
    if (e && e.expired) { if (btn) btn.disabled = false; var lb0 = document.querySelector('#hgconsole [data-pbc="' + i + '"]'); if (lb0) lb0.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    msg = document.getElementById('msg' + i) || msg;
    msg.className = 'msg err'; msg.textContent = 'Connection to the router failed. Check the cable or WiFi to the router, then try again.';
  } finally { savingOps--; }
  var lb = document.querySelector('#hgconsole [data-pbc="' + i + '"]');
  if (lb) lb.disabled = false;
  if (btn) btn.disabled = false;
}
async function onSaveWifi(i, btn) {
  if (saving) return;
  saving = true;
  var myTab = S.tab;
  var r = S.radios[i];
  var msg = $('#msg' + i);
  if (!r || !msg) { saving = false; return; }
  function fail(t) {
    msg = document.getElementById('msg' + i) || msg;
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = t;
    var liveBtn = document.querySelector('#hgconsole [data-save="' + i + '"]');
    if (liveBtn) liveBtn.disabled = false;
    saving = false;
  }
  if (r.partial) return fail('Radio data incomplete. Change via the Stock UI.');
  var vals = {
    ssid: String(field(i, 'ssid')),
    password: String(field(i, 'password')),
    advertised: !!field(i, 'advertised'),
    enabled: !!field(i, 'enabled')
  };
  vals.ssid = vals.ssid.trim();
  if (!vals.ssid) return fail('SSID cannot be empty.');
  if (new TextEncoder().encode(vals.ssid).length > 32) return fail('SSID must be at most 32 bytes.');
  if (r.masked && !vals.password) vals.password = null;
  if (r.masked && /^\*+$/.test(vals.password || '')) vals.password = null;
  var pwKind = wifiAuthKind(r);
  var is64Hex = vals.password != null && vals.password !== '' && /^[0-9a-fA-F]{64}$/.test(vals.password);
  if (!is64Hex && pwKind === 'wep' && vals.password != null && vals.password !== '') {
    var wlen = vals.password.length;
    if (!((wlen === 5 || wlen === 13) || /^[0-9a-fA-F]{10}$/.test(vals.password) || /^[0-9a-fA-F]{26}$/.test(vals.password))) return fail('WEP key must be 5 or 13 ASCII characters, or 10 or 26 hex characters.');
  } else if (!is64Hex) {
    if (vals.password != null && vals.password !== '' && new TextEncoder().encode(vals.password).length < 8) return fail('Password must be at least 8 bytes.');
    if (vals.password != null && new TextEncoder().encode(vals.password).length > 63) return fail('Password must be at most 63 bytes.');
  }
  if (vals.password === '' && !r.masked && r.password) {
    if (!confirm('Password left blank. The router may reject it or leave the WiFi open. Continue?')) {
      var lb = document.querySelector('#hgconsole [data-save="' + i + '"]');
      if (lb) lb.disabled = false;
      saving = false;
      return;
    }
  }
  if (vals.password != null && vals.password !== '' && wifiAuthKind(r) === 'open') return fail('This radio is detected as open. Clear the password or check the Stock UI.');
  btn.disabled = true;
  savingOps++;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Saving…';
  try {
    var res = await saveWifi(r, vals, true);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); saving = false; return; }
    if (!res.ok && withCoverFailed(res)) {
      var pre = await verifyRead(WLAN_PAGE, 'stWlan', parseWlan).catch(rethrowExpired);
      if (S.tab !== myTab) { awayNote(myTab, !res.ok); saving = false; return; }
      var preR = pre ? pre.filter(function (x) { return x.domain === r.domain; })[0] : null;
      var preSeen = preR && normSsid(preR.ssid) === normSsid(vals.ssid) && preR.enabled === vals.enabled && preR.advertised === vals.advertised;
      if (!preSeen || vals.password != null) res = await saveWifi(r, vals, false);
      else res = { ok: true, code: '0x0', raw: '' };
      if (S.tab !== myTab) { awayNote(myTab, !res.ok); saving = false; return; }
    }
    msg = document.getElementById('msg' + i) || msg;
    if (res.ok) {
      var vc = await verifyRead(WLAN_PAGE, 'stWlan', parseWlan).catch(rethrowExpired);
      if (S.tab !== myTab) { awayNote(myTab, !res.ok); saving = false; return; }
      var vr = vc ? vc.filter(function (x) { return x.domain === r.domain; })[0] : null;
      msg = document.getElementById('msg' + i) || msg;
      if (vr) {
        var idx = {}; vc.forEach(function (x) { idx[x.domain] = x; });
        var merged = S.radios.map(function (x) { return idx[x.domain] || x; });
        vc.forEach(function (x) { if (!S.radios.some(function (y) { return y.domain === x.domain; })) merged.push(x); });
        S.radios = merged;
        var skipAuth = r.partial || vr.partial;
        var authOk = skipAuth || (vr.beaconType === r.beaconType && vr.authMode === r.authMode && vr.encModes === r.encModes);
        var seen = normSsid(vr.ssid) === normSsid(vals.ssid) && vr.enabled === vals.enabled && vr.advertised === vals.advertised && authOk;
        msg.className = seen ? 'msg ok' : 'msg err';
        if (!seen) msg.textContent = 'The router replied OK but the values do not match yet. Reload data and check.';
        else if (r.masked && vals.password == null) msg.textContent = 'Saved and verified. Password unchanged.';
        else if (vals.password != null && vals.password !== '') msg.textContent = 'Saved and verified. The radio reconnects briefly. (Password cannot be read back)';
        else msg.textContent = 'Saved and verified. The radio reconnects briefly.';
      } else {
        r.ssid = vals.ssid; r.advertised = vals.advertised; r.enabled = vals.enabled;
        if (vals.password != null) { r.password = vals.password; r.masked = false; }
        msg.className = 'msg ok'; msg.textContent = 'Sent, not verified yet. Reload data and check.';
      }
    } else if (res.code === '0x1') {
      msg.className = 'msg err'; msg.textContent = 'Rejected by the router (permissions). Try another account or the Stock UI.';
    } else if (res.code === 'unknown') {
      msg.className = 'msg err'; msg.textContent = 'Unknown response. Reload data and check whether it was saved.';
    } else {
      msg.className = 'msg err'; msg.textContent = errText(res.code) + '. Try again or via the Stock UI.';
    }
  } catch (e) {
    if (e && e.expired) { saving = false; return boot(true); }
    msg = document.getElementById('msg' + i) || msg;
    msg.className = 'msg err'; msg.textContent = 'Connection to the router failed. Check the cable or WiFi to the router, then try again.';
  } finally { savingOps--; }
  var liveBtn = document.querySelector('#hgconsole [data-save="' + i + '"]');
  if (liveBtn) liveBtn.disabled = false;
  saving = false;
}
// Expired sessions propagate; call sites use .catch(rethrowExpired) so only other failures read as unverified.
async function verifyRead(page, hasMarker, parse, opts) {
  await sleep(800);
  var lastTxt = '';
  for (var i = 0; i < 3; i++) {
    var txt = await apiText(page);
    lastTxt = txt;
    if (txt.indexOf(hasMarker) >= 0) return parse(txt);
    if (i < 2) await sleep(800);
  }
  if (opts && opts.expectEmpty) {
    if (!lastTxt || !/<\/(html|body)/i.test(lastTxt)) throw new Error('verify-unreadable');
    var parsed = parse(lastTxt);
    var empty = Array.isArray(parsed) ? !parsed.length
      : (parsed && Array.isArray(parsed.list) ? !parsed.list.length
        : (parsed && Array.isArray(parsed.rules) ? !parsed.rules.length : false));
    if (empty) return parsed;
  }
  throw new Error('verify-unreadable');
}
async function onDelMac(domain, btn) {
  var myTab = S.tab;
  if (S.mac.whitelist) {
    var m0 = document.getElementById('mac-msg');
    if (m0) { m0.className = 'msg err'; m0.textContent = 'Whitelist mode: delete via the Stock UI to avoid blocking the wrong devices.'; }
    return;
  }
  var entry = S.mac.list.filter(function (e) { return e.domain === domain; })[0] || {};
  if (!confirm('Delete ' + (entry.mac || domain) + ' from the MAC filter (unblock)?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delMacFilter(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(MAC_PAGE, 'stMacFilter', parseMacFilter, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.list.some(function (e) { return e.domain === domain; });
    S.mac = check;
    dropDraft(S.tab);
    render();
    var m2 = document.getElementById('mac-msg');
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
    var m3 = document.getElementById('mac-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onAddDhcp() {
  var myTab = S.tab;
  var macEl = document.getElementById('dhcp-mac'), ipEl = document.getElementById('dhcp-ip');
  var msg = document.getElementById('dhcp-msg');
  var mac = (macEl.value || '').trim().replace(/-/g, ':').toUpperCase(), ip = (ipEl.value || '').trim();
  if (!validMac(mac)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid MAC format. Example: AA:BB:CC:DD:EE:FF.'; return; }
  var ipErr = checkLanIp(ip);
  if (ipErr) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = ipErr; return; }
  if (S.dhcpStatic.some(function (e) { return normMac(e.mac) === normMac(mac) || normIp(e.ip) === normIp(ip); })) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'MAC or IP already listed.'; return;
  }
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Adding…';
  var addBtn = document.getElementById('dhcp-add');
  if (addBtn) addBtn.disabled = true;
  savingOps++;
  try {
    var res = await addDhcpStatic(mac, ip);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DHCPSTATIC_PAGE, 'stDhcp', parseDhcpStatic).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.some(function (e) { return normMac(e.mac) === normMac(mac) && normIp(e.ip) === normIp(ip); });
    S.dhcpStatic = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('dhcp-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { var ab0 = document.getElementById('dhcp-add'); if (ab0) ab0.disabled = false; if (addBtn) addBtn.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('dhcp-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    var ab1 = document.getElementById('dhcp-add');
    if (ab1) ab1.disabled = false;
    if (addBtn) addBtn.disabled = false;
  } finally { savingOps--; }
}
async function onDelDhcp(domain, btn) {
  var myTab = S.tab;
  if (!confirm('Delete this DHCP reservation?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delDhcpStatic(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DHCPSTATIC_PAGE, 'stDhcp', parseDhcpStatic, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.some(function (e) { return e.domain === domain; });
    S.dhcpStatic = check;
    if (gone) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('dhcp-msg');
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
    var m3 = document.getElementById('dhcp-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onSetDmz(enable) {
  var myTab = S.tab;
  var ipEl = document.getElementById('dmz-ip'), msg = document.getElementById('dmz-msg');
  var ip = (ipEl.value || '').trim();
  if (enable) {
    var ipErr = checkLanIp(ip);
    if (ipErr) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = ipErr; return; }
  } else {
    ip = (S.dmz[0] && S.dmz[0].ip) || ip;
  }
  var existing = S.dmz.length ? S.dmz[0].domain : '';
  var w = wanForwards();
  var xNode = existing || (w && w.domain ? w.domain.replace(/\.WAN(IP|PPP)Connection\.\d+$/, '') + '.X_HW_DMZ' : '');
  if (!xNode) { msg.className = 'msg err'; msg.textContent = 'DMZ domain unreadable. Reload data and try again.'; return; }
  if (!enable && !existing) { msg.className = 'msg ok'; msg.textContent = 'DMZ is already off.'; return; }
  if (enable && !confirm('Turn on DMZ to ' + ip + '? This opens every port to that host.')) return;
  if (!enable && !confirm('Turn off DMZ?')) return;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Saving…';
  var dmzSet = document.getElementById('dmz-set'), dmzOff = document.getElementById('dmz-off');
  if (dmzSet) dmzSet.disabled = true;
  if (dmzOff) dmzOff.disabled = true;
  savingOps++;
  try {
    var res = await setDmz(xNode, ip, !!existing, enable);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DMZ_PAGE, 'stDMZInfo', parseDmz).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    S.dmz = check;
    var cur = check.filter(function (e) { return e.domain === xNode || (xNode && e.domain && (e.domain.indexOf(xNode) === 0 || xNode.indexOf(e.domain) === 0)); })[0] || null;
    var ipMatch = check.some(function (e) { return e.enabled && normIp(e.ip) === normIp(ip); });
    var anyEnabled = check.some(function (e) { return e.enabled; });
    var seen = enable ? ((cur && cur.enabled && normIp(cur.ip) === normIp(ip)) || ipMatch) : !anyEnabled;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('dmz-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? (enable ? 'DMZ on and verified.' : 'DMZ off and verified.') : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { var ds0 = document.getElementById('dmz-set'), do0 = document.getElementById('dmz-off'); if (ds0) ds0.disabled = false; if (do0) do0.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('dmz-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    var ds1 = document.getElementById('dmz-set'), do1 = document.getElementById('dmz-off');
    if (ds1) ds1.disabled = false;
    if (do1) do1.disabled = false;
  } finally { savingOps--; }
}
function ntpFieldHtml(n, cur) {
  var custom = !cur || NTP_PRESETS.indexOf(cur) < 0;
  return '<div class="formline"><div class="field"><label for="sntp-ntp' + n + '-sel">NTP ' + n + '</label>' +
    '<select id="sntp-ntp' + n + '-sel" data-ntpsel="' + n + '" class="sel">' +
    '<option value="">Clear</option>' +
    NTP_PRESETS.map(function (o) { return '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
    '<option value="__custom"' + (custom && cur ? ' selected' : '') + '>Custom…</option></select></div>' +
    '<div class="field" id="sntp-ntp' + n + '-wrap" style="' + (custom ? '' : 'display:none') + '"><label for="sntp-ntp' + n + '">Custom</label><input type="text" id="sntp-ntp' + n + '" value="' + esc(custom ? cur : '') + '"></div></div>';
}
function ntpVal(n) {
  var sel = document.getElementById('sntp-ntp' + n + '-sel');
  if (!sel) return '';
  if (sel.value === '__custom') return (document.getElementById('sntp-ntp' + n).value || '').trim();
  return sel.value;
}
function validHost(s) {
  if (s === '') return true;
  if (/^[0-9.]+$/.test(s) && s.indexOf('.') >= 0) return validIp(s);
  return validIp(s) || /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(s);
}
async function setSntp(v, useRoot) {
  var token = '';
  try { token = await pageToken(SNTP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var base = useRoot ? '/set.cgi' : '/html/ssmp/sntp/set.cgi';
  return cgiWrite(base + '?x=' + encodeURIComponent('InternetGatewayDevice.Time') + '&RequestFile=' + SNTP_PAGE, {
    'x.Enable': v.enable ? '1' : '0', 'x.NTPServer1': v.ntp1, 'x.NTPServer2': v.ntp2,
    'x.NTPServer3': v.ntp3, 'x.NTPServer4': v.ntp4, 'x.X_HW_WanName': v.wan, 'x.X_HW_Token': token
  });
}
async function runArpPing(v) {
  var token = '';
  try { token = await pageToken(ARPPING_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var dom = (S.arp && S.arp.length && S.arp[0].domain) ? S.arp[0].domain : '';
  var action = dom ? 'set.cgi' : 'add.cgi';
  var x = dom || 'InternetGatewayDevice.X_HW_ARPPingDiagnostics';
  return cgiWrite('/html/bbsp/arpping/' + action + '?x=' + encodeURIComponent(x) + '&RequestFile=' + ARPPING_PAGE, {
    'x.ARPPingEnable': v.enable ? '1' : '0', 'x.WanName': v.wan,
    'x.ARPPingInterval': v.interval, 'x.ARPPingNumberOfRepetitions': v.repeat, 'x.X_HW_Token': token
  });
}
async function onArpRun() {
  var myTab = S.tab;
  var msg = document.getElementById('arp-msg');
  var interval = (document.getElementById('arp-interval').value || '').trim();
  var repeat = (document.getElementById('arp-repeat').value || '').trim();
  var wan = document.getElementById('arp-wan').value;
  var wantEnable = document.getElementById('arp-enable').checked;
  if (!/^\d+$/.test(interval) || !/^\d+$/.test(repeat) || +interval < 1 || +repeat < 1 || +interval > 999999 || +repeat > 999999) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Interval and repeat must be 1 to 999999.'; return; }
  if (!wan) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Choose a WAN.'; return; }
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Running…';
  var arpBtn = document.getElementById('arp-run');
  if (arpBtn) arpBtn.disabled = true;
  savingOps++;
  try {
    var res = await runArpPing({ enable: wantEnable, wan: wan, interval: interval, repeat: repeat });
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(ARPPING_PAGE, 'ArpPingItem', parseArpPing).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.some(function (e) {
      return normInt(e.interval) === normInt(interval) && normInt(e.repeat) === normInt(repeat) && String(e.wan || e.iface || '').trim() === String(wan || '').trim() && !!e.enabled === !!wantEnable;
    });
    S.arp = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('arp-msg');
    if (m2) { m2.className = seen ? 'msg ok' : 'msg err'; m2.textContent = seen ? 'Running and verified.' : 'Sent but not visible yet. Reload data and check.'; }
  } catch (e) {
    if (e && e.expired) { var ar0 = document.getElementById('arp-run'); if (ar0) ar0.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('arp-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    var ar1 = document.getElementById('arp-run');
    if (ar1) ar1.disabled = false;
  } finally { savingOps--; }
}
async function onSntpSave() {
  var myTab = S.tab;
  var msg = document.getElementById('sntp-msg');
  var v = {
    enable: document.getElementById('sntp-enable').checked,
    ntp1: ntpVal(1), ntp2: ntpVal(2), ntp3: val('sntp-ntp3'), ntp4: val('sntp-ntp4'), wan: val('sntp-wan')
  };
  if (![v.ntp1, v.ntp2, v.ntp3, v.ntp4].every(validHost)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid NTP server format.'; return; }
  if (v.enable && ![v.ntp1, v.ntp2, v.ntp3, v.ntp4].some(function (x) { return !!x; })) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Auto sync needs at least one NTP server.'; return; }
  if (!v.wan) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Choose a WAN for SNTP.'; return; }
  if (!confirm('Save SNTP? A wrong clock corrupts log timestamps and DHCP.')) return;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Saving…';
  var sntpBtn = document.getElementById('sntp-save');
  if (sntpBtn) sntpBtn.disabled = true;
  savingOps++;
  try {
    var res = await setSntp(v, false);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && (res.code === 'unknown' || String(res.code).indexOf('http-') === 0)) res = await setSntp(v, true);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(SNTP_PAGE, 'stTimeInfo', parseSntp).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = (check.enabled === v.enable) && normSsid(check.ntp1) === normSsid(v.ntp1) && normSsid(check.ntp2) === normSsid(v.ntp2) && normSsid(check.ntp3 || '') === normSsid(v.ntp3) && normSsid(check.ntp4 || '') === normSsid(v.ntp4) && normSsid(check.wan) === normSsid(v.wan);
    S.sntp = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render(); restoreTab(S.tab);
    var m2 = document.getElementById('sntp-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { var sn0 = document.getElementById('sntp-save'); if (sn0) sn0.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('sntp-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    var sn1 = document.getElementById('sntp-save');
    if (sn1) sn1.disabled = false;
  } finally { savingOps--; }
}
async function onVoipRestart() {
  var myTab = S.tab;
  if (!confirm('Restart the VoIP function? Active calls will drop.')) return;
  var msg = document.getElementById('voip-msg');
  msg.className = 'msg'; msg.textContent = 'Sending command…';
  var voipBtn = document.getElementById('voip-restart');
  if (voipBtn) voipBtn.disabled = true;
  savingOps++;
  try {
    var res = await restartVoip();
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    msg = document.getElementById('voip-msg') || msg;
    if (res.ok) {
      msg.className = 'msg ok'; msg.textContent = 'Command sent. Wait about a minute, then choose Reload data.';
    } else if (res.code === '0x1') {
      msg.className = 'msg err'; msg.textContent = 'Rejected by the router (permissions or carrier mode). Try the Stock UI.';
    } else {
      msg.className = 'msg err'; msg.textContent = errText(res.code) + '. Try again.';
    }
  } catch (e) {
    if (e && e.expired) { var vo0 = document.getElementById('voip-restart'); if (vo0) vo0.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    msg = document.getElementById('voip-msg') || msg;
    msg.className = 'msg err'; msg.textContent = 'Connection to the router failed. Check the cable or WiFi to the router, then try again.';
    var vo1 = document.getElementById('voip-restart');
    if (vo1) vo1.disabled = false;
    return;
  } finally { savingOps--; }
  var vo2 = document.getElementById('voip-restart');
  if (vo2) vo2.disabled = false;
}
function copyText(t, msgEl, okMsg) {
  function done(ok) {
    if (!msgEl) return;
    var live = document.getElementById(msgEl.id) || msgEl;
    live.className = ok ? 'msg ok' : 'msg err';
    live.textContent = ok ? (okMsg || 'Copied.') : 'Copy failed. Select manually.';
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () { done(true); }, function () { done(fallbackCopy(t)); });
  } else done(fallbackCopy(t));
}
function fallbackCopy(t) {
  try {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    var ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}
function onNhCopy() {
  copyText(ISP_REPORT, document.getElementById('isp-report-msg'), 'Template copied. Fill it in and send it to your ISP.');
}
async function fetchDebugLogText() {
  var token = '';
  try { token = await pageToken('html/ssmp/debuglog/debuglogview.asp'); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var resp = await fetchT('/html/ssmp/debuglog/debuglogdown.cgi?FileType=debuglog&RequestFile=html/ssmp/debuglog/debuglogview.asp', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'logtype=opt&x.X_HW_Token=' + encodeURIComponent(token)
  });
  var text = await readBody(resp, 20000);
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) throw new Error('http-' + resp.status);
  if (!text || /onttoken|hwonttoken|login\.cgi/i.test(text)) throw new Error('bad log');
  return text;
}
async function downloadDebugLog() {
  var text = await fetchDebugLogText();
  var blob = new Blob([text], { type: 'text/plain' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'debuglog.txt';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
async function onDebugLog() {
  var msg = document.getElementById('debug-msg');
  msg.className = 'msg'; msg.textContent = 'Downloading…';
  try {
    await downloadDebugLog();
    msg.className = 'msg ok'; msg.textContent = 'debuglog.txt downloaded.';
  } catch (e) {
    if (e && e.expired) return boot(true);
    msg.className = 'msg err'; msg.textContent = 'Download failed (' + readErr(e) + '). Try again.';
  }
}
var AVAIL_KEY = 'hgconsole-avail';
var NOTIF_KEY = 'hgconsole-notif', lastWanStatus = null;
function availLoad() {
  try {
    var a = JSON.parse(localStorage.getItem(AVAIL_KEY) || '[]');
    if (Array.isArray(a)) S.avail = a.filter(function (e) { return e && typeof e === 'object'; }).slice(0, 50);
  } catch (e) { S.avail = []; }
}
function availTick(force) {
  if (!S.sys && !S.optic) return;
  withLock('hgconsole-avail', function () {
    try {
      var log = JSON.parse(localStorage.getItem(AVAIL_KEY) || '[]');
      if (!Array.isArray(log)) log = [];
      else log = log.filter(function (e) { return e && typeof e === 'object'; });
      var last = log[0], nowMs = Date.now();
      if (!force && last && nowMs - last.t < 5 * 60 * 1000) return;
      var w = inet() || S.wan[0];
      var avIp = (w && wanUp(w.status)) ? (w.ip || (w.addresses && w.addresses[0]) || '') : '';
      var entry = { t: nowMs, wan: w ? w.status : '?', ip: avIp, rx: (S.optic && S.optic.rx !== '' ? S.optic.rx : ''), tx: (S.optic && S.optic.tx !== '' ? S.optic.tx : ''), temp: (S.optic && S.optic.temp !== '' ? S.optic.temp : ''), cpu: (S.sys && S.sys.cpu != null) ? S.sys.cpu : null, mem: (S.sys && S.sys.mem != null) ? S.sys.mem : null, up: (S.sys && S.sys.uptime != null) ? S.sys.uptime : null };
      if (last && last.up != null && entry.up != null && entry.up < last.up - 120) entry.reboot = 1;
      if (last && last.ip && entry.ip && last.ip !== entry.ip) entry.ipchg = 1;
      if (notifOn() && last && entry.rx !== '' && last.rx !== '') { var rr = parseFloat(entry.rx); if (!isNaN(rr) && rr < -28 && parseFloat(last.rx) >= -28) fireNotif('Weak optical signal', 'RX ' + entry.rx + ' dBm, below -28.'); }
      log.unshift(entry);
      S.avail = log.slice(0, 50);
      localStorage.setItem(AVAIL_KEY, JSON.stringify(S.avail));
    } catch (e) {}
  }).catch(function () {});
}
function availSectionHtml() {
  if (!S.avail || !S.avail.length) return '';
  function fmtT(t) {
    var d = new Date(t);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  var rows = S.avail.slice(0, 10).map(function (e) {
    var note = (e.reboot ? 'Restart' : '') + (e.reboot && e.ipchg ? ', ' : '') + (e.ipchg ? 'IP changed' : '');
    return '<tr><td data-h="Time" class="mono">' + fmtT(e.t) + '</td>' +
      '<td data-h="WAN"><span class="pill ' + (wanUp(e.wan) ? 'on' : (e.wan === 'Disconnected' ? 'bad' : '')) + '">' + esc(e.wan) + '</span></td>' +
      '<td data-h="IP" class="mono">' + esc(e.ip || '-') + '</td>' +
      '<td data-h="RX" class="mono">' + esc(e.rx === '' ? '-' : e.rx) + '</td>' +
      '<td data-h="Note">' + esc(note || '-') + '</td></tr>';
  }).join('');
  var reboots = S.avail.filter(function (e) { return e.reboot; }).length;
  return '<h2 class="sec"><span class="n">02</span> Availability (' + S.avail.length + ' record' + (S.avail.length === 1 ? '' : 's') + (reboots ? ', ' + reboots + ' restart' + (reboots === 1 ? '' : 's') : '') + ')</h2>' +
    '<div class="panel"><div style="overflow-x:auto"><table class="grid" aria-label="Availability"><thead><tr><th>Time</th><th>WAN</th><th>IP</th><th>RX</th><th>Note</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<p class="dim" style="font-size:12px">Recorded when the console opens. Gaps mean the browser was closed, not an outage.</p></div>';
}
function sparkline(vals, opt) {
  opt = opt || {};
  var w = opt.w || 160, h = opt.h || 36, pad = 3;
  var nums = vals.filter(function (v) { return typeof v === 'number' && !isNaN(v); });
  if (nums.length < 2) return '<span class="dim" style="font-size:12px">Not enough data</span>';
  var min = Math.min.apply(null, nums), max = Math.max.apply(null, nums), range = (max - min) || 1, n = vals.length, pts = [];
  for (var i = 0; i < n; i++) {
    var v = vals[i];
    if (typeof v !== 'number' || isNaN(v)) continue;
    var x = pad + (n === 1 ? 0 : (i / (n - 1)) * (w - 2 * pad));
    var y = h - pad - ((v - min) / range) * (h - 2 * pad);
    pts.push(x.toFixed(1) + ',' + y.toFixed(1));
  }
  return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true" style="display:block;max-width:100%">' +
    '<polyline fill="none" stroke="' + (opt.color || 'var(--acc)') + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(' ') + '"/></svg>';
}
function securityScore(findings) {
  var s = 100, i;
  findings = findings || [];
  for (i = 0; i < findings.length; i++) {
    if (findings[i].sev === 'high') s -= 25;
    else if (findings[i].sev === 'mid') s -= 10;
  }
  if (s < 0) s = 0;
  return { score: s, grade: s >= 85 ? 'Secure' : s >= 60 ? 'Needs attention' : 'At risk', cls: s >= 85 ? 'on' : s >= 60 ? 'warn' : 'bad' };
}
function logTimeline(text) {
  var out = [], lines = String(text || '').split('\n'), lastO = '';
  lines.forEach(function (l) {
    var ts = logTs(l);
    function add(kind, ev) { out.push({ t: ts, kind: kind, ev: ev }); }
    var om = /ONUID\(\d+\): (O\d)/.exec(l);
    if (om && om[1] !== lastO) { lastO = om[1]; add(om[1] === 'O5' ? 'ok' : 'warn', 'PON ' + om[1] + (om[1] === 'O5' ? ' (registered to OLT)' : '')); }
    if (l.indexOf('link status changed to Down') >= 0) { var p1 = /Port (\d+)/.exec(l); add('bad', 'LAN' + (p1 ? p1[1] : '') + ' disconnected'); }
    else if (l.indexOf('link status changed to Up') >= 0) { var p2 = /Port (\d+)/.exec(l); add('ok', 'LAN' + (p2 ? p2[1] : '') + ' connected'); }
    if (/ppp[a-z]*.{0,30}\b(down|disconnect\w*)\b/i.test(l)) add('bad', 'PPPoE down');
    else if (/ppp[a-z]*.{0,30}\b(up|connect\w*)\b/i.test(l)) add('ok', 'PPPoE up');
    if (l.indexOf('[dhcpc]receive Ack') >= 0) { var ipm = l.match(/clientip\[([^\]]+)\]/); add('ok', 'DHCP IP ' + (ipm ? ipm[1] : '')); }
  });
  var ded = [];
  out.forEach(function (e) { var p = ded[ded.length - 1]; if (!p || p.ev !== e.ev) ded.push(e); });
  return ded.slice(-40);
}
function diagReportText() {
  var w = inet() || S.wan[0], o = S.optic, L = [];
  L.push('HG8245H5 DIAGNOSTIC REPORT');
  L.push('Created: ' + new Date().toLocaleString() + ' | Console v' + CONSOLE_VER);
  L.push('');
  L.push('INTERNET');
  var repIp = w ? (w.ip || (w.addresses && w.addresses[0]) || '') : '';
  L.push('  WAN status : ' + (w ? w.status : '-') + (w && wanUp(w.status) && repIp ? ' (' + repIp + ')' : ''));
  if (S.pubip) L.push('  Public IP  : ' + S.pubip.ip + (S.pubip.org ? ' ' + S.pubip.org : ''));
  L.push('  Uptime     : ' + (S.sys ? fmtUptime(S.sys.uptime) : '-'));
  if (S.wanStats) L.push('  Traffic    : down ' + fmtBytes(S.wanStats.down) + ', up ' + fmtBytes(S.wanStats.up));
  L.push('');
  L.push('OPTICS (fiber)');
  L.push('  RX / TX    : ' + (o ? (o.rx || '-') + ' / ' + (o.tx || '-') + ' dBm' : '-'));
  L.push('  Temp / Bias: ' + (o ? (o.temp || '-') + ' C / ' + (o.bias || '-') + ' mA' : '-'));
  L.push('  Status     : ' + (o ? (o.status || '-') + (o.los !== '' ? ' (LOS ' + o.los + ')' : '') : '-'));
  L.push('');
  L.push('DEVICES    : ' + S.devices.filter(function (d) { return d.online; }).length + ' online of ' + S.devices.length);
  if (S.sys) L.push('CPU / MEM  : ' + (S.sys.cpu == null ? '-' : S.sys.cpu + '%') + ' / ' + (S.sys.mem == null ? '-' : S.sys.mem + '%'));
  var reb = (S.avail || []).filter(function (e) { return e.reboot; }).length;
  L.push('HISTORY    : ' + (S.avail || []).length + ' console records, ' + reb + ' restarts detected');
  L.push('');
  L.push('Device: HG8245H5 firmware ' + (S.sys && S.sys.fw ? S.sys.fw : '-') + ', SN …' + String(S.sys && S.sys.serial ? S.sys.serial : '-').slice(-4));
  return L.join('\n');
}
function opticTrendHtml() {
  var av = (S.avail || []).slice(0, 30).reverse();
  var rxv = av.map(function (e) { var n = parseFloat(e.rx); return isNaN(n) ? null : n; });
  var has = rxv.filter(function (v) { return v != null; });
  var cur = S.optic && S.optic.rx !== '' ? parseFloat(S.optic.rx) : (has.length ? has[has.length - 1] : null);
  var warn = '';
  if (cur != null && !isNaN(cur)) {
    if (cur < -28) warn = '<div class="warnbox bad">RX ' + cur + ' dBm, too weak. Contact your ISP; the fiber or a splitter may be faulty.</div>';
    else if (cur < -25) warn = '<div class="warnbox">RX ' + cur + ' dBm is getting weak. Monitor it and check the fiber connector on the ONT.</div>';
  }
  var spark = has.length >= 2 ? '<div style="margin:8px 0">' + sparkline(rxv, { color: 'var(--acc)' }) +
    '<span class="dim" style="font-size:12px">RX ' + Math.min.apply(null, has) + ' to ' + Math.max.apply(null, has) + ' dBm, ' + has.length + ' points</span></div>' : '';
  return warn + spark;
}
function cpuMemHtml() {
  var av = (S.avail || []).slice(0, 30).reverse();
  var cpu = av.map(function (e) { return typeof e.cpu === 'number' ? e.cpu : null; });
  var mem = av.map(function (e) { return typeof e.mem === 'number' ? e.mem : null; });
  var hc = cpu.filter(function (v) { return v != null; }), hm = mem.filter(function (v) { return v != null; });
  if (hc.length < 2 && hm.length < 2) return '';
  var out = '<div class="formline" style="gap:22px;margin-top:4px">';
  if (hc.length >= 2) out += '<div><div class="dim" style="font-size:12px;margin-bottom:2px">CPU recent</div>' + sparkline(cpu, { color: 'var(--acc)', w: 150 }) + '</div>';
  if (hm.length >= 2) out += '<div><div class="dim" style="font-size:12px;margin-bottom:2px">Memory recent</div>' + sparkline(mem, { color: 'var(--warn)', w: 150 }) + '</div>';
  return out + '</div>';
}
function snapshotObj() {
  var online = S.devices.filter(function (d) { return d.online; }).length;
  return { console: CONSOLE_VER, at: new Date().toISOString(),
    wan: S.wan.map(function (w) { return { service: w.service, status: w.status, ip: wanUp(w.status) ? (w.ip || (w.addresses && w.addresses[0]) || '') : '', name: w.name }; }),
    sys: S.sys ? { model: S.sys.model, fw: S.sys.fw, uptime: S.sys.uptime, cpu: S.sys.cpu, mem: S.sys.mem } : null,
    optic: S.optic ? { status: S.optic.status, rx: S.optic.rx, tx: S.optic.tx, temp: S.optic.temp } : null,
    eth: S.eth.map(function (p) { return { port: p.port, link: p.link, speed: p.speed }; }),
    wifi: S.radios.map(function (r) { return { ssid: r.ssid, band: r.band, enabled: r.enabled }; }),
    devices: { total: S.devices.length, online: online },
    voip: S.voip.map(function (v) { return { no: v.no, status: v.status, call: v.call }; }),
    sntp: S.sntp ? { enabled: S.sntp.enabled, ntp1: S.sntp.ntp1, ntp2: S.sntp.ntp2 } : null,
    dns: S.dns, ddns: S.ddns.map(function (e) { return { name: e.name, provider: e.provider, status: e.status }; }),
    ontReg: S.ontReg, repeater: S.repeater ? (S.repeater.on === true ? true : (S.repeater.on === false ? false : null)) : null,
    pubip: S.pubip, avail: (S.avail || []).slice(0, 10)
  };
}
function onSnapDl() {
  var msg = document.getElementById('snap-msg');
  try {
    var blob = new Blob([JSON.stringify(snapshotObj(), null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hg8245h5-snapshot.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    if (msg) { msg.className = 'msg ok'; msg.textContent = 'Snapshot downloaded (no passwords).'; }
  } catch (e) {
    if (msg) { msg.className = 'msg err'; msg.textContent = 'Failed to create snapshot.'; }
  }
}
function onSnapCopy() {
  copyText(JSON.stringify(snapshotObj()), document.getElementById('snap-msg'), 'Snapshot copied. Paste it into your report.');
}
function onDiagReport() {
  var msg = document.getElementById('snap-msg');
  var txt = diagReportText();
  try { dlTextFile('hg8245h5-report.txt', txt, 'text/plain'); } catch (e) {}
  copyText(txt, msg, 'Report copied and downloaded. Send it to your ISP.');
}
function onResetSaved() {
  var msg = document.getElementById('snap-msg');
  if (!confirm('Delete all saved console data on this origin (settings, profiles, history)?')) return;
  try {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('hgconsole-') === 0) keys.push(k);
    }
    keys.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
  } catch (e) {}
  try { sessionStorage.removeItem(OFF_KEY); } catch (e) {}
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) chrome.storage.local.remove('otaSuggested');
  } catch (e) {}
  if (msg) { msg.className = 'msg ok'; msg.textContent = 'Saved data deleted.'; }
  location.reload();
}
var HIST_KEY = 'hgconsole-speedhist';
function histLoad() {
  try {
    var a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    if (Array.isArray(a)) S.speedHist = a.filter(function (h) { return h && typeof h === 'object'; }).map(function (h) {
      function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
      return { at: typeof h.at === 'string' ? h.at : '', down: num(h.down), up: num(h.up), net: num(h.net) };
    }).slice(0, 20);
  } catch (e) { S.speedHist = []; }
}
function histSave(r) {
  if (r.down == null && r.up == null && r.net == null) return;
  withLock('hgconsole-speedhist', function () {
    histLoad();
    S.speedHist.unshift({ at: r.at, down: r.down == null ? null : +r.down.toFixed(1), up: r.up == null ? null : +r.up.toFixed(1), net: r.net == null ? null : Math.round(r.net) });
    S.speedHist = S.speedHist.slice(0, 20);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(S.speedHist)); } catch (e) {}
  }).catch(function () {});
}
function histHtml() {
  if (!S.speedHist.length) return '';
  var rows = S.speedHist.slice(0, 10).map(function (h) {
    return '<tr><td data-h="Time" class="mono">' + esc(h.at) + '</td><td data-h="Download" class="mono">' + (h.down == null ? '-' : h.down) + '</td><td data-h="Upload" class="mono">' + (h.up == null ? '-' : h.up) + '</td><td data-h="Ping" class="mono">' + (h.net == null ? '-' : h.net) + '</td></tr>';
  }).join('');
  var ds = S.speedHist.filter(function (h) { return h.down != null; }).map(function (h) { return h.down; });
  var avg = ds.length ? (ds.reduce(function (a, b) { return a + b; }, 0) / ds.length).toFixed(1) : '-';
  return '<h3 class="h-sub">History (' + S.speedHist.length + ', avg download ' + avg + ' Mbps)</h3>' +
    '<div style="overflow-x:auto"><table class="grid" aria-label="Speed history"><thead><tr><th>Time</th><th>Download</th><th>Upload</th><th>Ping</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}
function dbgStore(text) {
  var lines = String(text || '').split('\n');
  if (lines.length > 500) lines = lines.slice(-500);
  S.dbglog = lines.join('\n');
  S.dbgLines = lines;
}
async function onLogAnalyze() {
  var msg = document.getElementById('debug-msg');
  var box = document.getElementById('log-analysis');
  try {
    if (!S.dbglog) {
      if (msg) { msg.className = 'msg'; msg.textContent = 'Loading…'; }
      dbgStore(await fetchDebugLogText());
      var pre = document.getElementById('log-view');
      if (pre) pre.style.display = '';
      dbgRender();
    }
    if (box) box.innerHTML = logAnalyzeHtml(S.dbglog);
    if (msg) { msg.className = 'msg ok'; msg.textContent = 'Analysis done.'; }
  } catch (e) {
    if (e && e.expired) return boot(true);
    if (msg) { msg.className = 'msg err'; msg.textContent = 'Load failed (' + readErr(e) + '). Try again.'; }
  }
}
function logAnalyzeHtml(text) {
  var lines = String(text || '').split('\n');
  var downs = [], ups = 0, ploams = [], acks = [], reis = 0, errs = [];
  var ports = {};
  lines.forEach(function (l) {
    if (l.indexOf('link status changed to Down') >= 0) {
      downs.push(logTs(l));
      var pm = /Port (\d+)/.exec(l);
      if (pm) ports[pm[1]] = (ports[pm[1]] || 0) + 1;
    }
    else if (l.indexOf('link status changed to Up') >= 0) ups++;
    else if (l.indexOf('[dhcpc]receive Ack') >= 0) acks.push(l);
    var om = /ONUID\(\d+\): (O[0-9])/.exec(l);
    if (om) ploams.push(logTs(l) + ' → ' + om[1]);
    if (l.indexOf('Remote_Error_Indication') >= 0) reis++;
    if (/error|fail/i.test(l) && l.indexOf('Remote_Error_Indication') < 0) errs.push(l);
  });
  var portStr = Object.keys(ports).map(function (p) { return 'port ' + p + ' ' + ports[p] + 'x'; }).join(', ');
  var lastAck = '';
  if (acks.length) {
    var m = /clientip\[([^\]]+)\].*dns1\[([^\]]+)\], dns2\[([^\]]+)\]/.exec(acks[acks.length - 1]);
    if (m) lastAck = m[1] + ' · DNS ' + m[2] + ', ' + m[3];
  }
  return '<div class="panel" style="margin-top:14px"><h3 style="margin:0 0 2px;font-size:16px">Analysis result</h3>' + kvHtml([
    ['ETH Down', downs.length + 'x' + (portStr ? ' (' + portStr + ')' : '') + (downs.length ? ', last ' + downs[downs.length - 1] : '')],
    ['ETH Up', ups + 'x'],
    ['PLOAM last', ploams.length ? ploams[ploams.length - 1] : '-'],
    ['DHCP renew', acks.length + 'x' + (lastAck ? ' · ' + lastAck : '')],
    ['Remote error indication', reis + 'x'],
    ['Error lines', errs.length + 'x']
  ]) +
  (downs.length > 3 ? '<div class="warnbox">ETH port flapping ' + downs.length + 'x. Check the cable and NIC.</div>' : '') +
  (errs.length ? '<p class="dim" style="font-size:13px">Example error: <span class="mono">' + esc(errs[errs.length - 1].slice(0, 140)) + '</span></p>' : '') + '</div>' + (function () {
    var tl = logTimeline(text);
    if (!tl.length) return '';
    return '<div class="panel" style="margin-top:14px"><h3 style="margin:0 0 8px;font-size:16px">Timeline event' + (tl.length === 1 ? '' : 's') + ' (' + tl.length + ')</h3>' +
      tl.slice().reverse().map(function (ev) {
        return '<div class="checkrow"><span class="dot ' + ev.kind + '"></span><div style="flex:1"><b>' + esc(ev.ev) + '</b></div><span class="mono dim" style="font-size:12px;white-space:nowrap">' + esc(ev.t) + '</span></div>';
      }).join('') + '</div>';
  })();
}
async function onDebugView() {
  var msg = document.getElementById('debug-msg');
  if (S.dbglog) { dbgRender(); return; }
  msg.className = 'msg'; msg.textContent = 'Loading…';
  try {
    dbgStore(await fetchDebugLogText());
    var pre = document.getElementById('log-view');
    if (pre) pre.style.display = '';
    dbgRender();
  } catch (e) {
    if (e && e.expired) return boot(true);
    msg.className = 'msg err'; msg.textContent = 'Load failed (' + readErr(e) + '). Try again.';
  }
}
function dbgRender() {
  var pre = document.getElementById('log-view');
  if (!pre || !S.dbglog) return;
  pre.style.display = '';
  var q = ((document.getElementById('log-filter') || {}).value || '').toLowerCase();
  var lines = S.dbgLines || (S.dbgLines = S.dbglog.split('\n'));
  var shown = q ? lines.filter(function (l) { return l.toLowerCase().indexOf(q) >= 0; }) : lines.slice(-300);
  var total = shown.length;
  if (shown.length > 500) shown = shown.slice(-500);
  pre.textContent = shown.join('\n') || 'No lines match the filter.';
  var msg = document.getElementById('debug-msg');
  if (msg) { msg.className = 'msg ok'; msg.textContent = total + ' lines shown of ' + lines.length + '.'; }
}
