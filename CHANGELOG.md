# Changelog

All notable changes to this project. Dates are release dates (UTC+7).

## [Unreleased]

Nothing yet.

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
