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
        } else {
          el.className = 'down';
          el.textContent = 'Local server version ' + (j.version || 'unknown') + ' does not match extension ' + manifestVer + '. Stop run.cmd (Ctrl+C), then double-click it again.';
        }
        checkUpdate(manifestVer);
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

function isNewerVer(tag, cur) {
  const a = String(tag).split('.'), b = String(cur).split('.');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = parseInt(a[i], 10) || 0, y = parseInt(b[i], 10) || 0;
    if (x !== y) return x > y;
  }
  return false;
}

async function checkUpdate(manifestVer) {
  const box = document.getElementById('update');
  try {
    const res = await fetch(SERVER + 'update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'check' }),
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) return;
    const j = await res.json();
    const latest = j && typeof j.latest === 'string' ? j.latest : '';
    if (!j || j.ok !== true || !/^\d+\.\d+\.\d+$/.test(latest)) return;
    if (!isNewerVer(latest, manifestVer)) return;
    box.textContent = '';
    box.hidden = false;
    box.append('Update ' + latest + ' available. ');
    const a = document.createElement('a');
    const isReleasePage = j && typeof j.url === 'string' && /^https?:\/\//.test(j.url);
    a.href = isReleasePage ? j.url : 'https://github.com/rizukidesz/huawei-hg8245h5-extension/releases/download/v' + latest + '/hg8245h5-console-ext-' + latest + '.zip';
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = isReleasePage ? 'Open release page' : 'Download ZIP';
    box.append(a);
    box.append(document.createElement('br'));
    const note = document.createElement('span');
    note.textContent = 'Then reload the extension in chrome://extensions and restart run.cmd.';
    box.append(note);
  } catch (e) {
    // Silent: missing update info is not an error here.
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
