<p align="center"><img src="icons/icon128.png" width="64" height="64" alt="HG8245H5 Console icon"></p>

# HG8245H5 Console

**0.4.1 · Unreleased security review build**

A read-only Manifest V3 dashboard for owners of the Huawei HG8245H5. It opens in a separate extension tab and leaves the original router interface intact. No cloud account or local server is required.

## Set up

1. Stop any older bridge with Ctrl+C. Close old console tabs and reload router pages after updating the extension. Old installations remain active until stopped.
2. Use a reviewed checkout. With Node 22.12+ run `node scripts/check.mjs` and unpack the extension ZIP from `dist/` into a clean directory. In your browser's extension manager, enable developer mode and load that directory unpacked.
3. In Options, approve your own router's exact address. Use HTTPS with a trusted certificate when supported. Only canonical private IPv4 addresses on default HTTP or HTTPS ports are accepted. A suggested address grants nothing. Browser host permissions can cover other ports on the same host. The dashboard uses only the approved default port.
4. Choose the router in the popup. Use **Open router sign-in** to sign in through the official interface, then **Open read-only dashboard**. If the device reports a lockout, wait. The extension never enters credentials or retries sign-in.
5. Click **Reload data** for a new sample. Overview refreshes while visible. Use Ctrl+K to find pages. Close the dashboard and sign out through the router when finished. Remove the site in Options to revoke access. Review the browser's site permissions if revocation fails.

The only recognized device-info tuple is **HG8245H5 / V5R019C00S105**, the project's reference firmware. This check can detect accidental mismatches. A malicious page can forge the same strings. Only approve a device you trust. Other models or releases, unreadable responses and denied permissions cannot enable control operations. Use the official UI when the dashboard does not recognize the device or session.

## What works in this build

- Overview shows devices, labels, search, filters, WAN status and a short in-memory availability history. WiFi shows radios, packet statistics and associated devices. Diagnostics offers status checks, WPS and Telnet indicators and an optional browser speed test.
- Advanced, Network and System show available status data including DHCP, port mappings, firewall, optics, Ethernet, provisioning and VoIP. The router enforces access. A limited session may leave fields unknown. A partial sample identifies unreadable sources. A stale sample is historical.
- Help previews a small allow-listed JSON report. Inspect it before copying or downloading. There is no raw log, device dump, password, configuration or unredacted export.
- Network → Profiles accepts local JSON plans up to 64 KiB and 50 profiles. Example:

```json
{"v":1,"profiles":[{"name":"Office","at":1,"firewall":{"level":"High"}}]}
```

Names are case-insensitive keys. Conflicts never overwrite stored entries. Plans are for comparison only. Wireless settings without a verified regulatory table are rejected. Unknown reservations prevent a complete conflict assessment. Use the official firmware interface for all changes, backups, recovery, DDNS and account management. Consult the ISP before changing provisioned services.

## Privacy and permissions

- No page injection, automatic public IP service, remote code, release download, or background bridge probe. The extension requests storage for approved sites and local preferences. The scripting permission removes the legacy persistent registration during migration. New site access is optional.
- Router pages are read with the existing browser session. The device list, active leases and provisioning status use the existing empty-body POST readers. Other reads use GET. Redirects are rejected. HTTP exposes requests, session data and responses to the network. No automatic downgrade occurs.
- Browser restrictions on local network access, cookies, redirects or certificates may prevent a session from working. Check site permissions and the original interface. Do not weaken browser protections. Router data such as names, IPs and MAC addresses is visible within your dashboard. Do not share screenshots containing that data.
- Device labels and plans are saved per origin in extension storage. Clear them in Help before removing a router. The theme belongs to the extension. Legacy router-origin storage is neither imported nor erased. Clear the old site's data in browser settings if appropriate, which can sign you out.
- The optional speed test contacts Cloudflare only after confirmation. It requests 8 MB down and sends 1 MB up, plus overhead. It reports browser performance, including network latency. Allow for transport buffering and headers when estimating metered usage. Stop, hide the dashboard or change tabs to cancel. Cloudflare sees your public IP. Opening links is also an explicit external action.

## Optional local status check

Node 22 or later is required for the standalone server. With a reviewed local copy, run `node server/server.js` in an interactive terminal or use `server/run.cmd` on Windows. In Options expand **Optional local server diagnostic**. Enter the extension ID at the terminal, then enter the temporary private token in Options. Check the version and protocol. The token stays in memory and expires after ten minutes. Treat terminal output and clipboard contents as private. Use Ctrl+C to stop immediately.

The service listens only on 127.0.0.1 port 18745 and accepts only authenticated POST /status from the paired extension origin, plus restricted CORS preflight. It cannot reach the router or the internet. There is no Telnet, server speed relay, update endpoint or staged-file promotion. A local process with access to the terminal or browser profile is outside the threat model. Never enter a router password here. A reported version cannot establish publisher authenticity.

## Compatibility and recovery

| Area | Scope |
| --- | --- |
| Browser | Chromium MV3, manifest minimum 116. Synthetic Chromium extension smoke and Edge page smoke are described in [CONTRIBUTING.md](CONTRIBUTING.md). |
| Firmware | Reference parser fixtures only. Live session, radio and ISP variants remain unverified. |
| Windows | Interactive launcher and Node console. Use a supported patched Node runtime. |
| Other systems | Node CLI. No OS service or automatic startup. |

For manual recovery, stop the bridge and disable the extension. The router's official interface is independent. Keep a previously reviewed version in a separate directory. Verify publisher identity, signature or attestation and immutable revision before switching. Replace complete directories together, never individual executable files. Do not run old staged files or restore the unsafe legacy bridge. If no trusted copy exists, leave it off. This build does not implement a signed installer or automatic rollback.

See [audit status](AUDIT.md), [security reporting](SECURITY.md), [contributing](CONTRIBUTING.md) and [changelog](CHANGELOG.md). Historical release notes describe superseded behavior. Reference acknowledgments are in Help → Attribution. Copyright Rizki Fadhilah (rizukidesz), MIT.
