// HG8245H5 Console content shell.js: render, bindings, tab and subpage switch, gauges, loaders.
// Part 7 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
function render() {
  var root = $('#hgconsole');
  var bodies = {
    overview: tabOverview, wifi: tabWifi, diagnostics: tabDiagnostics,
    advanced: tabAdvanced, network: tabNetwork, system: tabSystem, super: tabSuper, help: tabHelp
  };
  var groups = [['Main', ['overview', 'wifi', 'diagnostics']], ['Manage', ['advanced', 'network', 'system', 'super']], ['Info', ['help']]];
  var icons = { overview: 'home', wifi: 'wifi', diagnostics: 'pulse', advanced: 'lock', network: 'globe', system: 'chip', super: 'term', help: 'help' };
  var names = {};
  TABS.forEach(function (t) { names[t[0]] = t[1]; });
  var bodyHtml = '';
  try { bodyHtml = paginate(S.tab, bodies[S.tab]()); }
  catch (e) {
    S.tab = 'overview';
    try { bodyHtml = bodies.overview(); }
    catch (e2) { bodyHtml = '<div class="panel"><div class="state"><p class="t">Render failed</p><p>Reload this page in the browser.</p></div></div>'; }
  }
  root.innerHTML =
    '<a class="skip" id="skip-link" href="#tab-body">Skip to main content</a><h1 class="vh">HG8245H5 Console</h1>' +
    '<div class="shell"><aside class="side">' +
    '<div class="s-brand"><span class="mark">' + ICONS.globe + '</span><div><b>Console ' + esc(S.model) + '</b><small>' + esc(ROUTER_HOST) + '</small><span class="role-pill' + (isLimited() ? ' limited' : '') + '">' + esc(roleLabel()) + '</span></div></div>' +
    '<nav class="s-nav" aria-label="Console navigation"><div role="tablist" aria-orientation="vertical">' +
    groups.map(function (g) {
      return '<div class="s-group">' + g[0] + '</div>' + g[1].map(function (k) {
        return '<button class="nav-btn" role="tab" id="tab-' + k + '" aria-controls="tab-body" aria-selected="' + (S.tab === k) + '" tabindex="' + (S.tab === k ? '0' : '-1') + '" data-tab="' + k + '"' + (SUBS[k] ? ' aria-expanded="' + navIsOpen(k) + '"' : '') + '>' + ICONS[icons[k]] + ' <span>' + names[k] + '</span>' + (SUBS[k] ? ICONS.chev : '') + '</button>' + (k === S.tab ? subBtnsHtml(k) : '');
      }).join('');
    }).join('') + '</div></nav>' +
    '<div class="s-actions">' +
    '<button class="btn" id="btn-theme" title="Theme: Dark, Light, or Follow system">' + themeLabel() + '</button><span id="theme-status" class="vh" role="status"></span>' +
    '<button class="btn" id="btn-palette" title="Find page (Ctrl+K)" aria-haspopup="dialog" aria-expanded="false" aria-keyshortcuts="Control+k">' + ICONS.search + ' Find page</button>' +
    '<button class="btn" id="btn-reload">' + ICONS.refresh + ' Reload data</button>' +
    '<button class="btn danger" id="btn-reboot">' + ICONS.power + ' Reboot</button>' +
    '<button class="btn" id="btn-stock">' + ICONS.revert + ' Open Stock UI</button>' +
    '<button class="btn" id="btn-logout">' + ICONS.out + ' Log out</button></div>' +
    '</aside><main class="main"><div class="wrap">' +
    '<div id="tab-body" role="tabpanel" aria-labelledby="tab-' + S.tab + '" tabindex="-1">' + bodyHtml + '</div>' +
    '<footer class="foot"><span>Router data stays local. Public IP lookup via ipapi.co with ipify (api.ipify.org) fallback.</span><span>Saving WiFi makes the radio reconnect briefly.</span><span>Console v' + CONSOLE_VER + ' (reference firmware V5R019C00S105)</span><span>By Rizki Fadhilah (rizukidesz) · MIT</span></footer>' +
    '</div></main></div>';
  bindShell(root);
  bindTab(root);
  var sel = root.querySelector('[data-tab="' + S.tab + '"]');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}
function bindShell(root) {
  var all = root.querySelectorAll('[data-tab]');
  Array.prototype.forEach.call(all, function (b, i) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-tab');
      if (SUBS[k] && S.tab === k) {
        S.navOpen[k] = !navIsOpen(k);
        navSave();
        snapTab(S.tab); render(); restoreTab(S.tab);
      } else {
        if (SUBS[k] && !navIsOpen(k)) { S.navOpen[k] = true; navSave(); }
        switchTab(k);
      }
    });
    b.addEventListener('keydown', function (e) {
      var j = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % all.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i + all.length - 1) % all.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = all.length - 1;
      if (j != null) {
        e.preventDefault();
        switchTab(all[j].getAttribute('data-tab'));
        var nb = root.querySelector('[data-tab="' + all[j].getAttribute('data-tab') + '"]');
        if (nb) nb.focus();
      }
    });
  });
  $('#btn-reload', root).addEventListener('click', function () { loadAll(true); });
  $('#btn-reboot', root).addEventListener('click', onReboot);
  $('#btn-stock', root).addEventListener('click', function () {
    try { sessionStorage.setItem(OFF_KEY, OFF_VAL); } catch (e) {}
    location.href = '/index.asp';
  });
  $('#btn-logout', root).addEventListener('click', function () { doLogout(); });
  $('#btn-theme', root).addEventListener('click', function () { cycleTheme(); });
  $('#btn-palette', root).addEventListener('click', function () { openPalette(); });
  var sk = $('#skip-link', root);
  if (sk) sk.addEventListener('click', function (e) {
    e.preventDefault();
    var tb = document.getElementById('tab-body');
    if (tb) { tb.setAttribute('tabindex', '-1'); tb.focus(); }
  });
}
function bindEye(btn, inp) {
  if (!btn || !inp) return;
  btn.setAttribute('aria-pressed', 'false');
  btn.addEventListener('click', function () {
    if (!inp.isConnected) return;
    if (btn.__t) { try { clearTimeout(btn.__t); } catch (e) {} btn.__t = null; }
    var show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.setAttribute('title', show ? 'Hide password' : 'Show password');
    if (show) btn.classList.add('icon-on'); else btn.classList.remove('icon-on');
    btn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    if (show) btn.__t = setTimeout(function () {
      btn.__t = null;
      if (!inp.isConnected) return;
      inp.type = 'password';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Show password');
      btn.setAttribute('title', 'Show password');
      btn.classList.remove('icon-on');
      btn.innerHTML = ICONS.eye;
    }, 15000);
  });
}
var maskSeq = 0;
function maskedPwHtml(val) {
  maskSeq++;
  var id = 'mk-' + maskSeq;
  return '<span class="pw-wrap" style="display:inline-flex;gap:4px;align-items:center;vertical-align:middle"><input id="' + id + '" type="password" readonly value="' + esc(val) + '" class="mono" style="width:10em" autocomplete="off" aria-label="Hidden password"><button class="btn small" data-eyetarget="' + id + '" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></span>';
}
function auditTextHtml(text) {
  var m = /^(.*password is ")([^"]+)(".*)$/.exec(text);
  if (!m) return esc(text);
  return esc(m[1]) + maskedPwHtml(m[2]) + esc(m[3]);
}
function bindMaskedPw(scope) {
  Array.prototype.forEach.call((scope || document).querySelectorAll('[data-eyetarget]'), function (b) {
    if (b.__bound) return;
    var inp = document.getElementById(b.getAttribute('data-eyetarget'));
    if (!inp) return;
    b.__bound = 1;
    bindEye(b, inp);
  });
}
function bindTab(root) {
  Array.prototype.forEach.call(root.querySelectorAll('[data-filter]'), function (b) {
    b.addEventListener('click', function () {
      S.filter = b.getAttribute('data-filter');
      Array.prototype.forEach.call(root.querySelectorAll('[data-filter]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      $('#dev-list', root).innerHTML = deviceRowsHtml();
    });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-sub]'), function (b) {
    b.addEventListener('click', function () {
      var p = b.getAttribute('data-sub').split(':');
      switchSub(p[0], p[1]);
    });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-subm]'), function (b) {
    b.addEventListener('click', function () {
      var p = b.getAttribute('data-subm').split(':');
      switchSub(p[0], p[1]);
    });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-cli]'), function (b) {
    b.addEventListener('click', function () { onCliRun(CLI_QUICK[parseInt(b.getAttribute('data-cli'), 10)][1]); });
  });
  var cliPw = $('#cli-pw', root);
  if (cliPw) cliPw.addEventListener('input', function (e) { S.telnetPw = e.target.value; });
  on('cli-run', 'click', function () {
    var el = document.getElementById('cli-cmd');
    var cmd = el ? el.value.trim().replace(/\s+/g, ' ') : '';
    // Keep in sync with telValid in server/server.js.
    if (!/^display [A-Za-z0-9 _-]{1,60}$/.test(cmd)) { var m = document.getElementById('cli-msg'); if (m) { m.className = 'msg err'; m.setAttribute('role', 'alert'); m.textContent = 'Only display … commands are allowed.'; } return; }
    onCliRun(cmd);
  });
  on('cli-copy', 'click', function () {
    var out = document.getElementById('cli-out');
    if (out) copyText(out.textContent, document.getElementById('cli-msg'), 'Output copied.');
  });
  on('signal-load', 'click', onSignalLoad);
  on('pubip-check', 'click', function () { if (!S.pubipBusy) { S.pubip = null; loadPubIp(); } });
  var q = $('#dev-search', root);
  if (q) q.addEventListener('input', debounce(function (e) {
    S.qRaw = e.target.value;
    S.q = e.target.value.trim().toLowerCase();
    $('#dev-list', root).innerHTML = deviceRowsHtml();
  }, 150));
  var devList = $('#dev-list', root);
  if (devList) devList.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-devlabel]') : null;
    if (b) { e.preventDefault(); onDevLabelEdit(b); }
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-eye]'), function (b) {
    bindEye(b, root.querySelector('input[data-f="password"][data-i="' + b.getAttribute('data-eye') + '"]'));
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-eyetarget]'), function (b) {
    bindEye(b, document.getElementById(b.getAttribute('data-eyetarget')));
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-reveal]'), function (b) {
    b.addEventListener('click', function (ev) { ev.preventDefault(); onRevealPsk(parseInt(b.getAttribute('data-reveal'), 10), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-save]'), function (b) {
    b.addEventListener('click', function () { onSaveWifi(parseInt(b.getAttribute('data-save'), 10), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-qr]'), function (b) {
    b.addEventListener('click', function () { onWifiQr(parseInt(b.getAttribute('data-qr'), 10)); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-pbc]'), function (b) {
    b.addEventListener('click', function () { onPbc(parseInt(b.getAttribute('data-pbc'), 10), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-unmac]'), function (b) {
    b.addEventListener('click', function () { onDelMac(b.getAttribute('data-unmac'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-undhcp]'), function (b) {
    b.addEventListener('click', function () { onDelDhcp(b.getAttribute('data-undhcp'), b); });
  });
  var dhAdd = $('#dhcp-add', root);
  if (dhAdd) dhAdd.addEventListener('click', onAddDhcp);
  var dmzSet = $('#dmz-set', root);
  if (dmzSet) dmzSet.addEventListener('click', function () { onSetDmz(true); });
  var dmzOff = $('#dmz-off', root);
  if (dmzOff) dmzOff.addEventListener('click', function () { onSetDmz(false); });
  var cfgDl = $('#cfg-dl', root);
  if (cfgDl) cfgDl.addEventListener('click', onCfgDl);
  function on(id, ev, fn) {
    var el = document.getElementById(id);
    if (el) el.addEventListener(ev, fn);
  }
  Array.prototype.forEach.call(root.querySelectorAll('[data-dnspreset]'), function (b) {
    b.addEventListener('click', function () { onDnsPreset(parseInt(b.getAttribute('data-dnspreset'), 10)); });
  });
  var anOut = $('#cfg-an-out', root);
  if (anOut) anOut.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-crack],[data-hc],[data-crackcli],[data-hccli]') : null;
    if (!b) return;
    if (b.hasAttribute('data-crack')) onCrackOpen(false, b.getAttribute('data-crack'));
    else if (b.hasAttribute('data-hc')) onHcRow(false, b.getAttribute('data-hc'));
    else if (b.hasAttribute('data-crackcli')) onCrackOpen(true, b.getAttribute('data-crackcli'));
    else onHcRow(true, b.getAttribute('data-hccli'));
  });
  on('dns-custom', 'click', onDnsCustom);
  on('cfg-an', 'click', onCfgAnalyze);
  on('cfg-live', 'click', onCfgLive);
  on('cfg-patch', 'click', onCfgPatch);
  on('cfg-target', 'input', function () {
    var t = document.getElementById('cfg-target'), x = document.getElementById('cfg-newpass-x');
    if (x) x.textContent = (t && t.value.trim()) || 'telecomadmin';
  });
  on('cfg-up-patch', 'click', function () { onCfgUpload('patch'); });
  on('cfg-up-orig', 'click', function () { onCfgUpload('orig'); });
  on('cfg-crack-go', 'click', onCrackStart);
  on('cfg-crack-stop', 'click', onCrackStop);
  on('cfg-crack-hc', 'click', onHcCopyBtn);
  on('dns-restore', 'click', onDnsRestore);
  on('dns-orig-reset', 'click', onDnsOrigReset);
  on('dhcp-srv-save', 'click', onDhcpSrvSave);
  on('host-add', 'click', onDnsHostAdd);
  on('pm-add', 'click', onPortAdd);
  on('fw-set', 'click', onFirewallSet);
  on('upnp-toggle', 'click', onUpnpToggle);
  on('acl-lan', 'click', function () { onAclToggle('lan'); });
  on('acl-wifi', 'click', function () { onAclToggle('wifi'); });
  on('acc-pw-save', 'click', onAccPwSave);
  on('loid-eye', 'click', onLoidToggle);
  on('speed-run', 'click', onSpeedRun);
  on('speed-probe', 'click', probeServer);
  on('debug-dl', 'click', onDebugLog);
  on('debug-view', 'click', onDebugView);
  on('log-analyze', 'click', onLogAnalyze);
  on('log-filter', 'input', dbgRender);
  Array.prototype.forEach.call(root.querySelectorAll('[data-dbgf]'), function (b) {
    b.addEventListener('click', function () {
      var q = document.getElementById('log-filter');
      if (q) { q.value = b.getAttribute('data-dbgf'); dbgRender(); }
    });
  });
  on('lab-run', 'click', onLabRun);
  on('lab-copy', 'click', onLabCopy);
  on('isp-report-copy', 'click', onNhCopy);
  on('diag-report', 'click', onDiagReport);
  on('notif-toggle', 'click', onNotifToggle);
  on('snap-dl', 'click', onSnapDl);
  on('snap-copy', 'click', onSnapCopy);
  on('reset-saved', 'click', onResetSaved);
  checkRelease();
  otaRender();
  bindLabPrev(root);
  on('parental-add', 'click', onParentalAdd);
  on('ddns-add', 'click', onDdnsAdd);
  on('prof-save', 'click', onProfileSave);
  on('prof-export', 'click', onProfileExport);
  on('prof-file', 'change', onProfileImport);
  Array.prototype.forEach.call(root.querySelectorAll('[data-undnshost]'), function (b) {
    b.addEventListener('click', function () { onDnsHostDel(b.getAttribute('data-undnshost'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-undpmap]'), function (b) {
    b.addEventListener('click', function () { onPortDel(b.getAttribute('data-undpmap'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-wa-save]'), function (b) {
    b.addEventListener('click', function () { onWlanAdvSave(b.getAttribute('data-wa-save'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-unparental]'), function (b) {
    b.addEventListener('click', function () { onParentalDel(b.getAttribute('data-unparental'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-unddns]'), function (b) {
    b.addEventListener('click', function () { onDdnsDel(b.getAttribute('data-unddns'), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-prof-apply]'), function (b) {
    b.addEventListener('click', function () { onProfileApply(parseInt(b.getAttribute('data-prof-apply'), 10), b); });
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-prof-del]'), function (b) {
    b.addEventListener('click', function () { onProfileDel(parseInt(b.getAttribute('data-prof-del'), 10)); });
  });
  var staQ = $('#sta-scan', root);
  if (staQ) staQ.addEventListener('click', onStaQuery);
  var napQ = $('#nap-scan', root);
  if (napQ) napQ.addEventListener('click', onNapQuery);
  var staLog = $('#sta-log', root);
  if (staLog) staLog.addEventListener('click', onStaLog);
  var topoQ = $('#topo-scan', root);
  if (topoQ) topoQ.addEventListener('click', onTopoQuery);
  var voipR = $('#voip-restart', root);
  if (voipR) voipR.addEventListener('click', onVoipRestart);
  on('sntp-save', 'click', onSntpSave);
  on('arp-run', 'click', onArpRun);
  Array.prototype.forEach.call(root.querySelectorAll('[data-ntpsel]'), function (sel) {
    sel.addEventListener('change', function () {
      var wrap = document.getElementById('sntp-ntp' + sel.getAttribute('data-ntpsel') + '-wrap');
      if (wrap) wrap.style.display = sel.value === '__custom' ? '' : 'none';
    });
  });
  var cfgOut = document.getElementById('cfg-an-out');
  if (cfgOut && !cfgOut.innerHTML && S.cfgText) {
    cfgShowResults();
    if (S.crackTarget) {
      var tgt = document.getElementById('cfg-crack-tgt');
      var hash = document.getElementById('cfg-crack-hash');
      var row = document.getElementById('cfg-crackrow');
      if (tgt) tgt.textContent = 'Target: ' + S.crackTarget.user + (S.crackTarget.cli ? ' (CLI)' : ' (web)') + ' Salt: ' + S.crackTarget.salt;
      if (hash) hash.textContent = 'Hash: ' + S.crackTarget.want;
      if (row) row.style.display = '';
    }
  }
}
function paginate(tabKey, html) {
  var subs = SUBS[tabKey];
  if (!subs) return html;
  var tmp = document.createElement('div');
  tmp.innerHTML = html;
  var pages = [{ nodes: [] }];
  Array.prototype.forEach.call(Array.prototype.slice.call(tmp.childNodes), function (node) {
    if (node.nodeType === 1 && node.tagName === 'H2' && node.classList.contains('sec')) {
      pages.push({ nodes: [node] });
    } else pages[pages.length - 1].nodes.push(node);
  });
  if (!pages[0].nodes.length) pages.shift();
  while (pages.length < subs.length) pages.push({ nodes: [] });
  var idx = 0;
  subs.forEach(function (s, i) { if (s[0] === (S.sub[tabKey] || subs[0][0])) idx = i; });
  if (S.sub[tabKey] !== subs[idx][0]) {
    S.sub[tabKey] = subs[idx][0];
    try { localStorage.setItem('hgconsole-sub', JSON.stringify(S.sub)); } catch (e) {}
  }
  var nav = '<div class="toolbar subnav" role="group" aria-label="Sub-page">' + subs.map(function (s, i) {
    return '<button class="chip" data-subm="' + tabKey + ':' + s[0] + '" aria-current="' + (i === idx) + '">' + esc(s[1]) + '</button>';
  }).join('') + '</div>';
  var wrap = document.createElement('div');
  wrap.innerHTML = nav;
  var body = document.createElement('div');
  pages[idx].nodes.forEach(function (n) { body.appendChild(n); });
  wrap.appendChild(body);
  return wrap.innerHTML;
}
function tabLabel(k) {
  for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === k) return TABS[i][1];
  return k;
}
function awayNote(myTab, failed) {
  S.pendingNotice = {
    tab: myTab,
    cls: failed ? 'msg err' : 'msg',
    text: failed ? tabLabel(myTab) + ' save failed while you were away. Try again.'
      : tabLabel(myTab) + ' operation finished while you were away. Reload data and check.'
  };
}
function showPendingNotice() {
  if (!S.pendingNotice || S.pendingNotice.tab !== S.tab) return;
  var n = S.pendingNotice;
  var body = document.getElementById('tab-body');
  if (!body) return;
  var old = document.getElementById('away-note');
  if (old) { old.className = n.cls; old.textContent = n.text; }
  else {
    var d = document.createElement('div');
    d.id = 'away-note';
    d.className = n.cls;
    d.setAttribute('role', n.cls === 'msg err' ? 'alert' : 'status');
    d.textContent = n.text;
    body.insertBefore(d, body.firstChild);
  }
  S.pendingNotice = null;
}
function switchSub(tabKey, key) {
  var subs = SUBS[tabKey];
  if (!subs) return;
  if (!subs.some(function (s) { return s[0] === key; })) return;
  if ((S.sub[tabKey] || subs[0][0]) === key) return;
  snapTab(S.tab);
  S.sub[tabKey] = key;
  try { localStorage.setItem('hgconsole-sub', JSON.stringify(S.sub)); } catch (e) {}
  render();
  restoreTab(S.tab);
  showPendingNotice();
  var sb = document.querySelector('#hgconsole [data-sub="' + tabKey + ':' + key + '"]') || document.querySelector('#hgconsole [data-subm="' + tabKey + ':' + key + '"]');
  if (sb) sb.focus();
  else { var tb2 = document.getElementById('tab-body'); if (tb2) { tb2.setAttribute('tabindex', '-1'); tb2.focus(); } }
  if ((tabKey === 'diagnostics' && key === 'speed') || tabKey === 'super') checkServerVer();
}
var REDUCED = false;
try { REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
function gaugeMax(peak) {
  if (peak <= 10) return 10;
  if (peak <= 50) return 50;
  if (peak <= 100) return 100;
  if (peak <= 200) return 200;
  if (peak <= 500) return 500;
  if (peak <= 1000) return 1000;
  return 2500;
}
function gaugeSet(v, max) {
  var arc = document.getElementById('gauge-arc'), val = document.getElementById('gauge-val');
  if (!arc || !val) return;
  arc.style.strokeDashoffset = (251.2 * (1 - Math.min(Math.max(v, 0), max) / max)).toFixed(1);
  val.textContent = v.toFixed(1);
}
function gaugeLoop(myGen) {
  if (myGen == null) myGen = S.speedGen;
  if (!S.speedRunning || S.speedGen !== myGen) return;
  S.speedShown += (S.speedTarget - S.speedShown) * (REDUCED ? 1 : 0.18);
  if (Math.abs(S.speedTarget - S.speedShown) < 0.05) S.speedShown = S.speedTarget;
  gaugeSet(S.speedShown, gaugeMax(Math.max(S.speedPeak, S.speedShown, 1)));
  requestAnimationFrame(function () { gaugeLoop(myGen); });
}
function switchTab(name) {
  if (S.tab === name) {
    if (!S.loaded[name] || isTabStale(name)) { snapTab(name); loadTab(name); }
    return;
  }
  if (name !== 'diagnostics' && S.speedRunning) { S.speedRunning = false; S.speedStopped = true; if (S.speedAbort) S.speedAbort(); }
  S.labRunning = false;
  S.labGen = (S.labGen || 0) + 1;
  if (typeof crackJob !== 'undefined' && crackJob) crackJob.stop = true;
  if (SUBS[name] && !navIsOpen(name)) { S.navOpen[name] = true; navSave(); }
  snapTab(S.tab);
  try { localStorage.setItem('hgconsole-tab', name); } catch (e) {}
  S.tab = name;
  var keep = drafts[draftKey(name)];
  render();
  if (keep) restoreTab(name);
  var nb = document.querySelector('#hgconsole [data-tab="' + name + '"]');
  if (nb) nb.focus();
  else { var tb = document.getElementById('tab-body'); if (tb) { tb.setAttribute('tabindex', '-1'); tb.focus(); } }
  if (name === 'super' || name === 'diagnostics') checkServerVer();
  if (!S.loaded[name] || isTabStale(name)) {
    snapTab(name);
    loadTab(name);
  } else {
    showPendingNotice();
  }
}
async function loadTab(name) {
  if (S.tab !== name) { S.loaded[name] = false; return; }
  S.tabGen = (S.tabGen || 0) + 1;
  var myGen = S.tabGen;
  function stale() { return S.tabGen !== myGen || S.tab !== name; }
  var live = function () { return document.getElementById('tab-body'); };
  if (offlineNow()) {
    var ob = live();
    if (ob) ob.innerHTML = '<div class="panel"><div class="state"><p class="t">Load failed</p><p>No network connection on this PC.</p><button class="btn primary" id="tab-tryagain">Try again</button></div></div>';
    var or = document.getElementById('tab-tryagain');
    if (or) or.addEventListener('click', function () { loadTab(name); });
    return;
  }
  var body = live();
  if (body) body.innerHTML = '<div class="panel"><div class="state"><p class="t">Loading…</p><p>Contacting ' + esc(ROUTER_HOST) + '</p></div></div>';
  try {
    if (name === 'overview') { await Promise.all([loadDevices(), loadWan()]); if (stale()) return; await loadStaQuiet(); if (stale()) return; loadPubIp(); }
    else if (name === 'wifi') { await Promise.all([loadRadios(), loadWlanInfoOnly()]); if (stale()) return; await loadStaQuiet(); if (stale()) return; }
    else if (name === 'diagnostics') { await Promise.all([loadDevices(), loadWan(), loadSys(), loadSelfTest()]); if (stale()) return; }
    else if (name === 'advanced') { await Promise.all([loadWan(), loadAdvanced()]); if (stale()) return; }
    else if (name === 'network') { await Promise.all([loadWan(), loadRadios(), loadNetwork()]); if (stale()) return; }
    else if (name === 'system') { await Promise.all([loadSys(), loadWan(), loadProvVoipHome(), loadStatusExtra(), loadFwProbe()]); if (stale()) return; }
    else if (name === 'help') { await loadSupport(); if (stale()) return; }
    else if (name === 'super') { if (!S.role) await loadRole(); if (stale()) return; }
    if (stale()) return;
    S.loaded[name] = true;
    tabTs[name] = Date.now();
    availTick(false);
    S.updated = now();
    render();
    restoreTab(name);
    showPendingNotice();
  } catch (e) {
    if (e && e.expired) return boot(true);
    if (S.tabGen !== myGen || S.tab !== name) return;
    var b = live();
    if (b) b.innerHTML = '<div class="panel"><div class="state"><p class="t">Load failed</p><p>The router did not respond (' + esc(readErr(e)) + ').</p><button class="btn primary" id="tab-tryagain">Try again</button></div></div>';
    var r = document.getElementById('tab-tryagain');
    if (r) r.addEventListener('click', function () { loadTab(name); });
  }
}

function field(i, f) {
  var el = document.querySelector('#hgconsole [data-i="' + i + '"][data-f="' + f + '"]');
  if (!el) return '';
  return el.type === 'checkbox' ? el.checked : el.value;
}
