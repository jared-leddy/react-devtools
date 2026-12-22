---
title: Extension Release Packaging
---

# Extension Release Packaging

The Chrome and Firefox extension release flow is driven by
`scripts/extension-release.mjs`. It updates package and manifest versions,
builds both extension packages, writes ZIP artifacts, and writes SHA-256
checksum files.

## Dry Run

Preview the complete release without changing files or creating artifacts:

```bash
npm run extensions:prepare -- --version 0.1.0 --dry-run
```

Preview one browser target:

```bash
npm run extensions:package -- --target firefox --dry-run
```

## Version Bump

Update Chrome and Firefox package versions and manifests:

```bash
npm run extensions:version -- --version 0.1.0
```

The command keeps these files aligned:

- `packages/devtools-chrome-extension/package.json`
- `packages/devtools-chrome-extension/public/manifest.json`
- `packages/devtools-firefox-extension/package.json`
- `packages/devtools-firefox-extension/public/manifest.json`

## Package Artifacts

Build and package both browser extensions from a clean checkout:

```bash
npm run extensions:package
```

The default output directory is `dist/extensions`. Artifact names use this
convention:

- `react-devtools-chrome-extension-v<version>.zip`
- `react-devtools-chrome-extension-v<version>.zip.sha256`
- `react-devtools-firefox-extension-v<version>.zip`
- `react-devtools-firefox-extension-v<version>.zip.sha256`

When the extension packages are already built, skip the build step:

```bash
npm run extensions:package -- --skip-build
```

## Release Candidates And Publication

A release goes through two manual workflows. Neither makes a stable version tag.

1. **Release candidate** (`release-candidate.yml`, run on a commit that is on
   `main`). It runs the repository's whole gate, then builds and packages once,
   writes the source archive and rebuilds from it to prove the archives are
   identical, and tests **those archives**: Chrome and four Firefox builds
   unpack the packaged zip and run the panel, lifecycle, coexistence and privacy
   suites (Chrome also the screenshot baselines); the Firefox ESR builds install
   the zip as a regular add-on and restart. The last job refuses to continue
   unless every required result passed, then keeps `release-candidate-<sha>`:
   the archives, checksums, source archive, bundle report, changelog, every test
   result, and `candidate.json` naming the commit and each file's SHA-256.
2. **Publish a release candidate** (`publish.yml`). Pick the run id and one
   target. It runs behind the `store-release` environment, which should require
   a reviewer and holds the only store credentials. It re-verifies the kept
   files against `candidate.json`, and then either
    - makes a **draft pre-release** on GitHub of the unsigned candidate files,
      tagged `candidate-c<chrome>-f<firefox>-<sha>`; or
    - signs the Firefox archive with Mozilla (unlisted), and keeps the signed
      file. It refuses while the add-on ID is still the development one.

A GitHub release made here is not store distribution: its text says the files
are unsigned and unreviewed, and Firefox release builds will not install the
unsigned archive. Upload to the Chrome Web Store and to Mozilla's listed channel
is still done by hand from the verified archives in the candidate; the reviewer
for each store gets the source archive and `BUILDING.md`.

Check a downloaded candidate yourself with
`node scripts/release-candidate.mjs verify <directory>`.
