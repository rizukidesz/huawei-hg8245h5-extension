// Single source for JS. manifest.json content_scripts matches is static JSON
// and cannot import this; keep its 12 entries equal to PRESETS.
export const PRESETS = [
  'http://192.168.100.1', 'https://192.168.100.1',
  'http://192.168.18.1', 'https://192.168.18.1',
  'http://192.168.1.1', 'https://192.168.1.1',
  'http://192.168.0.1', 'https://192.168.0.1',
  'http://192.168.3.1', 'https://192.168.3.1',
  'http://10.0.0.1', 'https://10.0.0.1'
];

export function isPrivateHost(h) {
  h = String(h || '').toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '[::1]') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return false;
  return (o[0] === 192 && o[1] === 168) || o[0] === 10 ||
    (o[0] === 172 && o[1] >= 16 && o[1] <= 31) ||
    (o[0] === 127 && o[1] === 0 && o[2] === 0 && o[3] === 1);
}

export function validOrigin(o) {
  try {
    const u = new URL(o);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch (e) {
    return null;
  }
}

export function validPrivateOrigin(o) {
  const origin = validOrigin(o);
  if (!origin) return null;
  try {
    if (!isPrivateHost(new URL(origin).hostname)) return null;
  } catch (e) {
    return null;
  }
  return origin;
}
