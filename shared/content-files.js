// Single source for the content script file list, in load order. The options
// page and the service worker import this. manifest.json is static JSON and
// cannot import it, so keep its content_scripts js entry equal to this list.
// The release builder and the test harness both check that they match.
export const CONTENT_JS = [
  'content/10-const.js',
  'content/20-parse.js',
  'content/30-crypto-net.js',
  'content/40-writers.js',
  'content/50-ui-base.js',
  'content/60-tabs.js',
  'content/70-shell.js',
  'content/80-handlers.js',
  'content/82-lab.js',
  'content/84-config.js',
  'content/86-speed-views.js',
  'content/88-app.js',
  'content/99-boot.js'
];
