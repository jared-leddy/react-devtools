# R30: Firefox extension verification

`npm run test:extension-e2e:firefox` (after `npx turbo build`) installs the
built add-on temporarily in a real Firefox and drives it over Marionette. It
opens the toolbox for each tab, selects the React tool, and evaluates inside the
`devtools-panel.html` document Firefox creates. Page input is WebDriver pointer
actions. The tab id and `inspectedWindow.eval` are Firefox's own.

It runs the same checks as Chrome, from one file
(`scripts/extension-e2e/scenarios.mjs`); see [EXTENSION_E2E](EXTENSION_E2E.md)
for the list. Only the two browser drivers differ. No Playwright Firefox is
involved.

It needs Firefox Developer Edition, Nightly or another build that allows
unsigned temporary add-ons. Set `FIREFOX_EXECUTABLE_PATH` outside the default
macOS location.

## Recorded run

[results](r30-results.json), and the Firefox window:

- [values followed from the page](r30/values.png)
- [picker waiting for a click](r30/picking.png)
- [store after a two-way edit](r30/stores.png)

## Fixed because of it

**The Firefox panel never connected.** It stayed on the connecting screen. The
page backend answered every handshake, and the content script dropped every
answer: the payload guard accepted only its own realm's `Object.prototype`, and
a Firefox content script reads page messages through wrappers. The guard now
accepts a root `Object.prototype` or `Array.prototype` from any realm, and still
rejects class instances, dates, maps, accessors and functions.

Chrome was unaffected, and unit tests run in one realm, so nothing caught it.

## How errors are collected

Uncaught errors come from the browser's error console. The panel runs in the
extension process, whose `console.error` calls the privileged side cannot read,
so those are taken from Firefox's stdout echo. Both were checked by planting a
throw and a `console.error` in a copy of the build: the run failed and reported
each one. The same was done for Chrome.

## Manual gate

[The Firefox release gate](../../packages/devtools-firefox-extension/FIREFOX_SMOKE_CHECKLIST.md)
lists what is not automated: the toolbar popup states, a side-docked toolbox,
the theme, the add-on load screen, and later the signed install. It has not been
run yet.

## Not covered

- Hot reload, iframes, portals picked from the page and background restarts
  ([REGRESSION_SUITES](REGRESSION_SUITES.md) covers these).
- CI runs it on Linux; see [RELEASE_GATES](RELEASE_GATES.md).
- The older `native-*` and `firefox-*` harnesses and the per-issue smokes drove
  the pre-port panel and were removed in R43. The suites in `scripts/extension-e2e`
  replace them.
