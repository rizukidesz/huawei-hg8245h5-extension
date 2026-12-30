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
    '<p class="dim" style="font-size:12px">Kept only in this tab. Gaps may mean the dashboard was inactive or a sample failed.</p></div>';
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

function reportText() {
  const w = inet();
  const rx = S.optic?.rx;
  return JSON.stringify({
    schema: 1,
    sample: ['fresh', 'partial', 'stale'].includes(S.state) ? S.state : 'unknown',
    internet: !w ? 'unknown' : wanUp(w.status) ? 'connected' :
      ['Disconnected','Down'].includes(w.status) ? 'disconnected' : 'unknown',
    onlineDevices: S.missing.includes('Devices') ? null : S.devices.filter(d => d.online).length,
    opticalRxDbm: /^-?\d{1,2}(?:\.\d{1,3})?$/.test(rx) ? Number(rx) : null
  }, null, 2);
}
function bindLocalActions() {
  if ($('#profiles')) $('#profiles').onchange = async event => {
    const state = S;
    const file = event.target.files[0];
    if (!file) return;
    event.target.disabled = true;
    try {
      const r = await importProfiles(file, state);
      if (S !== state || !$('#profiles')) return;
      render();
      $('#import-status').textContent = r.added + ' added, ' + r.skipped + ' skipped, ' + r.conflict + ' conflicts, ' + r.invalid + ' invalid.';
      $('#profiles').focus();
    } catch {
      if ($('#import-status')) $('#import-status').textContent = 'Import failed. Check the file, schema and available storage.';
    } finally { event.target.disabled = false; event.target.value = ''; }
  };
  if ($('#copy')) $('#copy').onclick = async () => {
    const status = $('#share-status');
    try { await navigator.clipboard.writeText($('#preview').textContent); status.textContent = 'Preview copied.'; }
    catch { status.textContent = 'Copy failed. Select the preview manually.'; }
  };
  if ($('#download')) $('#download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([$('#preview').textContent], { type: 'application/json' }));
    a.download = 'router-summary.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  if ($('#clear-local')) $('#clear-local').onclick = async () => {
    if (!confirm('Clear saved labels and local profiles for this router?')) return;
    const status = $('#clear-status');
    try { await clearSaved(); status.textContent = 'Saved labels and profiles cleared.'; }
    catch { status.textContent = 'Could not clear local storage.'; }
  };
}
