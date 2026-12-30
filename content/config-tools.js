'use strict';
// Profiles are local planning documents. The firmware UI remains the only write path.
function ipNumber(ip) {
  if (!validIp(ip)) return NaN;
  return ip.split('.').reduce((value, octet) => value * 256 + Number(octet), 0);
}

function subnet(gateway, mask) {
  const gw = ipNumber(gateway), m = ipNumber(mask);
  if (!Number.isFinite(gw) || !Number.isFinite(m) || m === 0) return null;
  const size = 2 ** 32 - m;
  if (size < 4 || !Number.isInteger(Math.log2(size))) return null;
  const network = Math.floor(gw / size) * size, broadcast = network + size - 1;
  return gw > network && gw < broadcast ? { gw, network, broadcast } : null;
}

function checkLanIp(ip, cfg = S.dhcpSrvFull) {
  const net = cfg && subnet(cfg.gw, cfg.mask), value = ipNumber(ip);
  return net && value > net.network && value < net.broadcast && value !== net.gw ?
    null : 'Expected a host in the LAN subnet, excluding the gateway.';
}

function fields(value, names) {
  return plainObj(value) && Object.keys(value).every(k => names.includes(k));
}
function dnsAddress(s) {
  return s === '' || (validIp(s) && +s.split('.')[0] > 0 && +s.split('.')[0] < 224);
}
function validPool(pool, reserved = []) {
  if (!fields(pool, ['enable','gw','mask','start','end','lease','dns1','dns2']) ||
      typeof pool.enable !== 'boolean' || checkLanIp(pool.start, pool) || checkLanIp(pool.end, pool) ||
      !['number','string'].includes(typeof pool.lease) || !/^[1-9]\d{1,6}$/.test(pool.lease) ||
      Number(pool.lease) < 60 || ![pool.dns1,pool.dns2].every(v => v === undefined || dnsAddress(v))) return false;
  const start = ipNumber(pool.start), end = ipNumber(pool.end);
  return start <= end && [pool.gw, ...reserved].every(ip => ipNumber(ip) < start || ipNumber(ip) > end);
}

function validProfile(p, reserved = [], capabilities = {}) {
  if (!fields(p, ['name','at','dns','dhcp','firewall','upnp','wlanAdv']) ||
      typeof p.name !== 'string' || !p.name.trim() || p.name.trim() !== p.name || p.name.length > 40 ||
      !Number.isSafeInteger(p.at) || p.at < 0 || !(p.dhcp || p.dns || p.firewall || p.upnp || Object.keys(p.wlanAdv || {}).length)) return false;
  if (p.dhcp != null && !validPool(p.dhcp, reserved)) return false;
  if (p.dns != null && (!Array.isArray(p.dns) || p.dns.length !== 2 || !p.dns.every(dnsAddress))) return false;
  if (p.dns && p.dhcp && [p.dhcp.dns1, p.dhcp.dns2].some((v,i) => v !== undefined && v !== p.dns[i])) return false;
  if (p.firewall != null && (!fields(p.firewall, ['level']) || !['High','Medium','Low'].includes(p.firewall.level))) return false;
  if (p.upnp != null && (!fields(p.upnp, ['on']) || typeof p.upnp.on !== 'boolean')) return false;
  if (p.wlanAdv != null) {
    if (!plainObj(p.wlanAdv)) return false;
    for (const [band, radio] of Object.entries(p.wlanAdv)) {
      // No regulatory table is shipped. Never infer allowed values from an import.
      if (!['2G','5G'].includes(band) || !fields(radio, ['regdom','power','ht20','channel','autoch']) ||
          !capabilities[band]?.some(known => ['regdom','power','ht20','channel','autoch'].every(k => known[k] === radio[k]))) return false;
    }
  }
  return true;
}

function planImport(current, payload, reserved) {
  if (!fields(payload, ['v','profiles']) || payload.v !== 1 || !Array.isArray(payload.profiles) ||
      payload.profiles.length > 50) throw new Error('Invalid profile file');
  const next = [...current], report = { added: 0, skipped: 0, conflict: 0, invalid: 0 };
  for (const p of payload.profiles) {
    if (!validProfile(p, reserved)) { report.invalid++; continue; }
    const previous = next.find(item => item.name.toLowerCase() === p.name.toLowerCase());
    if (previous) {
      const same = (a,b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' &&
        Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b,k) && same(a[k],b[k])));
      if (same(previous, p)) report.skipped++;
      else report.conflict++;
    } else if (next.length === 50) report.skipped++;
    else { next.push(p); report.added++; }
  }
  return { next, report };
}

function profileDiff(p, state) {
  const pool = state.dhcpSrvFull;
  const values = {
    dhcp: pool && { ...pool, enable: pool.enabled === '1' },
    dns: pool && [pool.dns1, pool.dns2],
    upnp: state.upnp && { on: state.upnp.main },
    firewall: state.firewallFull
  };
  return ['dhcp','dns','upnp','firewall'].flatMap(key => Object.entries(p[key] || {}).flatMap(([field,value]) => {
    const old = values[key]?.[field];
    return String(old) === String(value) ? [] : [[key + '.' + field, (old ?? 'unknown') + ' → ' + value]];
  }));
}
