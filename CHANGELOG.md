# Changelog

All notable changes to this project. Dates are release dates (UTC+7).

## [Unreleased]

Nothing yet.

## [0.1.2] - 2026-12-28

Shell, content, and docs fixes.

### Shell

- Shared origin module (`shared/origin-check.js`) for presets and
  private-host checks; service worker and options page import it.
- Options page re-checks duplicates after the permission grant, shows
  per-origin revoke status, and restores the prior register on failure.
- Popup compares server and extension versions, detects foreign
  answers on port 18745, and opens the first custom origin.
- Service worker logs restore failures and re-registers on start.

### Content

- Parsers reject `__proto__` keys, skip truncated calls, accept
  single-quoted codes, and read quoted or bare values.
- WAN, optic, SNTP, UPnP, NAP, MAC, and ARP parsing hardened;
  firewall writes always re-read state first.
- Profile apply verifies each step with read-back; UPnP reports
  partial main/slave results honestly.
- DNS rejects `0.0.0.0` and `255.255.255.255`; MAC accepts `-` input.
- Same-tab reloads when unloaded; command palette restores focus.

### Docs

- Server section lists the delta from the userscript edition.
- Privacy counts three internet features in one list.
- Release zips allowlist extension and server files.
- Telnet bridge and console-server measurement need http; the
  in-browser speed test also runs on https.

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
