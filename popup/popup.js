'use strict';

import { validPrivateOrigin } from '../shared/origin-check.js';

const SERVER = 'http://127.0.0.1:18745/';
const DEFAULT_ROUTER = 'http://192.168.100.1';

document.getElementById('version').textContent =
  'v' + chrome.runtime.getManifest().version;

async function checkServer() {
  const el = document.getElementById('server');
  const manifestVer = chrome.runtime.getManifest().version;
  try {
    const res = await fetch(SERVER, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      let j = null;
      try {
        j = await res.json();
      } catch (e) {
        j = null;
      }
      if (j && j.ok === true) {
        if (j.version === manifestVer) {
          el.className = 'ok';
          el.textContent = 'Local server is running.';
          return;
        }
        el.className = 'down';
        el.textContent = 'Local server version ' + (j.version || 'unknown') + ' does not match extension ' + manifestVer + '. Stop run.cmd (Ctrl+C), then double-click it again.';
        return;
      }
      el.className = 'down';
      el.textContent = 'Something else is using port 18745. Stop it, then start run.cmd.';
      return;
    }
    el.className = 'down';
    el.textContent = 'Something else is using port 18745. Stop it, then start run.cmd.';
  } catch (e) {
    el.className = 'down';
    el.textContent = 'Local server is not running. Double-click server/run.cmd (Node 18 or newer, once per boot).';
  }
}

document.getElementById('open').addEventListener('click', async () => {
  let url = DEFAULT_ROUTER;
  try {
    const stored = await chrome.storage.local.get('customOrigins');
    const saved = stored.customOrigins;
    if (Array.isArray(saved)) {
      for (const cand of saved) {
        const good = validPrivateOrigin(cand);
        if (good) { url = good; break; }
      }
    }
  } catch (e) {
    // Fall through to default.
  }
  chrome.tabs.create({ url });
});

document.getElementById('options').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById('recheck').addEventListener('click', checkServer);

async function maybeShowPresets() {
  try {
    const stored = await chrome.storage.local.get('customOrigins');
    const saved = stored.customOrigins;
    const has = Array.isArray(saved) && saved.some((c) => validPrivateOrigin(c));
    document.getElementById('presets').hidden = has;
  } catch (e) {
    document.getElementById('presets').hidden = false;
  }
}

checkServer();
maybeShowPresets();
