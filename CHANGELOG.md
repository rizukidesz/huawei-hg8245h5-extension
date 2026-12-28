# Changelog

All notable changes to this project. Dates are release dates (UTC+7).

## [Unreleased]

Nothing yet.

## [0.1.1] - 2026-12-28

Security, content, and shell fixes.

### Security

- Options page only accepts private LAN router addresses.
- Local server binds to loopback only; `/` is a JSON status probe.
- Telnet bridge locks for 10 minutes after 5 wrong passwords.
- About tab shows a banner when a newer release is published.
- Telnet password clears on logout and account switch; the bridge URL
  is fixed to loopback.

### Content

- Viewport meta survives the frameset rebuild.
- Telnet and speed test need the router page over http, not https.

### Shell

- Custom origins skip corrupt entries instead of failing the register.
- Preset addresses are rejected with a hint on the options page.
- Remove failures are reported; install restores custom origins.
- Boot checks for Node 18 or newer in `run.cmd` and `server.js`.

## [0.1.0] - 2026-12-28

First extension release. Ports the userscript console to Chromium MV3.

### Added

- MV3 manifest: action popup, options page, service worker, content script
  on six preset gateway addresses, optional hosts for the rest.
- Toolbar popup: extension version, local server status, open router
  button, links to options and the project site.
- Options page: read-only default addresses, custom router origins with
  per-site permission grants, server notes.
- Generated icons (16/48/128) via a zero-dependency Node script.

### Changed

- Console runs from the extension package: no userscript manager, no
  loader, no PIN step. Stored `hgconsole-*` settings carry over per
  router origin.
