'use strict';
// The dashboard runs only in an extension tab. Keep the router API finite.
const READ_PAGES = new Set([
  SYS_PAGE, DEV_PAGE, DEV_DETAIL_PAGE, WAN_INFO_PAGE, OPTIC_PAGE, ETH_PAGE,
  WLAN_PAGE, WLAN_PAGE + '?2G', WLANINFO_PAGE, STA_QUERY_PAGE, SELFTEST_PAGE,
  MAC_PAGE, DHCPSTATIC_PAGE, DHCPLEASE_PAGE, DMZ_PAGE, ALG_PAGE, DHCPSRV_FULL_PAGE,
  DNSHOSTS_LIST_PAGE, PORTMAP_PAGE, FIREWALL_PAGE, WLANADV_PAGE + '?2G', WLANADV_PAGE + '?5G',
  PARENTAL_INFO_PAGE, UPNP_PAGE, ACL_PAGE, PROV_STATE_PAGE, VOIP_PAGE, HOMENET_PAGE,
  TOPO_PAGE, SNTP_PAGE, 'index.asp', 'login.asp'
]);
const EMPTY_POST = new Set([DEV_PAGE, DHCPLEASE_PAGE, PROV_STATE_PAGE]);
class SessionExpired extends Error {}
class UnsupportedDevice extends Error {}
class AccessDenied extends Error {}

function hasLoginMarkers(text) {
  return /\bvar\s+(?:LoginTimes|LockLeftTime)\b|login\.cgi|txt_Username|top\.location\.replace/i.test(text);
}

function loginMetadata(text) {
  if (!hasLoginMarkers(text)) return null;
  const vars = parseLoginVars(text);
  const count = s => /^\d{1,6}$/.test(s) ? Number(s) : null;
  return { times: count(vars.times), lockLeft: count(vars.lockLeft) };
}

function identify(text) {
  if (hasLoginMarkers(text)) throw new SessionExpired();
  let info;
  try {
    if (extractCalls(text, 'stDeviceInfo').length !== 1) throw new UnsupportedDevice();
    info = parseSysInfo(text);
  } catch { throw new UnsupportedDevice(); }
  if (info.model !== 'HG8245H5' || info.fw !== 'V5R019C00S105') throw new UnsupportedDevice();
  return info;
}

function parseRole(text) {
  const type = jsVar(text, 'curUserType');
  return jsVar(text, 'UserName').trim() && ['0', '1'].includes(type) ? { type } : null;
}

// There are no verified write capabilities for any role in this build.
function isLimited() { return true; }
function roleLabel() {
  return (S.role?.type === '0' ? 'Admin' : S.role?.type === '1' ? 'Limited' : 'Unknown') + ' · Read only';
}

function routerApi(origin, authorized, request) {
  async function read(path, signal) {
    if (!READ_PAGES.has(path) || !await authorized(origin)) throw new AccessDenied();
    signal.throwIfAborted();
    const init = { signal, credentials: 'include' };
    if (EMPTY_POST.has(path)) Object.assign(init, { method: 'POST', body: '', headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    } });
    try {
      const text = await request(origin + '/' + path, init, { limit: path === 'login.asp' ? 262144 : 1048576 });
      if (path === 'login.asp') return loginMetadata(text);
      if (hasLoginMarkers(text)) throw new SessionExpired();
      if (/<(?:title|h1)\b[^>]*>[^<]*(?:error|404|forbidden|not found|denied)/i.test(text)) throw new Error('Unexpected page');
      return text;
    } catch (error) {
      if ([401, 403].includes(error.status)) throw new SessionExpired();
      throw error;
    }
  }
  return { read };
}
