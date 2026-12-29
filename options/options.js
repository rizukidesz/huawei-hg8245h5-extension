import { PRESETS, isPrivateHost, validOrigin, validPrivateOrigin } from '../shared/origin-check.js';
import { CONTENT_JS } from '../shared/content-files.js';
import { OTA_TTL_MS, OTA_STORE_KEY, suggestAddresses } from '../shared/ota-check.js';

const STORE_KEY = 'customOrigins';
const SCRIPT_ID = 'router-custom';

function say(text, ok) {
  const el = document.getElementById('message');
  el.className = ok ? 'ok' : 'err';
  el.textContent = text;
  document.getElementById('url').setAttribute('aria-invalid', ok ? 'false' : 'true');
}

async function loadOrigins() {
  const stored = await chrome.storage.local.get(STORE_KEY);
  const saved = stored[STORE_KEY];
  return (Array.isArray(saved) ? saved : []).filter((o) => typeof o === 'string');
}

// Registration mirrors background/service-worker.js: at most one extra
// content script, rebuilt from storage on every change. Both import the
// file list from shared/content-files.js; manifest.json keeps its own
// copy because static JSON cannot import.
async function applyOrigins(origins, basis) {
  if (navigator.locks && navigator.locks.request) return navigator.locks.request('hgconsole-origins', function () { return applyOriginsInner(origins, basis); });
  return applyOriginsInner(origins, basis);
}
async function applyOriginsInner(origins, basis) {
  const fresh = await loadOrigins().catch(() => []);
  const base = Array.isArray(basis) ? basis : fresh;
  const removed = base.filter((o) => !origins.includes(o));
  const added = origins.filter((o) => !base.includes(o));
  const merged = Array.from(new Set([...fresh.filter((o) => !removed.includes(o)), ...added]));
  const valid = merged.map(validPrivateOrigin).filter((o) => o !== null);
  let previous = [];
  try {
    previous = await loadOrigins();
  } catch (e) {
    previous = [];
  }
  const prevValid = previous.map(validPrivateOrigin).filter((o) => o !== null);
  try {
    try {
      await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    } catch (e) {
      // Not registered yet.
    }
    if (valid.length > 0) {
      await chrome.scripting.registerContentScripts([{
        id: SCRIPT_ID,
        matches: valid.map((o) => o + '/*'),
        js: [...CONTENT_JS],
        runAt: 'document_start',
        allFrames: false
      }]);
    }
    await chrome.storage.local.set({ [STORE_KEY]: valid });
  } catch (e) {
    try {
      try {
        await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
      } catch (ignored) {
        // Best effort only.
      }
      if (prevValid.length > 0) {
        await chrome.scripting.registerContentScripts([{
          id: SCRIPT_ID,
          matches: prevValid.map((o) => o + '/*'),
          js: [...CONTENT_JS],
          runAt: 'document_start',
          allFrames: false
        }]);
      }
    } catch (ignored) {
      // Best effort only.
    }
    throw e;
  }
  return valid;
}

function render(origins) {
  const list = document.getElementById('custom');
  list.textContent = '';
  document.getElementById('empty').hidden = origins.length > 0;
  origins.forEach((origin) => {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = origin;
    const status = document.createElement('span');
    status.className = 'status-err';
    status.setAttribute('role', 'status');
    chrome.permissions.contains({ origins: [origin + '/*'] }).then((granted) => {
      if (!granted) status.textContent = 'Permission revoked. Remove this entry, then add it again.';
    }).catch(() => {});
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + origin);
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      const current = await loadOrigins();
      const next = current.filter((o) => o !== origin);
      let applied;
      try {
        applied = await applyOrigins(next, current);
      } catch (e) {
        say('Could not remove ' + origin + '. Try again.', false);
        remove.disabled = false;
        return;
      }
      try {
        await chrome.permissions.remove({ origins: [origin + '/*'] });
      } catch (e) {
        // Permission stays granted; harmless.
      }
      const idx = Array.prototype.indexOf.call(list.children, li);
      render(applied);
      say('Removed ' + origin + '.', true);
      const btns = document.querySelectorAll('#custom button');
      const target = btns[Math.min(idx, btns.length - 1)];
      (target || document.getElementById('url')).focus();
    });
    li.append(code, status, remove);
    list.append(li);
  });
  renderSuggested(origins);
}
async function renderSuggested(origins) {
  const sec = document.getElementById('suggest-sec');
  const list = document.getElementById('suggested');
  list.textContent = '';
  let ota = null;
  try {
    const stored = await chrome.storage.local.get(OTA_STORE_KEY);
    ota = stored[OTA_STORE_KEY];
  } catch (e) {
    ota = null;
  }
  const fresh = ota && typeof ota === 'object' && Array.isArray(ota.presets) && typeof ota.at === 'number' && ota.at <= Date.now() && Date.now() - ota.at < OTA_TTL_MS;
  const picks = fresh ? suggestAddresses(ota.presets, origins) : [];
  sec.hidden = picks.length === 0;
  picks.forEach((origin) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = origin;
    btn.setAttribute('aria-label', 'Use ' + origin);
    btn.addEventListener('click', () => {
      document.getElementById('url').value = origin;
      document.getElementById('add-form').requestSubmit();
      document.getElementById('url').focus();
    });
    li.append(btn);
    list.append(li);
  });
}

function normalizeOrigin(raw) {
  const trimmed = raw.trim();
  let url = null;
  try { url = new URL(trimmed); } catch (e) { throw new TypeError('That is not a valid address.'); }
  const origin = validOrigin(trimmed);
  if (!origin) throw new Error('Only http and https addresses work.');
  if (!isPrivateHost(url.hostname)) throw new Error('Router addresses must be private LAN IPs.');
  return origin;
}

document.getElementById('add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('url');
  const btn = e.target.querySelector('button[type="submit"]');
  let origin;
  try {
    origin = normalizeOrigin(input.value);
  } catch (err) {
    say(err instanceof TypeError ? 'That is not a valid address.' : err.message, false);
    return;
  }
  btn.disabled = true;
  try {
    const origins = await loadOrigins();
    if (origins.includes(origin)) {
      say('That address is already listed.', false);
      return;
    }
    if (PRESETS.includes(origin)) {
      input.value = '';
      say('That address is a default. No need to add it.', true);
      document.getElementById('url').focus();
      return;
    }
    if (origins.length >= 50) {
      say('Address list is full (max 50). Remove one first.', false);
      return;
    }
    const granted = await chrome.permissions.request({ origins: [origin + '/*'] });
    if (!granted) {
      say('Permission was not granted. Choose Add this site again and select Allow.', false);
      return;
    }
    const fresh = await loadOrigins();
    if (fresh.includes(origin)) {
      say('That address is already listed.', false);
      render(fresh);
      return;
    }
    if (PRESETS.includes(origin)) {
      input.value = '';
      say('That address is a default. No need to add it.', true);
      render(fresh);
      document.getElementById('url').focus();
      return;
    }
    if (fresh.length >= 50) {
      say('Address list is full (max 50). Remove one first.', false);
      render(fresh);
      return;
    }
    const applied = await applyOrigins([...fresh, origin], fresh);
    render(applied);
    input.value = '';
    say('Added ' + origin + '.', true);
    document.getElementById('url').focus();
  } catch (err) {
    say('Could not add ' + origin + '. Try again.', false);
  } finally {
    btn.disabled = false;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[STORE_KEY]) {
    const next = changes[STORE_KEY].newValue;
    render((Array.isArray(next) ? next : []).filter((o) => typeof o === 'string'));
  } else if (changes[OTA_STORE_KEY]) {
    loadOrigins().then(renderSuggested).catch(() => {});
  }
});

loadOrigins().then(render).catch(() => say('Could not load saved addresses. Reload the page.', false));
