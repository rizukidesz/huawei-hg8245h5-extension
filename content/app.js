// HG8245H5 Console content app.js: device merge, boot, notifications, palette, pill, CSS inject.
// Part 12 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function mergeSta() {
  S.sta.forEach(function (d) {
    var dev = S.devices.filter(function (x) { return x.mac === d.mac; })[0];
    if (!dev || !dev.online || !dev.wifi) return;
    var st = S.stats[d.mac] || {};
    var rssi = parseInt(d.rssi, 10);
    if (!isNaN(rssi)) st.rssi = rssi;
    var rate = parseInt(d.rate, 10);
    if (!isNaN(rate) && rate > 0) st.rate = rate;
    if (d.uptime) st.minutes = Math.floor(d.uptime / 60);
    S.stats[d.mac] = st;
  });
}
async function loadStaQuiet() {
  var myGen = S.tabGen || 0;
  try {
    var list = parseStaList(await fetchSmart(STA_QUERY_PAGE));
    if (S.tabGen !== myGen && S.tabGen) return;
    if (list.length) { S.sta = list; S.staAt = now(); mergeSta(); }
  } catch (e) { if (e && e.expired) throw e; }
}
async function loadSelfTest() {
  var myGen = S.tabGen || 0;
  try {
    var t = parseSelfTest(await fetchSmart(SELFTEST_PAGE));
    if (S.tabGen !== myGen && S.tabGen) return;
    if (t.length) S.selftest = t;
  } catch (e) { if (e && e.expired) throw e; }
}
async function loadAdvanced() {
  var myGen = S.tabGen || 0;
  function live() { return !S.tabGen || S.tabGen === myGen; }
  var jobs = [
    fetchSmart(MAC_PAGE).then(function (t) {
      if (!live()) return;
      var m = parseMacFilter(t);
      if (m.list.length || t.indexOf('stMacFilter') >= 0 || t.indexOf('WhiteList') >= 0) S.mac = m;
    }),
    fetchSmart(DHCPSTATIC_PAGE).then(function (t) {
      if (!live()) return;
      var l = parseDhcpStatic(t);
      if (l.length || t.indexOf('stDhcp') >= 0) S.dhcpStatic = l;
    }),
    apiText(DHCPLEASE_PAGE, '').then(function (t) {
      if (!live()) return;
      var l = parseDhcpLeases(t);
      if (l.length) S.dhcpLeases = l;
    }, function (e) {
      if (e && e.expired) throw e;
      return apiText(RAND_TOKEN_PAGE).then(function (rt) {
        if (!live()) return;
        var tok = parseOnttoken(rt) || '';
        if (!tok) return;
        return apiText(DHCPLEASE_PAGE, 'x.X_HW_Token=' + encodeURIComponent(tok)).then(function (t) {
          if (!live()) return;
          var l = parseDhcpLeases(t);
          if (l.length) S.dhcpLeases = l;
        }, function () {});
      }, function () {});
    }),
    fetchSmart(DMZ_PAGE).then(function (t) {
      if (!live()) return;
      var l = parseDmz(t);
      if (l.length || t.indexOf('stDMZInfo') >= 0) S.dmz = l;
    }),
    fetchSmart(ONTSTATE_PAGE).then(function (t) {
      if (!live()) return;
      var o = parseOntState(t);
      if (o.pon || o.reg) S.ont = o;
    }),
    fetchSmart(DHCPSRV_FULL_PAGE).then(function (t) {
      if (!live()) return;
      var d = parseDhcpSrv(t);
      if (d.dns1 || d.dns2) S.dhcpSrv = d;
    }),
    fetchSmart(FIREWALL_PAGE).then(function (t) {
      if (!live()) return;
      var f = parseFirewall(t);
      if (f) S.firewall = f;
    }),
    fetchSmart(ALG_PAGE).then(function (t) {
      if (!live()) return;
      var a = parseAlg(t);
      if (a.length) S.alg = a;
    }),
    fetchSmart(TR069_PAGE).then(function (t) {
      if (!live()) return;
      var r = parseTr069(t);
      if (r.enabled || r.url) S.tr069 = r;
    })
  ];
  var results = await Promise.all(jobs.map(function (j) {
    return j.then(function () { return null; }, function (e) { return e; });
  }));
  results.forEach(function (e) { if (e && e.expired) throw e; });
}
async function loadStatusExtra() {
  var myGen = S.tabGen || 0;
  function live() { return !S.tabGen || S.tabGen === myGen; }
  var jobs = [
    fetchSmart(SNTP_PAGE).then(function (t) {
      if (!live()) return;
      var s = parseSntp(t);
      if (s) S.sntp = s;
    }),
    fetchSmart(ARPPING_PAGE).then(function (t) {
      if (!live()) return;
      var parsed = parseArpPing(t);
      if (String(t || '').indexOf('ArpPingItem') >= 0 || parsed.length) S.arp = parsed;
    }),
    fetchSmart(USERS_PAGE).then(function (t) {
      if (!live()) return;
      var u = parseUsers(t);
      if (u.length) S.users = u;
    }),
    fetchSmart(MAIN_PAGE).then(function (t) {
      if (!live()) return;
      var r = parseRepeater(t);
      if (r) S.repeater = r;
    })
  ];
  var results = await Promise.all(jobs.map(function (j) {
    return j.then(function () { return null; }, function (e) { return e; });
  }));
  results.forEach(function (e) { if (e && e.expired) throw e; });
}
async function loadProvVoipHome() {
  var myGen = S.tabGen || 0;
  function live() { return !S.tabGen || S.tabGen === myGen; }
  var jobs = [
    apiText(PROV_STATE_PAGE, '').then(function (t) {
      if (!live()) return;
      var p = parseProvisioning(t);
      if (p) S.prov = p;
    }, function (e) { if (e && e.expired) throw e; }),
    fetchSmart(VOIP_PAGE).then(function (t) {
      if (!live()) return;
      var v = parseVoip(t);
      if (v.length) { S.voip = v; return; }
      return fetchSmart(VOIP_ALT_PAGE).then(function (t2) {
        if (!live()) return;
        var v2 = parseVoip(t2);
        if (v2.length) S.voip = v2;
      });
    }),
    fetchSmart(HOMENET_PAGE).then(function (t) {
      if (!live()) return;
      var h = parseHomeNet(t);
      if (h.aps.length || h.ssids.length || h.plc.length) S.homenet = h;
    })
  ];
  var results = await Promise.all(jobs.map(function (j) {
    return j.then(function () { return null; }, function (e) { return e; });
  }));
  results.forEach(function (e) { if (e && e.expired) throw e; });
}
async function loadNetwork() {
  var myGen = S.tabGen || 0;
  function live() { return !S.tabGen || S.tabGen === myGen; }
  var jobs = [
    fetchSmart(DHCPSRV_FULL_PAGE).then(function (t) {
      if (!live()) return;
      var d = parseDhcpServer(t);
      if (d) {
        S.dhcpSrvFull = d; S.dns = [d.dns1, d.dns2];
        if (!loadDnsOrig() && d.dns1 && validDnsIp(d.dns1)) saveJSON(DNS_ORIG_KEY, [d.dns1, d.dns2]);
      }
    }),
    fetchSmart(DNSHOSTS_LIST_PAGE).then(function (t) {
      if (!live()) return;
      var l = parseDnsHosts(t);
      if (l.length || t.indexOf('DnsHostsItemClass') >= 0) S.dnsHosts = l;
    }),
    fetchSmart(PORTMAP_PAGE).then(function (t) {
      if (!live()) return;
      var l = parsePortMap(t);
      if (l.length || t.indexOf('stPortMap') >= 0) S.portmaps = l;
    }),
    fetchSmart(FIREWALL_PAGE).then(function (t) {
      if (!live()) return;
      var f = parseFirewallFull(t);
      if (f) S.firewallFull = f;
    }),
    fetchSmart(WLANADV_PAGE + '?2G').then(function (t) {
      if (!live()) return;
      var l = parseWlanAdv(t);
      if (l.length) S.wlanAdv['2G'] = l[0];
    }),
    fetchSmart(WLANADV_PAGE + '?5G').then(function (t) {
      if (!live()) return;
      var l = parseWlanAdv(t);
      if (l.length) S.wlanAdv['5G'] = l[0];
    }),
    fetchSmart(PARENTAL_INFO_PAGE).then(function (t) {
      if (!live()) return;
      var p = parseParental(t);
      if (p.rules.length || p.templates.length || t.indexOf('ChildListClass') >= 0) S.parental = p;
    }),
    fetchSmart(DDNS_PAGE).then(function (t) {
      if (!live()) return;
      var l = parseDdns(t);
      if (l.length || t.indexOf('stDdns') >= 0) S.ddns = l;
    }),
    fetchSmart(UPNP_PAGE).then(function (t) {
      if (!live()) return;
      var u = parseUpnp(t);
      if (u) S.upnp = u;
    }),
    fetchSmart(ONTAUTH_PAGE).then(function (t) {
      if (!live()) return;
      var o = parseOntAuth(t);
      if (o) S.ontAuth = o;
    }),
    fetchSmart(ACL_PAGE).then(function (t) {
      if (!live()) return;
      var a = parseAcl(t);
      if (a) S.acl = a;
    })
  ];
  var results = await Promise.all(jobs.map(function (j) {
    return j.then(function () { return null; }, function (e) { return e; });
  }));
  results.forEach(function (e) { if (e && e.expired) throw e; });
}
async function loadSupport() {
  var myGen = S.tabGen || 0;
  if (!S.support) {
    var found = await probePaths(SUPPORT_CANDIDATES);
    if (S.tabGen !== myGen && S.tabGen) return;
    if (found) S.support = found;
  }
}
async function loadFwProbe() {
  var myGen = S.tabGen || 0;
  if (!S.fwpage) {
    var found = await probePaths(FW_CANDIDATES);
    if (S.tabGen !== myGen && S.tabGen) return;
    if (found) S.fwpage = found;
  }
}
async function loadAll(manual) {
  if (manual) {
    S.loaded[S.tab] = false;
    snapTab(S.tab);
    await loadTab(S.tab);
    restoreTab(S.tab);
    return;
  }
  snapTab(S.tab);
  try {
    await loadDevices();
    S.updated = now();
    render();
    restoreTab(S.tab);
  } catch (e) {
    if (e && e.expired) return boot(true);
  }
}
var lastPollSnap = null;
function pollSnapshot() {
  try {
    return JSON.stringify({ d: S.devices, w: S.wan, ws: S.wanStats, p: S.pubip ? S.pubip.ip : null, f: S.filter, q: S.q, s: S.stats });
  } catch (e) { return null; }
}
async function boot(rel) {
  if (booting) return;
  booting = true;
  try {
    var root = $('#hgconsole');
    if (offlineNow()) { viewFatal(root, 'No network connection on this PC', 'Check the cable or WiFi to this PC, then try again.'); return; }
    viewLoading(root, rel ? 'resume session' : 'session');
    try {
      await loadDevices();
      await loadWan();
      await loadStaQuiet();
    } catch (e) {
      if (e && e.expired) {
        var info = { lockLeft: '', times: '' }, src = '';
        try { src = await apiText('login.asp'); info = parseLoginVars(src); }
        catch (x) { try { src = await apiText(''); info = parseLoginVars(src); } catch (y) {} }
        viewSignin(root, info, src);
        return;
      }
      viewFatal(root, 'Router not responding', 'Check the cable or WiFi to the router, then try again (' + readErr(e) + ').');
      return;
    }
    S.updated = now();
    S.loaded.overview = true;
    tabTs.overview = Date.now();
    availTick(true);
    render();
    loadPubIp();
    loadRole();
    if (S.tab !== 'overview' && !S.loaded[S.tab]) loadTab(S.tab);
    clearInterval(reloadTimer);
    reloadTimer = setInterval(function () {
      if (document.hidden || saving || S.tab !== 'overview' || reloadBusy) return;
      reloadBusy = true;
      loadDevices().then(function () { return loadWan(); }).then(function () {
        checkWanNotif();
        var snap = pollSnapshot();
        if (snap && snap === lastPollSnap && !document.querySelector('#tab-body .msg:not(:empty)') && document.activeElement !== document.getElementById('dev-search')) {
          S.updated = now();
          var u = document.querySelector('#tab-body .updated');
          if (u) u.textContent = 'updated ' + S.updated;
          loadPubIp();
          return;
        }
        lastPollSnap = snap;
        snapTab(S.tab); S.updated = now(); render(); restoreTab(S.tab); loadPubIp();
      }).catch(function (e) { if (e && e.expired) boot(true); }).then(function () { reloadBusy = false; });
    }, RELOAD_MS);
    clearInterval(availTimer);
    availTimer = setInterval(function () {
      if (document.hidden || availBusy) return;
      availBusy = true;
      loadWan(true).then(function () { return loadSys(); }).then(function () { availTick(false); checkWanNotif(); }).catch(function (e) { if (e && e.expired) boot(true); }).then(function () { availBusy = false; });
    }, 5 * 60 * 1000);
  } finally {
    booting = false;
  }
}

function notifOn() { try { return localStorage.getItem(NOTIF_KEY) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'; } catch (e) { return false; } }
function fireNotif(title, body) { if (!notifOn()) return; try { new Notification(title, { body: body }); } catch (e) {} }
function checkWanNotif() {
  var cw = (inet() || {}).status || null;
  if (notifOn() && wanUp(lastWanStatus) && (cw === 'Disconnected' || cw === 'Down')) fireNotif('Internet down', 'WAN changed to ' + cw + ' at ' + now() + '.');
  lastWanStatus = cw;
}
function onNotifToggle() {
  var msg = document.getElementById('notif-msg');
  if (typeof Notification === 'undefined') { if (msg) { msg.className = 'msg err'; msg.textContent = 'The browser does not support notifications. Use a current Chrome or Edge.'; } return; }
  try {
    if (localStorage.getItem(NOTIF_KEY) === '1' && Notification.permission !== 'granted') {
      try { localStorage.setItem(NOTIF_KEY, '0'); } catch (e2) {}
      render();
      var m0 = document.getElementById('notif-msg');
      if (m0) { m0.className = 'msg err'; m0.textContent = 'Notification permission was revoked. Alerts are off. Re-enable it in the browser site settings.'; }
      return;
    }
  } catch (e) {}
  if (notifOn()) { try { localStorage.setItem(NOTIF_KEY, '0'); } catch (e) {} render(); return; }
  Notification.requestPermission().then(function (p) {
    if (p === 'granted') { try { localStorage.setItem(NOTIF_KEY, '1'); } catch (e) {} lastWanStatus = (inet() || {}).status || null; render(); }
    else { var m = document.getElementById('notif-msg'); if (m) { m.className = 'msg err'; m.textContent = 'The browser denied notification permission. Enable it in the browser site settings, then try again.'; } }
  });
}
function debounce(fn, ms) {
  var t = null, lastS = null, lastA = null;
  function d() {
    var s = this, a = arguments;
    lastS = s; lastA = a;
    clearTimeout(t);
    t = setTimeout(function () { t = null; fn.apply(s, a); }, ms);
  }
  d.flush = function () { if (t) { clearTimeout(t); t = null; fn.apply(lastS, lastA); } };
  return d;
}
var paletteOpen = false, paletteSel = 0, paletteFiltered = [], paletteLastFocus = null, palInputD = null;
function paletteItems() {
  var names = {}; TABS.forEach(function (t) { names[t[0]] = t[1]; });
  var items = [];
  TABS.forEach(function (t) {
    items.push({ label: names[t[0]], tab: t[0], sub: null });
    (SUBS[t[0]] || []).forEach(function (s) { items.push({ label: names[t[0]] + ' > ' + s[1], tab: t[0], sub: s[0] }); });
  });
  return items;
}
function paletteRender(q) {
  q = (q || '').toLowerCase().trim();
  var all = paletteItems();
  paletteFiltered = q ? all.filter(function (it) { return it.label.toLowerCase().indexOf(q) >= 0; }) : all;
  if (paletteSel >= paletteFiltered.length) paletteSel = paletteFiltered.length - 1;
  if (paletteSel < 0) paletteSel = 0;
  var list = document.getElementById('pal-list');
  if (!list) return;
  list.innerHTML = paletteFiltered.length ? paletteFiltered.map(function (it, i) {
    return '<div class="pal-item' + (i === paletteSel ? ' sel' : '') + '" role="option" id="pal-opt-' + i + '" aria-selected="' + (i === paletteSel) + '" tabindex="-1" data-pi="' + i + '">' + esc(it.label) + '</div>';
  }).join('') : '<div class="pal-empty">Nothing matches. Try another keyword.</div>';
  var sel = list.querySelector('.pal-item.sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  var pInp = document.getElementById('pal-input');
  if (pInp) {
    if (paletteFiltered.length) pInp.setAttribute('aria-activedescendant', 'pal-opt-' + paletteSel);
    else pInp.removeAttribute('aria-activedescendant');
  }
}
function paletteKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
  if (palInputD) palInputD.flush();
  if (e.key === 'ArrowDown') { e.preventDefault(); paletteSel = Math.min(paletteSel + 1, paletteFiltered.length - 1); paletteRender(document.getElementById('pal-input').value); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); paletteSel = Math.max(paletteSel - 1, 0); paletteRender(document.getElementById('pal-input').value); }
  else if (e.key === 'Enter') { e.preventDefault(); paletteGo(paletteSel); }
}
function paletteTrap(e) {
  if (e.key !== 'Tab') return;
  var box = document.querySelector('#hgconsole-palette .pal-box');
  if (!box) return;
  var f = Array.prototype.filter.call(box.querySelectorAll('input, button'), function (el) { return !el.disabled && el.offsetParent !== null; });
  if (!f.length) return;
  var first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
function openPalette() {
  if (paletteOpen) return;
  paletteOpen = true; paletteSel = 0;
  try {
    paletteLastFocus = document.activeElement;
  } catch (e) {
    paletteLastFocus = null;
  }
  var ov = document.createElement('div');
  ov.id = 'hgconsole-palette';
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Find page');
  ov.innerHTML = '<div class="pal-box"><input class="pal-input" id="pal-input" type="text" placeholder="Find page…" autocomplete="off" spellcheck="false" aria-label="Find page" role="combobox" aria-controls="pal-list" aria-expanded="true" aria-autocomplete="list"><div class="pal-list" id="pal-list" role="listbox" aria-label="Pages"></div></div>';
  document.body.appendChild(ov);
  ov.addEventListener('click', function (e) { if (e.target === ov) closePalette(); });
  ov.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    else paletteTrap(e);
  });
  var inp = document.getElementById('pal-input');
  palInputD = debounce(function () { paletteSel = 0; paletteRender(inp.value); }, 150);
  inp.addEventListener('input', palInputD);
  inp.addEventListener('keydown', paletteKey);
  var palList = document.getElementById('pal-list');
  if (palList) palList.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-pi]') : null;
    if (b) paletteGo(+b.getAttribute('data-pi'));
  });
  paletteRender('');
  var trig = document.getElementById('btn-palette');
  if (trig) trig.setAttribute('aria-expanded', 'true');
  inp.focus();
}
function closePalette() {
  paletteOpen = false;
  var ov = document.getElementById('hgconsole-palette');
  if (ov) ov.remove();
  var trig = document.getElementById('btn-palette');
  if (trig) trig.setAttribute('aria-expanded', 'false');
  var target = paletteLastFocus && paletteLastFocus.isConnected ? paletteLastFocus : document.getElementById('btn-palette');
  if (target && target.focus) target.focus();
  paletteLastFocus = null;
}
function paletteGo(i) {
  var it = paletteFiltered[i];
  if (!it) return;
  closePalette();
  switchTab(it.tab);
  if (it.sub) switchSub(it.tab, it.sub);
}
var PILL_ID = 'hgconsole-pill';
function makePill(doc) {
  if (doc.getElementById(PILL_ID)) return;
  var b = doc.createElement('button');
  b.id = PILL_ID;
  b.textContent = 'Open Console';
  b.title = 'Open HG8245H5 Console';
  b.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483647;background:#35d07f;color:#06281a;border:none;border-radius:99px;padding:12px 20px;font:600 15px sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.4)';
  b.addEventListener('click', function () {
    try { sessionStorage.removeItem(OFF_KEY); } catch (e) {}
    window.top.location.reload();
  });
  (doc.body && doc.body.tagName !== 'FRAMESET' ? doc.body : doc.documentElement).appendChild(b);
}
function pillToEnable(tries) {
  tries = tries || 0;
  if (document.body && document.body.tagName !== 'FRAMESET') makePill(document);
  try {
    for (var i = 0; i < window.frames.length; i++) {
      try {
        var fdoc = window.frames[i].document;
        if (!fdoc || !fdoc.body || fdoc.body.tagName === 'FRAMESET') continue;
        var href = '';
        try { href = fdoc.location.href; } catch (e) {}
        if (href === 'about:blank') continue;
        makePill(fdoc);
      } catch (e) {}
    }
  } catch (e) {}
  if (tries < 54) setTimeout(function () { pillToEnable(tries + 1); }, tries < 30 ? 500 : 5000);
  else { try { makePill(document); } catch (e) {} }
}
function injectCss() {
  var st = document.createElement('style');
  st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);
}
