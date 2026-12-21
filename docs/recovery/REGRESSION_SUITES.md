# R31: visual, lifecycle and coexistence regression suites

All three load the built extension (`npx turbo build` first), share
`scripts/extension-e2e/harness.mjs`, never skip, and write `result.json` and
screenshots to `artifacts/extension-<suite>-<browser>/`.

| Suite       | Chrome                               | Firefox                                      |
| ----------- | ------------------------------------ | -------------------------------------------- |
| Lifecycle   | `npm run test:extension-lifecycle`   | `npm run test:extension-lifecycle:firefox`   |
| Coexistence | `npm run test:extension-coexistence` | `npm run test:extension-coexistence:firefox` |
| Visual      | `npm run test:extension-visual`      | none                                         |

## Lifecycle

Fixture: `docs/recovery/r08/serve-fixture.mjs` on port 9057. It proves two roots
and a portal; picking into a portal; a React app that renders late; a child frame
never taking over the panel; hot reload keeping the selection and state; a root
unmounting and returning; a background restart; back and forward; a restricted
page; messages replayed from an old document being ignored; closing one of two
tabs; and no errors.

## Coexistence

The official React DevTools cannot be scripted into these runs, so a stand-in
extension is generated from the vendored official hook
(`vendor/react-devtools-hook/8.0.1`). Both hook orders are checked: ours first
(`our-bootstrap`) and the other first (`existing-hook`). In both, the panel
reads the right names and live values, the picker works and nothing throws.

No browser lets an install choose which extension's content script runs first,
so the stand-in fixes the order by when it injects (`document_start` or
`document_end`) and retries with a new extension id, up to ten times.

### Manual check with the real extension

Not yet run against this panel. The evidence under `r10/` predates the port.
Do this in each browser, with both extensions enabled, before a release:

1. Load this extension and the official React DevTools. Open a React app.
2. Open both panels. Each lists the app's components.
3. Change state in the page. Both panels follow.
4. Use each picker once. Neither leaves an overlay or swallows later clicks.
5. Reload the page and repeat step 2.
6. Disable and re-enable each extension in turn, reload, and repeat step 2.
7. Record browser and extension versions, and any console errors.

## Visual

Chrome only: the Chromium that Playwright pins, in the Linux image CI uses, one
device pixel per CSS pixel, a forced colour scheme and fixture data. Twelve
captures: Components (dark and light), the picker (panel and page), Overview,
Settings, Timeline, the shell menu, Stores and the three popups. Clock times,
durations and version numbers are replaced before capture, and animations are
stopped.

A capture fails when more than 0.005% of its pixels differ from the baseline.
Every capture is compared even after one fails, and each failure writes
`-actual.png` and `-diff.png`.

Baselines are in `scripts/extension-e2e/baselines/chromium-linux/`. On another
system, run the suite in the image (needs Docker):

```sh
scripts/extension-e2e/linux.sh test:extension-visual
```

Results are copied to `artifacts/linux/`.

### Approving a baseline

**The committed baselines are candidates. Nobody has approved them.** The suite
passes against them and prints which ones await review.

1. `scripts/extension-e2e/linux.sh "test:extension-visual -- --update"` writes
   only the captures that changed, and clears their approval.
2. Open each changed PNG. Compare it with the Vue reference for that page in
   [`docs/port/p5-parity`](../port/p5-parity).
3. If it is right, put your name in `approvedBy` in `approval.json` and commit
   both.

Editing a PNG without `--update` fails the suite. Do not run `--update` to make
a failure go away without looking at the diff.

### Checked

Repeat runs in the image differ in no pixel. See
[RELEASE_GATES](RELEASE_GATES.md) for the deliberate breakage.

## Recorded run

[results](r31-results.json), on macOS. CI runs these suites on Linux; see
[RELEASE_GATES](RELEASE_GATES.md).

## Fixed because of it

After a component left the page, the state viewer kept showing its last values.

## Seen in the captures, not changed

- The enabled popup shows `devtools-screenshot.png`, a picture of the panel from
  before the port.
- Overview counts 13 components where the tree lists 7 rows.

## Not covered

- Firefox screenshots.
- Coexistence with the real official extension (checklist above).
