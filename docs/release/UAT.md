# Release candidate UAT

The tooling runs the browser suites and records them in `candidate.json`. This
document is for what only the owner can do. Generate the sheet for a candidate:

    node scripts/release-candidate.mjs sheet <candidate-dir> > evidence-sheet.md

The sheet lists every automated result (and says `MISSING` for any absent one),
then the owner checks, then a sign-off block. Tooling never ticks an owner row
or fills the sign-off.

## Automated, per candidate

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
2. Dispatch the `release-candidate` workflow; download the `candidate` artifact and run `verify`.
3. Fresh browser profiles. Load the archives from the candidate, not a local build.
4. Work down the owner rows on the sheet against the target app and fixture matrix.
5. Review each image in `scripts/extension-e2e/baselines/` and set `approvedBy` in `approval.json` yourself.
6. Fill in the sign-off block. Only then dispatch `publish`.
