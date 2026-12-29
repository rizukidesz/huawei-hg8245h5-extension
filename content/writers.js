// HG8245H5 Console content writers.js: router write calls, JSON storage, locks, capture, path probes.
// Part 4 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function wifiParams(r, ssid, password, advertised, enabled) {
  var p = {
    'y.Enable': enabled ? '1' : '0',
    'y.SSID': ssid,
    'y.SSIDAdvertisementEnabled': advertised ? '1' : '0',
    'c1.ActionType': '0',
    'c2.ActionType': '1',
    'c2.SSIDList': r.instance
  };
  function setIf(k, v) { if (v !== '' && v != null) p[k] = v; }
  if (password != null) p['k.PreSharedKey'] = password;
  setIf('y.WMMEnable', r.wmm);
  setIf('y.X_HW_AssociateNum', r.deviceNum);
  setIf('y.BeaconType', r.beaconType);
  setIf('y.X_HW_GroupRekey', r.rekey);
  if (r.beaconType === '11i') {
    setIf('y.IEEE11iAuthenticationMode', r.authMode);
    setIf('y.IEEE11iEncryptionModes', r.encModes);
  } else if (r.beaconType === 'WPA') {
    setIf('y.WPAAuthenticationMode', r.authMode);
    setIf('y.WPAEncryptionModes', r.encModes);
  } else {
    setIf('y.X_HW_WPAand11iAuthenticationMode', r.authMode);
    setIf('y.X_HW_WPAand11iEncryptionModes', r.encModes);
  }
  return p;
}
async function saveWifi(r, vals, withCover) {
  var token = '';
  try { token = await pageToken(WLAN_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('Write token not found on the WiFi page.');
  var p = wifiParams(r, vals.ssid, vals.password, vals.advertised, vals.enabled);
  var kSeg = vals.password == null ? '' : '&k=' + encodeURIComponent(r.domain + '.PreSharedKey.1');
  var q = 'c1=' + CFG_ACTION + '&y=' + encodeURIComponent(r.domain) + kSeg + '&c2=' + CFG_ACTION;
  if (withCover) q = 'c1=' + CFG_ACTION + '&w=' + encodeURIComponent(WIFI_COVER_NODE) + '&y=' + encodeURIComponent(r.domain) + kSeg + '&c2=' + CFG_ACTION;
  p['x.X_HW_Token'] = token;
  return cgiWrite('/set.cgi?' + q + '&RequestFile=' + WLAN_PAGE, p);
}
async function sendReboot() {
  var lastErr = null;
  for (var i = 0; i < RESET_PAGES.length; i++) {
    var page = RESET_PAGES[i];
    var token = '';
    try {
      token = parseOnttoken(await apiText(page)) || '';
    } catch (e) {
      if (e && e.expired) throw e;
      continue;
    }
    if (!token) continue;
    var q = page === RESET_PAGES[2]
      ? 'x=' + DBSAVE_NODE + '&y=' + RESET_NODE
      : 'x=' + RESET_NODE;
    var resp;
    try {
      resp = await fetchT('/set.cgi?' + q + '&RequestFile=' + page, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'x.X_HW_Token=' + encodeURIComponent(token)
      });
    } catch (e) {
      continue;
    }
    var text = '';
    try { text = await resp.text(); } catch (e) { continue; }
    if (looksLoggedOut(resp, text)) throw new SessionExpired();
    var err = parseErrCode(text);
    if (err === '0x0') return { ok: true, via: page };
    if (err === null && resp.ok) return { ok: null, via: page };
    lastErr = err || ('http-' + resp.status);
    if (resp.status !== 404) return { ok: false, code: lastErr };
  }
  return { ok: false, code: lastErr || 'unknown' };
}
async function delMacFilter(domain) {
  var token = '';
  try { token = await pageToken(MAC_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/html/bbsp/macfilter/del.cgi?RequestFile=' + MAC_PAGE, p);
}
async function addDhcpStatic(mac, ip) {
  var token = '';
  try { token = await pageToken(DHCPSTATIC_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/html/bbsp/dhcpstatic/add.cgi?x=' + DHCPSTATIC_NODE + '&RequestFile=' + DHCPSTATIC_PAGE,
    { 'x.Yiaddr': ip, 'x.Chaddr': mac.toLowerCase(), 'x.Enable': '1', 'x.X_HW_Token': token });
}
async function delDhcpStatic(domain) {
  var token = '';
  try { token = await pageToken(DHCPSTATIC_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/html/bbsp/dhcpstatic/del.cgi?RequestFile=' + DHCPSTATIC_PAGE, p);
}
async function setDmz(xNode, ip, exists, enable) {
  var token = '';
  try { token = await pageToken(DMZ_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var action = exists ? 'set.cgi' : 'add.cgi';
  return cgiWrite('/html/bbsp/dmz/' + action + '?x=' + encodeURIComponent(xNode) + '&RequestFile=' + DMZ_PAGE,
    { 'x.DMZEnable': enable ? '1' : '0', 'x.DMZHostIPAddress': ip, 'x.X_HW_Token': token });
}
async function restartVoip() {
  // shortcut: SIP vs H248 page+node needs device capture to select variant
  var token = '';
  try { token = await pageToken(VOIP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/html/voip/status/set.cgi?x=' + VOICE_NODE + '&RequestFile=' + VOIP_PAGE,
    { 'x.X_HW_Reset': '1', 'x.X_HW_Token': token });
}
async function fetchConfigText() {
  var token = '';
  try { token = await pageToken(CFGFILE_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var resp = await fetchT('/cfgfiledown.cgi?&RequestFile=' + CFGFILE_PAGE, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'x.X_HW_Token=' + encodeURIComponent(token)
  });
  var text = await resp.text();
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) throw new Error('http-' + resp.status);
  if (text.indexOf('InternetGatewayDevice') < 0 || /onttoken|hwonttoken|login\.cgi/i.test(text)) throw new Error('bad config');
  return text;
}
function pskFromConfig(xml, instance) {
  var list = cfgWifiList(xml);
  for (var i = 0; i < list.length; i++) {
    if (list[i].instance !== String(instance)) continue;
    if (list[i].psk) return list[i].psk;
    if (list[i].kp) {
      var plain = '';
      try { plain = hwFieldPlain(list[i].kp) || ''; } catch (e) { plain = ''; }
      if (plain) return plain;
      return 'KP-UNSUPPORTED';
    }
    return null;
  }
  return null;
}
async function onRevealPsk(i, link) {
  var r = S.radios[i];
  if (!r) return;
  var msg = document.getElementById('msg' + i);
  var old = link.textContent;
  link.textContent = 'Reading…';
  try {
    var pw = pskFromConfig(await fetchConfigText(), r.instance);
    msg = document.getElementById('msg' + i) || msg;
    if (pw === 'KP-UNSUPPORTED') {
      if (link.isConnected) link.textContent = old;
      msg.className = 'msg'; msg.textContent = 'Encrypted key (KP, unsupported). Type a new password to change it.';
    } else if (pw) {
      r.password = pw; r.masked = false;
      var inp = document.querySelector('#hgconsole input[data-f="password"][data-i="' + i + '"]');
      if (inp) { inp.value = pw; inp.type = 'text'; inp.placeholder = ''; setTimeout(function () { try { inp.type = 'password'; } catch (e2) {} var e3 = document.querySelector('#hgconsole [data-eye="' + i + '"]'); if (e3) { e3.classList.remove('icon-on'); e3.setAttribute('aria-pressed', 'false'); e3.setAttribute('aria-label', 'Show password'); e3.setAttribute('title', 'Show password'); e3.innerHTML = ICONS.eye; } }, 15000); }
      var eye = document.querySelector('#hgconsole [data-eye="' + i + '"]');
      if (eye) { eye.classList.add('icon-on'); eye.setAttribute('aria-pressed', 'true'); eye.setAttribute('aria-label', 'Hide password'); eye.setAttribute('title', 'Hide password'); eye.innerHTML = ICONS.eyeOff; }
      link.parentElement.textContent = 'The real password is shown in the field for 15 seconds.';
      msg.className = 'msg ok'; msg.textContent = 'Password found in config.';
    } else {
      if (link.isConnected) link.textContent = old;
      msg.className = 'msg err'; msg.textContent = 'Password not found in config. Type a new password to change it.';
    }
  } catch (e) {
    if (e && e.expired) return boot(true);
    if (link.isConnected) link.textContent = old;
    msg = document.getElementById('msg' + i) || msg;
    msg.className = 'msg err'; msg.textContent = 'Failed to read config (' + readErr(e) + '). Try downloading it manually.';
  }
}
async function downloadConfig() {
  var text = await fetchConfigText();
  var d = new Date();
  function p(n) { return (n < 10 ? '0' : '') + n; }
  var blob = new Blob([text], { type: 'text/xml' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hg8245h5-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-hw_ctree.xml';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
async function downloadStaLog() {
  var token = '';
  try { token = await pageToken(WLANINFO_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var resp = await fetchT('/html/amp/wlaninfo/staeventlog.cgi?FileType=wifilog&RequestFile=' + WLANINFO_PAGE, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'logtype=opt&x.X_HW_Token=' + encodeURIComponent(token)
  });
  var text = await resp.text();
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) throw new Error('http-' + resp.status);
  if (!text || /onttoken|hwonttoken|login\.cgi/i.test(text)) throw new Error('bad log');
  var blob = new Blob([text], { type: 'text/plain' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'staevent.log';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
var DNS_ORIG_KEY = 'hgconsole-dns-orig';
var LABELS_KEY = 'hgconsole-devlabels';
function devLabels() {
  var m = loadJSON(LABELS_KEY, {}) || {};
  var out = {};
  Object.keys(m).forEach(function (k) {
    if (typeof m[k] === 'string' && m[k]) out[k] = m[k].slice(0, 40);
  });
  return out;
}
function devLabel(mac) { return devLabels()[(mac || '').toUpperCase()] || ''; }
var PROFILES_KEY = 'hgconsole-profiles';
function loadProfiles() {
  var a = loadJSON(PROFILES_KEY, []);
  if (!Array.isArray(a)) return [];
  return a.filter(validProfile);
}
function loadDnsOrig() {
  var o = loadJSON(DNS_ORIG_KEY, null);
  if (!Array.isArray(o) || !validDnsIp(o[0] || '')) return null;
  return o;
}
function loadJSON(k, fb) {
  try {
    var v = localStorage.getItem(k);
    if (!v) return fb;
    var p = JSON.parse(v);
    if (Array.isArray(fb)) return Array.isArray(p) ? p : fb;
    if (plainObj(fb)) return plainObj(p) ? p : fb;
    return p;
  } catch (e) { return fb; }
}
function saveJSON(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
}
function withLock(name, fn) {
  try {
    if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) {
      return navigator.locks.request(name, fn);
    }
  } catch (e) {}
  try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); }
}
function bindStorageSync() {
  try {
    window.addEventListener('storage', function (e) {
      if (!e || !e.key) return;
      try {
        if (e.key === THEME_KEY) {
          applyThemePref(themePref());
          var b = document.getElementById('btn-theme');
          if (b) b.innerHTML = themeLabel();
        } else if (e.key === LABELS_KEY) {
          var ae = document.activeElement;
          var editing = ae && ae.tagName === 'INPUT' && ae.getAttribute('aria-label') === 'Device name';
          if (!editing) {
            var dl = document.getElementById('dev-list');
            if (dl) dl.innerHTML = deviceRowsHtml();
          }
        } else if (e.key === PROFILES_KEY) {
          if (S.tab === 'network') { snapTab(S.tab); render(); restoreTab(S.tab); }
        }
      } catch (err) {}
    });
  } catch (e) {}
}
async function setDns(dns1, dns2) {
  var token = '';
  try { token = await pageToken(DHCPSRV_FULL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var list = dns2 ? dns1 + ',' + dns2 : dns1;
  return cgiWrite('/set.cgi?z=InternetGatewayDevice.LANDevice.1.LANHostConfigManagement&RequestFile=' + DHCPSRV_FULL_PAGE,
    { 'z.X_HW_DNSList': list, 'x.X_HW_Token': token });
}
async function setDhcpSrv(v) {
  var token = '';
  try { token = await pageToken(DHCPSRV_FULL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var mNode = 'InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.IPInterface.1';
  if (S.dhcpSrvFull && S.dhcpSrvFull.domain) {
    var d = String(S.dhcpSrvFull.domain).replace(/\.+$/, '');
    mNode = d.indexOf('IPInterface') >= 0 ? d : d + '.IPInterface.1';
  }
  return cgiWrite('/set.cgi?m=' + encodeURIComponent(mNode) + '&z=InternetGatewayDevice.LANDevice.1.LANHostConfigManagement&RequestFile=' + DHCPSRV_FULL_PAGE,
    {
      'm.IPInterfaceIPAddress': v.gw, 'm.IPInterfaceSubnetMask': v.mask,
      'z.DHCPServerEnable': v.enable ? '1' : '0', 'z.MinAddress': v.start, 'z.MaxAddress': v.end,
      'z.DHCPLeaseTime': v.lease, 'z.X_HW_DNSList': v.dns2 ? v.dns1 + ',' + v.dns2 : v.dns1,
      'x.X_HW_Token': token
    });
}
async function addDnsHost(ip, name, reqFile) {
  // shortcut: root add.cgi/del.cgi base needs device capture
  var token = '';
  try { token = await pageToken(reqFile); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/add.cgi?x=InternetGatewayDevice.X_HW_DNS.HOSTS&RequestFile=' + reqFile,
    { 'x.IPAddress': ip, 'x.DomainName': name, 'x.X_HW_Token': token });
}
async function delDnsHost(domain) {
  var token = '';
  try { token = await pageToken(DNSHOSTS_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/del.cgi?x=InternetGatewayDevice.X_HW_DNS.HOSTS&RequestFile=' + DNSHOSTS_PAGE, p);
}
async function addPortMap(wanDomain, vals) {
  var token = '';
  try { token = await pageToken(PORTMAP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/html/bbsp/portmapping/addcfgajax.cgi?GROUP_a_x=' + encodeURIComponent(wanDomain) + '.PortMapping&GROUP_a_ya=GROUP_a_x.X_HW_Portlist&RequestFile=' + PORTMAP_PAGE,
    {
      'GROUP_a_x.PortMappingEnabled': '1', 'GROUP_a_x.PortMappingDescription': vals.desc,
      'GROUP_a_x.InternalClient': vals.client, 'GROUP_a_x.RemoteHost': '', 'GROUP_a_x.X_HW_RemoteHostRange': '',
      'GROUP_a_ya.Protocol': vals.proto, 'GROUP_a_ya.InternalPort': vals.inPort,
      'GROUP_a_ya.ExternalPort': vals.exPort, 'x.X_HW_Token': token
    });
}
async function delPortMap(domain) {
  var token = '';
  try { token = await pageToken(PORTMAP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/html/bbsp/portmapping/del.cgi?RequestFile=' + PORTMAP_PAGE, p);
}
async function setFirewall(level) {
  // shortcut: root set.cgi base needs device capture
  var fresh = await verifyRead(FIREWALL_PAGE, 'FltsecLevel', parseFirewallFull).catch(rethrowExpired);
  if (!fresh || typeof fresh.enabled !== 'boolean') throw new Error('firewall-unreadable');
  S.firewallFull = fresh;
  var fwState = fresh;
  var token = '';
  try { token = await pageToken(FIREWALL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/set.cgi?x=InternetGatewayDevice.X_HW_Security.Firewall&RequestFile=' + FIREWALL_PAGE,
    { 'x.Enable': fwState.enabled ? '1' : '0', 'x.Config': 'X_HW_' + level, 'x.X_HW_Token': token });
}
async function setWlanAdv(yDomain, radioN, vals) {
  // shortcut: WLAN adv x= node and ?band token page need device capture
  var token = '';
  try { token = await pageToken(WLANADV_PAGE + (radioN === '2' ? '?5G' : '?2G')); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/set.cgi?x=' + encodeURIComponent(yDomain) + '.X_HW_AdvanceConf&y=' + encodeURIComponent(yDomain) + '&RequestFile=' + WLANADV_PAGE,
    {
      'y.Channel': vals.channel,
      'y.AutoChannelEnable': vals.autoch ? '1' : '0',
      'y.X_HW_HT20': vals.ht20, 'y.TransmitPower': vals.power,
      'y.RegulatoryDomain': vals.regdom,
      'x.X_HW_Token': token
    });
}
async function addParental(mac, desc, tpl) {
  var token = '';
  try { token = await pageToken(PARENTAL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  return cgiWrite('/add.cgi?x=InternetGatewayDevice.X_HW_Security.ParentalCtrl.MAC&RequestFile=' + PARENTAL_PAGE,
    { 'x.MACAddress': mac, 'x.Description': desc, 'x.TemplateInst': tpl, 'x.X_HW_Token': token });
}
async function delParental(domain) {
  var token = '';
  try { token = await pageToken(PARENTAL_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/del.cgi?RequestFile=' + PARENTAL_PAGE, p);
}
async function addDdns(wanDomain, vals) {
  // shortcut: DDNS add uses GET with password in URL; POST form needs device capture
  var q = DDNS_PAGE + '?action=add'
    + '&service=' + encodeURIComponent(vals.provider)
    + '&iface=' + encodeURIComponent(wanDomain)
    + '&hostname=' + encodeURIComponent(vals.domain)
    + '&username=' + encodeURIComponent(vals.user)
    + '&password=' + encodeURIComponent(vals.pass)
    + '&domainname=' + encodeURIComponent(vals.domain)
    // shortcut: single GNUDip.http value for all providers, unverified on device; revisit with hardware
    + '&protocol=GNUDip.http'
    + '&serveraddr=' + encodeURIComponent(vals.host);
  var resp = await fetchT('/' + q, { credentials: 'same-origin', cache: 'no-store' });
  var text = await resp.text();
  if (looksLoggedOut(resp, text)) throw new SessionExpired();
  if (!resp.ok) return { ok: false, code: 'http-' + resp.status, raw: text.slice(0, 120) };
  var err = parseErrCode(text);
  if (err === null) return { ok: false, code: 'unknown', raw: text.slice(0, 120) };
  return { ok: err === '0x0', code: err, raw: text.slice(0, 120) };
}
async function delDdns(domain) {
  var token = '';
  try { token = await pageToken(DDNS_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var p = { 'x.X_HW_Token': token };
  p[domain] = '';
  return cgiWrite('/del.cgi?RequestFile=' + DDNS_PAGE, p);
}
async function setUpnp(enable) {
  var token = '';
  try { token = await pageToken(UPNP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token) throw new Error('no token');
  var en = enable ? '1' : '0';
  var r1 = await cgiWrite('/html/bbsp/upnp/set.cgi?x=InternetGatewayDevice.X_HW_MainUPnP&RequestFile=' + UPNP_PAGE,
    { 'x.Enable': en, 'x.X_HW_Token': token });
  var needSlv = !S.upnp || S.upnp.hasSlv;
  if (!needSlv) return r1;
  var token2 = '';
  try { token2 = await pageToken(UPNP_PAGE); }
  catch (e) { rethrowExpired(e); }
  if (!token2) throw new Error('no token');
  var r2 = await cgiWrite('/html/bbsp/upnp/set.cgi?x=InternetGatewayDevice.X_HW_SlvUPnP&RequestFile=' + UPNP_PAGE,
    { 'x.Enable': en, 'x.X_HW_Token': token2 });
  if (!r2.ok && r2.code === 'http-404') return r1;
  var r1fail = !r1.ok && r1.code !== 'unknown';
  var r2fail = !r2.ok && r2.code !== 'unknown';
  if (r1.ok && r2.ok) return r2;
  if ((r1.ok && r2fail) || (r1fail && r2.ok)) return { ok: false, code: 'partial', raw: '' };
  if (r1fail) return r1;
  return r2;
}
function captureSettings() {
  var adv = {};
  Object.keys(S.wlanAdv || {}).forEach(function (k) {
    var v = S.wlanAdv[k];
    if (!v) return;
    adv[k] = { channel: v.channel, autoch: !!v.autoch, ht20: v.ht20, power: v.power, regdom: v.regdom };
  });
  return {
    at: Date.now(),
    dns: S.dhcpSrvFull ? [S.dhcpSrvFull.dns1, S.dhcpSrvFull.dns2] : null,
    dhcp: S.dhcpSrvFull ? {
      enable: S.dhcpSrvFull.enabled === '1', start: S.dhcpSrvFull.start, end: S.dhcpSrvFull.end,
      lease: S.dhcpSrvFull.lease, gw: S.dhcpSrvFull.gw, mask: S.dhcpSrvFull.mask,
      dns1: S.dhcpSrvFull.dns1, dns2: S.dhcpSrvFull.dns2
    } : null,
    firewall: S.firewallFull ? { level: S.firewallFull.level } : null,
    upnp: S.upnp ? { on: S.upnp.main } : null,
    wlanAdv: adv
  };
}
async function probePaths(paths) {
  var results = await Promise.all(paths.map(function (p) {
    return fetchSmart(p).then(function (t) { return { t: t }; }, function (e) { return { e: e }; });
  }));
  var firstExpired = null;
  for (var i = 0; i < paths.length; i++) {
    var r = results[i];
    if (r.e) {
      if (r.e && r.e.expired && !firstExpired) firstExpired = r.e;
      continue;
    }
    var t = r.t, title = pageTitle(t);
    if (t && t.length > 200 && !/404|not found/i.test(title) && t.indexOf('Waiting...') < 0) {
      return { path: paths[i], title: title };
    }
  }
  if (firstExpired) throw firstExpired;
  return null;
}

