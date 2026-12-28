# Contributing

Thanks for helping. This project welcomes outside contributions, from typo
fixes to new firmware coverage. The roadmap in `README.md` marks good first
issues.

## Ground rules

- English everywhere: UI strings, code comments, commit messages, issues.
- MV3 allows no remote code: no external scripts, no dynamic `eval`, no
  fetching executable code. Fetched data (speed test, IP lookup) stays
  data.
- `content/console.js` uses `var`, `function`, no modules (async/await and Web APIs allowed) to match the userscript it ports. Extension pages use modern JS.
- Keep versions in sync: `manifest.json`, `CONSOLE_VER` in
  `content/console.js`, and `VERSION` in `server/server.js`
  always carry the same number.
- Icons are generated: edit `scripts/icon.mjs`, rerun it, commit the PNGs.
- No dependencies in the repo. Test harnesses live outside the repo and
  are deleted after they pass.
- Never commit secrets: no serial numbers, password hashes, passwords, LAN
  captures, or unit notes. Bug reports must redact them too.

## Release zips

Extension zip: `manifest.json` plus `background/`, `content/`, `icons/`,
`options/`, `popup/`, `shared/`, `LICENSE`. Server: `server/server.js`, `server/run.cmd` (inside a `server/` folder). Nothing else ships. Build them with `node scripts/zip.mjs`.

## Workflow

1. Fork and branch from `main`.
2. Make the smallest change that fixes the issue. Match surrounding style.
3. After touching the console, confirm the port still matches the
   userscript source apart from the header, `CONSOLE_VER`, `checkRelease`,
   `checkServerVer`, and `paletteLastFocus`; beyond that it matches.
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
