import { authorized, validPrivateOrigin } from '../shared/origin-check.js';
import { boundedFetch } from '../shared/request.js';

// No content scripts run on the router. Only this page can start a session.
const origin = validPrivateOrigin(new URL(location.href).searchParams.get('origin'));
const root = document.getElementById('hgconsole');
let poll;
function stop(message, allowStock = false) {
  clearInterval(poll);
  activeRead?.abort();
  activeRead = null;
  stopSpeed();
  closePalette();
  S = freshState();
  labels = {};
  profiles = [];
  speedSummary = '';
  root.innerHTML = '<main class="wrap"><h1>HG8245H5 Console</h1><div class="panel">' +
    '<p role="alert">' + esc(message) + '</p><div class="toolbar">' +
    (allowStock ? stockLink('', 'Open official router UI') : '') +
    '<button class="btn" id="retry">Check again</button>' +
    '<button class="btn" id="options">Options</button></div></div></main>';
  $('#retry').onclick = () => location.reload();
  $('#options').onclick = () => chrome.runtime.openOptionsPage();
}

async function start() {
  injectCss();
  applyThemePref(themePref());
  if (!origin || !await authorized(origin)) return stop('Approve this router in Options first.');
  ROUTER_ORIGIN = origin;
  ROUTER_HOST = new URL(origin).host;
  const check = async () => {
    if (!await authorized(origin).catch(() => false)) stop('Site access removed.');
  };
  chrome.permissions.onRemoved.addListener(check);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.customOrigins) check();
  });
  const api = routerApi(origin, authorized, boundedFetch);
  requestData = boundedFetch;
  loadSample = (tab, signal) => sample(api, tab, signal);
  sessionError = async (error, task) => {
    if (error instanceof AccessDenied) return stop('Site access removed.');
    if (error instanceof UnsupportedDevice) return stop('Unknown model or firmware. Use the official router UI.', true);
    if (!(error instanceof SessionExpired)) return stop('Could not read router identity. Check the address and official session.', true);
    let meta;
    try { meta = await api.read('login.asp', task.signal); } catch { /* unknown */ }
    if (activeRead !== task) return;
    const lock = meta?.lockLeft;
    const message = lock > 0 ? 'Login locked. Wait at least ' + lock + ' seconds.' :
      lock === 0 ? 'No active lock reported.' : 'Lockout status unknown.';
    stop('Session unavailable. ' + message + ' Sign in through the official router UI, then check again. ' +
      (origin.startsWith('http:') ? 'HTTP traffic is unencrypted.' : ''), true);
  };
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && $('#tab-body')) {
      event.preventDefault();
      if (paletteOpen) closePalette(); else openPalette();
    }
  });
  window.addEventListener('pagehide', () => stop('Dashboard closed.'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpeed();
  });
  poll = setInterval(() => {
    if (S.tab === 'overview' && !activeRead && !document.hidden && !paletteOpen &&
        !document.activeElement?.matches('input') && $('#tab-body')) refreshTab('overview', true);
  }, RELOAD_MS);
  await refreshTab('overview');
}
start().catch(() => stop('Unable to open this dashboard. Check Options.'));
