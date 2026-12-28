# HG8245H5 Console (extension)

![version](https://img.shields.io/badge/version-0.1.7-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![mv3](https://img.shields.io/badge/manifest-MV3-orange)

A Chromium extension that replaces the stock web UI of the Huawei HG8245H5
router with a modern dashboard: overview, WiFi, diagnostics plus speed test, advanced, network, system, super-admin, help. Data comes straight from the
router, no cloud account. This is the same console as the userscript edition,
packaged as Manifest V3 so it installs without a userscript manager.

## Install

Manual install, two ways. Both start the same way:

1. Open `chrome://extensions`.
2. Turn on Developer mode (top right).
3. Pick one:
   - **Release zip:** download the extension zip from Releases (plus the
     server zip if you want Telnet and PC-measured speed), unpack it anywhere,
     then use "Load unpacked" and point at the extension folder (the one containing manifest.json).
     The in-browser speed test works without the server.
   - **Source folder:** use "Load unpacked" and point at this repo folder.

The options page opens once after install. Open the router page (for
example, `http://192.168.100.1`) and the console loads automatically.

Not in the Chrome Web Store yet. Publishing needs a paid developer
account, which is not in the budget right now. If you can help with that,
open an issue.

Release zips carry an allowlist only. Extension: `manifest.json` plus
`background/`, `content/`, `icons/`, `options/`, `popup/`, `shared/` (shared origin module),
`LICENSE`. Server: `server/server.js`, `server/run.cmd` (inside a `server/` folder). Build them with
`node scripts/zip.mjs` (deterministic, no dependencies).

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
  192.168.3.1, 10.0.0.1 over http and https); others can be added on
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

The optional Local server started from the userscript edition, without the
static file server, LAN URLs, and loader PIN. It keeps read-only Telnet
(WAP CLI) and a speed test measured from the PC, adds a JSON status
probe on `/`, still binds to loopback only, and refuses to boot below
Node 18. It is in the `server` folder. Double-click `run.cmd` (Node
18 or newer required, once per boot) and keep its window open while you use
those features.

Set `QUIET=1` to silence the server log except errors. The port is fixed at `18745`. The popup pings `http://127.0.0.1:18745/`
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
- Three features access the internet. The speed test measures download
  on Cloudflare with jsDelivr as a fallback and upload on Cloudflare only
  (`speed.cloudflare.com`), and only when started. Ping uses jsDelivr as a
  fallback too. On boot (and whenever the overview needs it) the
  console looks up the public IP via `ipapi.co` with ipify (`api.ipify.org`) fallback
  to show it next to the WAN IP; the Re-check button repeats it. The
  About tab asks `api.github.com` for the latest release tag to show an
  update banner. Those services see the public IP, but no router data
  is sent.

## Roadmap

- [ ] Chrome Web Store release (blocked on the developer fee, see Install).
- [ ] Firefox port, if the scripting API gap stays small.
- [ ] More preset gateway addresses for common Huawei defaults.
- [x] About tab version notice when a new release is published.

Will not do: cloud accounts, analytics, or write-capable Telnet. The bridge
stays read-only by design.

## Contributing

Outside contributions are welcome, from typo fixes to new firmware
coverage. The full guide is in `CONTRIBUTING.md`. Short version: fork,
branch, keep strings and comments English, keep the manifest, console,
and server versions in sync, run `node --check` on every JS file, and
never commit secrets, serial numbers, or LAN captures.

## Changelog

All notable changes live in `CHANGELOG.md`. Latest release: 0.1.7.

## File map

- `manifest.json`: MV3 manifest (action, options, background, permissions).
- `content/console.js`: the console, ported from the userscript.
- `background/service-worker.js`: install onboarding, custom origin restore.
- `popup/`: toolbar popup (version, server status, open router).
- `options/`: options page (custom router addresses, server notes).
- `server/`: local bridge (`server.js`, `run.cmd`).
- `icons/`: extension icons, generated by `scripts/icon.mjs`.
- `scripts/zip.mjs`: deterministic release zip builder (output in `dist/`, never committed).
- `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`: docs.

## Server endpoints

`server.js` serves one JSON status probe plus two JSON bridges (POST):

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET | `/` | Status probe (JSON `{ok, version}`) |
| POST | `/telnet` | Read-only Telnet bridge (`display …` commands only; settles 4 s, output cut at 64,000 characters) |
| POST | `/speed` | Speed test (`probe`, `down`, `up`) measured from the PC |

Any other path returns 404. Only one Telnet and one speed test run at a
time (extra calls get 429).

## Attribution

Protocols were mapped from open-source research. The full list is inside
the console (Help > Attribution).
