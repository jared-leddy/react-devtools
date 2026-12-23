---
title: Extension
---

# Extension

The browser extensions add a **React** panel to browser developer tools without
requiring changes to the application's Vite configuration. The Chrome build is
in `packages/devtools-chrome-extension`; the Firefox build is in
`packages/devtools-firefox-extension`.

## Choose A Build

| Browser | Minimum Version | Tested On                                                 | Current Delivery                       |
| ------- | --------------- | --------------------------------------------------------- | -------------------------------------- |
| Chrome  | 114             | Chrome 153 (Playwright's Chromium)                        | Manifest V3; local unpacked extension. |
| Firefox | 128.0           | Firefox ESR 128.14, 140.17 and 153.9, and release 162.0.2 | Manifest V2; local temporary add-on.   |

Other Chromium browsers and Safari have not been tested. The minimums come from
the manifests (`minimum_chrome_version` and `strict_min_version`); the tested
versions are the ones the repository's end-to-end suites run on.

This guide uses the repository's pre-release loading paths. No verified Chrome
Web Store or Mozilla Add-ons listing URL is configured in this documentation.
Use this project's [repository](https://github.com/jared-leddy/react-devtools)
and [releases](https://github.com/jared-leddy/react-devtools/releases) to identify
its builds; do not assume a similarly named store extension is this project.
A ZIP/checksum release artifact is not proof of store approval or Firefox signing.

## Build Locally

Clone the repository and build from its root so workspace dependencies, including
the client and shared UI, are built in dependency order:

```bash
git clone https://github.com/jared-leddy/react-devtools.git
cd react-devtools
npm install
npm run build
```

The browser-specific output directories contain `manifest.json`, scripts, and
HTML pages. Load the **dist** directory, not `src` or `public`: the source
manifest references files produced by the build.

To package versioned ZIPs and SHA-256 checksums after building:

```bash
npm run extensions:package -- --skip-build
```

Artifacts are written to `dist/extensions`; see
[Extension Release Packaging](./extension-release.md) for naming and submission
steps. Unzip a packaged Chrome artifact before using **Load unpacked**.

## Install In Chrome

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked**.
3. Select `packages/devtools-chrome-extension/dist`.
4. Confirm **React DevTools** appears without manifest errors. Its manifest
   version is 3 and its background worker is `background.js`.
5. Open or reload an ordinary HTTP/HTTPS React application after installation.
6. Open Chrome developer tools on that application and select **React**. Check
   the overflow menu if the panel tab is hidden.

The toolbar popup is not the inspection panel. Use browser developer tools to
inspect components. Pin the extension through Chrome's extensions menu when you
want its toolbar detection signal visible.

After rebuilding, use **Reload** on the extension's `chrome://extensions` entry,
reload the inspected application, and close/reopen its developer tools. To remove
the local extension, choose **Remove** on that entry.

## Install In Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**.
3. Select `packages/devtools-firefox-extension/dist/manifest.json`.
4. Confirm **React DevTools** loads without manifest errors. This build uses
   Manifest V2 and the add-on ID `react-devtools-firefox@carbondigital.us`.
5. Open or reload an ordinary HTTP/HTTPS React application after loading.
6. Open Firefox developer tools on that application and select **React**. Check
   the panel overflow menu if necessary.

Use **Reload** in `about:debugging` after rebuilding, then reload the application
and reopen developer tools. Temporary loading is a development path; reload the
temporary add-on after restarting Firefox. A permanent store installation needs
a separately signed/distributed add-on. Choose **Remove** in `about:debugging` to
unload the temporary build.

For repository contributors, this helper rebuilds the Firefox extension, checks
its output files, and opens the manual-verification pages:

```bash
npm run uat:firefox --workspace @devtools/firefox-extension
```

It uses the default macOS Firefox locations. Override the executable when needed:

```bash
FIREFOX_UAT_BROWSER=/path/to/firefox npm run uat:firefox --workspace @devtools/firefox-extension
```

## Inspect An Application

1. Load an application that mounts client-side React, then open its **React**
   developer-tools panel.
2. In **Overview**, confirm the renderer and root belong to the inspected page.
3. In **Components**, select a component and inspect the available props,
   hooks, state, and source metadata. Generic React state is read-only.
4. Trigger an application update and confirm the tree/details refresh.
5. Hover or inspect a component and confirm its DOM highlight appears on the
   inspected page when a corresponding DOM node is available.
6. Reload the page and confirm the panel reconnects without stale state.

Extension delivery does not install Vite middleware. Vite's asset/module-graph
RPC and `/__open-in-editor` endpoint require the
[Vite plugin](./vite-plugin.md). Custom-inspector registration also needs a
supported bridge; see the
[plugin transport limitations](../plugin-authoring/overview.md#transport-and-verification-limits).

## Permissions And Site Access

Neither manifest requests an extension API permission (`permissions` is absent),
host permissions, or optional permissions. In particular it does not ask for
`tabs`, `activeTab`, `scripting`, `storage` or `cookies`, and it exposes no
web-accessible resources.

What it does have is **static content-script site access**. Both manifests
declare `http://*/*` and `https://*/*` matches at `document_start`, in the top
frame only (`all_frames` is not set). The scripts therefore run on every
ordinary web page you open, whether or not developer tools are open, subject to
the browser's site-access controls. They do not run on `file://`, browser-owned
pages, extension pages, store pages or built-in PDF viewers.

What the scripts do without developer tools open: install the React DevTools
hook so React can register with it, detect whether a development or production
renderer registered, and tell the extension's background (a yes/no and whether
inspection is available) so the toolbar icon, title and popup can reflect the
tab. They send no component data. The details of what is read when the panel is
open, and everything the extension stores or sends, are in the
[privacy policy](https://github.com/jared-leddy/react-devtools/blob/main/docs/store/PRIVACY.md).

## How The Bridge Loads

Both browsers load the same scripts through static content scripts. Opening the
panel injects nothing into the inspected page.

| Script        | World    | Purpose                                                                            |
| ------------- | -------- | ---------------------------------------------------------------------------------- |
| `prepare.js`  | Page     | Installs the pinned official React DevTools hook before page scripts run.          |
| `detector.js` | Page     | Reports whether a renderer registered, and whether it is a development build.      |
| `user-app.js` | Page     | The page backend: answers the panel's read, inspect and edit requests for its tab. |
| `proxy.js`    | Isolated | Relays messages between the page and the extension's background by `runtime` port. |

Chrome uses a module background service worker. Firefox uses a nonpersistent
Manifest V2 background script. Each relays page and panel messages by inspected
tab, drops anything that is not a bounded plain-data message, and clears its
per-tab state on navigation or when the tab closes.

Both extension-page CSPs restrict scripts, styles, frames and connections to
the extension's own files (`connect-src 'self'`), block objects, and prohibit
inline scripts, inline styles and eval. These policies apply to extension pages,
not to the inspected application's own policy. A page's CSP can still affect
page-world scripts; the end-to-end suites include a page with a strict policy
and the panel works under it.

## Detection Signals And Current Limits

The background updates the toolbar icon, title and popup for a tab when the
detector reports, and resets them when the tab starts loading. The popup is one
of three static pages chosen per tab: React detected, React detected but
inspection unavailable (a production build), or React not detected. It does not
show a version number or live data; use the **React** panel for that.

The panel reaches the page backend of the top-level frame. A React app that
lives only inside an iframe is not inspected, because the content scripts run in
the top frame only.

## Troubleshooting

| Symptom                                   | Checks And Recovery                                                                                                                                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension will not load                   | Check the minimum browser version and load the built `dist` folder/manifest. Build from the repository root so dependencies exist. Read manifest/build errors in the browser's extension management page.                                                   |
| React panel is missing                    | Reload the application after extension installation, confirm React has mounted, and close/reopen developer tools. Check the developer tools overflow menu, the browser's site-access setting for the extension, and whether React exists only in an iframe. |
| Toolbar or popup seems stale              | Navigation clears detection state; reload and allow the detector to run again. The popup only says whether React was detected on the tab; the panel is the source of truth.                                                                                 |
| Panel loads but no live components appear | Confirm the page has a client-side React root. Check inspected-page console errors for bridge failures, or hook conflicts. Reopen developer tools and reload the app.                                                                                       |
| A restricted page is not inspected        | Switch to an ordinary HTTP/HTTPS app page. Browser-owned/store/PDF surfaces may be blocked by the browser; broadening permissions is not a troubleshooting step.                                                                                            |
| Firefox works until browser restart       | Load the temporary add-on again through `about:debugging`. Permanent installation/signing is a separate distribution path.                                                                                                                                  |
| Changes are not visible after rebuilding  | Reload the extension/add-on, reload the inspected page, and reopen developer tools. Existing tabs do not automatically receive newly built scripts.                                                                                                         |
| Source or editor actions are unavailable  | Production builds may omit source metadata. Extension delivery alone does not provide Vite's editor endpoint; use Vite delivery when those capabilities are required.                                                                                       |
| Official React DevTools also installed    | The hook is designed for coexistence. Reload with both enabled and follow [hook conflict troubleshooting](../troubleshooting.md#official-react-devtools-hook-conflict).                                                                                     |

When reporting a problem, include browser/version, extension manifest version,
page URL scheme, React version, reproduction steps, and relevant console/extension
errors. Redact application data before attaching component snapshots. See
[extension CSP and permissions troubleshooting](../troubleshooting.md#extension-csp-and-permissions)
for additional diagnostics.
