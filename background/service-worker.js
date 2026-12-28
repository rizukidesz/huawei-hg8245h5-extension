'use strict';

// Re-registers the custom router origins on every browser start. Content
// scripts declared in the manifest cover six preset gateway addresses; anything the
// user added on the options page lives here. Mirrors options.js.
function validOrigin(o) {
  try {
    const u = new URL(o);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch (e) {
    return null;
  }
}
async function ensureCustomScripts() {
  const { customOrigins = [] } = await chrome.storage.local.get('customOrigins');
  const list = customOrigins
    .filter((o) => typeof o === 'string' && o.length > 0)
    .map(validOrigin)
    .filter((o) => o !== null);
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ['router-custom'] });
  } catch (e) {
    // Not registered yet on a fresh install.
  }
  if (list.length > 0) {
    await chrome.scripting.registerContentScripts([{
      id: 'router-custom',
      matches: list.map((o) => o + '/*'),
      js: ['content/console.js'],
      runAt: 'document_start',
      allFrames: false
    }]);
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('HG8245H5 Console installed.');
    chrome.runtime.openOptionsPage();
  }
  ensureCustomScripts().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  ensureCustomScripts().catch(() => {});
});
