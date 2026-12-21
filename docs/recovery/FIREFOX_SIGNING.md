# R34: Firefox identity, consent and signing

## What is decided in the repository

| Item             | Value                                                    | Evidence                                                                           |
| ---------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Manifest version | 2 (unchanged)                                            | Nothing in Firefox or AMO requires MV3 today; the full Firefox suites pass on MV2. |
| Minimum Firefox  | 128.0                                                    | The three suites pass on 128.14.0 ESR, the oldest build tested.                    |
| Tested range     | 128.14.0 ESR, 140.17.0 ESR, 153.9.0 ESR, 162.0.2 release | Panel, lifecycle and coexistence suites, per version                               |
| Data collection  | `data_collection_permissions.required: ["none"]`         | See below                                                                          |
| Permissions      | none; no host permissions                                | R33 manifest audit                                                                 |
| Connections      | CSP `connect-src 'self'`                                 | Manifest, plus the external-request check                                          |

Firefox 128 to 139 ignore `data_collection_permissions`; Mozilla's linter reports that as two accepted warnings
(`KEY_FIREFOX_UNSUPPORTED_BY_MIN_VERSION` and the Android variant). Raising the minimum to 140 would remove them,
and cost every user of ESR 128 and earlier for no behavior change.

**Why "none" is true.** The extension has no permissions that reach pages beyond its content scripts, its CSP allows
connections only to itself, and `npm run firefox:lint` fails if any built script uses `XMLHttpRequest`, `sendBeacon`,
`WebSocket`, `EventSource` or `fetch(` (the one `fetch(` allowed is Vite's same-origin module preload polyfill). The
page data the extension reads (component trees, props, hooks) goes from the inspected page to the DevTools panel on the
same device and is not stored.

## What needs the owner

- **Durable add-on ID.** `react-devtools@local.dev` is a development ID. Changing it after a first signed release
  makes Firefox treat the add-on as a different one, so it has to be chosen once. The signing command refuses to run
  while the ID is the development one. The ID is read from the manifest everywhere (the end-to-end drivers included),
  so changing it is one edit in `packages/devtools-firefox-extension/public/manifest.json` and one in its manifest test.
- **AMO account and API credentials** (`WEB_EXT_API_KEY`, `WEB_EXT_API_SECRET`, from addons.mozilla.org's developer
  hub). They are read from the environment and never written anywhere.
- **Channel.** `unlisted` returns a signed archive to install yourself; `listed` creates the public listing (listing
  details are R36).
- **Lockfile.** `package-lock.json` is in `.gitignore`. A source submission has to be rebuildable from a lockfile, so
  `firefox:source` includes the local one and fails if it is missing. Committing it is R35's decision.

## Commands

```
npm run extensions:package        # the store build and archive
npm run firefox:lint              # Mozilla's add-on linter plus the network API check
npm run firefox:source -- --verify # source archive; unpacks it, installs from the lockfile, rebuilds and compares
npm run firefox:sign -- --channel=unlisted --source-archive=dist/extensions/react-devtools-firefox-source-v<version>.zip
npm run test:extension-persistence:firefox  # install the archive as a regular add-on, restart, check it is still there
```

`firefox:sign` stops before it contacts Mozilla if the ID is still the development ID or either credential is
missing.

## Verification and its limits

- Source archive rebuilt in a clean directory from `npm ci`: all files of the store build matched byte for byte.
- Install-and-restart: the archive is installed non-temporarily, Firefox is quit and started again on the same
  profile, and the add-on has to be active and not temporary. Run on Firefox ESR 128, 140 and 153 (Linux) and Firefox
  Developer Edition (macOS). The same check with signing required refuses the unsigned archive
  (`ERROR_SIGNEDSTATE_REQUIRED`), so it does distinguish the two.
- **Not verified:** a signed archive in release Firefox. Release Firefox only accepts a signed archive, and signing
  needs the owner's AMO account and ID. After signing, run
  `npm run test:extension-persistence:firefox -- <signed.xpi> --require-signed` in a Firefox that enforces signing, and
  install the file by hand in a normal profile.
