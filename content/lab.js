'use strict';
// A list may be empty only when its own declaration explicitly says so.
// Absence of a constructor, a closing HTML tag or an unknown page is insufficient.
function deviceList(text) {
  const calls = extractCalls(text, 'USERDeviceNew').length + extractCalls(text, 'USERDevice').length;
  const list = parseDevices(text);
  if (!calls && !/<(?:html|body|title|h1)\b/i.test(text) &&
      /^\s*var\s+(?:UserDevices|UserDevInfo)\s*=\s*(?:\[\s*\]|new Array\(\s*\))\s*;\s*$/.test(text)) return [];
  if (!calls || calls !== list.length || list.some(d => d.ip && !validIp(d.ip))) throw new Error('Unknown device schema');
  return list;
}

function wanPage(text) {
  const list = parseWan(text);
  if (!list.length || list.length !== extractCalls(text, 'WanIP').length + extractCalls(text, 'WanPPP').length) {
    throw new Error('Unknown WAN schema');
  }
  return { wan: list, wanStats: parseWanStats(text) };
}

function freshState() {
  return {
    tab: 'overview', sub: {}, navOpen: {}, model: 'HG8245H5', role: null, q: '', qRaw: '', filter: 'all',
    devices: [], stats: {}, wan: [], wanStats: null, sys: null, optic: null, eth: [], sta: [],
    radios: [], wlanStats: [], wps: {}, selftest: [], mac: null, dhcpStatic: [], dhcpLeases: [],
    dmz: [], alg: [], dhcpSrvFull: null, dnsHosts: [], portmaps: [], firewallFull: null, wlanAdv: {},
    parental: null, upnp: null, acl: null, prov: null, voip: [], homenet: null, topo: [], sntp: null,
    avail: [], updated: '', state: 'unknown', missing: [], sampledAt: null
  };
}
var S = freshState();

function rows(list) { return list.length ? list : null; }
function pageSpecs(tab) {
  const common = [
    ['Devices', DEV_PAGE, t => ({ devices: deviceList(t) })],
    ['WAN', WAN_INFO_PAGE, wanPage],
    ['Optics', OPTIC_PAGE, t => {
      const optic = parseOptic(t);
      return optic.rx || optic.tx || optic.status ? { optic } : null;
    }]
  ];
  const sta = ['WiFi devices', STA_QUERY_PAGE, t => {
    const sta = rows(parseStaList(t));
    return sta && { sta, staAt: now() };
  }];
  function field(title, path, key, parser) {
    return [title, path, text => {
      const value = parser(text);
      return value && (!Array.isArray(value) || value.length) ? { [key]: value } : null;
    }];
  }
  const wifi = ['Radios', WLAN_PAGE, t => {
    const radios = rows(parseWlan(t));
    return radios && { radios, wps: parseWps(t) };
  }];
  const access = field('Device access', ACL_PAGE, 'acl', parseAcl);
  const reservations = field('Reservations', DHCPSTATIC_PAGE, 'dhcpStatic', parseDhcpStatic);
  switch (tab) {
    case 'overview': return [...common, sta, ['Device stats', DEV_DETAIL_PAGE, t => {
      const stats = parseDevStats(t);
      return Object.keys(stats).length ? { stats } : null;
    }]];
    case 'wifi': return [wifi, sta, field('Packet stats', WLANINFO_PAGE, 'wlanStats', parseWlanStats)];
    case 'diagnostics': return [...common, wifi, access, field('Self-test', SELFTEST_PAGE, 'selftest', parseSelfTest)];
    case 'advanced': return [
      ['MAC filter', MAC_PAGE, t => {
        const mac = parseMacFilter(t);
        return mac.list.length && /^[01]$/.test(jsVar(t, 'WhiteList')) ? { mac } : null;
      }], reservations, field('Leases', DHCPLEASE_PAGE, 'dhcpLeases', parseDhcpLeases),
      field('DMZ', DMZ_PAGE, 'dmz', parseDmz), field('ALG', ALG_PAGE, 'alg', parseAlg)
    ];
    case 'network': return [
      reservations, field('DHCP', DHCPSRV_FULL_PAGE, 'dhcpSrvFull', parseDhcpServer),
      field('Static DNS', DNSHOSTS_LIST_PAGE, 'dnsHosts', parseDnsHosts),
      field('Port mappings', PORTMAP_PAGE, 'portmaps', parsePortMap),
      field('Firewall', FIREWALL_PAGE, 'firewallFull', parseFirewallFull),
      ...['2G','5G'].map(band => field(band, WLANADV_PAGE + '?' + band, band, t => parseWlanAdv(t)[0])),
      ['Parental controls', PARENTAL_INFO_PAGE, t => {
        const parental = parseParental(t);
        return parental.rules.length || parental.templates.length ? { parental } : null;
      }], field('UPnP', UPNP_PAGE, 'upnp', parseUpnp), access
    ];
    case 'system': return [...common.slice(1), field('Ethernet', ETH_PAGE, 'eth', parseEth),
      field('Provisioning', PROV_STATE_PAGE, 'prov', parseProvisioning),
      field('VoIP', VOIP_PAGE, 'voip', parseVoip),
      ['HomeNet', HOMENET_PAGE, t => {
        const homenet = parseHomeNet(t);
        return homenet.aps.length ? { homenet } : null;
      }], field('Topology', TOPO_PAGE, 'topo', parseTopo), field('Time', SNTP_PAGE, 'sntp', parseSntp)];
    case 'help': return common;
    default: throw new Error('Unknown tab');
  }
}

async function sample(api, tab, signal) {
  const state = freshState();
  state.tab = tab;
  state.sys = identify(await api.read(SYS_PAGE, signal));
  state.role = parseRole(await api.read('index.asp', signal));
  const specs = pageSpecs(tab);
  let cursor = 0;
  async function worker() {
    while (cursor < specs.length) {
      signal.throwIfAborted();
      const [title, path, parse] = specs[cursor++];
      try {
        const value = parse(await api.read(path, signal));
        if (!value) throw new Error('Unknown schema');
        Object.assign(state, value);
      } catch (error) {
        if (signal.aborted || error instanceof AccessDenied || error instanceof SessionExpired) throw error;
        state.missing.push(title);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  for (const band of ['2G','5G']) if (state[band]) state.wlanAdv[band] = state[band];
  mergeSta(state);
  state.state = state.missing.length ? 'partial' : 'fresh';
  if (state.state === 'fresh') {
    state.sampledAt = Date.now();
    state.updated = now();
  }
  return state;
}
