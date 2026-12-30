import { locked, savedOrigins } from '../shared/origin-check.js';

// No new registrations. Remove the persistent script left by versions through 0.4.0.
async function reconcile() {
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: ['router-custom'] });
  if (scripts.length) await chrome.scripting.unregisterContentScripts({ ids: ['router-custom'] });
  await chrome.storage.local.remove('otaSuggested');
  await locked(async () => {
    const list = await savedOrigins();
    const stored = (await chrome.storage.local.get('customOrigins')).customOrigins;
    if (stored !== undefined && JSON.stringify(list) !== JSON.stringify(stored)) {
      await chrome.storage.local.set({ customOrigins: list });
    }
  });
}
function cleanup() {
  reconcile().catch(() => console.warn('Address cleanup failed. Review Options.'));
}
chrome.runtime.onInstalled.addListener(({ reason }) => {
  cleanup();
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(cleanup);
