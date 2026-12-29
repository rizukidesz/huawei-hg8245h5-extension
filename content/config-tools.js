// HG8245H5 Console content config-tools.js: WAN forwards, accounts, profiles, crack, config analysis.
// Part 10 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function wanForwards() {
  var c = S.wan.filter(function (w) { return w.service === 'INTERNET' && wanUp(w.status); })[0];
  if (c && c.domain) return c;
  var i = S.wan.filter(function (w) { return w.service === 'INTERNET'; })[0];
  if (i && i.domain) return i;
  return S.wan.filter(function (w) { return w.domain; })[0] || null;
}
async function onPortAdd() {
  var myTab = S.tab;
  var msg = document.getElementById('pm-msg');
  var desc = val('pm-desc'), client = val('pm-client');
  var proto = document.getElementById('pm-proto').value;
  var inPort = val('pm-inport'), exPort = val('pm-export');
  if (!desc) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Enter a rule name.'; return; }
  var ipErr = checkLanIp(client);
  if (ipErr) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = ipErr; return; }
  if (!/^\d+$/.test(inPort) || +inPort < 1 || +inPort > 65535 || !/^\d+$/.test(exPort) || +exPort < 1 || +exPort > 65535) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Port must be 1 to 65535.'; return;
  }
  var w = wanForwards();
  if (!w) { msg.className = 'msg err'; msg.textContent = 'WAN domain unreadable. Reload data and try again.'; return; }
  var risky = ['21', '22', '23', '53', '80', '443', '5060'].indexOf(exPort) >= 0;
  if (!confirm((risky ? 'Port ' + exPort + ' is a common service port. ' : '') + 'Open port ' + exPort + ' to ' + client + '?')) return;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Adding…';
  var pmBtn = document.getElementById('pm-add');
  if (pmBtn) pmBtn.disabled = true;
  savingOps++;
  try {
    var res = await addPortMap(w.domain, { desc: desc, client: client, proto: proto, inPort: inPort, exPort: exPort + ':' + exPort });
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(PORTMAP_PAGE, 'stPortMap', parsePortMap).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.some(function (e) {
      if (normIp(e.client) !== normIp(client) || normSsid(e.desc) !== normSsid(desc)) return false;
      return (e.ports || []).some(function (q) {
        return String(q.proto || '').trim() === String(proto || '').trim() && normInt(q.inPort) === normInt(inPort) && normInt(String(q.exPort || '').split(':')[0]) === normInt(exPort);
      });
    });
    S.portmaps = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('pm-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('pm-add', pmBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('pm-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('pm-add', pmBtn);
  } finally { savingOps--; }
}
async function onPortDel(domain, btn) {
  var myTab = S.tab;
  if (!confirm('Delete this port-mapping rule?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delPortMap(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(PORTMAP_PAGE, 'stPortMap', parsePortMap, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.some(function (e) { return e.domain === domain; });
    S.portmaps = check;
    if (gone) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('pm-msg');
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
    var m3 = document.getElementById('pm-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onFirewallSet() {
  var myTab = S.tab;
  var msg = document.getElementById('fw-msg');
  var level = document.getElementById('fw-level').value;
  if (!S.firewallFull || !S.firewallFull.tr181) {
    msg.className = 'msg err'; msg.textContent = 'Firewall variant not supported. Change via the Stock UI.'; return;
  }
  if (!confirm('Set firewall to ' + level + '?')) return;
  msg.className = 'msg'; msg.textContent = 'Saving…';
  var fwBtn = document.getElementById('fw-set');
  if (fwBtn) fwBtn.disabled = true;
  savingOps++;
  try {
    var res = await setFirewall(level);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(FIREWALL_PAGE, 'FltsecLevel', parseFirewallFull).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.level === level;
    S.firewallFull = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('fw-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('fw-set', fwBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('fw-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('fw-set', fwBtn);
  } finally { savingOps--; }
}
async function onWlanAdvSave(band, btn) {
  var myTab = S.tab;
  var msg = document.getElementById('wa-msg-' + band);
  var autoch = document.getElementById('wa-' + band + '-autoch').checked;
  var vals = {
    channel: autoch ? '0' : val('wa-' + band + '-channel'),
    autoch: autoch, ht20: document.getElementById('wa-' + band + '-ht20').value,
    power: document.getElementById('wa-' + band + '-power').value.replace(' %', ''),
    regdom: val('wa-' + band + '-regdom')
  };
  var chNum = +vals.channel;
  // shortcut: unknown bands stay loose at 0-165 until a device sample proves otherwise.
  var chOk = /^\d+$/.test(vals.channel) && (band === '2G' ? (chNum >= 0 && chNum <= 14) : band === '5G' ? (chNum === 0 || (chNum >= 36 && chNum <= 165)) : (chNum >= 0 && chNum <= 165));
  if (!chOk) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = band === '2G' ? 'Channel must be 0 to 14.' : band === '5G' ? 'Channel must be 0 or 36 to 165.' : 'Channel must be 0 to 165.'; return;
  }
  if (!vals.regdom) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Country is required.'; return; }
  var wantBand = band === '2G' ? '2.4G' : '5G';
  var r = S.radios.filter(function (x) { return x.band === wantBand; })[0];
  if (!r) { msg.className = 'msg err'; msg.textContent = 'Radio ' + band + ' not found. Reload data and try again.'; return; }
  btn.disabled = true;
  savingOps++;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Saving…';
  try {
    var res = await setWlanAdv(r.domain, band === '2G' ? '1' : '2', vals);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var vc2 = await verifyRead(WLANADV_PAGE + '?' + band, 'stWlanWifi', parseWlanAdv).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    var vr2 = vc2 ? vc2.filter(function (x) { return x.domain === r.domain; })[0] || null : null;
    if (vr2) S.wlanAdv[band] = vr2;
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('wa-msg-' + band);
    if (m2) {
      var chanOk = !!vr2 && (vals.autoch || normInt(vr2.channel) === normInt(vals.channel));
      var seen2 = !!vr2 && chanOk && normSsid(vr2.regdom) === normSsid(vals.regdom) && normInt(vr2.power) === normInt(vals.power) && !!vr2.autoch === !!vals.autoch && normInt(vr2.ht20) === normInt(vals.ht20);
      m2.className = seen2 ? 'msg ok' : 'msg err';
      m2.textContent = seen2 ? 'Saved and verified. The radio reconnects briefly.' : 'The router replied OK but the values do not match yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { if (btn) btn.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m3 = document.getElementById('wa-msg-' + band);
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onParentalAdd() {
  var myTab = S.tab;
  var msg = document.getElementById('parental-msg');
  var mac = (document.getElementById('parental-mac').value || '').trim().replace(/-/g, ':').toUpperCase();
  var desc = (document.getElementById('parental-desc').value || '').trim();
  var tpl = document.getElementById('parental-tpl').value;
  if (!validMac(mac)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Invalid MAC format. Example: AA:BB:CC:DD:EE:FF.'; return; }
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Adding…';
  var pcBtn = document.getElementById('parental-add');
  if (pcBtn) pcBtn.disabled = true;
  savingOps++;
  try {
    var res = await addParental(mac, desc, tpl);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(PARENTAL_INFO_PAGE, 'ChildListClass', parseParental).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.rules.some(function (e) { return normMac(e.mac) === normMac(mac) && normSsid(e.desc) === normSsid(desc) && normInt(String(e.tpl || '').split('.').pop()) === normInt(String(tpl).split('.').pop()); });
    S.parental = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('parental-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('parental-add', pcBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('parental-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('parental-add', pcBtn);
  } finally { savingOps--; }
}
async function onParentalDel(domain, btn) {
  var myTab = S.tab;
  if (!confirm('Delete this parental rule?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delParental(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(PARENTAL_INFO_PAGE, 'ChildListClass', parseParental, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.rules.some(function (e) { return e.domain === domain; });
    S.parental = check;
    if (gone) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('parental-msg');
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
    var m3 = document.getElementById('parental-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onDdnsAdd() {
  var myTab = S.tab;
  var msg = document.getElementById('ddns-msg');
  var vals = {
    provider: document.getElementById('ddns-provider').value, domain: val('ddns-domain'),
    user: val('ddns-user'), pass: (document.getElementById('ddns-pass').value || '').trim(), host: val('ddns-host')
  };
  if (!vals.domain || !vals.user || !vals.pass || !vals.host) {
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Domain, user, password, and host are required.'; return;
  }
  var wanDomain = document.getElementById('ddns-wan').value;
  if (!wanDomain) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Choose a WAN.'; return; }
  if (!confirm('Add DDNS? The password goes to the router inside the URL (firmware limit) and may stay in router logs, DevTools, and proxy logs.')) return;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Adding…';
  var ddnsBtn = document.getElementById('ddns-add');
  if (ddnsBtn) ddnsBtn.disabled = true;
  savingOps++;
  try {
    var res = await addDdns(wanDomain, vals);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DDNS_PAGE, 'stDdns', parseDdns).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = check.some(function (e) { return normSsid(e.name) === normSsid(vals.domain) && normSsid(e.user) === normSsid(vals.user) && normSsid(e.provider) === normSsid(vals.provider) && normSsid(e.host) === normSsid(vals.host); });
    S.ddns = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('ddns-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? 'Saved and verified.' : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('ddns-add', ddnsBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('ddns-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('ddns-add', ddnsBtn);
  } finally {
    savingOps--;
    vals.pass = '';
    try { var pwEl = document.getElementById('ddns-pass'); if (pwEl) pwEl.value = ''; } catch (e2) {}
  }
}
async function onDdnsDel(domain, btn) {
  var myTab = S.tab;
  if (!confirm('Delete this DDNS entry?')) return;
  btn.disabled = true;
  savingOps++;
  try {
    var res = await delDdns(domain);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(DDNS_PAGE, 'stDdns', parseDdns, { expectEmpty: true }).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var gone = !check.some(function (e) { return e.domain === domain; });
    S.ddns = check;
    if (gone) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('ddns-msg');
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
    var m3 = document.getElementById('ddns-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
function onLoidToggle() {
  var b = document.getElementById('loid-eye');
  var msg = document.getElementById('loid-msg');
  if (!S.ontAuth || !S.ontAuth.loid || !b) return;
  if (b.getAttribute('aria-pressed') === 'true') {
    b.setAttribute('aria-pressed', 'false'); b.textContent = 'Show LOID';
    if (msg) { msg.className = 'msg'; msg.textContent = ''; }
  } else {
    b.setAttribute('aria-pressed', 'true'); b.textContent = 'Hide LOID';
    if (msg) { msg.className = 'msg'; msg.textContent = 'LOID: ' + S.ontAuth.loid; }
    setTimeout(function () { var b2 = document.getElementById('loid-eye'); if (b2 && b2.getAttribute('aria-pressed') === 'true') { b2.setAttribute('aria-pressed', 'false'); b2.textContent = 'Show LOID'; var m2 = document.getElementById('loid-msg'); if (m2) { m2.className = 'msg'; m2.textContent = ''; } } }, 15000);
  }
}
async function onUpnpToggle() {
  var myTab = S.tab;
  var msg = document.getElementById('upnp-msg');
  var target = !(S.upnp && (S.upnp.main || S.upnp.slv));
  if (target && !confirm('Turn on UPnP? Apps on the LAN can open ports automatically.')) return;
  msg.className = 'msg'; msg.textContent = 'Saving…';
  var upnpBtn = document.getElementById('upnp-toggle');
  if (upnpBtn) upnpBtn.disabled = true;
  savingOps++;
  try {
    var res = await setUpnp(target);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var check = await verifyRead(UPNP_PAGE, 'enblMainUpnp', parseUpnp).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var mainOk = !check.hasMain || check.main === target;
    var slvOk = !check.hasSlv || check.slv === target;
    var seen = (check.hasMain || check.hasSlv) && mainOk && slvOk;
    S.upnp = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('upnp-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? ('UPnP ' + (target ? 'on' : 'off') + ' and verified.') : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('upnp-toggle', upnpBtn); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('upnp-msg');
    if (m3) {
      if (e.message === 'partial') { m3.className = 'msg err'; m3.textContent = 'UPnP partially applied. Main and slave units differ. Reload data and check.'; }
      else { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    }
    enableBtn('upnp-toggle', upnpBtn);
  } finally { savingOps--; }
}
async function setAcl(which, target) {
  var fresh = await verifyRead(ACL_PAGE, 'stAclInfo', parseAcl).catch(rethrowExpired);
  if (!fresh || !fresh.domain) throw new Error('acl-unreadable');
  S.acl = fresh;
  var telnetLan = which === 'lan' ? target : fresh.telnetLan;
  var telnetWifi = which === 'wifi' ? target : fresh.telnetWifi;
  var token = '';
  try { token = await pageToken(ACL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var domain = fresh.domain;
  var httpWifi = fresh.httpWifi ? '1' : '0';
  return cgiWrite('/set.cgi?x=' + encodeURIComponent(domain) + '&RequestFile=' + ACL_PAGE, {
    'x.TELNETLanEnable': telnetLan ? '1' : '0',
    'x.HTTPWifiEnable': httpWifi,
    'x.TELNETWifiEnable': telnetWifi ? '1' : '0',
    'x.X_HW_Token': token
  });
}
function onAccPwSave() {
  var msg = document.getElementById('acc-pw-msg');
  var oldPw = document.getElementById('acc-old').value || '';
  var nw = document.getElementById('acc-new').value || '';
  var nw2 = document.getElementById('acc-new2').value || '';
  if (!oldPw || !nw) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Enter the old and new passwords.'; return; }
  if (!nw.trim()) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'New password cannot be empty or spaces only.'; return; }
  if (nw !== nw2) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'New password and confirmation do not match.'; return; }
  if (nw.length < 6) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'New password must be at least 6 characters.'; return; }
  if (nw.length > 64) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'New password must be at most 64 characters.'; return; }
  if (/[\\/+]/.test(nw)) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Avoid the characters \\ / + (rejected by firmware).'; return; }
  msg.setAttribute('role', 'status');
  copyText(nw, msg, 'New password valid and copied. The console deliberately does not submit directly: how the firmware encodes the password and the account node are unverified, and a wrong value can lock the router. Open the Stock UI below and paste the password there.');
  ['acc-old', 'acc-new', 'acc-new2'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
}
async function onAclToggle(which) {
  var myTab = S.tab;
  var msg = document.getElementById('acl-msg');
  if (!S.acl) { msg.className = 'msg err'; msg.textContent = 'Status not read yet. Choose Reload data, then try again.'; return; }
  var target = which === 'lan' ? !S.acl.telnetLan : !S.acl.telnetWifi;
  if (target && !confirm('Turn on Telnet ' + (which === 'lan' ? 'LAN' : 'WiFi') + '? Port 23 opens with the current root password.')) return;
  msg.className = 'msg'; msg.textContent = 'Saving…';
  var aclLan = document.getElementById('acl-lan'), aclWifi = document.getElementById('acl-wifi');
  if (aclLan) aclLan.disabled = true;
  if (aclWifi) aclWifi.disabled = true;
  savingOps++;
  try {
    var res = await setAcl(which, target);
    if (S.tab !== myTab) { awayNote(myTab, !res.ok); return; }
    if (!res.ok && res.code !== 'unknown') throw new Error(errText(res.code));
    var sentHttp = S.acl ? !!S.acl.httpWifi : null;
    var check = await verifyRead(ACL_PAGE, 'stAclInfo', parseAcl).catch(rethrowExpired);
    if (S.tab !== myTab) { awayNote(myTab, false); return; }
    if (!check) throw new Error('verify-unreadable');
    var seen = (which === 'lan' ? check.telnetLan : check.telnetWifi) === target;
    var httpSame = sentHttp == null || !!check.httpWifi === sentHttp;
    S.acl = check;
    if (seen) dropDraft(S.tab); else snapTab(S.tab);
    render();
    restoreTab(S.tab);
    var m2 = document.getElementById('acl-msg');
    if (m2) {
      m2.className = seen ? 'msg ok' : 'msg err';
      m2.textContent = seen ? ('Telnet ' + (which === 'lan' ? 'LAN' : 'WiFi') + ' ' + (target ? 'on' : 'off') + ' and verified.' + (httpSame ? '' : ' Warning: HTTP WiFi changed.')) : 'Router replied OK but not visible yet. Reload data and check.';
    }
  } catch (e) {
    if (e && e.expired) { enableBtn('acl-lan'); enableBtn('acl-wifi'); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    var m3 = document.getElementById('acl-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = userErr(e.message || 'network'); }
    enableBtn('acl-lan'); enableBtn('acl-wifi');
  } finally { savingOps--; }
}
function validProfile(p) {
  if (!p || !plainObj(p) || typeof p.name !== 'string' || !p.name || p.name.length > 40 || !Number.isFinite(p.at)) return false;
  if (p.dns != null) {
    if (!Array.isArray(p.dns)) return false;
    var pd0 = p.dns[0] || '', pd1 = p.dns[1] || '';
    if ((pd0 && !validDnsIp(pd0)) || (pd1 && !validDnsIp(pd1))) return false;
  }
  if (p.dhcp && !(plainObj(p.dhcp) && typeof p.dhcp.enable === 'boolean' && validIp(p.dhcp.gw || '') && validIp(p.dhcp.mask || '') && validIp(p.dhcp.start || '') && validIp(p.dhcp.end || '') && /^\d+$/.test(String(p.dhcp.lease || '')) && +p.dhcp.lease >= 60 && +p.dhcp.lease <= 9999999 && (!p.dhcp.dns1 || validDnsIp(p.dhcp.dns1 || '')) && (!p.dhcp.dns2 || validDnsIp(p.dhcp.dns2 || '')))) return false;
  if (p.firewall && !(plainObj(p.firewall) && typeof p.firewall.level === 'string' && p.firewall.level)) return false;
  if (p.upnp && !(plainObj(p.upnp) && typeof p.upnp.on === 'boolean')) return false;
  if (p.wlanAdv) {
    if (!plainObj(p.wlanAdv)) return false;
    var bk = Object.keys(p.wlanAdv);
    for (var bi = 0; bi < bk.length; bi++) {
      var band = bk[bi];
      var bv = p.wlanAdv[band];
      if (!plainObj(bv) || !/^\d+$/.test(String(bv.channel == null ? '' : bv.channel)) || typeof bv.autoch !== 'boolean' || !/^\d+$/.test(String(bv.ht20 == null ? '' : bv.ht20)) || !/^\d+$/.test(String(bv.power == null ? '' : bv.power)) || !bv.regdom) return false;
      var chNum = +bv.channel;
      var chOk = band === '2G' ? (chNum >= 0 && chNum <= 14) : band === '5G' ? (chNum === 0 || (chNum >= 36 && chNum <= 165)) : (chNum >= 0 && chNum <= 165);
      if (!chOk) return false;
    }
  }
  return true;
}
async function onProfileSave() {
  var msg = document.getElementById('prof-msg');
  var name = (document.getElementById('profile-name').value || '').trim();
  if (!name) { msg.className = 'msg err'; msg.textContent = 'Enter a profile name.'; return; }
  if (name.length > 40) { msg.className = 'msg err'; msg.textContent = 'Profile name must be at most 40 characters.'; return; }
  var candidate = Object.assign({ name: name }, captureSettings());
  if (!validProfile(candidate)) { msg.className = 'msg err'; msg.textContent = 'Current settings are incomplete. Reload data and try again.'; return; }
  if (loadProfiles().length >= 50) { msg.className = 'msg err'; msg.textContent = 'Profile list is full (max 50). Delete one first.'; return; }
  var myTab = S.tab;
  var saveBtn = document.getElementById('prof-save');
  if (saveBtn) saveBtn.disabled = true;
  savingOps++;
  try {
  var saved = await withLock('hgconsole-profiles', function () {
    var list = loadProfiles();
    if (list.length >= 50) return 'full';
    if (list.some(function (x) { return x.name === name; })) return 'dup';
    list.push(candidate);
    saveJSON(PROFILES_KEY, list);
    var back = loadProfiles();
    return back.some(function (x) { return x.name === name; });
  }).catch(function () { return false; });
  if (S.tab !== myTab) { awayNote(myTab, saved !== true); return; }
  if (saved === 'dup') { msg = document.getElementById('prof-msg') || msg; msg.className = 'msg err'; msg.textContent = 'Profile "' + name + '" already exists.'; enableBtn('prof-save'); return; }
  if (saved === 'full') { msg = document.getElementById('prof-msg') || msg; msg.className = 'msg err'; msg.textContent = 'Profile list is full (max 50). Delete one first.'; enableBtn('prof-save'); return; }
  if (saved) dropDraft(S.tab); else snapTab(S.tab);
  render();
  restoreTab(S.tab);
  var m2 = document.getElementById('prof-msg');
  if (m2) { m2.className = saved ? 'msg ok' : 'msg err'; m2.textContent = saved ? 'Profile "' + name + '" saved.' : 'Save failed. Storage is full or blocked.'; }
  } finally { savingOps--; }
}
async function onProfileApply(i, btn) {
  var myTab = S.tab;
  var list = loadProfiles();
  var p = list[i];
  if (!p) return;
  var msg = document.getElementById('prof-msg');
  if (!validProfile(p)) { msg.className = 'msg err'; msg.textContent = 'Profile "' + p.name + '" is invalid. Delete and re-save it.'; return; }
  if (!confirm('Apply profile "' + p.name + '"? DNS, DHCP, firewall, UPnP, WiFi advanced get overwritten.')) return;
  btn.disabled = true;
  savingOps++;
  var done = [], fail = [];
  async function step(label, setFn, verifyFn) {
    try {
      var r = await setFn();
      if (r && r.ok === false && r.code !== 'unknown') { fail.push(label + ' (' + r.code + ')'); return; }
      if (verifyFn) {
        var ok = false;
        try {
          ok = await verifyFn();
        } catch (e) {
          if (e && e.expired) throw e;
          ok = false;
        }
        if (!ok) { fail.push(label + ' (not verified)'); return; }
      }
      done.push(label);
    } catch (e) {
      if (e && e.expired) throw e;
      fail.push(label + ' (' + (e.message || 'network') + ')');
    }
  }
  msg.className = 'msg'; msg.textContent = 'Applying…';
  try {
    var dnsSrc = p.dns || (p.dhcp ? [p.dhcp.dns1, p.dhcp.dns2] : null);
    if (dnsSrc && !validDnsIp(dnsSrc[0] || '')) dnsSrc = null;
    if (dnsSrc) { await step('DNS', function () { return setDns(dnsSrc[0], dnsSrc[1]); }, async function () {
      var c = await verifyRead(DHCPSRV_FULL_PAGE, 'dhcpmainst', parseDhcpServer).catch(rethrowExpired);
      if (!c) return false;
      S.dhcpSrvFull = c;
      return normIp(c.dns1) === normIp(dnsSrc[0]) && normIp(c.dns2 || '') === normIp(dnsSrc[1] || '');
    }); if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; } }
    if (p.dhcp) {
      var dd = Object.assign({}, p.dhcp);
      if (dnsSrc) { dd.dns1 = dnsSrc[0]; dd.dns2 = dnsSrc[1]; }
      else if (S.dhcpSrvFull && S.dhcpSrvFull.dns1) { dd.dns1 = S.dhcpSrvFull.dns1; dd.dns2 = S.dhcpSrvFull.dns2; }
      await step('DHCP', function () { return setDhcpSrv(dd); }, async function () {
        var c = await verifyRead(DHCPSRV_FULL_PAGE, 'dhcpmainst', parseDhcpServer).catch(rethrowExpired);
        if (!c) return false;
        S.dhcpSrvFull = c;
        return normIp(c.start) === normIp(dd.start) && normIp(c.end) === normIp(dd.end) && normIp(c.gw) === normIp(dd.gw) && normIp(c.mask) === normIp(dd.mask) &&
          String(c.enabled || '') === (dd.enable ? '1' : '0') && normInt(c.lease) === normInt(dd.lease) &&
          normIp(c.dns1 || '') === normIp(dd.dns1) && normIp(c.dns2 || '') === normIp(dd.dns2 || '');
      });
      if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; }
    }
    if (p.firewall) { await step('Firewall', function () { return setFirewall(p.firewall.level); }, async function () {
      var c = await verifyRead(FIREWALL_PAGE, 'FltsecLevel', parseFirewallFull).catch(rethrowExpired);
      if (!c) return false;
      S.firewallFull = c;
      return c.level === p.firewall.level;
    }); if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; } }
    if (p.upnp) { await step('UPnP', function () { return setUpnp(p.upnp.on); }, async function () {
      var c = await verifyRead(UPNP_PAGE, 'enblMainUpnp', parseUpnp).catch(rethrowExpired);
      if (!c) return false;
      S.upnp = c;
      var mOk = !c.hasMain || c.main === p.upnp.on;
      var sOk = !c.hasSlv || c.slv === p.upnp.on;
      return (c.hasMain || c.hasSlv) && mOk && sOk;
    }); if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; } }
    if (p.wlanAdv) {
      var bands = Object.keys(p.wlanAdv);
      for (var b = 0; b < bands.length; b++) {
        var band = bands[b];
        if (band !== '2G' && band !== '5G') { fail.push('WLAN ' + band + ' (unknown band)'); continue; }
        var v = p.wlanAdv[band];
        var want = band === '2G' ? '2.4G' : '5G';
        var r = S.radios.filter(function (x) { return x.band === want; })[0];
        if (!r) { fail.push('WLAN ' + band + ' (radio missing)'); continue; }
        var wVals = {
          channel: v.autoch ? '0' : v.channel, autoch: v.autoch, ht20: v.ht20,
          power: v.power, regdom: v.regdom
        };
        var wDomain = r.domain, wBand = band;
        await step('WLAN ' + band, function () {
          return setWlanAdv(wDomain, wBand === '2G' ? '1' : '2', wVals);
        }, async function () {
          var vc = await verifyRead(WLANADV_PAGE + '?' + wBand, 'stWlanWifi', parseWlanAdv).catch(rethrowExpired);
          var vr = vc ? vc.filter(function (x) { return x.domain === wDomain; })[0] || null : null;
          if (vr) S.wlanAdv[wBand] = vr;
          if (!vr) return false;
          var chanOk = wVals.autoch || normInt(vr.channel) === normInt(wVals.channel);
          return chanOk && normSsid(vr.regdom) === normSsid(wVals.regdom) && normInt(vr.power) === normInt(wVals.power) &&
            !!vr.autoch === !!wVals.autoch && normInt(vr.ht20) === normInt(wVals.ht20);
        });
        if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; }
      }
    }
    if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; }
    S.loaded.network = false;
    await loadTab('network');
    if (S.tab !== myTab) { awayNote(myTab, fail.length > 0); return; }
    var m2 = document.getElementById('prof-msg');
    if (m2) {
      m2.className = fail.length ? 'msg err' : 'msg ok';
      m2.textContent = (fail.length ? 'Partially applied. ' : 'Done. ') + 'Applied: ' + (done.join(', ') || '-') + (fail.length ? '. Failed: ' + fail.join(', ') : '') + '.';
    }
  } catch (e) {
    if (e && e.expired) { if (btn) btn.disabled = false; return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    if (btn) btn.disabled = false;
    var m3 = document.getElementById('prof-msg');
    if (m3) { m3.className = 'msg err'; m3.textContent = 'Stopped. ' + userErr(e.message || 'network'); }
  } finally { savingOps--; }
}
async function onProfileDel(i) {
  var myTab = S.tab;
  var list = loadProfiles();
  if (!list[i]) return;
  if (!confirm('Delete profile "' + list[i].name + '"?')) return;
  var delName = list[i].name;
  var delBtn = document.querySelector('[data-prof-del="' + i + '"]');
  if (delBtn) delBtn.disabled = true;
  savingOps++;
  try {
  await withLock('hgconsole-profiles', function () {
    var fresh = loadProfiles();
    var idx = -1;
    fresh.forEach(function (x, k) { if (x.name === delName && idx < 0) idx = k; });
    if (idx >= 0) { fresh.splice(idx, 1); saveJSON(PROFILES_KEY, fresh); }
  }).catch(function () {});
  if (S.tab !== myTab) { awayNote(myTab, false); return; }
  dropDraft(S.tab);
  render();
  } finally { savingOps--; }
}
function onProfileExport() {
  var msg = document.getElementById('prof-msg');
  var list = loadProfiles();
  if (!list.length) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'No profiles yet. Fill the form and choose Save current state.'; return; }
  var blob = new Blob([JSON.stringify(list)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hg8245h5-profiles.json';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  msg.className = 'msg ok'; msg.textContent = list.length + ' profiles exported.';
}
function onProfileImport(ev) {
  var msg = document.getElementById('prof-msg');
  var myTab = S.tab;
  var f = ev.target.files[0];
  if (!f) return;
  if (f.size > 1048576) { msg.className = 'msg err'; msg.textContent = 'Profile file too big (max 1 MB).'; ev.target.value = ''; return; }
  var rd = new FileReader();
  rd.onload = async function () {
    try {
      savingOps++;
      var arr = JSON.parse(rd.result);
      if (!Array.isArray(arr)) throw new Error('bad');
      var ok = arr.filter(validProfile);
      if (!ok.length) throw new Error('bad');
      var list = loadProfiles();
      var incoming = ok.filter(function (p) { return !list.some(function (x) { return x.name === p.name; }); });
      if (list.length + incoming.length > 50) { msg.className = 'msg err'; msg.textContent = 'Profile list is full (max 50). Delete one first.'; ev.target.value = ''; return; }
      incoming.forEach(function (p) { list.push(p); });
      await withLock('hgconsole-profiles', function () {
        var fresh = loadProfiles();
        list.forEach(function (p) {
          if (fresh.length >= 50) return;
          if (!fresh.some(function (x) { return x.name === p.name; })) fresh.push(p);
        });
        saveJSON(PROFILES_KEY, fresh);
      }).catch(function () {});
      var back = loadProfiles();
      var savedN = ok.filter(function (p) { return back.some(function (x) { return x.name === p.name; }); }).length;
      if (S.tab !== myTab) { awayNote(myTab, savedN !== ok.length); return; }
      if (savedN) dropDraft(S.tab); else snapTab(S.tab);
      render();
      restoreTab(S.tab);
      var m2 = document.getElementById('prof-msg');
      if (m2) {
        m2.className = savedN ? 'msg ok' : 'msg err';
        m2.textContent = savedN === ok.length ? ok.length + ' profiles imported.' : 'Saved ' + savedN + ' of ' + ok.length + ' profiles. Storage is full or blocked.';
      }
    } catch (e) {
      if (S.tab !== myTab) { awayNote(myTab, true); return; }
      msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Not a valid profile file. Pick a file exported by this console.';
    } finally { savingOps--; }
    ev.target.value = '';
  };
  rd.onerror = function () { msg.className = 'msg err'; msg.textContent = 'Failed to read file. Try again.'; ev.target.value = ''; };
  rd.readAsText(f);
}
function dlTextFile(name, text, type) {
  var blob = new Blob([text], { type: type || 'text/plain' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
var CRACK_DEFAULTS = ['admintelecom', 'telecomadmin', 'nE7jA%5m', 'admintelecom123', 'telecomadmin123',
  'admin', 'administrator', 'password', 'password123', 'admin123', 'admin1234', 'adminHW', 'root', 'toor',
  'support', 'Support', 'support123', 'user', 'user123', 'useradmin', 'operator', 'guest', 'guest123',
  '12345678', '123456789', '87654321', '00000000', '11111111', '88888888', '66666666', '1234567890',
  'qwerty123', 'letmein123', 'welcome123', 'changeme123', 'default123',
  'superadmin', 'super123', 'admin@123', 'Admin@123', 'P@ssw0rd', 'Passw0rd', 'password1', 'Admin1234',
  'huawei', 'Huawei', 'huawei123', 'Huawei123', 'HG8245H5', 'hg8245h5', 'ont12345', 'gpon1234'];
var crackJob = null;
var quickJob = null;
function cfgCliHtml() {
  var cli = S.cfgCli || [];
  var rows = cli.length ? cli.map(function (c) {
    var act = (c.pwFound ? maskedPwHtml(c.pwFound) + ' ' : '') + (c.hex ? '<button class="btn small" data-crackcli="' + esc(c.user) + '">Crack</button> <button class="btn small" data-hccli="' + esc(c.user) + '">Hashcat</button>' : '<span class="dim">Mode ' + esc(c.mode || '?') + '</span>');
    return '<tr><td data-h="Account" class="mono">' + esc(c.user) + '</td><td data-h="Mode" class="mono">' + esc(c.mode || '-') + '</td><td data-h="Action">' + act + '</td></tr>';
  }).join('') : '<tr><td colspan="3">No CLI accounts.</td></tr>';
  var t = S.cfgTelnet;
  var tline = t ? ('Telnet: ' + (t.access === '1' ? 'ACTIVE port ' + (t.port || '23') + ' (try root / adminHW)' : 'off')) : 'Telnet status not read.';
  return '<p class="dim" style="margin:12px 0 6px">CLI accounts (Telnet/serial):</p>' +
    '<div style="overflow-x:auto"><table class="grid" aria-label="Crack targets"><thead><tr><th>Account</th><th>Mode</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<p class="dim" style="font-size:12px">' + esc(tline) + '</p>';
}
function onCrackOpen(cli, user) {
  if (S.crackRunning) {
    var m0 = document.getElementById('cfg-crack-msg');
    if (m0) { m0.className = 'msg'; m0.textContent = 'Stop the running scan first.'; }
    return;
  }
  var list = cli ? S.cfgCli : S.cfgUsers, u = null;
  (list || []).forEach(function (x) { if (x.user === user) u = x; });
  var row = document.getElementById('cfg-crackrow');
  var msg = document.getElementById('cfg-crack-msg');
  if (!u || !u.hex || !row) return;
  S.crackTarget = { user: u.user, salt: u.salt, want: u.hex, cli: !!cli };
  document.getElementById('cfg-crack-tgt').textContent = 'Target: ' + u.user + (cli ? ' (CLI)' : ' (web)') + ' Salt: ' + u.salt;
  document.getElementById('cfg-crack-hash').textContent = 'Hash: ' + u.hex;
  document.getElementById('cfg-crack-bar').style.width = '0%';
  msg.className = 'msg'; msg.textContent = 'Ready. PBKDF2-SHA256 5000x per candidate, computed locally in the browser.';
  row.style.display = '';
  row.scrollIntoView({ block: 'nearest' });
}
function onCrackStop() {
  var msg = document.getElementById('cfg-crack-msg');
  if (crackJob) crackJob.stop = true;
  else if (quickJob) { if (msg) { msg.className = 'msg'; msg.textContent = 'Quick check is running and cannot be stopped. Wait a moment, then try again.'; } }
  else if (msg) { msg.className = 'msg'; msg.textContent = 'Nothing is running.'; }
}
async function onCrackStart() {
  var t = S.crackTarget;
  var msg = document.getElementById('cfg-crack-msg');
  var bar = document.getElementById('cfg-crack-bar');
  if (!t) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Pick a target first (the Crack button).'; return; }
  if (crackJob) { msg.className = 'msg'; msg.textContent = 'A scan is already running. Choose Stop first to restart it.'; return; }
  if (quickJob) { msg.className = 'msg'; msg.textContent = 'Quick check is running. Wait a moment, then try again.'; return; }
  var cands = [], seen = {};
  var truncated = false, longLines = false;
  if (document.getElementById('cfg-crack-def').checked) cands = cands.concat(CRACK_DEFAULTS);
  document.getElementById('cfg-crack-words').value.split(/\r?\n/).forEach(function (w) { w = w.trim(); if (!w) return; if (w.length > 128) { w = w.slice(0, 128); longLines = true; } cands.push(w); });
  cands = cands.filter(function (w) { if (seen[w]) return false; seen[w] = 1; return true; });
  if (cands.length > 100000) { cands = cands.slice(0, 100000); truncated = true; }
  if (!cands.length) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'The list is empty. Add passwords or keep the built-in list on.'; return; }
  var capNote = (truncated ? ' List capped at 100,000 candidates.' : '') + (longLines ? ' Long lines cut at 128 characters.' : '');
  crackJob = { stop: false };
  S.crackRunning = true;
  var myCfg = S.cfgGen;
  var t0 = Date.now(), i;
  msg.className = 'msg'; msg.setAttribute('role', 'status'); msg.textContent = 'Running…' + capNote;
  for (i = 0; i < cands.length; i++) {
    if (crackJob.stop || !document.getElementById('cfg-crack-go') || S.cfgGen !== myCfg) break;
    var hex = '';
    try { hex = pbkdf2Sha256Hex(cands[i], t.salt, 5000, 32); } catch (e) { crackJob = null; S.crackRunning = false; msg.className = 'msg err'; msg.textContent = 'Compute failed (' + i + '). Shorten the list and try again.'; return; }
    if (hex === t.want) {
      bar.style.width = '100%';
      msg.className = 'msg ok';
      msg.innerHTML = esc('Found: ') + maskedPwHtml(cands[i]) + esc(' (account ' + t.user + '). Sign in manually in the Stock UI.');
      bindMaskedPw(msg);
      crackJob = null; S.crackRunning = false;
      return;
    }
    if (i % 4 === 3) {
      var el = (Date.now() - t0) / 1000;
      bar.style.width = Math.floor(((i + 1) / cands.length) * 100) + '%';
      msg.textContent = 'Running ' + (i + 1) + '/' + cands.length + ' (' + ((i + 1) / Math.max(el, 0.1)).toFixed(0) + '/sec)…';
      await new Promise(function (r) { setTimeout(r, 0); });
    }
  }
  if (S.cfgGen !== myCfg) { crackJob = null; S.crackRunning = false; return; }
  var done = i, el2 = (Date.now() - t0) / 1000;
  bar.style.width = Math.floor((done / cands.length) * 100) + '%';
  if (crackJob.stop) { msg.className = 'msg'; msg.textContent = 'Stopped at ' + done + '/' + cands.length + '.' + capNote; }
  else { msg.className = 'msg err'; msg.textContent = 'Not found in ' + done + ' candidates (' + (done / Math.max(el2, 0.1)).toFixed(0) + '/sec). Add to the list or copy the hashcat line.' + capNote; }
  crackJob = null; S.crackRunning = false;
}
function hcLineFor(t) {
  var hb = hexToBytes(t.want), bin = '', i;
  for (i = 0; i < hb.length; i++) bin += String.fromCharCode(hb[i]);
  return '$pbkdf2-sha256$5000$' + b64(t.salt).replace(/=+$/, '') + '$' + btoa(bin).replace(/=+$/, '');
}
function onHcCopyBtn() {
  var t = S.crackTarget;
  if (!t) { var m0 = document.getElementById('cfg-crack-msg'); if (m0) { m0.className = 'msg err'; m0.setAttribute('role', 'alert'); m0.textContent = 'Pick a target first (the Crack button).'; } return; }
  copyText(hcLineFor(t), document.getElementById('cfg-crack-msg'), 'Hashcat line copied (mode 10900).');
}
function onHcRow(cli, user) {
  var list = cli ? S.cfgCli : S.cfgUsers, u = null;
  (list || []).forEach(function (x) { if (x.user === user) u = x; });
  if (!u || !u.hex) return;
  copyText(hcLineFor({ salt: u.salt, want: u.hex }), document.getElementById('cfg-an-msg'), 'Hashcat line ' + user + ' copied (mode 10900).');
}
function cfgEncFields(xml) {
  var out = [], seen = {}, m;
  function add(ctx, raw) {
    if (seen[raw]) return;
    seen[raw] = 1;
    var plain = hwFieldPlain(raw);
    if (plain === '') return;
    var hashLike = /^[0-9a-fA-F]{64}$/.test(plain);
    out.push({ ctx: ctx + (hashLike ? ' (hash-like)' : ''), val: plain });
  }
  var re1 = /([A-Za-z0-9_:]+)="(\$[12][^"]*?\$)"/g;
  while ((m = re1.exec(xml))) add(m[1], m[2]);
  var re2 = /<([A-Za-z0-9_:]+)[^>]*>(\$[12][^<]*?\$)<\/\1>/g;
  while ((m = re2.exec(xml))) add(m[1], m[2]);
  return out;
}
function cfgAnalysisHtml(xml) {
  var users = S.cfgUsers && S.cfgUsers.length ? S.cfgUsers : parseCfgUsers(xml);
  var urows = users.length ? users.map(function (u) {
    var role = u.level === '0' ? 'Super-admin' : (u.level === '1' ? 'Normal' : 'lv' + esc(u.level));
    var pw = u.pwFound ? maskedPwHtml(u.pwFound) : (u.locked ? '<span class="dim">Locked (unreadable)</span>' : (u.pw ? maskedPwHtml(u.pw) : '<span class="dim">-</span>'));
    var act = u.hex ? '<button class="btn small" data-crack="' + esc(u.user) + '">Crack</button> <button class="btn small" data-hc="' + esc(u.user) + '">Hashcat</button>' : (u.locked ? '<span class="dim">Mode ' + esc(u.passmode || '?') + '</span>' : '');
    return '<tr><td data-h="Account" class="mono">' + esc(u.user) + '</td><td data-h="Role">' + role + '</td><td data-h="Active">' + (u.enabled === '0' ? 'Off' : 'Yes') + '</td><td data-h="Password">' + pw + '</td><td data-h="Action">' + act + '</td></tr>';
  }).join('') : '<tr><td colspan="5">No accounts in this file.</td></tr>';
  var wifi = cfgWifiList(xml);
  var wrows = wifi.length ? wifi.map(function (w) {
    var pwCell;
    if (w.psk && /^[0-9a-fA-F]{64}$/.test(w.psk)) pwCell = maskedPwHtml(w.psk) + ' (hash-like)';
    else if (w.psk) pwCell = maskedPwHtml(w.psk);
    else if (w.kp) {
      var kpPlain = '';
      try { kpPlain = hwFieldPlain(w.kp) || ''; } catch (e) { kpPlain = ''; }
      pwCell = kpPlain ? maskedPwHtml(kpPlain) : '<span class="dim">KP-UNSUPPORTED</span>';
    }
    else pwCell = '<span class="dim">(empty)</span>';
    return '<tr><td data-h="Radio" class="mono">.' + esc(w.instance) + '</td><td data-h="SSID">' + esc(w.ssid || '-') + '</td><td data-h="Password">' + pwCell + '</td></tr>';
  }).join('') : '<tr><td colspan="3">No WiFi data in this file.</td></tr>';
  var tele = null;
  users.forEach(function (u) { if (u.user === 'telecomadmin') tele = u; });
  var noteHtml;
  if (!tele) noteHtml = esc('telecomadmin is not in this file.');
  else if (tele.locked) noteHtml = esc(tele.hex ? 'telecomadmin locked (PBKDF2). Next step: Crack it in the table, or build a patched file below.' : 'telecomadmin mode ' + tele.passmode + ' (not supported yet). Next step: build a patched file below.');
  else noteHtml = esc('telecomadmin plaintext: ') + maskedPwHtml(tele.pw);
  var findings = auditFindings(users, S.cfgCli || [], S.cfgTelnet, wifi, wpsActive());
  var encFields = cfgEncFields(xml);
  var encHtml = encFields.length ? '<p class="dim" style="margin:12px 0 6px">Encrypted fields read (' + encFields.length + '):</p><div style="overflow-x:auto"><table class="grid" aria-label="Encrypted fields"><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody>' + encFields.map(function (e) { return '<tr><td data-h="Field" class="mono">' + esc(e.ctx) + '</td><td data-h="Value">' + maskedPwHtml(e.val) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="dim" style="font-size:12px">Includes PPPoE and broadband passwords. Do not share.</p>' : '';
  return auditHtml(findings) + '<div style="overflow-x:auto"><table class="grid" aria-label="Config accounts"><thead><tr><th>Account</th><th>Role</th><th>Active</th><th>Password</th><th></th></tr></thead><tbody>' + urows + '</tbody></table></div>' +
    '<div style="overflow-x:auto;margin-top:8px"><table class="grid" aria-label="Config WiFi"><thead><tr><th>Radio</th><th>SSID</th><th>Password</th></tr></thead><tbody>' + wrows + '</tbody></table></div>' +
    '<p class="dim" style="font-size:12px">' + noteHtml + '</p>' + encHtml + cfgCliHtml();
}
var QUICK_DEFAULTS = ['admin', 'adminHW', 'telecomadmin', 'admintelecom', 'support', 'Support', 'root', 'user', 'guest', 'password', 'password123', 'admin123', '12345678', 'superadmin', 'huawei123', 'nE7jA%5m'];
function wpsActive() {
  for (var k in S.wps) { var md = String((S.wps[k] && S.wps[k].method) || '').toLowerCase(); if (md && md !== '-' && md !== 'disabled') return true; }
  return false;
}
function auditHtml(f) {
  var hi = 0, i;
  f = f || [];
  for (i = 0; i < f.length; i++) if (f[i].sev === 'high') hi++;
  var head = '<p class="dim" style="margin:0 0 6px">Security audit: ' + (f.length ? f.length + ' findings (' + hi + ' serious)' : 'no findings') + '.</p>';
  var sc = securityScore(f);
  var scStatus = sc.cls === 'on' ? 'up' : (sc.cls === 'warn' ? 'unknown' : 'down');
  var scoreHtml = '<div class="strip" style="margin:0 0 12px"><span class="status ' + scStatus + '">' + sc.score + '</span><div class="meta"><span>Security score <b>' + esc(sc.grade) + '</b></span><span class="dim">out of 100, minus 25 per serious finding and 10 per warning</span></div></div>';
  return scoreHtml + head + f.map(function (x) {
    var cls = x.sev === 'high' ? 'pill bad' : (x.sev === 'ok' ? 'pill on' : 'pill');
    var tag = x.sev === 'high' ? 'Serious' : (x.sev === 'ok' ? 'Info' : 'Check');
    return '<p style="margin:4px 0"><span class="' + cls + '">' + tag + '</span> ' + auditTextHtml(x.text) + '</p>';
  }).join('');
}
function cfgIngest(text, name) {
  S.cfgText = text; S.cfgPatched = ''; S.cfgPatchedTarget = ''; S.cfgGen = (S.cfgGen || 0) + 1;
  S.cfgUsers = parseCfgUsers(text);
  S.cfgUsers.forEach(function (u) { u.hex = (u.locked && u.passmode === '3' && u.stored) ? hwDecryptStored92(u.stored) : ''; u.pwFound = ''; });
  S.cfgCli = parseCfgCliUsers(text);
  S.cfgCli.forEach(function (c) { c.hex = c.stored ? hwDecryptStored92(c.stored) : ''; c.pwFound = ''; });
  S.cfgTelnet = parseCfgTelnet(text);
  S.crackTarget = null;
}
function cfgShowResults() {
  var out = document.getElementById('cfg-an-out');
  if (!out) return;
  out.innerHTML = cfgAnalysisHtml(S.cfgText);
  bindMaskedPw(out);
  var pr = document.getElementById('cfg-patchrow');
  if (pr) pr.style.display = '';
  var ur = document.getElementById('cfg-uprow');
  if (ur) ur.style.display = '';
  var up = document.getElementById('cfg-up-patch');
  if (up) up.disabled = !S.cfgPatched;
}
async function runQuickDefaults(msg) {
  var myGen = S.cfgGen;
  var tgts = [];
  (S.cfgUsers || []).forEach(function (u) { if (u.hex) tgts.push(u); });
  (S.cfgCli || []).forEach(function (c) { if (c.hex) tgts.push(c); });
  if (!tgts.length) return;
  if (quickJob) return;
  if (crackJob) return;
  quickJob = true;
  try {
  var i, j;
  for (i = 0; i < QUICK_DEFAULTS.length; i++) {
    var left = false;
    for (j = 0; j < tgts.length; j++) {
      var t = tgts[j];
      if (t.pwFound) continue;
      left = true;
      try { if (pbkdf2Sha256Hex(QUICK_DEFAULTS[i], t.salt, 5000, 32) === t.hex) t.pwFound = QUICK_DEFAULTS[i]; }
      catch (e) { if (msg) { msg.className = 'msg err'; msg.textContent = 'Quick check failed. Try again.'; } return; }
    }
    if (!left) break;
    if (S.cfgGen !== myGen) return;
    if (msg) msg.textContent = 'Checking common passwords ' + (i + 1) + '/' + QUICK_DEFAULTS.length + '…';
    await new Promise(function (r) { setTimeout(r, 0); });
  }
  if (S.cfgGen !== myGen) return;
  var hits = tgts.filter(function (t) { return t.pwFound; }).length;
  cfgShowResults();
  if (msg) { msg.className = 'msg ' + (hits ? 'err' : 'ok'); msg.textContent = hits ? hits + ' account(s) with a common password (see findings).' : 'No common password from ' + QUICK_DEFAULTS.length + ' candidates.'; }
  } finally { quickJob = null; }
}
async function onCfgLive() {
  var msg = document.getElementById('cfg-an-msg');
  if (!msg) return;
  if (!S.role || isLimited()) { msg.className = 'msg err'; msg.textContent = !S.role ? 'Role unknown. Reload data.' : 'Needs a Support login (the config page is hidden for Admin). Log out, then sign in as Support.'; return; }
  msg.className = 'msg'; msg.textContent = 'Downloading config from the router…';
  var text = '';
  try { text = await fetchConfigText(); }
  catch (e) {
    if (e && e.expired) return boot(true);
    msg.className = 'msg err'; msg.textContent = 'Failed to read config from the router (' + readErr(e) + '). Try downloading it manually.';
    return;
  }
  cfgIngest(text, 'router-live');
  cfgShowResults();
  msg.className = 'msg ok'; msg.textContent = 'Router config read (' + text.length + ' byte' + (text.length === 1 ? '' : 's') + ').';
  runQuickDefaults(msg);
}
function onCfgAnalyze() {
  var msg = document.getElementById('cfg-an-msg');
  var inp = document.getElementById('cfg-file');
  var f = inp && inp.files && inp.files[0];
  if (!f) { msg.className = 'msg err'; msg.textContent = 'Pick a config file first.'; return; }
  if (f.size > 10485760) { msg.className = 'msg err'; msg.textContent = 'Config file too big (max 10 MB).'; return; }
  msg.className = 'msg'; msg.textContent = 'Reading…';
  var rd = new FileReader();
  rd.onload = function () {
    var buf = new Uint8Array(rd.result || []);
    var enc = buf.length >= 8 && (new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(0, true) === 1 || (buf[0] === 0x67 && buf[1] === 0x66 && buf[2] === 0x63 && buf[3] === 0x71));
    function proceed(text) {
      if (text.length > 20000000) { msg.className = 'msg err'; msg.textContent = 'Decoded config too big (max 20 MB).'; return; }
      if (text.indexOf('InternetGatewayDevice') < 0 || text.length < 1000) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Not a valid config file. Pick a file exported by this console.'; return; }
      cfgIngest(text, f.name);
      cfgShowResults();
      msg.className = 'msg ok'; msg.textContent = f.name + ' read (' + text.length + ' byte)' + (enc ? ', decrypted' : '') + '.';
      runQuickDefaults(msg);
    }
    if (enc) {
      msg.textContent = 'Decrypting config…';
      hwDecryptConfigXml(buf).then(proceed, function (e) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Decryption failed (' + (e && e.message ? e.message : 'format not supported') + '). Pick the original file, or re-export it from the router.'; });
    } else {
      var text = '';
      try { text = new TextDecoder('utf-8', { fatal: false }).decode(buf); } catch (e) {}
      proceed(text);
    }
  };
  rd.onerror = function () { msg.className = 'msg err'; msg.textContent = 'Failed to read file. Try again.'; };
  rd.readAsArrayBuffer(f);
}
function onCfgPatch() {
  var msg = document.getElementById('cfg-patch-msg');
  var pwEl = document.getElementById('cfg-newpass');
  var pw = pwEl ? pwEl.value.trim() : '';
  if (!S.cfgText) { msg.className = 'msg err'; msg.textContent = 'Analyze a file first.'; return; }
  var target = ((document.getElementById('cfg-target') || {}).value || 'telecomadmin').trim();
  var r = patchCfgSuperadmin(S.cfgText, target, pw);
  if (!r.ok) { msg.className = 'msg err'; msg.textContent = r.err; return; }
  S.cfgPatched = r.text;
  S.cfgPatchedTarget = target;
  if (pwEl) pwEl.value = '';
  dlTextFile('hw_ctree-patched.xml', r.text, 'text/xml');
  document.getElementById('cfg-up-patch').disabled = false;
  msg.className = 'msg ok'; msg.textContent = 'Downloaded. Tick the backup confirmation, then upload it.';
}
async function uploadConfigXml(text) {
  try { await apiText('html/ssmp/common/StartFileLoad.asp'); } catch (e) {}
  var tok = null;
  try { tok = parseOnttoken(await apiText('html/ssmp/reset/reset.asp')); } catch (e) { if (e && e.expired) throw e; }
  if (!tok) {
    try { tok = parseOnttoken(await apiText(CFGFILE_PAGE)); } catch (e) { if (e && e.expired) throw e; }
  }
  if (!tok) return 'notoken';
  var fd = new FormData();
  fd.append('onttoken', tok);
  fd.append('browse', new Blob([text], { type: 'text/xml' }), 'hw_ctree.xml');
  var r = await fetchT('/cfgfileupload.cgi?RequestFile=html/ssmp/reset/reset.asp&FileType=config', { method: 'POST', body: fd, credentials: 'same-origin' }, 60000);
  var body = '';
  try { body = await r.text(); } catch (e) { return 'dropped'; }
  if (looksLoggedOut(r, body)) throw new SessionExpired();
  if (!r.ok) return 'http-' + r.status;
  var err = parseErrCode(body);
  if (err === '0x0' || body.indexOf('s131a') >= 0) return 'reboot';
  if (err !== null || body.indexOf('s1012') >= 0) return 'rejected';
  return 'unknown';
}
async function onCfgUpload(which) {
  var myTab = S.tab;
  var msg = document.getElementById('cfg-up-msg');
  if (!S.role || isLimited()) { msg.className = 'msg err'; msg.textContent = !S.role ? 'Role unknown. Reload data.' : 'Needs a Support login (the config page is hidden for Admin). Log out, then sign in as Support.'; return; }
  var text = which === 'patch' ? S.cfgPatched : S.cfgText;
  var label = which === 'patch' ? 'patched file' : 'original file';
  if (!text) { msg.className = 'msg err'; msg.textContent = 'Analyze a file first.'; return; }
  var cb = document.getElementById('cfg-backup');
  if (!cb || !cb.checked) { msg.className = 'msg err'; msg.textContent = 'Tick the backup confirmation first.'; return; }
  if (text.indexOf('InternetGatewayDevice') < 0 || text.length < 1000) { msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = 'Not a valid config file. Pick a file exported by this console.'; return; }
  if (!confirm('Upload ' + label + '? The router restarts for 2-3 minutes. A wrong file can brick it. Continue?')) return;
  msg.className = 'msg'; msg.textContent = 'Uploading ' + label + '…';
  var upPatch = document.getElementById('cfg-up-patch'), upOrig = document.getElementById('cfg-up-orig');
  if (upPatch) upPatch.disabled = true;
  if (upOrig) upOrig.disabled = true;
  savingOps++;
  function upEnable() { enableBtn('cfg-up-orig'); var a = document.getElementById('cfg-up-patch'); if (a) a.disabled = !S.cfgPatched; }
  var res;
  try { res = await uploadConfigXml(text); }
  catch (e) {
    if (e && e.expired) { upEnable(); return boot(true); }
    if (S.tab !== myTab) { awayNote(myTab, true); return; }
    msg.className = 'msg err'; msg.textContent = 'Upload failed. The router probably did not change. Check the connection and try again.';
    upEnable();
    return;
  } finally { savingOps--; }
  if (S.tab !== myTab) { awayNote(myTab, res !== 'reboot' && res !== 'dropped'); return; }
  if (res === 'reboot') {
    msg.className = 'msg ok'; msg.textContent = 'Accepted, the router restarts. Wait 2-3 minutes, sign in again' + (which === 'patch' ? ' as ' + (S.cfgPatchedTarget || 'the patch target account') + '.' : '.');
    upEnable();
    var myTabPoll = S.tab;
    (function poll(n) {
      var live0 = document.getElementById('cfg-up-msg');
      if (n <= 0 || S.tab !== myTabPoll || !live0) return;
      setTimeout(function () {
        fetchT('/', { method: 'HEAD', cache: 'no-store' }, 10000).then(function () {
          var live = document.getElementById('cfg-up-msg');
          if (live && S.tab === myTabPoll) live.textContent += ' Router is up now.';
        }).catch(function () { poll(n - 1); });
      }, 5000);
    })(36);
  }
  else if (res === 'rejected') { msg.className = 'msg err'; msg.textContent = 'Rejected (s1012). File mismatch, or the account cannot upload. Use the original backup, or sign in as Support.'; upEnable(); }
  else if (res === 'dropped') { msg.className = 'msg'; msg.textContent = 'Connection dropped (router may be restarting). Wait 2-3 minutes.'; upEnable(); }
  else if (res === 'notoken') { msg.className = 'msg err'; msg.textContent = 'Could not get an upload token (session?). Reload data and try again.'; upEnable(); }
  else { msg.className = 'msg err'; msg.textContent = 'Unknown response (' + res + '). Open the Stock UI and check whether the config changed.'; upEnable(); }
}
async function onCfgDl(btn) {
  var b = btn && btn.target ? btn.target : null;
  var msg = document.getElementById('cfg-msg');
  if (!S.role || isLimited()) { msg.className = 'msg err'; msg.textContent = !S.role ? 'Role unknown. Reload data.' : 'Needs a Support login (the config page is hidden for Admin). Log out, then sign in as Support.'; return; }
  if (!confirm('Download config? The file holds plaintext passwords. Store it safely.')) return;
  if (b) b.disabled = true;
  msg.className = 'msg'; msg.textContent = 'Downloading…';
  try {
    await downloadConfig();
    msg.className = 'msg ok'; msg.textContent = 'Config file downloaded.';
  } catch (e) {
    if (e && e.expired) return boot(true);
    msg.className = 'msg err'; msg.textContent = 'Download failed (' + readErr(e) + '). Try again.';
  }
  if (b) b.disabled = false;
}
