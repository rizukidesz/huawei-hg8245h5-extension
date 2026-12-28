'use strict';

const SERVER = 'http://127.0.0.1:18745/';
const DEFAULT_ROUTER = 'http://192.168.100.1';

document.getElementById('version').textContent =
  'v' + chrome.runtime.getManifest().version;

async function checkServer() {
  const el = document.getElementById('server');
  try {
    const res = await fetch(SERVER, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      try {
        const j = await res.json();
        if (j && j.ok === true) {
          el.className = 'ok';
          el.textContent = 'Local server is running.';
          return;
        }
      } catch (e) {}
      el.className = 'down';
      el.textContent = 'Console server is outdated. Restart run.cmd (Ctrl+C, double-click it again).';
      return;
    }
    el.className = 'down';
    el.textContent = 'Local server is not running. Start it with run.cmd.';
  } catch (e) {
    el.className = 'down';
    el.textContent = 'Local server is not running. Start it with run.cmd.';
  }
}

document.getElementById('open').addEventListener('click', () => {
  chrome.tabs.create({ url: DEFAULT_ROUTER });
});

document.getElementById('options').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

checkServer();
