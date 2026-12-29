// HG8245H5 Console 0.2.0 content constants.js: page paths, config nodes, storage keys, tabs, presets, attributions.
// Part 1 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var WLAN_PAGE = 'html/amp/wlanbasic/WlanBasic.asp';
var DEV_PAGE = 'html/bbsp/common/GetLanUserDevInfo.asp';
var DEV_DETAIL_PAGE = 'html/bbsp/userdevinfo/userdetdevinfo.asp';
var WAN_LIST_PAGE = 'html/bbsp/common/getwanlist.asp';
var WAN_INFO_PAGE = 'html/bbsp/waninfo/waninfo.asp';
var MAIN_PAGE = 'CustomApp/mainpage.asp';
var RAND_PAGE = 'asp/GetRandCount.asp';
var RAND_TOKEN_PAGE = 'html/ssmp/common/GetRandToken.asp';
var OPTIC_PAGE = 'html/amp/opticinfo/opticinfo.asp';
var SYS_PAGE = 'html/ssmp/deviceinfo/deviceinfo.asp';
var ETH_PAGE = 'html/amp/ethinfo/ethinfo.asp';
var WLANINFO_PAGE = 'html/amp/wlaninfo/wlaninfo.asp';
var SELFTEST_PAGE = 'html/bbsp/maintenance/getEquipTestResultsmart.asp';
var MAC_PAGE = 'html/bbsp/macfilter/macfilter.asp';
var DHCPSTATIC_PAGE = 'html/bbsp/dhcpstatic/dhcpstatic.asp';
var DHCPLEASE_PAGE = 'html/bbsp/common/GetLanUserDhcpInfo.asp';
var DMZ_PAGE = 'html/bbsp/dmz/dmz.asp';
var ONTSTATE_PAGE = 'html/bbsp/common/ontstate.asp';
var FIREWALL_PAGE = 'html/bbsp/firewalllevel/firewalllevel.asp';
var ALG_PAGE = 'html/bbsp/alg/alg.asp';
var TR069_PAGE = 'html/ssmp/tr069/tr069.asp';
var CFGFILE_PAGE = 'html/ssmp/cfgfile/cfgfile.asp';
var DHCPSRV_FULL_PAGE = 'html/bbsp/dhcpservercfg/dhcp2.asp';
var DNSHOSTS_LIST_PAGE = 'html/bbsp/common/dnshostslist.asp';
var DNSHOSTS_PAGE = 'html/bbsp/dnsconfiguration/dnshosts.asp';
var DNSHOSTS_ALT_PAGE = 'html/bbsp/dnsconfiguration/dnsconfigcommon.asp';
var PORTMAP_PAGE = 'html/bbsp/portmapping/portmapping.asp';
var WLANADV_PAGE = 'html/amp/wlanadv/WlanAdvance.asp';
var PARENTAL_PAGE = 'html/bbsp/parentalctrl/parentalctrlmac.asp';
var PARENTAL_INFO_PAGE = 'html/bbsp/common/parentalctrlinfo.asp';
var DDNS_PAGE = 'html/bbsp/ddns/ddns.asp';
var UPNP_PAGE = 'html/bbsp/upnp/upnp.asp';
var ONTAUTH_PAGE = 'html/amp/ontauth/password.asp';
var GUIDE_PAGE = 'html/ssmp/cfgguide/guideindex.asp';
var PROV_STATE_PAGE = 'html/ssmp/common/GetDeviceState.asp';
var VOIP_PAGE = 'html/voip/status/sipvoipmaintain.asp';
var VOIP_ALT_PAGE = 'html/voip/status/h248voipmaintain.asp';
var STA_QUERY_PAGE = 'html/amp/wlaninfo/getassociateddeviceinfo.asp';
var NAP_QUERY_PAGE = 'html/amp/wlaninfo/getneighbourAPinfo.asp';
var RADAR_PAGE = 'html/amp/wlaninfo/getradar.asp';
var HOMENET_PAGE = 'html/amp/wificoverinfo/wlancoverinfo.asp';
var TOPO_PAGE = 'html/amp/wificoverinfo/getTopoInfo.asp';
var SNTP_PAGE = 'html/ssmp/sntp/sntp.asp';
var ARPPING_PAGE = 'html/bbsp/arpping/arpping.asp';
var USERS_PAGE = 'html/ssmp/accoutcfg/ontmngt.asp';
var ACL_PAGE = 'html/bbsp/acl/aclsmart.asp';
var NTP_PRESETS = ['cpentp.superonline.net', 'clock.fmt.he.net', 'clock.nyc.he.net', 'clock.sjc.he.net', 'clock.via.net', 'ntp1.tummy.com', 'time.cachenetworks.com', 'time.nist.gov', 'time.windows.com'];
var SUPPORT_CANDIDATES = ['html/ssmp/support/support.asp', 'html/support/support.asp', 'CustomApp/support.asp', 'html/ssmp/help/help.asp'];
var FW_CANDIDATES = ['html/ssmp/upgrade/upgrade.asp', 'html/ssmp/update/update.asp', 'html/ssmp/maintenance/maintenance.asp'];
var RESET_PAGES = ['html/ssmp/accoutcfg/ontmngt.asp', 'html/ssmp/reset/reset.asp', 'html/ssmp/cfgfile/cfgfileroot.asp'];
var RESET_NODE = 'InternetGatewayDevice.X_HW_DEBUG.SMP.DM.ResetBoard';
var DBSAVE_NODE = 'InternetGatewayDevice.X_HW_DEBUG.SMP.DM.DBSave';
var CFG_ACTION = 'InternetGatewayDevice.X_HW_DEBUG.WLANConfigAction';
var WIFI_COVER_NODE = 'InternetGatewayDevice.X_HW_DEBUG.AMP.WifiCoverSetWlanBasic';
var DHCPSTATIC_NODE = 'InternetGatewayDevice.LANDevice.1.LANHostConfigManagement.DHCPStaticAddress';
var VOICE_NODE = 'InternetGatewayDevice.Services.VoiceService.1';
var OFF_KEY = 'hgconsole';
var OFF_VAL = 'off2';
var RELOAD_MS = 60000;
var CONSOLE_VER = '0.3.0';
var ROUTER_HOST = (typeof location !== 'undefined' && location.host) ? location.host : '192.168.100.1';
var WAN_SRC = null;
var TABS = [['overview', 'Overview'], ['wifi', 'WiFi'], ['diagnostics', 'Diagnostics'], ['advanced', 'Advanced'], ['network', 'Network'], ['system', 'System'], ['super', 'Super-admin'], ['help', 'Help']];
// EACH SUBS ORDER MUST MATCH THE H2 ORDER IN THE RELATED TAB HTML
var SUBS = {
  wifi: [['radio', 'Radios'], ['stats', 'Packet stats'], ['sta', 'WiFi devices'], ['nap', 'Nearby APs']],
  diagnostics: [['conn', 'Connection diagnostics'], ['self', 'Device self-test'], ['speed', 'Speed'], ['log', 'Diagnostic log'], ['oc', 'Stock One-Click']],
  advanced: [['mac', 'MAC'], ['dhcp', 'Static DHCP'], ['lease', 'Active leases'], ['dmz', 'DMZ'], ['info', 'Advanced info'], ['fast', 'Fast Setting']],
  network: [['dns', 'DNS'], ['dhcpsrv', 'DHCP'], ['host', 'Static DNS'], ['pm', 'Port mapping'], ['fw', 'Firewall'], ['wa', 'WiFi advanced'], ['pc', 'Parental'], ['ddns', 'DDNS'], ['upnp', 'UPnP'], ['oa', 'ONT Auth'], ['prof', 'Backup profiles'], ['acl', 'Device access']],
  system: [['dev', 'Devices'], ['wan', 'WAN'], ['optic', 'Optics'], ['prov', 'Service provisioning'], ['voip', 'VoIP'], ['eth', 'Ethernet ports'], ['hn', 'HomeNet'], ['time', 'Time (SNTP)'], ['arp', 'ARP ping'], ['accounts', 'Accounts'], ['firm', 'Firmware'], ['cfg', 'Config']],
  help: [['isp', 'Report for ISP'], ['sup', 'Support'], ['lab', 'Lab endpoint'], ['expert', 'Expert mode'], ['attr', 'Attribution'], ['about', 'About']],
  super: [['cli', 'WAP CLI'], ['signal', 'WiFi signal']]
};
var DNS_PRESETS = [['AdGuard (ad blocker)', '94.140.14.14', '94.140.15.15'], ['NextDNS (ad blocker)', '45.90.28.0', '45.90.30.0'], ['Cloudflare Secure', '1.1.1.2', '1.0.0.2'], ['Quad9 (malware block)', '9.9.9.9', '149.112.112.112'], ['Google', '8.8.8.8', '8.8.4.4']];
var DDNS_PROVIDERS = ['dyndns', 'dyndns-static', 'dyndns-custom', 'qdns', 'qdns-static', 'gnudip', 'gnudip.http', 'no-ip', 'dtdns', 'easydns', 'other', 'ORAY'];
var ATTRIBUTIONS = [
  ['mtgofa/onu-app', 'https://github.com/mtgofa/onu-app', 'WLAN protocol, set.cgi, device stats, MAC filter, config up/down'],
  ['eonishi/hwrouter-cli', 'https://github.com/eonishi/hwrouter-cli', 'Fixture WanPPP/WanIP/optics, Gen1 index, PON counters'],
  ['siedgustavo/huawei-ont-stats', 'https://github.com/siedgustavo/huawei-ont-stats', 'Static DHCP, DMZ, Gen2 mapping, endpoint map'],
  ['EnochT14/ontwatch', 'https://github.com/EnochT14/ontwatch', 'stWlanInfo, stPacketInfo, stAssociatedDevice'],
  ['JohnKuruvila/Huawei-EG8141A5-ONT-API', 'https://github.com/JohnKuruvila/Huawei-EG8141A5-ONT-API', 'Mapping Gen1, ethinfo, LinkTime, LosStatus'],
  ['coolrecep/Huawei-HG8245X6-Root', 'https://github.com/coolrecep/Huawei-HG8245X6-Root', 'DNS/ALG/TR-069/firewall, self-test smart'],
  ['minzique/huawei-hg8245h5', 'https://github.com/minzique/huawei-hg8245h5', 'Web-interface auth documentation'],
  ['tpoechtrager/huawei_ont_info_fetcher', 'https://github.com/tpoechtrager/huawei_ont_info_fetcher', 'stOpticInfo labeled, 16 arguments'],
  ['anakaiti/huawei-ont-exporter', 'https://github.com/anakaiti/huawei-ont-exporter', 'Signature firmware stOpticInfo'],
  ['loiklo/huawei-onu-to-graphite', 'https://github.com/loiklo/huawei-onu-to-graphite', 'Optics Gen1 a[1..5]'],
  ['0neday (gist)', 'https://gist.github.com/0neday/131054af8765a443ee84ead9568e5803', 'Regex Gen1 MA5671'],
  ['buildyuan/openwrt-iptv-playbook', 'https://github.com/buildyuan/openwrt-iptv-playbook', 'GEInfo 4 arguments + stats order'],
  ['linserv.ru (mirror firmware)', 'https://linserv.ru/Huawei-RT-GM-2/frame.html', 'Format VoIP, provisioning, WLAN info, home network'],
  ['Huawei EKB1002013531', 'https://support.huawei.cn/enterprise/en/knowledge/EKB1002013531', 'VoIP restart behavior'],
  ['fauzanelka (gist)', 'https://gist.github.com/fauzanelka/f04f156e34291636f063e8c5c66ab124', 'Toggle IP filter HG8245H Indonesia'],
  ['NiceAustrian/a1-hybrid-box-custom-dns', 'https://github.com/NiceAustrian/a1-hybrid-box-custom-dns', 'Write DNS via console and live DHCP DNS'],
  ['jokoadhi/config-huawei-HG8145V5', 'https://github.com/jokoadhi/config-huawei-HG8145V5', 'WPS node in config XML'],
  ['jasperf/huawei-echolife-eg8145V5', 'https://github.com/jasperf/huawei-echolife-eg8145V5', 'CLI voip/sip/ping via telnet'],
  ['dalirnet/wmac', 'https://github.com/dalirnet/wmac', 'SSH via config XML'],
  ['Huawei ONT User Guide V300R019/V500R019', 'https://www.telekom.mk/content/upatstva/Huawei%20HG8145v5,%20web%20page%20guide.pdf', 'Menu tree + 8 status pages'],
  ['Huawei EKB1002063112', 'https://support.huawei.com/enterprise/en/knowledge/EKB1002063112', 'Wrong firmware version risk'],
  ['rifandyzv/huawei-router-dns-api-wrapper', 'https://github.com/rifandyzv/huawei-router-dns-api-wrapper', 'CRUD DNS HOSTS live IndiHome'],
  ['zxlawdx/acess_manager', 'https://github.com/zxlawdx/acess_manager', 'Write map for UPnP and others, from capture'],
  ['onlypfachi/hg-router-script', 'https://github.com/onlypfachi/hg-router-script', 'Gotcha RequestFile + MAC filter live'],
  ['NewFuture (blog)', 'https://blog.newfuture.cc', 'Confirmed ONT Authentication endpoint'],
  ['Telecomate (WPS guide)', 'https://telecomate.com/how-to-use-the-wps-function-of-a-huawei-ont', 'WPS in WLAN Basic V300R019'],
  ['hg/Huawei-HG8145V5-reboot', 'https://github.com/hg/Huawei-HG8145V5-reboot', 'set.cgi accoutcfg path + onttoken ontmngt.asp'],
  ['NikwaF/restart-wifi-huawei-EG8245H5', 'https://github.com/NikwaF/restart-wifi-huawei-EG8245H5', 'POST set.cgi accoutcfg EG8245H5'],
  ['s4lfanet/Genieacs-Multitab', 'https://github.com/s4lfanet/Genieacs-Multitab', 'X_HW_WebUserInfo node, web accounts'],
  ['Huawei support (change ONT login password)', 'https://consumer.huawei.com/en/support/content/en-us15806292/', 'Login password change flow + account node'],
  ['adirizka7/HG8245H5-Wrapper', 'https://github.com/adirizka7/HG8245H5-Wrapper', 'Selenium wrapper for the HG8245H5 web page'],
  ['seiry/huawei-ONT-config-decrypt-web', 'https://github.com/seiry/huawei-ONT-config-decrypt-web', 'ONT config decrypt toolkit (comparable to Lab config)'],
  ['sec-aceh/Huawei-HG8245H5-Security-Audit', 'https://github.com/sec-aceh/Huawei-HG8245H5-Security-Audit', 'HG8245H5 security audit approach'],
  ['0xWerz/hg8245h5-repeater', 'https://github.com/0xWerz/hg8245h5-repeater', 'HG8245H5 repeater service']
];
var ISP_REPORT = 'Hi, reporting an internet problem.\nName: \nCustomer number: \nPhone: \nPackage: \nProblem: \nModem restarted (yes/no): \nLOS/PON light: \nWAN status: \nOptical RX: ';
var VOIP_ERR_ID = {
  '-': '-', '': '-',
  'ERROR_ONU_OFFLINE': 'ONT offline',
  'ERROR_WAN_NOT_CONFIGURED': 'Voice WAN not configured',
  'ERROR_WAN_IP_NOT_OBTAINED': 'WAN has no IP yet',
  'ERROR_CORENET_ADDRESS_INCORRECT': 'Wrong core address',
  'ERROR_VOICESERVICE_DISABLED': 'Voice service off',
  'ERROR_USER_NOT_CONFIGURED': 'User not configured',
  'ERROR_USER_NOT_BOUND_TO_POTS': 'User not bound to POTS',
  'ERROR_POTS_DISABLED_BY_OLT': 'POTS disabled by OLT',
  'ERROR_USER_DISABLED': 'User disabled',
  'ERROR_USER_CONFLICT': 'User conflict',
  'ERROR_REGISTRATION_AUTH_FAIL': 'Registration auth failed',
  'ERROR_REGISTRATION_TIME_OUT': 'Registration timeout',
  'ERROR_ERROR_RESPONSE_RETURNED_BY_CORENET': 'Core rejected registration',
  'ERROR_UNKNOWN': 'Unknown'
};

