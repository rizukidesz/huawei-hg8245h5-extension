# Contributing

Keep code, strings and documentation in English. Never include credentials, device identifiers, real addresses, captures, backups, private reports or local environment files. Use fictitious fixtures only. Do not use private repositories as test data.

## Offline checks

Use Node 22.12+ (24 or 26 also targeted) for module detection and the standard test runner. There are no extension runtime dependencies.

```sh
node scripts/check.mjs
python tests/browser.py chromium
python tests/browser.py msedge
```

The browser checks require Python Playwright with Chromium installed and, for the second command, Microsoft Edge. Use matching Playwright and browser versions. Run `python -m pip install playwright==1.56.0` and `python -m playwright install chromium` for a new test environment. Installation requires network access. Tests use disposable profiles, synthetic status pages and blocked external browser requests. Chromium uses the MV3 package with a fixture-only host grant and the status port redirected to test port 18746. Edge checks UI behavior with simulated extension APIs. Use `python tests/browser.py chrome` for the same check in installed Chrome. The loopback contract uses only test port 18746. Never test against a real router, attempt sign-in, mutate device state or use production tokens in CI.

The dashboard uses the ordered scripts in `shared/content-files.js`. The final boot module imports shared access and request helpers. Keep the packaged HTML order synchronized. Changes to permissions, page readers, release inventory or versions require tests. The ZIP builder rejects unexpected files in package directories. Keep the console, server, manifest and current release notes aligned. Runtime server status is compared independently from the installed extension.

`node scripts/check.mjs` runs syntax checks, regression tests, two ZIP and metadata builds, byte comparisons and ZIP entry verification. Review the printed SHA-256 values and the diff. `dist/ota.json` is build-only release data. The runtime does not trust remote metadata. The CI workflow has read-only repository access. Configure branch protection separately.

## Before release

Obtain maintainer approval and an independent review of sources, licensed assets and secrets. Verify both browser integrations, real permissions, rollback and approved firmware fixtures. Rebuild from a clean pinned revision with one pinned Node patch version. Verify artifact inventory, hashes and publisher attestations against an independently trusted identity. Keep publication separate, require reviewer approval and use minimal token permissions. This repository does not publish automatically. Never commit generated artifacts or the local audit PDF.
