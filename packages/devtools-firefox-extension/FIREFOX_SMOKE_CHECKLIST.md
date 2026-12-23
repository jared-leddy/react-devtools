# Firefox release gate

A Firefox release needs both parts below for the build being released. A passing
UAT helper test is not Firefox UAT.

## 1. Automated

```sh
npx turbo build
npm run test:extension-e2e:firefox
```

It installs `dist` as a temporary add-on in a real Firefox and drives the React
panel in the real toolbox. See `docs/recovery/FIREFOX_E2E.md` for what it
checks. It must pass; it never skips.

## 2. Manual

The automated run does not cover these. Load
`packages/devtools-firefox-extension/dist/manifest.json` through
`about:debugging#/runtime/this-firefox` in a fresh profile
(`npm run uat:firefox --workspace @devtools/firefox-extension` opens one).

| #   | Do                                                         | Expect                                                 |
| --- | ---------------------------------------------------------- | ------------------------------------------------------ |
| 1   | Load the temporary add-on                                  | It loads with no warning or error in `about:debugging` |
| 2   | Open a React development page and click the toolbar button | Coloured icon, popup says React was detected           |
| 3   | Open a React production page and click the button          | Popup says inspection is unavailable                   |
| 4   | Open a page without React and click the button             | Grey icon, popup says React was not detected           |
| 5   | Open the React tool with the toolbox docked to the side    | The panel lays out and stays usable                    |
| 6   | Switch Firefox between light and dark                      | The panel follows and stays readable                   |
| 7   | Open the Browser Console and use the panel                 | No error from the extension                            |

## Evidence

For each release, record in `docs/recovery/` or the release notes: the Firefox
version, the commit, the automated `result.json`, a fresh screenshot for each
manual row, and the Browser Console log for row 7.

## Not covered until signing exists

Installing a signed XPI in ordinary Firefox, and the add-on surviving a browser
restart (R34).

## Manifest differences from Chrome

- Manifest V2, with `browser_action` in place of `action`.
- `background.scripts` with `persistent: false` in place of a service worker.
- `browser_specific_settings.gecko` sets the development add-on ID and
  `strict_min_version` 128, the first Firefox with `world: "MAIN"` content
  scripts.
