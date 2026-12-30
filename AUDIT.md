# Security review handoff · 0.4.1 candidate

Base revision `400131d5fa6558f69d3140d78f9c40c85b26c1d8`, v0.4.0. The local checkout initially matched the audit. Two baseline builds on Windows 10.0.26200 with Node 26.15.1 matched all three report hashes. The only supplied audit artifact in the checkout was the PDF. The regression suite here uses independent synthetic fixtures. Four baseline probes reproduced the userinfo, unknown role, invalid firewall and stale device-list failures.

**Release remains on hold.** “Removed” means the risky operation no longer ships. It does not certify a replacement writer, installer or legacy firmware. “Local” identifies an implementation with offline checks. “Partial” flags additional evidence or work. See CONTRIBUTING.md for the commands.

| Finding | Status | Evidence and remaining scope |
| --- | --- | --- |
| SEC-01 | Local | Interactive extension ID pairing, 10-minute status token, fixed loopback host, port and operation. Denial and success tests in bridge.test.mjs. Chromium Options paired with the temporary loopback service on port 18746. Manual terminal entry remains to be checked. |
| SEC-02 | Removed | No downloader, promotion or execution of staged files. Launcher tested with inert staged files. Manual recovery in README. Publisher signatures, attestations and atomic automatic rollback remain prerequisites for any future executable updater. |
| SEC-03 | Removed | No credential recovery, secret configuration parser, hash export, privileged account edits or Telnet. Read-only diagnostics and package deny checks. |
| APP-01 | Local | No manifest injection. One extension page, origin approval and strict device-info tuple. Unsupported devices stay in the stock UI. Live reference fixture still required. |
| SEC-04 | Local | No router login or stored passwords in the dashboard. WiFi secret rows are discarded. HTTP warnings. Temporary pairing field in Options only. |
| SEC-05 | Local | No write capabilities, even with admin markers. Unknown identity is read-only. Session and permission loss stop the view. |
| NET-01 | Partial | CIDR, lease, gateway, reservation and enum checks, profile preview. No regulatory capability table. Unknown wireless plans rejected. No write support. |
| NET-02 | Removed | Deletion and write verification removed. Device-list schema tests distinguish explicit empty data from generic pages and incomplete records. |
| NET-03 | Removed | No restore, patch or upload path. Use authorized firmware recovery. |
| AUTH-01 | Local | Separate bounded login metadata reader. Login never submitted by the extension. Test lockout, unknown values and expired sessions. |
| RES-01 | Local | One deadline and streaming limit in shared/request.js. UTF-8, cancellation, idle body and oversize tests. Import cap checked before reading. No configuration decompression. |
| SEC-06 | Removed | No DDNS shortcut, query credentials or account forms. |
| NET-04 | Removed | Local comparison only. No multi-step writes, optimistic verification, automatic retries or rollback. Any future writer needs a separate capability and transaction review. |
| QA-01 | Partial | Node tests, Windows simulation, offline browser smoke and read-only CI configuration. Hosted matrix, branch protection and release approval are pending. |
| EXT-01 | Local | No runtime registrations. Worker retires the legacy registration. Approval and permission are checked independently per address. Revoking one leaves others usable. |
| EXT-02 | Partial | Server version and protocol are shown separately from installed extension. No remote latest-version claim. Official release review is manual. |
| DATA-01 | Local | Samples assembled independently. Partial results have no complete timestamp. Explicit empty clears rows. Stale data is labeled. |
| NET-05 | Local | Abort reaches the request, reader and speed test. Server transfers removed. |
| EXT-03 | Local | Strict canonical addresses, exact approval, locked list changes and rollback of newly requested access. Browser policy may require manual revocation. |
| PRIV-01 | Local | No automatic external service calls. Only a confirmed speed test. Share preview is the exact allow-listed output. |
| PRIV-02 | Removed | Raw log exports, endpoint dumps and heuristic redaction removed. Synthetic identifiers excluded from share data. |
| UPDATE-01 | Partial | Strict build metadata and official HTTPS release allow-list. Legacy cache discarded. No runtime metadata download until publisher verification exists. |
| DATA-02 | Local | Per-origin extension storage, v1 plans, name-based keys, serialized import, conflict and quota handling. Old site data left untouched. |
| PARSE-01 | Partial | Bounded constructor parsing, quotes, nested delimiters, device and WAN checks. More sanitized variants needed for optional ASP pages. Unrecognized lists should remain unknown. |
| PERF-01 | Local | Fixed single-worker request budgets and one deadline. Synthetic speed and cancellation tests. No live bandwidth benchmark. |
| OPS-01 | Partial | Node 22 minimum for the bridge, 22.12+ for test tooling. Windows launcher simulation. CI matrix configured for 22, 24 and 26. |
| MAINT-01 | Partial | Ordered scripts verified in the build. Shared origin, network and metadata helpers. Legacy classic globals remain. |
| UX-01 | Partial | Live status, keyboard navigation, responsive smoke and focus controls. Manual screen-reader and contrast review pending. |
| BUILD-01 | Partial | Exact directory inventory, script order, version and permission checks. ZIP decompression, checksums and two-run comparison. A limited forbidden-pattern scan cannot replace full secret and provenance review. |
| DOC-01 | Local | README, security policy, contributing guide, rollback and changelog updated. |

## Release gates outside this offline run

- Obtain independently reviewed sanitized fixtures and explicit authorization before any physical device testing. Verify session cookie handling, default port assumptions and model compatibility.
- Verify interactive permission prompts, migration from a previous install, cancellation, browser pairing and accessibility on the claimed platforms.
- Run the hosted matrix on a clean pinned revision. Review dependencies, licenses and secrets. Require independent provenance and maintainer approval before publishing. No deployment, signing, release upload or branch protection change is part of this patch.

## Local verification

- Windows build 26200, Node 26.15.1. The regression command checks 29 JavaScript and MJS files, the Windows launcher, two identical builds and extracted archive contents.
- Playwright Chromium 161 with the unpacked MV3 fixture and Chrome 159 with simulated browser APIs passed navigation, firmware mismatch, lockout, responsive layout and keyboard checks at 360, 768 and 1440 CSS pixels. All router responses were synthetic.
- The installed Edge launcher identified itself as MSEdgeRedirect and did not start an Edge test browser. The Edge job remains pending on a standard Windows runner.
