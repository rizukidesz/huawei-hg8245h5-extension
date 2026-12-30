'use strict';
function render() {
  var root = $('#hgconsole');
  var bodies = {
    overview: tabOverview, wifi: tabWifi, diagnostics: tabDiagnostics,
    advanced: tabAdvanced, network: tabNetwork, system: tabSystem, help: tabHelp
  };
  var groups = [['Main', ['overview', 'wifi', 'diagnostics']], ['Status', ['advanced', 'network', 'system']], ['Info', ['help']]];
  var icons = { overview: 'home', wifi: 'wifi', diagnostics: 'pulse', advanced: 'lock', network: 'globe', system: 'chip', help: 'help' };
  var names = {};
  TABS.forEach(function (t) { names[t[0]] = t[1]; });
  var bodyHtml = '';
  bodyHtml = paginate(S.tab, bodies[S.tab]());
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
    '<button class="btn" id="btn-stock">' + ICONS.revert + ' Open Stock UI</button></div>' +
    '</aside><main class="main"><div class="wrap">' +
    '<div class="sample" role="status" id="sample"></div>' +
    '<div id="tab-body" role="tabpanel" aria-labelledby="tab-' + S.tab + '" tabindex="-1">' + bodyHtml + '</div>' +
    '<footer class="foot">Read only · Console v' + CONSOLE_VER + ' · Rizki Fadhilah (rizukidesz) · MIT</footer>' +
    '</div></main></div>';
  bindShell(root);
  bindTab(root);
  showStatus();
}
function bindShell(root) {
  var all = root.querySelectorAll('[data-tab]');
  Array.prototype.forEach.call(all, function (b, i) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-tab');
      if (SUBS[k] && S.tab === k) {
        S.navOpen[k] = !navIsOpen(k);

        render(); document.getElementById('tab-' + k)?.focus();
      } else {
        if (SUBS[k] && !navIsOpen(k)) { S.navOpen[k] = true;  }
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

  $('#btn-reload', root).addEventListener('click', () => refreshTab(S.tab));
  $('#btn-stock', root).addEventListener('click', () => chrome.tabs.create({ url: ROUTER_ORIGIN + '/' }));
  $('#btn-theme', root).addEventListener('click', function () { cycleTheme(); });
  $('#btn-palette', root).addEventListener('click', function () { openPalette(); });
  var sk = $('#skip-link', root);
  if (sk) sk.addEventListener('click', function (e) {
    e.preventDefault();
    var tb = document.getElementById('tab-body');
    if (tb) { tb.setAttribute('tabindex', '-1'); tb.focus(); }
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

  const search = $('#dev-search');
  if (search) search.oninput = () => {
    S.qRaw = search.value;
    S.q = search.value.trim().toLowerCase();
    $('#dev-list').innerHTML = deviceRowsHtml();
  };
  const list = $('#dev-list');
  if (list) list.onclick = e => {
    const button = e.target.closest('[data-devlabel]');
    if (button) onDevLabelEdit(button);
  };
  if ($('#speed-run')) {
    $('#speed-run').onclick = runSpeed;
    $('#speed-stop').onclick = stopSpeed;
  }
  bindLocalActions();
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
function switchSub(tabKey, key) {
  var subs = SUBS[tabKey];
  if (!subs) return;
  if (!subs.some(function (s) { return s[0] === key; })) return;
  if ((S.sub[tabKey] || subs[0][0]) === key) return;

  stopSpeed();
  S.sub[tabKey] = key;
  render();
  const target = [...document.querySelectorAll('[data-sub],[data-subm]')].find(b =>
    (b.dataset.sub || b.dataset.subm) === tabKey + ':' + key && b.offsetParent !== null);
  target?.focus();
}
function switchTab(name) {
  if (!TABS.some(t => t[0] === name)) return;
  S.navOpen[name] = true;
  refreshTab(name);
}
