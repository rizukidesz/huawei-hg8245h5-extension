function mergeSta(S) {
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
function injectCss() {
  var st = document.createElement('style');
  st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);
}

let activeRead = null, requestData, sessionError, loadSample;

function showStatus() {
  const status = $('#sample');
  if (!status) return;
  status.classList.toggle('stale', S.state !== 'fresh');
  const http = ROUTER_ORIGIN.startsWith('http:') ? 'HTTP is unencrypted. ' : '';
  status.textContent = http + (S.state === 'fresh' ? 'Updated ' + S.updated :
    S.state === 'partial' ? 'Partial sample. Unknown: ' + S.missing.join(', ') :
    S.state === 'loading' ? 'Refreshing…' : 'Stale or unavailable. Last complete sample: ' + (S.updated || 'unknown'));
}

function recordAvailability(state, history) {
  const w = state.wan.find(item => item.service === 'INTERNET');
  if (!w || state.missing.some(name => ['WAN','Optics','Devices'].includes(name))) return history;
  const last = history[0], ip = w.ip, up = state.sys.uptime;
  const entry = { t: Date.now(), wan: w.status, ip, rx: state.optic.rx, cpu: state.sys.cpu, mem: state.sys.mem, up,
    reboot: last?.up != null && up != null && up < last.up - 120, ipchg: last?.ip && last.ip !== ip };
  return [entry, ...history].slice(0, 50);
}

async function refreshTab(tab, quiet = false) {
  activeRead?.abort();
  stopSpeed();
  const task = activeRead = new AbortController();
  const previous = S;
  const changed = tab !== previous.tab;
  try {
    if (!quiet && $('#tab-body')) {
      $('#tab-body').setAttribute('aria-busy', 'true');
      $('#sample').textContent = 'Refreshing…';
      if (changed) {
        const pending = freshState();
        Object.assign(pending, { tab, state: 'loading', sub: previous.sub, navOpen: previous.navOpen,
          q: previous.q, qRaw: previous.qRaw, filter: previous.filter, avail: previous.avail });
        S = pending;
        render();
        $('#tab-body').innerHTML = '<p role="status">Loading…</p>';
        $('#tab-' + tab)?.focus();
      }
    }
    const next = await loadSample(tab, task.signal);
    if (activeRead !== task) return;
    const sameRole = next.role?.type === previous.role?.type;
    if (sameRole) {
      next.avail = previous.avail;
      next.q = previous.q; next.qRaw = previous.qRaw; next.filter = previous.filter;
    }
    next.navOpen = previous.navOpen; next.sub = previous.sub;
    if (tab === 'overview') next.avail = recordAvailability(next, next.avail);
    if (tab === 'overview' || tab === 'network') {
      try {
        const saved = await (tab === 'overview' ? storedLabels() : storedProfiles());
        if (activeRead !== task) return;
        if (tab === 'overview') labels = saved; else profiles = saved;
      } catch {
        if (activeRead !== task) return;
        next.missing.push('Local storage');
        next.state = 'partial'; next.updated = ''; next.sampledAt = null;
        labels = {}; profiles = [];
      }
    }
    if (activeRead !== task) return;
    if (quiet && (paletteOpen || document.activeElement?.matches('input'))) return;
    const focused = document.activeElement;
    S = next;
    render();
    if (focused?.id) document.getElementById(focused.id)?.focus({ preventScroll: true });
    if (changed && !document.activeElement?.matches('button')) $('#tab-' + tab)?.focus();
  } catch (error) {
    if (activeRead !== task) return;
    if (error instanceof SessionExpired || error instanceof AccessDenied || error instanceof UnsupportedDevice || !$('#tab-body')) {
      return await sessionError(error, task);
    }
    S.state = 'stale';
    S.role = null;
    render();
  } finally {
    if (activeRead === task) {
      task.abort();
      activeRead = null;
      $('#tab-body')?.removeAttribute('aria-busy');
    }
  }
}
