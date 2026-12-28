'use strict';

const STORE_KEY = 'customOrigins';
const SCRIPT_ID = 'router-custom';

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
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  } catch (e) {
    // Not registered yet.
  }
  if (origins.length > 0) {
    await chrome.scripting.registerContentScripts([{
      id: SCRIPT_ID,
      matches: origins.map((o) => o + '/*'),
      js: ['content/console.js'],
      runAt: 'document_start',
      allFrames: false
    }]);
  }
  await chrome.storage.local.set({ [STORE_KEY]: origins });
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
      await applyOrigins(next);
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
