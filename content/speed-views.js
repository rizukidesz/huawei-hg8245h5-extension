// HG8245H5 Console content speed-views.js: speed test, reboot, loading and sign-in views.
// Part 11 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var SPEED = {
  lat: 'https://cdn.jsdelivr.net/npm/jquery@3.7.1/package.json',
  cfDown: ['https://t0.speed.cloudflare.com/__down?bytes=8000000', 'https://t1.speed.cloudflare.com/__down?bytes=8000000', 'https://t2.speed.cloudflare.com/__down?bytes=8000000', 'https://t3.speed.cloudflare.com/__down?bytes=8000000'],
  cfUp: ['https://t0.speed.cloudflare.com/__up', 'https://t1.speed.cloudflare.com/__up'],
  jsDown: ['https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js', 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css'],
  capDown: 60e6, capDownAlt: 30e6, capUp: 20e6
};
var SPEED_KEY = 'hgconsole-speedlocal';
var LOCK_MSG = ' seconds after repeated failures. Wait for the countdown, then try again.';
var speedSrvFail = 0;
function speedBust(url) {
  return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'x=' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
}
function speedResHtml() {
  var s = S.speed;
  if (!s) return '<p class="dim" style="font-size:13px">Measures ping, download, upload. Needs an internet connection; uses about ' + Math.round((SPEED.capDown + SPEED.capUp) / 1e6) + ' MB of data.</p>';
  return kvHtml([
    ['Ping LAN', s.lan == null ? '-' : s.lan.toFixed(0) + ' ms'],
    ['Ping internet', s.net == null ? '-' : s.net.toFixed(0) + ' ms (jitter ' + s.jit.toFixed(0) + ' ms' + (s.pingSrv ? ', ' + s.pingSrv : '') + ')'],
    ['Download', s.down == null ? 'Failed' : s.down.toFixed(1) + ' Mbps' + (s.downSrv ? ' (' + s.downSrv + ')' : '')],
    ['Upload', s.up == null ? 'Not measured' : s.up.toFixed(1) + ' Mbps' + (s.upSrv ? ' (' + s.upSrv + ')' : '')],
    ['Time', s.at]
  ]);
}
function speedLive(t) {
  var el = document.getElementById('speed-live');
  if (el) el.textContent = t;
  var g = document.querySelector('#hgconsole .gauge');
  if (g) {
    var peak = Math.round(S.speedPeak || 0);
    g.setAttribute('aria-valuemax', String(gaugeMax(Math.max(S.speedPeak || 0, 1))));
    g.setAttribute('aria-valuenow', String(peak));
  }
}
function speedFetch(url, opt, ms) {
  var c = new AbortController();
  if (S.speedControllers) S.speedControllers.add(c);
  var to = setTimeout(function () { try { c.abort(); } catch (e) {} }, ms);
  function clean() { clearTimeout(to); if (S.speedControllers) S.speedControllers.delete(c); }
  return fetch(url, Object.assign({}, opt, { signal: c.signal })).then(function (r) { clean(); return r; }, function (e) { clean(); throw e; });
}
async function speedPing(times) {
  var ds = [];
  for (var i = 0; i < times; i++) {
    try {
      var t0 = performance.now();
      var r = await speedFetch(speedBust(SPEED.lat), { cache: 'no-store', mode: 'cors', credentials: 'omit' }, 8000);
      await r.arrayBuffer();
      ds.push(performance.now() - t0);
    } catch (e) {}
  }
  if (!ds.length) throw new Error('ping failed');
  var avg = ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
  var jit = 0;
  for (var j = 1; j < ds.length; j++) jit += Math.abs(ds[j] - ds[j - 1]);
  return { avg: avg, jit: ds.length > 1 ? jit / (ds.length - 1) : 0 };
}
async function speedLan() {
  var ds = [];
  for (var i = 0; i < 3; i++) {
    try {
      var t0 = performance.now();
      await (await speedFetch('/', { cache: 'no-store', credentials: 'same-origin' }, 8000)).text();
      ds.push(performance.now() - t0);
    } catch (e) {}
  }
  if (!ds.length) throw new Error('ping failed');
  return ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
}
async function speedLatencyCF(times) {
  var ds = [];
  for (var i = 0; i < times; i++) {
    try {
      var t0 = performance.now();
      var r = await speedFetch('https://speed.cloudflare.com/__down?bytes=0', { cache: 'no-store', mode: 'cors', credentials: 'omit' }, 8000);
      await r.arrayBuffer();
      ds.push(performance.now() - t0);
    } catch (e) {}
  }
  if (!ds.length) throw new Error('ping failed');
  var avg = ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
  var jit = 0;
  for (var j = 1; j < ds.length; j++) jit += Math.abs(ds[j] - ds[j - 1]);
  return { avg: avg, jit: ds.length > 1 ? jit / (ds.length - 1) : 0 };
}
async function bridgeSpeed(body, ms) {
  if (typeof location !== 'undefined' && location.protocol === 'https:') {
    return { ok: false, code: 'https-blocked', error: 'Local server needs the router page over HTTP, not HTTPS.' };
  }
  var c = new AbortController();
  if (S.speedControllers) S.speedControllers.add(c);
  var to = setTimeout(function () { c.abort(); }, ms);
  try {
    var r = await fetch(serverBase() + '/speed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal });
    if (!r.ok && r.status === 404) throw new Error('bridge-old');
    if (!r.ok && (r.status === 429 || r.status === 400 || r.status === 403)) {
      var sj = null;
      try { sj = await r.json(); } catch (e2) { sj = null; }
      var se = new Error((sj && sj.error) || ('http-' + r.status));
      se.server = true;
      throw se;
    }
    return await r.json();
  } catch (e) {
    if (e && (e.message === 'bridge-old' || e.server)) throw e;
    throw new Error('bridge-down');
  } finally { clearTimeout(to); if (S.speedControllers) S.speedControllers.delete(c); }
}
async function serverProbe() {
  var r = await bridgeSpeed({ op: 'probe' }, 35000);
  if (r && !r.ok && r.code === 'https-blocked') throw new Error('https-blocked');
  return (r && r.ok) ? r : null;
}
async function serverMeasure(kind, secs) {
  var myGen = S.speedGen;
  var r = await bridgeSpeed({ op: kind, secs: secs }, (secs + 25) * 1000);
  if (!r || !r.ok || !r.bytes || !r.ms) return null;
  if (S.speedGen !== myGen) return null;
  var mbps = r.bytes * 8 / (r.ms / 1000) / 1e6;
  S.speedTarget = mbps;
  if (mbps > S.speedPeak) S.speedPeak = mbps;
  var el = document.getElementById('speed-live');
  if (el) el.textContent = (S.speedPhase || 'Measuring') + '… ' + mbps.toFixed(1) + ' Mbps';
  return mbps;
}
async function probeServer() {
  var msg = document.getElementById('speed-msg');
  function say(t, ok) { if (msg) { msg.className = ok === true ? 'msg ok' : ok === false ? 'msg err' : 'msg'; msg.textContent = t; } }
  say('Checking…');
  try {
    var srv = await serverProbe();
    if (srv && srv.down && srv.down.ok && srv.up && srv.up.ok) {
      S.speedLocal = { via: 'server' };
      speedSrvFail = 0;
      try { localStorage.setItem(SPEED_KEY, JSON.stringify(S.speedLocal)); } catch (e) {}
      say('Local server ready. It measures from the PC, bypassing browser CORS.', true);
      return;
    }
    if (srv) {
      var dOk = !!(srv.down && srv.down.ok), uOk = !!(srv.up && srv.up.ok);
      say('Local server reached, but Cloudflare is partly blocked from the PC (download ' + (dOk ? 'OK' : 'not') + ', upload ' + (uOk ? 'OK' : 'blocked') + '). The speed test still runs in the browser via Cloudflare.');
      return;
    }
  } catch (e) {
    if (e && e.message === 'bridge-old') { say('Local server is outdated. Stop run.cmd (Ctrl+C), then double-click it again.', false); return; }
    if (e && e.message === 'https-blocked') { say('Local server needs the router page over HTTP, not HTTPS.', false); return; }
    if (e && e.message && e.message !== 'bridge-down') { say(e.message, false); return; }
  }
  say('Local server not running. That is fine; the speed test runs in the browser via Cloudflare.');
}
async function speedDown(urls, secs, workers, cap) {
  var acc = { bytes: 0, errors: 0 };
  var myGen = S.speedGen;
  var t0 = performance.now(), deadline = t0 + secs * 1000;
  var liveTimer = setInterval(function () {
    var el = document.getElementById('speed-live');
    if (el && S.speedRunning && S.speedGen === myGen) {
      var el2 = (performance.now() - t0) / 1000;
      if (el2 > 0.5) {
        var inst = acc.bytes * 8 / el2 / 1e6;
        el.textContent = (S.speedPhase || 'Downloading') + '… ' + inst.toFixed(1) + ' Mbps';
        S.speedTarget = inst;
        if (inst > S.speedPeak) S.speedPeak = inst;
      }
    }
  }, 500);
  async function worker(k) {
    var i = 0;
    while (performance.now() < deadline && S.speedRunning && S.speedGen === myGen && acc.bytes < cap) {
      try {
        var r = await speedFetch(speedBust(urls[(i++ + k) % urls.length]), { cache: 'no-store', mode: 'cors', credentials: 'omit' }, 15000);
        if (!r.ok) throw new Error('http');
        acc.bytes += (await r.arrayBuffer()).byteLength;
      } catch (e) {
        acc.errors++;
        if (acc.errors > 40) return;
        await sleep(150);
      }
    }
  }
  var ws = [];
  for (var k = 0; k < workers; k++) ws.push(worker(k));
  await Promise.all(ws);
  clearInterval(liveTimer);
  if (!acc.bytes) return null;
  return acc.bytes * 8 / ((performance.now() - t0) / 1000) / 1e6;
}
async function speedUp(url, secs, workers, cap) {
  var acc = { bytes: 0, errors: 0 };
  var myGen = S.speedGen;
  var t0 = performance.now(), deadline = t0 + secs * 1000;
  var chunk = new Blob([new Uint8Array(256 * 1024)]);
  var upTimer = setInterval(function () {
    var el = document.getElementById('speed-live');
    if (el && S.speedRunning && S.speedGen === myGen) {
      var el2 = (performance.now() - t0) / 1000;
      if (el2 > 0.5) {
        var inst = acc.bytes * 8 / el2 / 1e6;
        el.textContent = (S.speedPhase || 'Uploading') + '… ' + inst.toFixed(1) + ' Mbps';
        S.speedTarget = inst;
        if (inst > S.speedPeak) S.speedPeak = inst;
      }
    }
  }, 500);
  async function worker() {
    while (performance.now() < deadline && S.speedRunning && S.speedGen === myGen && acc.bytes < cap) {
      try {
        var r = await speedFetch(url, { method: 'POST', mode: 'cors', credentials: 'omit', body: chunk, cache: 'no-store' }, 15000);
        if (!r.ok) throw new Error('http');
        await r.text();
        acc.bytes += chunk.size;
      } catch (e) {
        acc.errors++;
        if (acc.errors > 12) return;
        await sleep(200);
      }
    }
  }
  var ws = [];
  for (var k = 0; k < workers; k++) ws.push(worker());
  await Promise.all(ws);
  clearInterval(upTimer);
  if (!acc.bytes) return null;
  return acc.bytes * 8 / ((performance.now() - t0) / 1000) / 1e6;
}
async function onSpeedRun() {
  if (S.speedRunning) {
    S.speedRunning = false;
    S.speedStopped = true;
    if (S.speedAbort) S.speedAbort();
    speedLive('Stopping…');
    return;
  }
  if (offlineNow()) { speedLive('No network connection on this PC.'); return; }
  S.speedRunning = true;
  S.speedStopped = false;
  S.speedGen = (S.speedGen || 0) + 1;
  var myGen = S.speedGen;
  S.speedControllers = new Set();
  S.speedAbort = function () { S.speedControllers.forEach(function (c) { try { c.abort(); } catch (e) {} }); };
  var btn = document.getElementById('speed-run');
  if (btn) { btn.textContent = 'Stop'; btn.classList.remove('primary'); btn.classList.add('danger'); }
  S.speedShown = 0; S.speedTarget = 0; S.speedPeak = 0;
  gaugeSet(0, 10);
  requestAnimationFrame(function () { gaugeLoop(myGen); });
  var res = { lan: null, net: null, jit: null, pingSrv: '', down: null, downSrv: '', up: null, upSrv: '', at: now() };
  try {
    speedLive('Ping LAN…');
    try { res.lan = await speedLan(); } catch (e) {}
    speedLive('Ping internet…');
    try { var p = await speedLatencyCF(6); res.net = p.avg; res.jit = p.jit; res.pingSrv = 'Cloudflare'; }
    catch (e) { try { var p2 = await speedPing(5); res.net = p2.avg; res.jit = p2.jit; res.pingSrv = 'jsDelivr'; } catch (e2) {} }
    var downs = [];
    if (S.speedLocal && S.speedLocal.via === 'server' && !S.speedStopped && speedSrvFail < 2) {
      S.speedPhase = 'Measuring download via the Local server';
      speedLive(S.speedPhase + '…');
      try { res.down = await serverMeasure('down', 6); } catch (e) { res.down = null; }
      if (S.speedGen === myGen) { if (res.down != null) { res.downSrv = 'Local server'; speedSrvFail = 0; } else { speedSrvFail++; if (speedSrvFail >= 2) { speedSrvFail = 2; S.speedLocal = null; try { localStorage.removeItem(SPEED_KEY); } catch (e2) {} } } }
    }
    downs.push({ label: 'Cloudflare', urls: SPEED.cfDown, secs: 6, workers: 6, cap: SPEED.capDown });
    downs.push({ label: 'jsDelivr', urls: SPEED.jsDown, secs: 8, workers: 6, cap: SPEED.capDownAlt });
    for (var idx = 0; idx < downs.length && !S.speedStopped && S.speedGen === myGen && res.down == null; idx++) {
      S.speedPhase = 'Downloading via ' + downs[idx].label;
      speedLive(S.speedPhase + '…');
      try { res.down = await speedDown(downs[idx].urls, downs[idx].secs, downs[idx].workers, downs[idx].cap); } catch (e) { res.down = null; }
      if (res.down != null) { res.downSrv = downs[idx].label; break; }
    }
    var ups = [];
    if (S.speedLocal && S.speedLocal.via === 'server' && !S.speedStopped && speedSrvFail < 2) {
      S.speedPhase = 'Measuring upload via the Local server';
      speedLive(S.speedPhase + '…');
      try { res.up = await serverMeasure('up', 5); } catch (e) { res.up = null; }
      if (S.speedGen === myGen) { if (res.up != null) { res.upSrv = 'Local server'; speedSrvFail = 0; } else { speedSrvFail++; if (speedSrvFail >= 2) { speedSrvFail = 2; S.speedLocal = null; try { localStorage.removeItem(SPEED_KEY); } catch (e2) {} } } }
    }
    ups.push({ label: 'Cloudflare', url: SPEED.cfUp[0], secs: 5, workers: 4, cap: SPEED.capUp });
    for (var ui = 0; ui < ups.length && !S.speedStopped && S.speedGen === myGen && res.up == null; ui++) {
      S.speedPhase = 'Uploading via ' + ups[ui].label;
      speedLive(S.speedPhase + '…');
      try { res.up = await speedUp(ups[ui].url, ups[ui].secs, ups[ui].workers, ups[ui].cap); } catch (e) { res.up = null; }
      if (res.up != null) { res.upSrv = ups[ui].label; break; }
    }
    if (S.speedGen === myGen) S.speedPhase = '';
    if (!S.speedStopped && S.speedGen === myGen) {
      S.speed = res;
      histSave(res);
      var box = document.getElementById('speed-res');
      if (box) box.innerHTML = speedResHtml();
      var hb = document.getElementById('speed-hist');
      if (hb) hb.innerHTML = histHtml();
    }
    if (S.speedGen === myGen) speedLive(S.speedStopped ? 'Stopped.' : (res.down == null && res.net == null ? 'Failed. Check the internet and try again.' : (res.down != null && res.net != null ? 'Done.' : 'Done with gaps. Some phases failed; check the rows above and try again.')));
  } finally {
    if (S.speedGen !== myGen) return;
    S.speedRunning = false;
    S.speedAbort = null;
    gaugeSet(res.down || 0, gaugeMax(Math.max(res.down || 0, 1)));
    var b2 = document.getElementById('speed-run');
    if (b2) { b2.textContent = 'Run speed test'; b2.classList.add('primary'); b2.classList.remove('danger'); }
  }
}
function rebootPanel(root, title, desc) {
  root.innerHTML = '<div class="wrap"><div class="panel"><div class="state"><p class="t">' + esc(title) + '</p><p>' + esc(desc) + '</p>' +
    '<button class="btn primary" id="rb-wait">Keep waiting</button> ' +
    '<button class="btn" id="rb-reload">Reload the page</button></div></div></div>';
  $('#rb-wait').addEventListener('click', function () { waitForRouter(root); });
  $('#rb-reload').addEventListener('click', function () { location.reload(); });
  var rbW = document.getElementById('rb-wait');
  if (rbW) rbW.focus();
}
function waitForRouter(root) {
  root.innerHTML = '<div class="wrap"><div class="panel"><div class="state"><p class="t">Router restart…</p><p id="rb-count">Waiting for the router, check 0 of 18.</p></div></div></div>';
  var tries = 0;
  async function poll() {
    tries++;
    var c = new AbortController();
    var to = setTimeout(function () { c.abort(); }, 8000);
    try {
      var r = await fetch('/', { credentials: 'same-origin', cache: 'no-store', signal: c.signal });
      var t = await r.text();
      if (r.ok && t.length > 200 && t.indexOf('Waiting...') < 0 && /login\.cgi|LoginTimes|MainPage|HG8245/i.test(t)) { location.reload(); return; }
    } catch (e) {} finally { clearTimeout(to); }
    if (tries >= 18) {
      rebootPanel(root, 'Router not online yet', 'Wait a moment, then choose Reload the page.');
      return;
    }
    var c2 = $('#rb-count');
    if (c2) c2.textContent = 'Waiting for the router, check ' + tries + ' of 18.';
    setTimeout(poll, 10000);
  }
  setTimeout(poll, 15000);
}
async function onReboot() {
  if (!confirm('Restart the router? Internet drops for 1-2 minutes.')) return;
  if (S.speedRunning) { S.speedRunning = false; S.speedStopped = true; if (S.speedAbort) S.speedAbort(); }
  savingOps++;
  try {
    var res = await sendReboot();
    if (res.ok === null) {
      clearInterval(reloadTimer);
      clearInterval(availTimer);
      rebootPanel($('#hgconsole'), 'Restart sent, status uncertain', 'The connection dropped while sending the command. Watch the router lights; if they settle, choose Keep waiting.');
      return;
    }
    if (!res.ok) {
      S.pendingNotice = { tab: S.tab, cls: 'msg err', text: 'Restart rejected (' + errText(res.code) + '). Try again or restart from the Stock UI.' };
      snapTab(S.tab); render(); restoreTab(S.tab); showPendingNotice();
      return;
    }
  } catch (e) {
    if (e && e.expired) return boot(true);
    S.pendingNotice = { tab: S.tab, cls: 'msg err', text: 'Restart failed (network). Command not sent. Check the connection and try again.' };
    snapTab(S.tab); render(); restoreTab(S.tab); showPendingNotice();
    return;
  } finally { savingOps--; }
  clearInterval(reloadTimer);
  clearInterval(availTimer);
  var root = $('#hgconsole');
  root.innerHTML = '<div class="wrap"><div class="panel"><div class="state"><p class="t">Sending restart command…</p><p>Do not power off the router.</p></div></div></div>';
  waitForRouter(root);
}

function viewLoading(root, what) {
  root.innerHTML = '<div class="wrap"><div class="panel"><div class="state"><p class="t">Loading ' + esc(what) + '…</p><p>Contacting ' + esc(ROUTER_HOST) + '</p></div></div></div>';
}
function viewFatal(root, title, desc) {
  root.innerHTML = '<div class="wrap"><div class="panel"><div class="state"><p class="t">' + esc(title) + '</p><p>' + esc(desc) + '</p>' +
    '<button class="btn primary" id="fatal-tryagain">Try again</button> ' +
    '<button class="btn" id="fatal-stock">Open Stock UI</button></div></div></div>';
  $('#fatal-tryagain').addEventListener('click', function () { boot(true); });
  $('#fatal-stock').addEventListener('click', function () {
    try { sessionStorage.setItem(OFF_KEY, OFF_VAL); } catch (e) {}
    location.href = '/index.asp';
  });
}
var signinLockGen = 0;
function viewSignin(root, info, loginSrc) {
  var mySignin = ++signinLockGen;
  var lock = info.lockLeft && info.lockLeft !== '0' ? 'Locked for ' + info.lockLeft + LOCK_MSG : '';
  var tries = parseInt(info.times, 10);
  var left = info.times && info.times !== '0' ? 'Attempts left before lockout: ' + (isNaN(tries) ? '?' : Math.max(0, 3 - tries)) + '.' : '';
  var failMsg = info.fail && info.fail !== '0' ? info.fail : '';
  root.innerHTML = '<div class="wrap"><div class="login-box"><div class="panel"><form id="signin-form">' +
    '<h1>Sign in to the router</h1><p class="sub">Session expired or not signed in. Credentials are only sent to ' + esc(ROUTER_HOST) + '.</p>' +
    (failMsg ? '<p class="msg err" id="signin-fail" role="alert">' + esc(failMsg) + '</p>' : '') +
    (lock ? '<p class="msg err" id="signin-lock" role="alert">' + esc(lock) + '</p>' : '') +
    (left ? '<p class="sub">' + esc(left) + '</p>' : '') +
    '<div class="field"><label for="signin-u">Sign-in account</label><input type="text" id="signin-u" value="Support" autocomplete="username"></div>' +
    '<div class="field"><label for="signin-p">Password</label>' +
    '<div class="pw-wrap"><input type="password" id="signin-p" autocomplete="current-password">' +
    '<button class="btn" type="button" data-eyetarget="signin-p" title="Show password" aria-label="Show password">' + ICONS.eye + '</button></div></div>' +
    '<div class="msg" role="status" id="signin-msg"></div>' +
    '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" type="submit" id="signin-go" style="flex:1;justify-content:center">Sign in</button>' +
    '<button class="btn" type="button" id="signin-stock">Open Stock UI</button></div>' +
    '</form></div></div></div>';
  $('#signin-stock').addEventListener('click', function () {
    try { sessionStorage.setItem(OFF_KEY, OFF_VAL); } catch (e) {}
    location.href = '/login.asp';
  });
  var lockLeft = parseInt(info.lockLeft, 10) || 0;
  var submitting = false;
  async function go() {
    var u = $('#signin-u').value.trim(), p = $('#signin-p').value, m = $('#signin-msg');
    if (submitting) return;
    if (lockLeft > 0) { m.className = 'msg err'; m.setAttribute('role', 'alert'); m.textContent = 'Locked for ' + lockLeft + LOCK_MSG; return; }
    if (!u || !p) { m.className = 'msg err'; m.setAttribute('role', 'alert'); m.textContent = 'Enter a username and password.'; return; }
    submitting = true;
    m.className = 'msg'; m.setAttribute('role', 'status'); m.textContent = 'Contacting the router…';
    $('#signin-go').disabled = true;
    try {
      var token = null;
      try { token = await fetchToken(); } catch (e) { token = null; }
      if (!token) token = loginSrc && parseRandCnt(loginSrc);
      if (!token) throw new Error('no token');
      realLogin(u, p, token);
    } catch (e) {
      m.className = 'msg err'; m.textContent = 'The router did not respond. Check the connection and try again.';
      $('#signin-go').disabled = false;
      submitting = false;
    }
  }
  $('#signin-form').addEventListener('submit', function (e) { e.preventDefault(); go(); });
  var signinEye = root.querySelector('[data-eyetarget="signin-p"]');
  if (signinEye) bindEye(signinEye, $('#signin-p'));
  if (lock) {
    var signinGo = $('#signin-go');
    if (signinGo) signinGo.disabled = true;
    lockLeft = parseInt(info.lockLeft, 10) || 0;
    var lockTimer = null;
    var lockTick = function () {
      if (mySignin !== signinLockGen) { clearInterval(lockTimer); return; }
      lockLeft--;
      var lockEl = document.getElementById('signin-lock');
      if (lockLeft <= 0) {
        if (lockTimer) clearInterval(lockTimer);
        apiText('login.asp').then(function (src) {
          if (mySignin !== signinLockGen) return;
          var left2 = 0;
          try { left2 = parseInt(parseLoginVars(src || '').lockLeft, 10) || 0; } catch (e) { left2 = 0; }
          if (left2 > 0) {
            lockLeft = left2;
            var le2 = document.getElementById('signin-lock');
            if (le2) le2.textContent = 'Locked for ' + lockLeft + LOCK_MSG;
            lockTimer = setInterval(lockTick, 1000);
          } else {
            var le3 = document.getElementById('signin-lock');
            if (le3) le3.textContent = '';
            if (signinGo) signinGo.disabled = false;
          }
        }, function () {
          if (mySignin !== signinLockGen) return;
          var le4 = document.getElementById('signin-lock');
          if (le4) le4.textContent = '';
          if (signinGo) signinGo.disabled = false;
        });
        return;
      }
      if (lockEl) lockEl.textContent = 'Locked for ' + lockLeft + LOCK_MSG;
    };
    lockTimer = setInterval(lockTick, 1000);
  }
}

async function loadDevices() {
  var myGen = S.tabGen || 0;
  var src = await apiText(DEV_PAGE, '');
  var devs = parseDevices(src);
  if (S.tabGen !== myGen && S.tabGen) return;
  if (devs.length) S.devices = devs;
  try { var st = parseDevStats(await apiText(DEV_DETAIL_PAGE)); if (S.tabGen !== myGen && S.tabGen) return; S.stats = st; } catch (e) { if (e && e.expired) throw e; }
}
async function loadRadios() {
  var myGen = S.tabGen || 0;
  var pages = [];
  var both = await Promise.all([
    apiText(WLAN_PAGE).then(function (t) { return t; }, function (e) { if (e && e.expired) throw e; return null; }),
    apiText(WLAN_PAGE + '?2G').then(function (t) { return t; }, function (e) { if (e && e.expired) throw e; return null; })
  ]);
  both.forEach(function (p) { if (p != null) pages.push(p); });
  if (S.tabGen !== myGen && S.tabGen) return;
  var keys = {};
  pages.forEach(function (p) {
    callArgs(p, 'stPreSharedKey').forEach(function (a) { if (a.length >= 2 && a[0] && a[1]) keys[a[0]] = a[1]; });
  });
  var map = {};
  pages.forEach(function (p) {
    parseWlan(p).forEach(function (r) {
      if (!r.password && keys[r.domain + '.PreSharedKey.1'] && !/^\*+$/.test(keys[r.domain + '.PreSharedKey.1'])) { r.password = keys[r.domain + '.PreSharedKey.1']; r.masked = false; }
      if (!map[r.domain] || (!map[r.domain].password && r.password)) map[r.domain] = r;
    });
  });
  var list = Object.keys(map).map(function (k) { return map[k]; });
  var wps = {};
  pages.forEach(function (p) {
    var m = parseWps(p);
    Object.keys(m).forEach(function (k) { if (!wps[k]) wps[k] = m[k]; });
  });
  if (S.tabGen !== myGen && S.tabGen) return;
  if (Object.keys(wps).length) S.wps = wps;
  if (list.length) S.radios = list;
}
async function loadWan(light) {
  var myGen = S.tabGen || 0;
  var order = WAN_SRC === 'info' ? ['info', 'list'] : ['list', 'info'];
  var gotWan = false;
  for (var i = 0; i < order.length; i++) {
    if (S.tabGen !== myGen && S.tabGen) return;
    // Light load skips stats; wanStats stays stale until a full load.
    if (light && gotWan) break;
    if (order[i] === 'list') {
      try {
        var token = parseMainPageToken(await apiText(MAIN_PAGE));
        if (!token) continue;
        var w = parseWan(await apiText(WAN_LIST_PAGE, 'x.X_HW_Token=' + encodeURIComponent(token)));
        if (S.tabGen !== myGen && S.tabGen) return;
        if (w.length && !gotWan) { S.wan = w; WAN_SRC = 'list'; gotWan = true; }
      } catch (e) { if (e && e.expired) throw e; }
    } else {
      try {
        var src = await apiText(WAN_INFO_PAGE);
        var w2 = parseWan(src);
        if (S.tabGen !== myGen && S.tabGen) return;
        if (w2.length && !gotWan) { S.wan = w2; WAN_SRC = 'info'; gotWan = true; }
        var st = parseWanStats(src);
        if (st) S.wanStats = st;
      } catch (e) { if (e && e.expired) throw e; }
    }
  }
}
async function loadSys() {
  var myGen = S.tabGen || 0;
  function live() { return !S.tabGen || S.tabGen === myGen; }
  var jobs = [
    fetchSmart(SYS_PAGE).then(function (t) {
      if (!live()) return;
      var s = parseSysInfo(t);
      if (s.model || s.serial || s.uptime != null) { S.sys = s; if (s.model) S.model = s.model; }
      var o = parseOntReg(t);
      if (o) S.ontReg = o;
    }),
    fetchSmart(OPTIC_PAGE).then(function (t) {
      if (!live()) return;
      var o = parseOptic(t);
      if (o.tx !== '' || o.rx !== '' || o.status !== '') S.optic = o;
    }),
    fetchSmart(ETH_PAGE).then(function (t) {
      if (!live()) return;
      var e = parseEth(t);
      if (e.length) S.eth = e;
    })
  ];
  var results = await Promise.all(jobs.map(function (j) {
    return j.then(function () { return null; }, function (e) { return e; });
  }));
  results.forEach(function (e) { if (e && e.expired) throw e; });
}
async function loadWlanInfoOnly() {
  var myGen = S.tabGen || 0;
  try {
    var t = await fetchSmart(WLANINFO_PAGE);
    if (S.tabGen !== myGen && S.tabGen) return;
    var w = parseWlanInfo(t);
    if (w.chan || w.chip24 || w.chip5) S.wlaninfo = w;
    var st = parseWlanStats(t);
    if (st.length) S.wlanStats = st;
  } catch (e) { if (e && e.expired) throw e; }
}
