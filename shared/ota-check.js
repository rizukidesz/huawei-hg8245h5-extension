// Shared over-the-air helpers: ota.json validation plus address suggestions.
// Extension pages import this. Content scripts run as classic scripts and
// cannot import, so content/tabs.js mirrors the validation; keep both in sync.
import { PRESETS, validPrivateOrigin } from './origin-check.js';

export const OTA_V = 1;
export const OTA_TTL_MS = 24 * 60 * 60 * 1000;
export const OTA_STORE_KEY = 'otaSuggested';

function validNotice(n) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) return null;
  if (typeof n.id !== 'string' || !n.id || n.id.length > 64) return null;
  if (typeof n.text !== 'string' || !n.text || n.text.length > 140) return null;
  let url = null;
  if (n.url !== undefined && n.url !== null) {
    if (typeof n.url !== 'string') return null;
    let u = null;
    try { u = new URL(n.url); } catch (e) { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    url = u.href;
  }
  return { id: n.id, text: n.text, url: url };
}

export function validateOta(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.v !== OTA_V) return null;
  if (!Array.isArray(data.presets) || data.presets.length < 1 || data.presets.length > 50) return null;
  if (!Array.isArray(data.notices) || data.notices.length > 5) return null;
  const presets = [];
  for (const p of data.presets) {
    if (typeof p !== 'string') return null;
    const good = validPrivateOrigin(p);
    if (!good) return null;
    if (!presets.includes(good)) presets.push(good);
  }
  const notices = [];
  for (const n of data.notices) {
    const good = validNotice(n);
    if (!good) return null;
    notices.push(good);
  }
  return { presets: presets, notices: notices };
}

export function suggestAddresses(otaPresets, customs) {
  const saved = Array.isArray(customs) ? customs : [];
  return (Array.isArray(otaPresets) ? otaPresets : [])
    .filter((p) => typeof p === 'string')
    .map((p) => validPrivateOrigin(p))
    .filter((p) => p !== null && !PRESETS.includes(p) && !saved.includes(p))
    .filter((p, i, a) => a.indexOf(p) === i);
}
