import { authorized, savedOrigins } from '../shared/origin-check.js';
const byId = id => document.getElementById(id);
byId('version').textContent = 'v' + chrome.runtime.getManifest().version;
byId('options').onclick = () => chrome.runtime.openOptionsPage();

async function refresh() {
  const select = byId('router');
  select.replaceChildren();
  for (const origin of await savedOrigins()) {
    if (await authorized(origin)) select.add(new Option(origin, origin));
  }
  byId('open').disabled = byId('stock').disabled = !select.length;
  select.hidden = !select.length;
  byId('status').textContent = select.length ? 'Sign in on the router before opening the dashboard.' :
    'Add a router or restore site access in Options.';
}
function failed() { byId('status').textContent = 'Access unavailable. Check Options.'; }
async function open(stock) {
  const origin = byId('router').value;
  if (!await authorized(origin)) return failed();
  const url = stock ? origin + '/' : chrome.runtime.getURL('content/dashboard.html?origin=' + encodeURIComponent(origin));
  await chrome.tabs.create({ url });
}
byId('open').onclick = () => open(false).catch(failed);
byId('stock').onclick = () => open(true).catch(failed);
refresh().catch(failed);
