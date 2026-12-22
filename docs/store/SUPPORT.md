# Support: installing, supported versions, limits and reporting problems

## Supported browsers and React

| Item                 | Supported                                                                             | Tested on                                                                                |
| -------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Chrome               | 114 or newer (the manifest's `minimum_chrome_version`)                                | Chrome 153 (Playwright's Chromium, Linux and macOS)                                      |
| Firefox              | 128.0 or newer (`strict_min_version`)                                                 | ESR 128.14, ESR 140.17, ESR 153.9 and release 162.0.2 (Linux); Developer Edition (macOS) |
| Other browsers       | Not claimed. Edge, Brave and other Chromium browsers and Safari have not been tested. | none                                                                                     |
| Pages                | `http://` and `https://` pages, top frame                                             | the end-to-end fixtures                                                                  |
| React                | Development builds of React 19 (19.1.1 is what the test suite runs)                   | React 19.1.1; Next 15.5 App and Pages routers                                            |
| Production builds    | Detected, but inspection is reported unavailable                                      | React 19.1.1 production builds                                                           |
| Other React versions | Not claimed. React 18 and older are not exercised by any test.                        | none                                                                                     |

## Install

**From a store** (once published): search for the extension's name, or follow the link on the project page
https://github.com/jared-leddy/react-devtools. No store listing exists yet, and a similarly named extension is not this
one. **[OWNER]** add the store links here after publication.

**Chrome, from a release archive or a local build:**

1. Unzip `react-devtools-chrome-extension-v<version>.zip`, or run `npm run build` in a checkout and use
   `packages/devtools-chrome-extension/dist`.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, select the folder.

**Firefox, temporary:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, select
`manifest.json` from `packages/devtools-firefox-extension/dist`. A temporary add-on is removed when Firefox quits. A
permanent install needs the signed file from Mozilla Add-ons.

## Use

1. Open an ordinary web page that runs React in development mode.
2. Open the browser's developer tools and select the **React** tab (check the `»` overflow menu if it is hidden).
3. **Components** shows the tree. Select a component for its props, hooks and context. The picker button chooses a
   component by clicking it on the page. **Timeline** lists React commits. **Settings** changes the panel's tabs and
   appearance.

If you installed the extension while the page was already open, reload the page, then reopen developer tools.

## Troubleshooting

| Symptom                                             | What to try                                                                                                                                                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The **React** tab is missing                        | Reload the page after installing; close and reopen developer tools; look in the overflow menu; check the page is `http`/`https` and not a browser, store or `file://` page.                          |
| "React not detected"                                | React must have mounted, in the top frame, from a development build. Reload with developer tools open. An app that lives only inside an iframe is not inspected.                                     |
| React is detected but "inspection unavailable"      | The page runs a production build of React. Components cannot be inspected; use a development build.                                                                                                  |
| Component names are missing or mangled              | A minifier renamed them. Production code, or a bundler without `keepNames`, loses names; the extension cannot recover them.                                                                          |
| Hooks show as "Hook 0 (state)" instead of names     | React does not expose hook variable or custom-hook names; the panel says so.                                                                                                                         |
| The official React Developer Tools is installed too | Both can be installed. Reload the page with both enabled; if one stops updating, see `apps/docs/docs/troubleshooting.md`. The page has a single hook slot, which each extension takes care to share. |
| Firefox: the extension disappeared after a restart  | A temporary add-on is not kept. Load it again, or install the signed build.                                                                                                                          |
| Nothing changes after rebuilding                    | Reload the extension on the extensions page, reload the inspected page, reopen developer tools.                                                                                                      |

## Known limits

- React props, hooks and state are read-only. Only values that the page's own store or custom-inspector adapters
  register as editable can be changed.
- Custom-hook and variable names, and server-component (Next.js) metadata, are not available.
- Component search (R39), the Graph page on a very narrow panel (R40), and the Overview component count (R42)
  have known differences from the intended behavior and are on the project's list.
- A script already running on a page can ask the extension's page-side code for the same data the page has. See
  `docs/recovery/BRIDGE_SECURITY.md`.
- Values are shown with limits (depth 4, 50 entries, 10,000 characters per string); getters are never run, so a
  computed property shows as "[Accessor not evaluated]".

## Reporting a problem

Open an issue at https://github.com/jared-leddy/react-devtools/issues with:

- the browser and its version, and the extension version (from the extensions page);
- the page's URL scheme and whether React is a development or production build, and the React version;
- what you did and what you expected, and any red errors from the page's console and from the panel's own
  console (right-click the panel, **Inspect**);
- a screenshot if it helps.

**Remove anything private before you attach it.** Component props and state are often real application data. Replace
names, tokens and personal values; the extension does not do this for you and the issue tracker is public.

## Release changes

What changed in each version is in `CHANGELOG.md`. A release names the Chrome and Firefox versions it covers.
