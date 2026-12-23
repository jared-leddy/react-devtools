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

There are no GitHub workflows, so nothing builds or publishes a release by
itself. Run the gates in `docs/recovery/RELEASE_GATES.md`, package the
extensions as above, and upload the verified archives to the Chrome Web Store
and to Mozilla by hand. The reviewer for each store gets the source archive and
`BUILDING.md`. Firefox release builds will not install the unsigned archive.

Check a downloaded candidate yourself with
`node scripts/release-candidate.mjs verify <directory>`.
