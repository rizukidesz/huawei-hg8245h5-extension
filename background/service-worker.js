import { PRESETS, validPrivateOrigin } from '../shared/origin-check.js';
import { CONTENT_JS } from '../shared/content-files.js';

// Re-registers the custom router addresses on every browser start. Content
// scripts declared in the manifest cover six preset gateway addresses; anything the
// user added on the options page lives here. Mirrors options.js, including the
// shared file list. manifest.json keeps its own copy (static JSON cannot import).
async function ensureCustomScripts() {
  const stored = await chrome.storage.local.get('customOrigins');
  const saved = stored.customOrigins;
  const raw = (Array.isArray(saved) ? saved : [])
    .filter((o) => typeof o === 'string' && o.length > 0);
  const list = raw
    .map(validPrivateOrigin)
    .filter((o) => o !== null)
    .filter((o) => !PRESETS.includes(o));
  if (Array.isArray(saved) && list.length !== raw.length) {
    try { await chrome.storage.local.set({ customOrigins: list }); } catch (e) {}
  }
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ['router-custom'] });
  } catch (e) {
    // Not registered yet on a fresh install.
  }
  if (list.length > 0) {
    await chrome.scripting.registerContentScripts([{
      id: 'router-custom',
      matches: list.map((o) => o + '/*'),
      js: [...CONTENT_JS],
      runAt: 'document_start',
      allFrames: false
    }]);
  }
}

let pending = null;
function ensureScheduled() {
  if (!pending) pending = ensureCustomScripts().finally(() => { pending = null; });
  return pending;
}

ensureScheduled().catch((e) => console.warn('Custom router addresses restore failed.', e));

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('HG8245H5 Console installed.');
    chrome.runtime.openOptionsPage();
  }
  ensureScheduled().catch((e) => console.warn('Custom router addresses restore failed.', e));
});

chrome.runtime.onStartup.addListener(() => {
  ensureScheduled().catch((e) => console.warn('Custom router addresses restore failed.', e));
});
