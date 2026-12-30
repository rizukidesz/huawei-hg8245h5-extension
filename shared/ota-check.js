import { validPrivateOrigin } from './origin-check.js';

export const RELEASES = 'https://github.com/rizukidesz/huawei-hg8245h5-extension/releases';
export const OTA_TTL_MS = 86400000;
const version = /^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/;
export function validRelease(url) {
  if (typeof url !== 'string') return false;
  return url === RELEASES || url === RELEASES + '/latest' ||
    (url.startsWith(RELEASES + '/tag/v') && version.test(url.slice(RELEASES.length + 6)));
}

export function validateOta(data) {
  if (data?.v !== 1 || Object.keys(data).some(k => !['v','presets','notices'].includes(k)) ||
      !Array.isArray(data.presets) || !data.presets.length || data.presets.length > 50 ||
      !Array.isArray(data.notices) || data.notices.length > 5) return null;
  if (data.presets.some(p => !p || validPrivateOrigin(p) !== p) ||
      new Set(data.presets).size !== data.presets.length) return null;
  const ids = new Set();
  for (const n of data.notices) {
    if (!n || Object.keys(n).some(k => !['id','text','url'].includes(k)) ||
        typeof n.id !== 'string' || !/^[\w.-]{1,64}$/.test(n.id) || ids.has(n.id) ||
        typeof n.text !== 'string' || !n.text.trim() || n.text.length > 140 ||
        ('url' in n && !validRelease(n.url))) return null;
    ids.add(n.id);
  }
  return data;
}

export function serverStatus(value, extension) {
  if (typeof value?.version !== 'string' || !version.test(value.version)) return 'Unknown server version.';
  const info = 'Extension ' + extension + ' · Server ' + value.version + '. ';
  if (value.protocol !== 1) return info + 'Unsupported protocol. Check the official release manually.';
  const delta = value.version.split('.').map((v, i) => Number(v) - Number(extension.split('.')[i])).find(n => n);
  return info + 'Protocol 1. ' + (!delta ? 'Versions match.' :
    (delta < 0 ? 'Server is older.' : 'Extension is older.') + ' Review official releases manually.');
}
