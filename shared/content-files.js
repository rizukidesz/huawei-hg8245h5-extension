// Single source for the content script file list, in load order. The options
// page and the service worker import this. manifest.json is static JSON and
// cannot import it, so keep its content_scripts js entry equal to this list.
// The release builder and the test harness both check that they match.
export const CONTENT_JS = [
  'content/constants.js',
  'content/parsers.js',
  'content/crypto-net.js',
  'content/writers.js',
  'content/ui-base.js',
  'content/tabs.js',
  'content/shell.js',
  'content/handlers.js',
  'content/lab.js',
  'content/config-tools.js',
  'content/speed-views.js',
  'content/app.js',
  'content/boot.js'
];
