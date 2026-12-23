# Building the browser extensions from source

This is what an add-on reviewer needs to rebuild the Chrome and Firefox
extensions from the source archive and get the same files.

## Requirements

- Node.js as pinned in `.nvmrc` (24.16.0).
- npm as pinned in `package.json`'s `packageManager` field (11.13.0):
  `npm install --global npm@11.13.0`.
- macOS or Linux. Nothing else is needed; the build makes no network request
  except to install the packages in `package-lock.json`.

## Steps

```
npm ci
npm run build
npm run extensions:package -- --skip-build
```

`npm ci` installs exactly what `package-lock.json` records. `npm run build`
compiles every package with Vite and Tailwind CSS. `extensions:package` copies
what a store receives into:

```
dist/extensions/firefox/                                   unpacked Firefox build
dist/extensions/chrome/                                    unpacked Chrome build
dist/extensions/react-devtools-firefox-extension-v<version>.zip   (+ .sha256)
dist/extensions/react-devtools-chrome-extension-v<version>.zip    (+ .sha256)
```

The archives contain no timestamps, so rebuilding from the same source gives
the same bytes. `npm run release:reproduce` does this check: it unpacks the
source archive on its own, builds it, and compares the archives it gets with
the ones it built from the repository.

## What is in the archive and where it comes from

- `packages/devtools-firefox-extension` and `packages/devtools-chrome-extension`
  hold each extension's manifest (`public/manifest.json`) and entry points.
- `packages/devtools-client` and `packages/devtools-ui` hold the DevTools panel.
  Its layout follows the Vue DevTools extension, which it was ported from. The
  Vue DevTools source is no longer in the repository; its MIT licence is kept in
  `scripts/licenses/Vue-DevTools-MIT.txt` and shipped in `THIRD_PARTY_NOTICES.txt`.
- The page hook is the official React DevTools browser hook, pinned and
  checksummed in `vendor/react-devtools-hook/8.0.1/` (see `scripts/official-hook.mjs`).
- Fonts and icon sets are installed from npm and bundled at build time; the
  extension makes no request for them.
- `THIRD_PARTY_NOTICES.txt` in each build is generated from the installed
  packages by `scripts/third-party-notices.mjs`.

## Versions

The two extensions are versioned on their own (see each package's
`package.json`; the manifest must match). `CHANGELOG.md`'s newest section names
the Chrome and Firefox versions it covers.
