# R29: the Chrome extension panel, end to end

`npm run test:extension-e2e` (after `npx turbo build`) runs
`scripts/extension-e2e/chrome.mjs`. The checks live in `scenarios.mjs`, which
Firefox runs too ([FIREFOX_E2E](FIREFOX_E2E.md)). It loads the built extension unpacked into
a headed Chrome, lets DevTools open for each tab, and drives the
`devtools-panel.html` document DevTools creates. Every value travels page, hook,
main world, isolated world, service worker, panel. The script supplies no
`chrome.devtools` object of its own; the tab id and `inspectedWindow.eval` are
Chrome's.

It never skips. A missing build, a browser that cannot load the extension, or a
panel that never appears fails the run.

## What it proves

| Check                 | Proof                                                                    |
| --------------------- | ------------------------------------------------------------------------ |
| Panel host identity   | The panel's `inspectedWindow` reports the page's URL and a native tab id |
| Real component names  | The tree rows equal the fixture's components exactly                     |
| Props, hooks, context | Page clicks change all three in the open inspector                       |
| Class state           | A `setState` in the page reaches the open inspector                      |
| Picker                | A page click selects the component and the app never receives it         |
| Picker cancel         | Cancelling returns clicks to the app                                     |
| Reload                | The same panel reads the new document and follows it                     |
| No React              | The tree empties; nothing from the previous document stays               |
| Closing DevTools      | The picker overlay is removed from the page                              |
| Reopening DevTools    | The new panel reads current state, including changes made while closed   |
| Two tabs              | Different tab ids; neither panel shows the other's components            |
| Two-way store edits   | A page change shows in the panel, a panel edit shows in the page         |
| No errors             | No uncaught error in any page or panel document                          |

Fixtures are `fixtures/matrix/panel.tsx` and `stores.tsx`, served by
`fixtures/matrix/serve.mjs` on port 9072. Screenshots and `result.json` are
written to `artifacts/extension-e2e-chrome/`.

## Recorded run

[results](r29-results.json), and the panel as DevTools showed it:

- [values followed from the page](r29/values.png)
- [picker waiting for a click](r29/picking.png)
- [store after a two-way edit](r29/stores.png)

## Fixed because of it

Reloading or navigating the inspected page threw
`DevTools API encountered an error` in the panel. The panel's navigation
listener called `inspectedWindow.eval` without a callback, so Chrome returned a
promise that rejected while the new document was not ready.

## CI

The workflow runs it under `xvfb-run` in place of the model, identity, values
and picker smokes. Those drove the pre-port panel and can no longer pass: their
selectors name controls that no longer exist. Their scripts remain, unused. The
old lifecycle smoke is replaced by the suites in
[REGRESSION_SUITES](REGRESSION_SUITES.md).

## Not covered here

- Hot reload, iframes, portals picked from the page and service worker restarts
  ([REGRESSION_SUITES](REGRESSION_SUITES.md) covers these).
- Editing component props or state: the Components tab is read-only, so the
  two-way edit is the store's.
- The toolbar popup, which DevTools automation cannot open.
- The Linux CI run, which has not happened yet.

## Observed, not changed

Host elements that sit beside components, such as the two `button` rows under
`Context.Provider` in the fixture, are listed in the Components tree.
