# Changelog

All notable changes to this project. Dates are release dates (UTC+7).

## [Unreleased]

### 0.4.1 security review build

- Move monitoring to an opt-in extension tab with a model and firmware gate. Keep stock sign-in, administration and recovery in the official UI.
- Remove credential recovery, configuration uploads, account edits, router writes, raw exports, automatic external lookups, legacy Telnet and executable updates.
- Require temporary local pairing for the optional status-only server. The launcher ignores staged files. Stop older servers manually.
- Bound response reads and browser speed traffic. Show partial samples and preview shareable diagnostics.
- Add offline browser, regression, launcher and deterministic packaging checks. See AUDIT.md for remaining release gates.

## [0.4.0] - 2026-12-29

Self-update staging plus OTA data, hardened in round 11.

### Update flow

- Local server stages its own update: `POST /update` checks the latest
  release and downloads the server zip into `server.js.new` plus
  `run.cmd.new` (verified: exactly those two entries, 1 MB cap, no path
  traversal). `run.cmd` swaps staged files in on the next boot.
- Popup shows an update banner with a Release zip link when a newer
  version exists. Help > About uses the same check through the bridge
  (direct GitHub fetch as fallback) and gains a Stage server update
  button with a confirm step.
- Release data file `ota.json` (built by `node scripts/ota.mjs` from the
  shared presets plus `ota-notices.json`): About shows a notices board
  and the options page suggests new router addresses. Strict validation,
  24-hour cache, nothing applied automatically.

### Hardening

- Server unzip caps inflate before allocation; a lying size fails fast.
- OTA fetch rejects a missing or oversize length and caps the body before parsing.
- Release check waits 20 s; a busy bridge reports busy, not unreachable.
- Failed OTA and fallback fetches log one console line.
- Suggested addresses keep the original cache time; future times read as stale.
- `run.cmd` reports a failed swap and asks for one more restart when the launcher lags.
- Staging backs up old files and restores them when the new write fails.
- Reset saved data also clears suggested addresses.
- Popup links the release URL from the check response.
- Release errors stay generic without HTTP status.
- Crack scan and quick check guard each other and abort on a new config.
- Failed reboot restores the console with a notice instead of stranding the page.
- Stale sign-in countdowns stop when the page re-renders.
- Subpage fixes persist and reject unknown keys.
- Docs: fix history count, load order source, test-only port note.
- Comments mark stale stats, empty suggestions, and synced checks; shadowed label renamed.

## [0.3.0] - 2026-12-29

Setup, copy, and visual polish from three audits.

### Setup

- Options onboarding is 2 steps with an Open router link; popup presets are clickable.
- Manifest gains author and homepage; README, Help About, and footers credit the author.
- Default-address and list-full messages match their buttons; run.cmd links nodejs.org.

### Copy

- Misleading labels fixed: gateway tooltip, special needs, KP sentinel, plurals, Reload data.
- Server and console wording paired (reject, busy, port 23); empty states guide recovery.
- Cryptic IDs and function names renamed (cli, signal, signin, log, scan, firm, dhcpsrv).

### Visual

- Danger hover contrast fixed; custom-address and attribution rows wrap at 360px.
- Popup and options use the console green accent and gain dark mode.
- Touch targets 44px, inputs 16px, sticky subnav scrolls, dead rules removed.

## [0.2.0] - 2026-12-29

Modular console split plus docs. The save guard now uses flags.

### Modular

- Content script split from one 7,344-line file into 13 ordered classic
  scripts in `content/` (7,455 lines total with headers).
- The split keeps one shared global scope, so all cross-module state
  keeps working. The save guard (beforeunload while a save runs) now
  uses flags instead of a disabled-button query.
- File list lives in `shared/content-files.js`, imported by the options
  page, the service worker, and the release builder. `manifest.json`
  keeps an equal copy because static JSON cannot import.
- Release builder reads the shared list and refuses to build when the
  manifest copy differs.
- Split keeps the same order and shared scope; the body diff against
  the old file is limited to the 0.2.0 guard-flag items.

### Docs

- README rewritten: hero, verified stats, architecture diagram, module map.
- Contributing guide gains content module rules (order, scope, checks).

## [0.1.7] - 2026-12-29

Boot, copy, and validation fixes.

### Boot

- Role unknown asks for Reload data instead of opening gated handlers.
- Login shows FailStat, fetches a fresh token, and re-checks lockout at zero.
- Availability skips empty boot records; reload during WiFi save asks first.
- Server mismatch suggests reload and names stale content when outdated.
- Popup and options remind to reload the router page after enable or update.
- Off-mode pill returns after retries; popup lists presets when empty.
- Help About resets saved data; uninstall keeps origin data by design.
- Service worker cleans invalid origins; stale tabs reload after 5 minutes.

### Copy

- Profile, sign-in, and Local server names match their buttons.
- Reload, Choose, Find page, and Try again wording unified.
- Theme, shortcut, Telnet, and speed labels corrected.
- Docs use Local server, plain wording, and active voice.

### Bounds

- DNS, NTP, domain, and LAN IP reject zero-padded and IP-shaped input.
- DHCP duplicates, WEP keys, and 64-hex PSK handled; SSID trims.
- Account, DDNS, ARP, channel, profile, and WAP limits tightened.
- Server rejects whitespace passwords, bad secs, and invalid hosts.
- Crack wordlist and custom origins capped; SSID maxlength removed.

### Shell

- Preset addresses on the options page confirm success with no setup.

## [0.1.6] - 2026-12-29

Accessibility, error recovery, and performance fixes.

### Accessibility

- Visible focus on text inputs; focus stays on the new tab, sub-page,
  or renamed device instead of jumping to the top.
- Operation results, speed test phases, theme changes, and palette
  picks are announced to screen readers.
- Find page exposes a listbox with arrow-key announcements;
  buttons and links meet the 44 px touch target.
- Tables carry labels with screen-reader headers on small screens;
  login uses a real form; skip link and headings added.

### Recovery

- Results that finish while another tab is open reappear as a notice
  when returning to that tab.
- Reboot failures stay inline with Keep waiting and Reload console
  instead of a dead-end fatal screen.
- Raw router, token, and bridge errors map to plain messages with a
  next step; every error names its recovery.

### Performance

- Tab loaders fetch in parallel; lab scan renders in batches;
  background polling skips hidden tabs and unchanged renders.
- Release zips use compression; search and palette input debounce;
  server version checks cache per session; support and firmware
  probes reuse their session result.

## [0.1.5] - 2026-12-28

Secrets, protocol, and drift fixes.

### Secrets

- Lab copy always sends the redacted dump, never raw samples.
- Lab dump redacts generic password, token, LOID, and PIN values.
- Audit findings, account, WiFi, encrypted-field, and crack results mask
  passwords with per-row reveal.
- Snapshots skip WiFi passwords; logout clears drafts and secrets.
- DDNS and account password fields clear after use.
- WiFi QR gains a close button and 60 s auto-collapse.
- WAP panel warns output may include identifiers.
- KP blobs show a label instead of ciphertext; hex hashes normalize case.
- Reveal timers reset on each toggle; DDNS warning names proxy logs.

### Protocol

- Upload token prefers reset.asp with config fallback.
- Reboot returns uncertain on empty OK and retries only on 404.
- 403 and 401 without login markers read as plain HTTP errors.
- Write errors share one rejected map with a no-change note.
- DMZ derives from the forwarding WAN; UPnP skips absent slave.
- ARP updates existing entries and adds only when none exist.
- Logout token prefers the logout page; DHCP node follows parsed data.
- Downloads check status first and accept short logs; upload reuses the
  session and error helpers; WiFi retry verifies before resending.

### Drift

- Public IP button and message stay consistent on success and failure.
- Error hints name the next step across VoIP, radio, crack, upload, and
  notification paths.
- Dead page constant, CSS, config name, and duplicate DHCP constant gone.
- CRC, form value, and button helpers shared; server body reader shared.
- Zip skips junk files; options reuse the shared origin checks.
- Docs list edition deltas; label lock, auth log, and labels fixed.

## [0.1.4] - 2026-12-28

Data fidelity, long-session, and UX fixes.

### Fidelity

- Optic parser only reads Gen2 on worded status; Gen1 stays default.
- Empty-list verifications reject truncated pages instead of passing.
- WAN IP shows only when up; status helper covers Connected and Up.
- DMZ verifies by domain prefix or an enabled entry with the same IP.
- UPnP slave 404 reads as absent hardware, not a failure.
- ACL re-reads fresh state before write and warns on HTTP WiFi drift.
- Lab dumps redact by constructor argument position, not substrings.
- Profiles drop the radio standard field; DNS turns optional.
- Verify comparisons normalize MAC, IP, SSID, and numbers.
- Firmware report falls back to a dash, never a guessed version.

### Long session

- Server survives client aborts; busy flags free on finish (or on pre-body abort).
- Speed gauge stops on generation change; body reads time out.
- Timers skip overlapped ticks; availability keeps polling in background.
- Lab scan drops stale generations; debug log caps at 500 lines.
- Profiles cap at 50; availability and speed history save under locks.
- Reboot stops the speed test; label sync skips a focused input.
- Server honors QUIET=1 for error-only logs.

### UX

- Docs use the exact server path, unpack target, and plain wording.
- Options link to the README.
- Public IP failure names Check public IP; empty states name Reload data.
- Version mismatch tells how to restart run.cmd; headings clarified.

## [0.1.3] - 2026-12-28

Transport, storage, and release fixes.

### Transport

- Write handlers stop silently when the tab changes mid-flight; buttons
  disable during the run and re-enable on every exit path.
- Loaders carry a generation guard so a stale tab never overwrites state.
- Reader errors name the cause (`http-*`, `timeout`); offline PCs get a
  plain no-network message without a fetch.
- Bridge passes server error text through; oversized bodies get a JSON
  413; slow POST bodies time out after 10 s.
- WAP CLI runs one command at a time with stale-output checks; Super and
  Speed tabs warn when the server version mismatches.
- Logout times out after 8 s and treats an expired session as logged out.

### Storage

- Availability, profiles, labels, and DNS default ignore corrupt entries.
- Profiles and labels save under a lock with read-back verification;
  concurrent tabs re-render on storage changes.
- DNS default gets a reset link; DDNS password leaves the draft snapshot.
- Profile saves validate before write; bridge failures clear the cached
  server flag after two misses; revoked notification permission clears.
- Snapshots drop on verified success and restore on refresh.

### Release

- Deterministic release zip builder (`scripts/zip.mjs`, stdlib only).
- Extension zip includes `LICENSE`; docs note the one-line build.
- Manifest description lists super-admin; versions stay in sync.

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
- Telnet and Local server measurement need http; the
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

- Custom router addresses skip corrupt entries instead of failing the register.
- Preset addresses are rejected with a hint on the options page.
- Remove failures are reported; install restores custom router addresses.
- Boot checks for Node 18 or newer in `run.cmd` and `server.js`.

## [0.1.0] - 2026-12-28

First extension release. Ports the userscript console to Chromium MV3.

### Added

- MV3 manifest: action popup, options page, service worker, content script
  on six preset gateway addresses, optional hosts for the rest.
- Toolbar popup: extension version, Local server status, open router
  button, links to options and the project site.
- Options page: read-only default addresses, custom router addresses with
  per-site permission grants, server notes.
- Generated icons (16/48/128) via a zero-dependency Node script.

### Changed

- Console runs from the extension package: no userscript manager, no
  loader, no PIN step. Stored `hgconsole-*` settings carry over per
  router origin.
