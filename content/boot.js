// HG8245H5 Console content boot.js: settings migrate, start, console boot call.
// Part 13 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var TAB_V1 = { ringkasan: 'overview', diagnosis: 'diagnostics', lanjut: 'advanced', jaringan: 'network', sistem: 'system', bantuan: 'help' };
var SUB_V1 = { koneksi: 'conn', sewa: 'lease', waktu: 'time', akun: 'accounts', ahli: 'expert', tentang: 'about', sinyal: 'signal' };
function migrateV1() {
  // One pass: copy v1 keys to v2 keys and remap tab names. Corrupt entries never break boot.
  ['tab', 'sub', 'nav', 'theme', 'dns-orig', 'devlabels', 'profiles', 'avail', 'notif', 'speedhist', 'speedlocal'].forEach(function (k) {
    try {
      var dest = localStorage.getItem('hgconsole-' + k);
      var src = localStorage.getItem('hgkonsol-' + k);
      if (!src) return;
      if (!dest) {
        localStorage.setItem('hgconsole-' + k, src);
      } else {
        var destOk = true, srcOk = true;
        try { JSON.parse(dest); } catch (e) { destOk = dest === 'off2' || dest === '1' || dest === '0' || /^(light|dark|auto)$/.test(dest) || /^[a-z:,-]+$/.test(dest); }
        try { JSON.parse(src); } catch (e2) { srcOk = src === 'off2' || src === '1' || src === '0' || /^(light|dark|auto)$/.test(src) || /^[a-z:,-]+$/.test(src); }
        if (!destOk && srcOk) localStorage.setItem('hgconsole-' + k, src);
      }
      try {
        var verify = localStorage.getItem('hgconsole-' + k);
        if (verify) { localStorage.removeItem('hgkonsol-' + k); }
      } catch (e4) {}
    } catch (e) {}
  });
  try {
    var sdest = sessionStorage.getItem('hgconsole');
    var ssrc = sessionStorage.getItem('hgkonsol');
    if (ssrc && !sdest) {
      sessionStorage.setItem('hgconsole', ssrc);
      if (sessionStorage.getItem('hgconsole')) sessionStorage.removeItem('hgkonsol');
    } else if (ssrc && sdest) {
      sessionStorage.removeItem('hgkonsol');
    }
  } catch (e) {}
  try {
    var t = localStorage.getItem('hgconsole-tab');
    if (t && TAB_V1[t]) localStorage.setItem('hgconsole-tab', TAB_V1[t]);
  } catch (e) {}
  try {
    var s = localStorage.getItem('hgconsole-sub');
    if (s) {
      var o = JSON.parse(s);
      if (plainObj(o)) {
        var out = {};
        Object.keys(o).forEach(function (k) { out[TAB_V1[k] || k] = SUB_V1[o[k]] || o[k]; });
        localStorage.setItem('hgconsole-sub', JSON.stringify(out));
      }
    }
  } catch (e) {}
  try {
    var n = localStorage.getItem('hgconsole-nav');
    if (n) {
      var p = JSON.parse(n);
      if (plainObj(p)) {
        var out2 = {};
        Object.keys(p).forEach(function (k) { out2[TAB_V1[k] || k] = p[k]; });
        localStorage.setItem('hgconsole-nav', JSON.stringify(out2));
      }
    }
  } catch (e) {}
}

function start() {
  var de = document.documentElement;
  if (!de) { document.addEventListener('DOMContentLoaded', start); return; }
  try { migrateV1(); } catch (e) {}
  try { bindStorageSync(); } catch (e) {}
  // Flag guard: savingOps counts router writes, plus long runners.
  if (!start._bu) { start._bu = true; try { window.addEventListener('beforeunload', function (e) { if (savingOps > 0 || S.speedRunning || S.labRunning || S.wapBusy || S.crackRunning) e.preventDefault(); }); } catch (e) {} }
  var off = false;
  try { off = sessionStorage.getItem(OFF_KEY) === OFF_VAL; } catch (e) {}
  try {
    var lt = localStorage.getItem('hgconsole-tab');
    if (lt && TABS.some(function (t) { return t[0] === lt; })) S.tab = lt;
  } catch (e) {}
  try {
    var st = localStorage.getItem('hgconsole-sub');
    if (st) { var sp = JSON.parse(st); S.sub = plainObj(sp) ? sp : {}; }
    // Renamed sub keys: system fw->firm, network dhcp->dhcpsrv.
    if (S.sub.system === 'fw') S.sub.system = 'firm';
    if (S.sub.network === 'dhcp') S.sub.network = 'dhcpsrv';
  } catch (e) {}
  try {
    var nv = localStorage.getItem('hgconsole-nav');
    if (nv) { var np = JSON.parse(nv); S.navOpen = plainObj(np) ? np : {}; }
  } catch (e) {}
  try {
    var tl = localStorage.getItem(SPEED_KEY);
    if (tl) { var tp = JSON.parse(tl); S.speedLocal = plainObj(tp) ? tp : null; }
  } catch (e) {}
  try { applyThemePref(themePref()); } catch (e) { document.documentElement.setAttribute('data-theme', 'dark'); }
  try {
    var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)');
    if (mq) {
      var onSys = function () { if (themePref() === 'auto') applyThemePref('auto'); };
      if (mq.addEventListener) mq.addEventListener('change', onSys);
      else if (mq.addListener) mq.addListener(onSys);
    }
  } catch (e) {}
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')) {
      if (!document.getElementById('hgconsole')) return;
      e.preventDefault();
      if (paletteOpen) closePalette(); else openPalette();
    }
  });
  if (!document.querySelector('meta[name="viewport"]')) {
    var vp = document.createElement('meta');
    vp.name = 'viewport';
    vp.content = 'width=device-width, initial-scale=1';
    (document.head || document.documentElement).appendChild(vp);
  }
  histLoad();
  availLoad();
  if (off) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { pillToEnable(0); });
    else pillToEnable(0);
    return;
  }
  var hide = document.createElement('style');
  hide.id = 'hgconsole-hide';
  hide.textContent = 'html{display:none!important}';
  (document.head || document.documentElement).appendChild(hide);
  window.addEventListener('error', function () { hide.remove(); }, { once: true });
  function go() {
    try {
      if (!document.body || document.body.tagName === 'FRAMESET') document.documentElement.innerHTML = '<head></head><body></body>';
      if (!document.querySelector('meta[name="viewport"]')) {
        var vp2 = document.createElement('meta'); vp2.name = 'viewport'; vp2.content = 'width=device-width, initial-scale=1';
        (document.head || document.documentElement).appendChild(vp2);
      }
      Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"], style'), function (el) {
        if (el.id !== 'hgconsole-hide') el.remove();
      });
      document.body.removeAttribute('class');
      document.body.removeAttribute('style');
      document.documentElement.lang = 'en';
      document.title = 'HG8245H5 Console';
      injectCss();
      document.body.innerHTML = '<div id="hgconsole"></div>';
      boot(false);
    } finally {
      hide.remove();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
}
if (typeof document !== 'undefined') start();
