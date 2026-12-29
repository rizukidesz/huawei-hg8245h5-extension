<p align="center"><img src="icons/icon128.png" width="64" height="64" alt="HG8245H5 Console icon"></p>

<h1 align="center">HG8245H5 Console</h1>

<p align="center">A Chromium extension that replaces the Stock UI of the Huawei HG8245H5 router with a modern dashboard.</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.4.0-blue" alt="version 0.4.0">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="license MIT">
  <img src="https://img.shields.io/badge/manifest-MV3-orange" alt="manifest V3">
  <img src="https://img.shields.io/badge/Chrome-116+-yellowgreen" alt="Chrome 116 or newer">
  <img src="https://img.shields.io/badge/Node-18+-yellowgreen" alt="Node 18 or newer">
</p>

Overview, WiFi, Diagnostics plus Speed test, Advanced, Network, System,
Super-admin, Help. Data comes straight from the router, no cloud account.
This is the same console as the userscript edition, packaged as Manifest V3
so it installs without a userscript manager.

## Stats

Every number below is measured from this repo, not estimated.

| Fact | Count | How to verify |
| ---- | ----- | ------------- |
| Content modules | 13 files, 7,687 lines | `wc -l` over the 13 files in the module map |
| Tabs and subpages | 8 tabs, 47 subpages | `TABS` and `SUBS` in `content/constants.js` |
| Fix history | 149 entries across 11 releases | Bullets counted in `CHANGELOG.md` |
| Router coverage | 6 preset gateways over `http` and `https`, up to 50 custom origins | `PRESETS` in `shared/origin-check.js`, cap in `options/options.js` |
| Server endpoints | 4 (`GET /`, `POST /telnet`, `POST /speed`, `POST /update`) | Route table in `server/server.js` |
| Dependencies | 0 | No package.json, no vendored code |

## Architecture

```mermaid
flowchart TB
    subgraph ROUTER["Router gateway page"]
        ASP["ASP status pages"]
        CGI["set.cgi write endpoint"]
    end
    subgraph EXT["Extension, Manifest V3"]
        CS["Content scripts, in load order<br>constants to boot"]
        POP["Toolbar popup<br>version, server status, open router"]
        OPT["Options page<br>custom router addresses"]
        SW["Service worker<br>onboard on install, restore on start"]
    end
    subgraph PC["This PC, loopback only"]
        SRV["Local server on port 18745<br>status probe, Telnet bridge, PC speed test"]
    end
    subgraph NET["Internet, only when used"]
        SPD["Cloudflare and jsDelivr<br>speed test"]
        IP["ipapi.co with ipify fallback<br>public IP lookup"]
        GH["api.github.com<br>release check"]
    end
    ASP --> CS
    CS --> CGI
    OPT & SW -.-> CS
    CS --> SRV
    POP --> SRV
    CS --> SPD
    CS --> IP
    CS --> GH
```

The console runs on the router page itself, so it reads router pages and
posts writes with the same session the browser already has. The service
worker does no polling. It only opens the options page after install and
re-registers custom addresses when the browser starts.

## Module map

The console loads as plain classic scripts in one shared scope, in this
order. There are no imports between them and no build step.

| File | Contents | Lines |
| ---- | -------- | ----- |
| `content/constants.js` | Page paths, config nodes, storage keys, tabs, presets, attributions | 133 |
| `content/parsers.js` | String and JS arg utils, ASP page parsers, config XML helpers | 854 |
| `content/crypto-net.js` | sha256, AES, HW decrypt, CRC, audit, session, fetch layer, login | 507 |
| `content/writers.js` | Router write calls, JSON storage, locks, capture, path probes | 489 |
| `content/ui-base.js` | Icons, theme, CSS, formatters, validators, shared state, HTML helpers | 416 |
| `content/tabs.js` | Per-tab pages, QR, role, server and release checks, Telnet bridge, update staging, OTA data | 1153 |
| `content/shell.js` | Render, bindings, tab and subpage switch, gauges, loaders | 509 |
| `content/handlers.js` | Save handlers, availability, snapshots, history, debug log | 871 |
| `content/lab.js` | Lab endpoint probe, redaction, DNS origin reset | 455 |
| `content/config-tools.js` | WAN forwards, accounts, profiles, crack, config analysis | 1085 |
| `content/speed-views.js` | Speed test, reboot, loading and sign-in views | 569 |
| `content/app.js` | Device merge, boot, notifications, palette, pill, CSS inject | 495 |
| `content/boot.js` | Settings migrate, start, console boot call | 151 |

`CONSOLE_VER` lives in `content/constants.js`. The file list lives in
`shared/content-files.js`; `manifest.json` keeps an equal copy because
static JSON cannot import.

## Install

Manual install, two ways. Both start the same way:

1. Open `chrome://extensions`.
2. Turn on Developer mode (top right).
3. Pick one:
   - **Release zip:** download the extension zip from [Releases](https://github.com/rizukidesz/huawei-hg8245h5-extension/releases) (plus the
     server zip if you want Telnet and PC-measured speed), unpack it anywhere,
     then use "Load unpacked" and point at the extension folder (the one containing manifest.json).
     The in-browser speed test works without the server.
   - **Source folder:** use "Load unpacked" and point at this repo folder.

The options page opens once after install. Open the router page (for
example, `http://192.168.100.1`) and the console loads automatically.

Not in the Chrome Web Store yet. Publishing needs a paid developer
account, which is not in the budget right now. If you can help with that,
open an [issue](https://github.com/rizukidesz/huawei-hg8245h5-extension/issues).

Release zips carry an allowlist only. Extension: `manifest.json` plus
`background/`, `content/` (the 13 module files), `icons/`, `options/`,
`popup/`, `shared/`, `LICENSE`. Server: `server/server.js`, `server/run.cmd`
(inside a `server/` folder). Build them with `node scripts/zip.mjs`
(deterministic, no dependencies). Each release also ships `ota.json`
(built by `node scripts/ota.mjs`), the notices and suggested-address data file.

## Update flow

The extension is not in the Chrome Web Store (see Install), so updates need
three manual steps. Nothing updates itself, and the extension never fetches
or runs remote code. It only reads release data (JSON) from GitHub.

1. Get the new files. The popup and Help > About show a banner when a newer
   release exists. Download the extension zip from the Releases page. For the
   server, open Help > About and choose Stage server update, which downloads
   the server zip and holds it as `server.js.new` plus `run.cmd.new`.
2. Reload the extension. Open `chrome://extensions` and press Reload on
   HG8245H5 Console. An unpacked extension cannot replace itself, so this
   click stays manual.
3. Restart the server. Stop `run.cmd` (Ctrl+C), then double-click it again.
   On boot it swaps in the staged files and prints
   `Updated server to staged version.`

Automatic: the release check, the server download, the zip verification
(entries must be exactly `server.js` and `run.cmd`, capped at 1 MB), the
staging write, and the boot swap. Manual: the download click, the extension
Reload, and the `run.cmd` restart. The console also fetches `ota.json` from
the latest release once per session (cached 24 hours) for the About notices
board and the options suggested addresses; that file holds data only, and a
bad file is ignored silently.

## Extension vs userscript

Same console, different shell:

- No loader and no PIN step. The code ships inside the extension, so there
  is nothing to verify at load time.
- No userscript manager needed.
- Settings carry over. The console keeps its `hgconsole-*` keys in the
  origin localStorage, so a router origin that already ran the userscript keeps its
  theme, tab, labels, and history under the extension.
  Uninstall does not delete origin data. Use Reset saved data in Help > About to delete it.
- Router coverage: six preset gateway addresses work out of the
  box (192.168.100.1, 192.168.18.1, 192.168.1.1, 192.168.0.1,
  192.168.3.1, 10.0.0.1 over `http` and `https`); others can be added on
  the options page.

## Permissions

Each requested permission has one job:

| Permission | Why |
| ---------- | --- |
| `storage` | Remembers custom router addresses. |
| `scripting` | Runs the console on router addresses added through the options page. |
| Host `http://127.0.0.1:18745/*` | Pings the optional Local server so the popup can show its status. |
| Content script on 6 preset gateways | Injects the console on the default router addresses. |
| Optional hosts `http://*/*`, `https://*/*` | Asks only per site, when a router outside the default list is added. |

No remote code, no analytics, no always-on background work. The service
worker only opens the options page on install and re-registers custom
origins on browser start.

## Options

The options page lists the default addresses (read-only) and the custom
origins stored in `chrome.storage.local`. To add a router outside the
defaults, type its address and choose Add this site, which asks the browser
for permission once for that site. Then the console runs there like on the
defaults. Removing an origin unregisters it and drops the permission.

## Server

The optional Local server was carried over from the userscript edition, without the
static file server, LAN URLs, and loader PIN. It keeps read-only Telnet
(WAP CLI) and a speed test measured from the PC, adds a JSON status
probe on `/`, still binds to loopback only, and refuses to boot below
Node 18. It is in the `server` folder. Double-click `run.cmd` (Node
18 or newer required, once per boot) and keep its window open while you use
those features.

Set `QUIET=1` to silence the server log except errors. The port is fixed at `18745`. `HGCONSOLE_PORT` overrides the port for tests only; the popup and console always use 18745. The popup pings `http://127.0.0.1:18745/`
and treats it as running only when the JSON reply has {"ok": true} and a
matching version; anything else means the server is down or another program.
Telnet and Local server measurement need http; the in-browser
speed test also runs on https. POST endpoints keep their JSON plus origin
checks, and content scripts pass them like the userscript does because
they run on the router origin.

## Security

- The Telnet bridge accepts `display` commands only, a strict pattern
  (display plus 1-60 safe characters), and one call at a time. It cannot
  change router settings.
- The server only connects to private router addresses. A public host in a
  request falls back to the default router address.
- The server binds to loopback only (`127.0.0.1`), so only this PC can
  reach it. The Telnet bridge still needs the root password on every
  call, and the console never stores that password. After 5 wrong
  passwords the bridge locks for 10 minutes.
- Decrypted config output contains plaintext passwords. Do not share it in
  chats or on the web.
- This is a router admin tool. Use it only on hardware you own. A wrong
  setting can drop the internet or lock the router.

## Privacy

- Credentials and router data stay between the browser, the router, and
  (when used) the Local server on your own PC.
- Four features access the internet. The speed test measures download
  on Cloudflare with jsDelivr as a fallback and upload on Cloudflare only
  (`speed.cloudflare.com`), and only when started. Ping uses jsDelivr as a
  fallback too. On boot (and whenever the overview needs it) the
  console looks up the public IP via `ipapi.co` with ipify (`api.ipify.org`) fallback
  to show it next to the WAN IP; the Re-check button repeats it. The
  About tab asks `api.github.com` for the latest release tag to show an
  update banner, and fetches `ota.json` from the latest release (cached
  24 hours) for the notices board and suggested addresses. Those services
  see the public IP, but no router data is sent.

## Roadmap

- [ ] Chrome Web Store release (blocked on the developer fee, see Install).
- [ ] Firefox port, if the scripting API gap stays small.
- [ ] More preset gateway addresses for common Huawei defaults.
- [x] About tab version notice when a new release is published (shipped in 0.1.1).

Will not do: cloud accounts, analytics, or write-capable Telnet. The bridge
stays read-only by design.

## Contributing

Outside contributions are welcome, from typo fixes to new firmware
coverage. The full guide is in `CONTRIBUTING.md`. Short version: fork,
branch, keep strings and comments English, keep the manifest, console,
and server versions in sync, run `node --check` on every JS file, and
never commit secrets, serial numbers, or LAN captures.

## Changelog

All notable changes live in `CHANGELOG.md`. Latest release: 0.4.0.

## File map

- `manifest.json`: MV3 manifest (action, options, background, permissions, content script order).
- `content/`: the console as 13 classic scripts (see the module map).
- `shared/content-files.js`: single source for the content script file list.
- `shared/origin-check.js`: shared preset and private-host checks.
- `shared/ota-check.js`: ota.json validation plus address suggestions.
- `background/service-worker.js`: install onboarding, custom origin restore.
- `popup/`: toolbar popup (version, server status, open router).
- `options/`: options page (custom router addresses, server notes).
- `server/`: local bridge (`server.js`, `run.cmd`).
- `icons/`: extension icons, generated by `scripts/icon.mjs`.
- `scripts/`: `zip.mjs` builder, `ota.mjs` data builder, `icon.mjs` generator, `crc.mjs` helper (output in `dist/`, never committed).
- `ota-notices.json`: release notice source (at most 5, built into `ota.json`).
- `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`: docs.

## Server endpoints

`server.js` serves one JSON status probe plus three JSON bridges (POST):

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET | `/` | Status probe (JSON `{ok, version}`) |
| POST | `/telnet` | Read-only Telnet bridge (`display ...` commands only; settles 4 s, output cut at 64,000 characters) |
| POST | `/speed` | Speed test (`probe`, `down`, `up`) measured from the PC |
| POST | `/update` | Release check (`check`) plus server staging (`apply`; writes `*.new` files, applied on the next `run.cmd` boot) |

Any other path returns 404. Only one Telnet, speed test, or update runs at
a time (extra calls get 429).

## Attribution

Protocols were mapped from open-source research. The full list is inside
the console (Help > Attribution) and in `content/constants.js`.

## Author

By Rizki Fadhilah ([rizukidesz](https://github.com/rizukidesz)). Project: [rizukidesz/huawei-hg8245h5-extension](https://github.com/rizukidesz/huawei-hg8245h5-extension). License: MIT, see `LICENSE`.
