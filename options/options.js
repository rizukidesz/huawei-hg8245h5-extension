'use strict';

const STORE_KEY = 'customOrigins';
const SCRIPT_ID = 'router-custom';
const PRESETS = [
  'http://192.168.100.1', 'https://192.168.100.1',
  'http://192.168.18.1', 'https://192.168.18.1',
  'http://192.168.1.1', 'https://192.168.1.1',
  'http://192.168.0.1', 'https://192.168.0.1',
  'http://192.168.3.1', 'https://192.168.3.1',
  'http://10.0.0.1', 'https://10.0.0.1'
];

function isPrivateHost(h) {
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

function validOrigin(o) {
  try {
    const u = new URL(o);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch (e) {
    return null;
  }
}

function say(text, ok) {
  const el = document.getElementById('message');
  el.className = ok ? 'ok' : 'err';
  el.textContent = text;
}

async function loadOrigins() {
  const { [STORE_KEY]: saved = [] } = await chrome.storage.local.get(STORE_KEY);
  return saved.filter((o) => typeof o === 'string');
}

// Registration mirrors background/service-worker.js: at most one extra
// content script, rebuilt from storage on every change.
async function applyOrigins(origins) {
  const valid = origins.map(validOrigin).filter((o) => o !== null);
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  } catch (e) {
    // Not registered yet.
  }
  if (valid.length > 0) {
    await chrome.scripting.registerContentScripts([{
      id: SCRIPT_ID,
      matches: valid.map((o) => o + '/*'),
      js: ['content/console.js'],
      runAt: 'document_start',
      allFrames: false
    }]);
  }
  await chrome.storage.local.set({ [STORE_KEY]: valid });
}

function render(origins) {
  const list = document.getElementById('custom');
  list.textContent = '';
  document.getElementById('empty').hidden = origins.length > 0;
  origins.forEach((origin) => {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = origin;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + origin);
    remove.addEventListener('click', async () => {
      const next = (await loadOrigins()).filter((o) => o !== origin);
      try {
        await applyOrigins(next);
      } catch (e) {
        say('Could not remove that address. Try again.', false);
        return;
      }
      try {
        await chrome.permissions.remove({ origins: [origin + '/*'] });
      } catch (e) {
        // Permission stays granted; harmless.
      }
      render(next);
      say('Removed ' + origin + '.', true);
    });
    li.append(code, remove);
    list.append(li);
  });
}

function normalizeOrigin(raw) {
  const url = new URL(raw.trim());
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https addresses work.');
  }
  if (!isPrivateHost(url.hostname)) {
    throw new Error('Router addresses must be private LAN IPs.');
  }
  return url.origin;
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
  const origins = await loadOrigins();
  if (origins.includes(origin)) {
    say('That address is already listed.', false);
    return;
  }
  if (PRESETS.includes(origin)) {
    say('That address is already covered by default.', false);
    return;
  }
  btn.disabled = true;
  try {
    const granted = await chrome.permissions.request({ origins: [origin + '/*'] });
    if (!granted) {
      say('Permission was not granted.', false);
      return;
    }
    const next = [...origins, origin];
    await applyOrigins(next);
    render(next);
    input.value = '';
    say('Added ' + origin + '.', true);
  } catch (err) {
    say('Could not add that address. Try again.', false);
  } finally {
    btn.disabled = false;
  }
});

loadOrigins().then(render);
