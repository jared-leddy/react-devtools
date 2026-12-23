# Release UAT

Nothing records these results for you: run the suites by hand (see
`docs/recovery/RELEASE_GATES.md`) and keep the output with your own notes. This
document is for what only the owner can do.

## Automated, run by hand

- Chrome: panel, lifecycle, coexistence (stand-in for the official extension), privacy, visual.
- Firefox 128, 140, 153 (ESR) and 162: panel, lifecycle, coexistence, privacy.
- Firefox 128, 140, 153: `persistence`, which now runs the package lifecycle on a
  regular (non-temporary) install: install the previous version, restart,
  update in place to the candidate, restart, uninstall, restart and confirm it is gone.
  Release Firefox (162) refuses unsigned archives, so this runs on ESR.

## Not automatable here

- Chrome only loads unpacked extensions under automation; install, update and
  uninstall from the Chrome Web Store has to be walked through by hand.
- The suites use a stand-in that runs the official hook installer, not the
  real store extension. Install the real official React DevTools in both
  orders and compare.
- Store review, Mozilla signing, and real users installing the approved files.

## Procedure

1. Start from a clean checkout of the candidate commit; `npm run release:reproduce`.
2. Package the extensions (`npm run extensions:package`) and run the suites above against that build (`REACT_DEVTOOLS_STORE_BUILD=1`).
3. Fresh browser profiles. Load the packaged archives, not a local build.
4. Walk the target app and the fixture matrix by hand.
5. Look at each image in `scripts/extension-e2e/baselines/`.
6. Only then upload to the stores.
