function tabOverview() {
  return (S.missing.includes('Devices') ? emptyState('Device list unknown', 'Check the official router UI.') : '') + stripHtml() +
    '<h2 class="sec"><span class="n">01</span> Devices (' + (S.missing.includes('Devices') ? 'unknown' : S.devices.length) + ')</h2>' +
    '<div class="panel"><div class="toolbar" role="group" aria-label="Device filter">' +
    ['all|All', 'wifi|WiFi', 'lan|Wired'].map(function (f) {
      var v = f.split('|');
      return '<button class="chip" data-filter="' + v[0] + '" aria-pressed="' + (S.filter === v[0]) + '">' + v[1] + '</button>';
    }).join('') +
    '<input class="search" id="dev-search" type="text" placeholder="Find name, IP, MAC" value="' + esc(S.qRaw || S.q) + '" aria-label="Find name, IP, or MAC"></div>' +
    '<div id="dev-list">' + deviceRowsHtml() + '</div><div class="msg" role="status" id="label-msg"></div></div>' + availSectionHtml();
}

function section(title, html) {
  return '<h2 class="sec">' + esc(title) + '</h2><div class="panel">' +
    (html || '<p class="dim">Unknown. Check the official router UI.</p>') + '</div>';
}
function listCards(list, cells) {
  return (list || []).map(item => kvHtml(cells(item))).join('<hr>');
}
function yesNo(value) { return value == null ? 'Unknown' : value ? 'On' : 'Off'; }
function tabWifi() {
  var out = section('Radios', listCards(S.radios, r => [
    ['SSID', r.ssid], ['Band', r.band], ['Radio', yesNo(r.enabled)], ['Broadcast', yesNo(r.advertised)],
    ['Security', r.beaconType], ['Encryption', r.encModes || 'Unknown'], ['WPS', yesNo(S.wps[r.instance]?.enabled)]
  ]));
  var statRows = S.wlanStats.map(function (st) {
    var r = S.radios.filter(function (x) { return x.instance === st.inst; })[0];
    return '<tr><td data-h="SSID">' + esc(r ? r.ssid : 'SSID ' + st.inst) + '</td>' +
      '<td data-h="RX" class="mono">' + esc(fmtBytes(st.rxB)) + ' / ' + st.rxP + ' pkt</td>' +
      '<td data-h="RX err" class="mono">' + st.rxE + ' / ' + st.rxD + '</td>' +
      '<td data-h="TX" class="mono">' + esc(fmtBytes(st.txB)) + ' / ' + st.txP + ' pkt</td>' +
      '<td data-h="TX err" class="mono">' + st.txE + ' / ' + st.txD + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">st</span> Packet stats</h2><div class="panel">' +
    (statRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="WiFi traffic"><thead><tr><th>SSID</th><th>RX</th><th>RX err/drop</th><th>TX</th><th>TX err/drop</th></tr></thead><tbody>' + statRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>Packet stats were not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var staRows = S.sta.map(function (d) {
    return '<tr><td data-h="MAC" class="mono">' + esc(d.mac) + '</td>' +
      '<td data-h="Duration">' + fmtDur(Math.floor(d.uptime / 60)) + '</td>' +
      '<td data-h="Rate" class="mono nowrap">' + esc(d.rate ? d.rate + ' Mbps' : '-') + '</td>' +
      '<td data-h="Signal" class="nowrap">' + bars(parseInt(d.rssi, 10) || null) + ' <span class="mono">' + esc(d.rssi ? d.rssi + ' dBm' : '') + '</span></td>' +
      '<td data-h="Quality">' + esc(d.quality || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">sta</span> WiFi devices (STA)' + (S.staAt ? ' <span class="updated">scanned ' + esc(S.staAt) + '</span>' : '') + '</h2><div class="panel">' +
    (staRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="WiFi devices"><thead><tr><th>MAC</th><th>Duration</th><th>Rate</th><th>Signal</th><th>Quality</th></tr></thead><tbody>' + staRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not scanned yet</p><p>Choose Reload data to refresh this list.</p></div>') + '</div>';
  return out;
}
function diagChecks() {
  var out = [];
  var w = inet();
  if (!w) out.push(['bad', 'Internet connection', 'WAN status not read. Check the System tab or the Stock UI.']);
  else if (wanUp(w.status)) out.push(['ok', 'Internet connection', 'INTERNET connected' + ((w.ip || (w.addresses && w.addresses[0])) ? ', IP ' + (w.ip || w.addresses[0]) : '') + '.']);
  else out.push(['warn', 'Internet connection', 'INTERNET ' + w.status]);
  if (S.optic && S.optic.rx !== '') {
    var rx = parseFloat(S.optic.rx);
    if (isNaN(rx)) out.push(['warn', 'Optical RX', 'Value not read.']);
    else if (rx >= -25) out.push(['ok', 'Optical RX', rx + ' dBm, within normal range.']);
    else if (rx >= -28) out.push(['warn', 'Optical RX', rx + ' dBm, weak. Check the connector and fiber.']);
    else out.push(['bad', 'Optical RX', rx + ' dBm, too weak. Contact your ISP.']);
  } else out.push(['warn', 'Optical RX', 'Optics data not read.']);
  var online = S.devices.filter(function (d) { return d.online; }).length;
  if (S.missing.includes('Devices')) out.push(['warn', 'Devices online', 'Unknown']);
  else out.push(online ? ['ok', 'Devices online', (online === 1 ? '1 device connected.' : online + ' devices connected.')] : ['warn', 'Devices online', 'No device detected.']);
  if (S.sys && S.sys.cpu != null) {
    out.push(S.sys.cpu < 90 ? ['ok', 'Router CPU', S.sys.cpu + '%.'] : ['warn', 'Router CPU', S.sys.cpu + '%, high.']);
  }
  return out;
}
function tabDiagnostics() {
  var rawChecks = diagChecks();
  var checks = rawChecks.map(function (c) {
    return '<div class="checkrow"><span class="dot ' + c[0] + '"></span><div><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + '</span></div></div>';
  }).join('');
  var self = '';
  if (S.selftest.length) {
    self = '<h2 class="sec"><span class="n">b</span> Device self-test</h2><div class="panel">' + S.selftest.map(function (t) {
      var v = String(t.value || '');
      var cls = /^(pass|ok|success|1)$/i.test(v) ? 'on' : (/^(fail|error|0)$/i.test(v) ? 'bad' : '');
      return '<div class="checkrow"><div style="flex:1"><b>' + esc(t.name) + '</b></div><span class="pill ' + cls + '">' + esc(v || '-') + '</span></div>';
    }).join('') + '</div>';
  } else {
    self = '<h2 class="sec"><span class="n">b</span> Device self-test</h2>' +
      emptyState('Self-test not read', 'Self-test status is unknown.');
  }

  const flags = Object.values(S.wps).map(v => v.enabled);
  const audit = kvHtml([
    ['WPS', yesNo(flags.includes(true) ? true : flags.length && flags.every(v => v === false) ? false : null)],
    ['Telnet on LAN', yesNo(S.acl?.telnetLan)], ['Telnet on WiFi', yesNo(S.acl?.telnetWifi)]
  ]);
  return section('Connection diagnostics', checks + audit +
    '<p>Disable unused WPS and Telnet in the official router UI. Rotate exposed credentials and keep backups private.</p>') +
    self + section('Browser speed test',
      '<p>Cloudflare sees your IP. Up to 8 MB down and 1 MB up plus overhead, maximum 15 seconds. Results include browser and network latency.</p>' +
      '<div class="toolbar"><button class="btn primary" id="speed-run"' + (speedTask ? ' disabled' : '') + '>Start test</button>' +
      '<button class="btn" id="speed-stop"' + (speedTask ? '' : ' disabled') + '>Stop</button></div>' +
      '<p id="speed-status" role="status">' + esc(speedSummary) + '</p>');
}
function tabAdvanced() {
  return section('MAC filter', S.mac && '<p>' + (S.mac.whitelist ? 'Allow list' : 'Block list') + '</p>' +
    listCards(S.mac.list, row => [['MAC', row.mac], ['Name', row.alias]])) +
    section('Reservations', listCards(S.dhcpStatic, r => [['IP', r.ip], ['MAC', r.mac], ['Active', yesNo(r.enabled)]])) +
    section('Active leases', listCards(S.dhcpLeases, r => [['Host', r.host], ['IP', r.ip], ['MAC', r.mac], ['Lease', fmtLease(r.lease)]])) +
    section('DMZ', listCards(S.dmz, r => [['Host', r.ip], ['Active', yesNo(r.enabled)]])) +
    section('Application gateways', S.alg.length && kvHtml(S.alg.map(r => [r.name, yesNo(r.on)])));
}
function tabNetwork() {
  const d = S.dhcpSrvFull;
  const fw = S.firewallFull;
  return section('DHCP and DNS', d && kvHtml([
    ['Gateway', d.gw], ['Netmask', d.mask], ['Start', d.start], ['End', d.end], ['Lease', fmtLease(d.lease)],
    ['Primary DNS', d.dns1], ['Secondary DNS', d.dns2]
  ])) + section('Static DNS', listCards(S.dnsHosts, r => [['Host', r.name], ['IP', r.ip]])) +
    section('Port mapping', listCards(S.portmaps, r => [['Description', r.desc], ['Client', r.client], ['Active', yesNo(r.enabled)],
      ['Ports', r.ports.map(x => x.proto + ' ' + x.exPort + ' → ' + x.inPort).join(', ')]])) +
    section('Firewall and device access', kvHtml([['Firewall', fw?.level || 'Unknown'], ['Telnet on LAN', yesNo(S.acl?.telnetLan)],
      ['Telnet on WiFi', yesNo(S.acl?.telnetWifi)]])) +
    section('WiFi advanced', listCards(Object.entries(S.wlanAdv), ([band, r]) =>
      [['Band', band], ['Channel', r.channel], ['Auto', yesNo(r.autoch)], ['Power', r.power], ['Region', r.regdom]])) +
    section('Parental controls', S.parental && listCards(S.parental.rules, r => [['Rule', r.desc], ['Device', r.mac]])) +
    section('UPnP', S.upnp && kvHtml([['Active', yesNo(S.upnp.main)], ['Mappings', S.upnp.maps]])) +
    section('Local profiles · preview only',
      '<p>Import a v1 JSON plan (64 KiB max). No changes are sent. Use the official router UI for all changes, including DDNS.</p>' +
      (S.missing.includes('Reservations') ? '<p class="warnbox">Reservations unknown. Conflicts cannot be ruled out.</p>' : '') +
      '<label for="profiles">Select local plan</label> <input id="profiles" type="file" accept=".json">' +
      '<p role="status" id="import-status"></p>' + profiles.map(p => {
        const diff = profileDiff(p, S);
        return '<h3>' + esc(p.name) + '</h3>' + (diff.length ? kvHtml(diff) : '<p>No differences found.</p>');
      }).join(''));
}
function wanCard(w) {
  var rows = [
    ['Name', w.name || '-'], ['Service', w.service], ['Status', w.status],
    ['Link', w.link || '-'], ['Type', w.connType + (w.addrType ? ' / ' + w.addrType : '')],
    ['IP', w.ip || '-'], ['Mask', w.mask || '-'], ['Gateway', w.gateway || '-'],
    ['DNS', w.dns.length ? w.dns.join(', ') : '-'], ['VLAN', w.vlan || '-'],
    ['MTU', w.mtu || '-'], ['Uptime', fmtUptime(w.uptime)],
    ['Drop reason', w.reason && w.reason !== 'ERROR_NONE' ? w.reason : '-']
  ];
  if (w.type === 'PPPoE') {
    rows.splice(12, 0, ['BRAS/AC', w.ac || '-']);
  }
  var cls = wanUp(w.status) ? 'on' : (/disconnect/i.test(w.status) ? 'bad' : 'warn');
  return '<div class="panel"><h3 style="margin:0 0 2px;font-size:16px">' + esc(w.name || w.service) +
    ' <span class="pill ' + cls + '">' + esc(w.status) + '</span></h3>' +
    '<div class="band mono dim">' + esc(w.type) + ' · ' + esc(w.service) + '</div>' + kvHtml(rows) + '</div>';
}
function tabSystem() {
  var out = '';
  out += '<h2 class="sec"><span class="n">1</span> Devices</h2>';
  out += S.sys ? '<div class="panel">' + kvHtml([
    ['Model', S.sys.model || S.model],
    ['Firmware', S.sys.fw || '-'], ['Hardware', S.sys.hw || '-'],
    ['Uptime', fmtUptime(S.sys.uptime)],
    ['CPU', S.sys.cpu == null ? '-' : S.sys.cpu + ' %'],
    ['Memory', S.sys.mem == null ? '-' : S.sys.mem + ' %']
  ]) + cpuMemHtml() + '</div>' : emptyState('Device data not read', 'The info page was not returned. Choose Reload data to try again.');
  out += '<h2 class="sec"><span class="n">2</span> WAN (' + S.wan.length + ' connection' + (S.wan.length === 1 ? '' : 's') + ')</h2>';
  out += S.wan.length ? S.wan.map(wanCard).join('') : emptyState('WAN data not read', 'The connection list was not returned. Choose Reload data to try again.');
  var o = S.optic;
  out += '<h2 class="sec"><span class="n">3</span> Optics</h2>';
  out += o ? '<div class="panel">' + kvHtml([
    ['Status', (o.status || '-') + (o.los !== '' ? ' (LOS ' + o.los + ')' : '')],
    ['RX', o.rx !== '' ? o.rx + ' dBm' : '-'],
    ['TX', o.tx !== '' ? o.tx + ' dBm' : '-'],
    ['Bias', o.bias !== '' ? o.bias + ' mA' : '-'],
    ['Temp', o.temp !== '' ? o.temp + ' C' : '-'],
    ['Volt', o.volt !== '' ? o.volt + ' mV' : '-'],
    ['Vendor', o.vendor || '-'],
    ['Wavelength', (o.txwl || '-') + ' / ' + (o.rxwl || '-') + ' nm'],
    ['Distance', o.range !== '' ? o.range + ' km' : '-'],
    ['Link', o.linkTime || '-'],
    ['PON TX/RX packets', (o.ponTx == null ? '-' : o.ponTx) + ' / ' + (o.ponRx == null ? '-' : o.ponRx)]
  ]) + opticTrendHtml() + '<p class="dim" style="font-size:13px">Custom alarm thresholds can only be changed in the Stock UI.</p>' +
    stockLink(OPTIC_PAGE, 'Open Stock optics page') + '</div>'
    : emptyState('Optics data not read', 'The optics page was not returned. Choose Reload data to try again.');
  out += '<h2 class="sec"><span class="n">4</span> Service provisioning</h2>';
  out += S.prov ? '<div class="panel">' + S.prov.map(function (c) {
    return '<div class="checkrow"><span class="dot ' + c[0] + '"></span><div><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + '</span></div></div>';
  }).join('') + '</div>' : emptyState('Provisioning unknown', 'Check the official router UI.');
  var hasReg = S.voip.some(function (v) { return v.regtime; });
  var voipRows = S.voip.map(function (v) {
    var errId = VOIP_ERR_ID[v.regerr] != null ? VOIP_ERR_ID[v.regerr] : v.regerr;
    return '<tr><td data-h="No" class="mono">' + esc(v.no) + '</td>' +
      '<td data-h="POTS" class="mono">' + esc(v.pots) + '</td>' +
      '<td data-h="Status"><span class="pill ' + (v.status === 'Up' ? 'on' : (/^Disabled?$/.test(v.status) ? 'off' : 'warn')) + '">' + esc(v.status || '-') + '</span></td>' +
      '<td data-h="Call">' + esc(v.call || '-') + '</td>' +
      '<td data-h="Error">' + esc(errId || '-') + '</td>' +
      (hasReg ? '<td data-h="RegTime" class="mono">' + esc(v.regtime || '-') + '</td>' : '') + '</tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">5</span> VoIP (' + S.voip.length + ' line' + (S.voip.length === 1 ? '' : 's') + ')</h2><div class="panel">' +
    (voipRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="VoIP lines"><thead><tr><th>No</th><th>POTS</th><th>Status</th><th>Call</th><th>Error</th>' + (hasReg ? '<th>RegTime</th>' : '') + '</tr></thead><tbody>' + voipRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>The router did not return VoIP data. Choose Reload data to try again.</p></div>') + '</div>';
  var ethRows = S.eth.map(function (p) {
    return '<tr><td data-h="Port" class="mono">LAN' + esc(p.port) + '</td>' +
      '<td data-h="Mode">' + esc(p.mode ? p.mode + '-duplex' : '-') + '</td>' +
      '<td data-h="Link"><span class="pill ' + (p.link === 'Up' ? 'on' : '') + '">' + esc(p.link || '-') + '</span></td>' +
      '<td data-h="Speed" class="mono">' + esc(p.speed ? p.speed + (/\d$/.test(p.speed) ? ' Mbps' : '') : '-') + '</td>' +
      '<td data-h="RX" class="mono">' + esc(fmtBytes(p.rxB)) + ' / ' + p.rxP + ' pkt</td>' +
      '<td data-h="TX" class="mono">' + esc(fmtBytes(p.txB)) + ' / ' + p.txP + ' pkt</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">6</span> Ethernet ports</h2><div class="panel">' +
    (ethRows ? '<div style="overflow-x:auto"><table class="grid" aria-label="Ethernet ports"><thead><tr><th>Port</th><th>Mode</th><th>Link</th><th>Speed</th><th>RX</th><th>TX</th></tr></thead><tbody>' + ethRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Not read</p><p>Port data was not returned. Choose Reload data to try again.</p></div>') + '</div>';
  var hn = S.homenet;
  var hnHas = hn && (hn.aps.length || hn.ssids.length || hn.plc.length);
  var apRows = hn ? hn.aps.map(function (a) {
    return '<tr><td data-h="Type">' + esc(a.type || '-') + '</td>' +
      '<td data-h="FW" class="mono">' + esc(a.sw || '-') + '</td>' +
      '<td data-h="Uptime">' + esc(a.uptime || '-') + '</td>' +
      '<td data-h="Channel" class="mono">' + esc(a.channel || '-') + '</td>' +
      '<td data-h="Online"><span class="pill ' + (a.online === '1' ? 'on' : '') + '">' + esc(a.online === '1' ? 'Yes' : '-') + '</span></td></tr>';
  }).join('') : '';
  var topoRows = S.topo.map(function (t) {
    return '<tr><td data-h="Type">' + esc(t.type || '-') + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(t.mac || '-') + '</td>' +
      '<td data-h="Level" class="mono">' + esc(t.level || '-') + '</td>' +
      '<td data-h="Speed" class="mono">' + esc(t.speed || '-') + '</td>' +
      '<td data-h="TX" class="mono">' + esc(t.tx || '-') + '</td>' +
      '<td data-h="RX" class="mono">' + esc(t.rx || '-') + '</td></tr>';
  }).join('');
  out += '<h2 class="sec"><span class="n">7</span> HomeNet</h2><div class="panel">' +
    (hnHas ? '<div style="overflow-x:auto"><table class="grid" aria-label="Mesh APs"><thead><tr><th>Type</th><th>FW</th><th>Uptime</th><th>Channel</th><th>Online</th></tr></thead><tbody>' + apRows + '</tbody></table></div>'
      : '<div class="state"><p class="t">Unknown</p><p>Mesh data was not returned.</p></div>') +
    (topoRows ? '<h3 class="h-sub">Topology</h3><div style="overflow-x:auto"><table class="grid" aria-label="Topology"><thead><tr><th>Type</th><th>MAC</th><th>Level</th><th>Speed</th><th>TX</th><th>RX</th></tr></thead><tbody>' + topoRows + '</tbody></table></div>' : '') + '</div>';
  var t = S.sntp;

  return out + section('Time settings', t && kvHtml([['SNTP', yesNo(t.enabled)], ['Zone', t.tz],
    ['Primary', t.ntp1], ['Secondary', t.ntp2], ['Daylight saving', yesNo(t.dst)]]));
}
function tabHelp() {
  return section('Share a diagnostic report',
    '<p>Review this summary before sharing. No log, configuration or device identifiers are included.</p>' +
    '<pre id="preview">' + esc(reportText()) + '</pre>' +
    '<div class="toolbar"><button class="btn" id="copy">Copy preview</button><button class="btn" id="download">Download preview</button></div>' +
    '<p role="status" id="share-status"></p>') +
    section('Support', '<p>Use the official router UI to sign in or out, manage WiFi and DDNS, and back up or restore settings. Consult your ISP before changing provisioned services.</p>' +
      '<p>Only HG8245H5 V5R019C00S105 is recognized. This dashboard cannot change router settings. Press Ctrl+K to find a page.</p>' +
      '<button class="btn danger" id="clear-local">Clear local labels and profiles</button><p id="clear-status" role="status"></p>') +
    section('Attribution', ATTRIBUTIONS.map(([name,url,topic]) => '<p><a target="_blank" rel="noreferrer" href="' +
      esc(url) + '">' + esc(name) + '</a> · ' + esc(topic) + '</p>').join(''));
}
function navIsOpen(k) {
  if (S.navOpen[k] !== undefined) return !!S.navOpen[k];
  return S.tab === k;
}
function subBtnsHtml(k) {
  var subs = SUBS[k];
  if (!subs || S.tab !== k || !navIsOpen(k)) return '';
  var cur = S.sub[k] || subs[0][0];
  var subLabel = (TABS.filter(function (t) { return t[0] === k; })[0] || [])[1] || k;
  return '<div class="s-subs" role="group" aria-label="Subpages: ' + esc(subLabel) + '">' + subs.map(function (s) {
    return '<button class="sub-btn" data-sub="' + k + ':' + s[0] + '" aria-current="' + (cur === s[0]) + '">' + esc(s[1]) + '</button>';
  }).join('') + '</div>';
}
