# Contributing

Thanks for helping. This project welcomes outside contributions, from typo
fixes to new firmware coverage. The roadmap in `README.md` marks good first
issues.

## Ground rules

- English everywhere: UI strings, code comments, commit messages, issues.
- MV3 allows no remote code: no external scripts, no dynamic `eval`, no
  fetching executable code. Fetched data (speed test, IP lookup, release
  check, ota.json) stays data.
- `content/*.js` uses `var`, `function`, no modules (async/await and Web APIs allowed) to match the userscript it ports. Extension pages use modern JS.
- Keep versions in sync: `manifest.json`, `CONSOLE_VER` in
  `content/constants.js`, and `VERSION` in `server/server.js`
  always carry the same number.
- Icons are generated: edit `scripts/icon.mjs`, rerun it, commit the PNGs.
- No dependencies in the repo. Test harnesses live outside the repo and
  are deleted after they pass.
- Never commit secrets: no serial numbers, password hashes, passwords, LAN
  captures, or unit notes. Bug reports must redact them too.

## Content modules

The console is 13 classic scripts in `content/`, loaded in numeric order
into one shared global scope (the extension isolated world). No imports
between them, no build step.

- Load order follows `shared/content-files.js` and `manifest.json`.
  Never reorder by renaming; scope is shared, so order is behavior.
- One shared scope means: no top-level `return`, no IIFE wrapper, no
  duplicate top-level names. New code goes in the module that owns its
  neighbors, appended in a sensible spot, never in a new file unless the
  list below grows with it.
- Each file starts with a 2-line header (module name plus order note)
  and `'use strict';`, then verbatim console code.
- The file list lives in `shared/content-files.js`, imported by the
  options page, the service worker, and `scripts/zip.mjs`. `manifest.json`
  keeps an equal copy because static JSON cannot import. All four must match.
- After touching any module: run `node --check` on every JS file, then
  run the concat check (join the 13 bodies in manifest order, strip the
  3 header lines per file, diff against the expected body). A clean
  refactor diff shows only intended lines.

## Release zips

Extension zip: `manifest.json` plus `background/`, `content/` (the 13 module
files), `icons/`, `options/`, `popup/`, `shared/`, `LICENSE`. Server:
`server/server.js`, `server/run.cmd` (inside a `server/` folder). Nothing else
ships. Build them with `node scripts/zip.mjs`, which refuses to build when
the manifest file list differs from `shared/content-files.js`. Before tagging
a release, run `node scripts/ota.mjs` and upload the resulting `dist/ota.json`
as a release asset next to the two zips. The console fetches it from the
latest release for the About notices board and suggested addresses.

OTA data rules: `ota.json` holds data only, never code. Keep notices in
`ota-notices.json` (at most 5, each with `id`, `text` up to 140 chars, and an
optional http/https `url`); the builder rejects anything else. The console
validates the file strictly (`v` must be 1, presets must be private LAN
origins) and ignores a bad file silently. Never add executable content to
this path: no scripts, no HTML, no URLs outside http/https.

## Workflow

1. Fork and branch from `main`.
2. Make the smallest change that fixes the issue. Match surrounding style.
3. After touching the console, run the concat check: the 13 module bodies
   joined in manifest order must equal the expected body except intended
   lines. (The port has diverged from the userscript through seven fix
   rounds, so the old line-match rule no longer applies.)
4. Run `node --check` on every JS file you touched.
5. Open a pull request describing what changed, why, and how you tested it.

## Pull request checklist

- [ ] Strings and comments in English.
- [ ] `node --check` passes on all touched JS files.
- [ ] Manifest, console, and server versions match (if any changed).
- [ ] Icons regenerated and committed (if the icon script changed).
- [ ] No secrets, captures, or temp files included.
- [ ] `CHANGELOG.md` updated under Unreleased.

## Reporting bugs

Include the extension version, browser version, router firmware, steps,
and what you expected. Paste messages as text, never screenshots of
passwords. Confirm the issue on the reference firmware when you can.

## Security issues

This is a router admin tool, so report vulnerabilities as a GitHub issue
with the word SECURITY in the title and no exploit against hardware you
do not own. Do not publish router passwords or working intrusion steps.

## License

Contributions are accepted under the MIT license in `LICENSE`.
