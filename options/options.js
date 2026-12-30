import { PRESETS, validPrivateOrigin, savedOrigins, authorized, addOrigin, removeOrigin } from '../shared/origin-check.js';
import { boundedFetch } from '../shared/request.js';
import { serverStatus } from '../shared/ota-check.js';
const el = id => document.getElementById(id);
function say(text, ok = false) {
  el('message').textContent = text;
  el('message').className = ok ? 'ok' : 'err';
}

let generation = 0;
async function render() {
  const ticket = ++generation;
  const rows = [];
  for (const origin of await savedOrigins()) {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = origin;
    li.append(code);
    if (!await authorized(origin)) {
      const restore = document.createElement('button');
      restore.textContent = 'Access revoked · Restore';
      restore.onclick = () => change(origin, true);
      li.append(restore);
    }
    const button = document.createElement('button');
    button.textContent = 'Remove';
    button.setAttribute('aria-label', 'Remove ' + origin);
    button.onclick = () => change(origin, false);
    li.append(button);
    rows.push(li);
  }
  if (ticket !== generation) return;
  el('custom').replaceChildren(...rows);
  el('empty').hidden = !!rows.length;
}
function refresh() { render().catch(() => say('Could not read site access.')); }
async function change(origin, add) {
  try {
    if (add) await addOrigin(origin);
    else await removeOrigin(origin);
    say((add ? 'Added ' : 'Removed ') + origin, true);
    el('url').value = '';
    el('url').focus();
  } catch (error) {
    say('Could not finish. ' + error.message);
  } finally { refresh(); }
}
for (const origin of PRESETS) el('examples').append(new Option(origin, origin));
el('add-form').onsubmit = async event => {
  event.preventDefault();
  const origin = validPrivateOrigin(el('url').value.trim());
  if (!origin) return say('Use a private IPv4 address with http or https and the default port. Remove paths and credentials.');
  el('url').value = origin;
  if (!confirm('Allow read-only access to ' + origin + '? Browser site access covers all ports on this host.' +
      (origin.startsWith('http:') ? ' HTTP exposes session traffic on your network.' : ''))) return;
  el('add').disabled = true;
  try { await change(origin, true); } finally { el('add').disabled = false; }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.customOrigins) refresh();
});
chrome.permissions.onAdded.addListener(refresh);
chrome.permissions.onRemoved.addListener(refresh);
refresh();

el('client').textContent = chrome.runtime.id;
el('token').onblur = event => {
  if (event.relatedTarget !== el('probe')) el('token').value = '';
};
window.addEventListener('blur', () => { el('token').value = ''; });
el('pair').onsubmit = async event => {
  event.preventDefault();
  const token = el('token').value.trim();
  el('token').value = '';
  const status = el('server');
  if (!/^[a-f0-9]{64}$/.test(token)) { status.textContent = 'Invalid pairing token.'; return; }
  el('probe').disabled = true;
  status.textContent = 'Checking local status…';
  try {
    const result = await boundedFetch('http://127.0.0.1:18745/status', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token }
    }, { limit: 1024, timeout: 5000 });
    status.textContent = serverStatus(JSON.parse(result), chrome.runtime.getManifest().version);
  } catch {
    status.textContent = 'Status unavailable. Check pairing, expiry and the installed server version. Replace old servers manually.';
  } finally { el('probe').disabled = false; }
};
