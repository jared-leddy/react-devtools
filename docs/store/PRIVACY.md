# Privacy policy: React DevTools browser extension

_Draft for the owner's review. Items in **[OWNER]** brackets need the repository owner's decision; nothing in this file
has been published or submitted to a store. Last measured against extension versions Chrome 0.0.24 and Firefox 0.0.15._

## Summary

The extension collects no data. It has no server, account, analytics, telemetry, crash reporting, advertising or remote
configuration, and it makes no network request of its own. Everything it reads from a page stays inside your browser,
on your device, and is shown to you in the browser's developer tools.

This is **not** a claim that the extension does not touch your data. To show you a component's props, hooks and state it
reads them from the web page you are inspecting, and those values can include personal or sensitive information the
page holds. They are read in memory, shown to you, and discarded when you close the panel or the tab. They are not
stored by the extension and not sent anywhere.

## What the extension reads

When developer tools are open on a page and you select the **React** panel, the extension reads from that tab's
running React application:

- the component tree: component names, keys, and which components are rendered;
- each selected component's props, hook state, class state and context, formatted for display (large or deeply nested
  values are cut off; getters are not run);
- source file names and line numbers the React development build records for components;
- commit events (when React rendered, how long it took) for the Timeline;
- the registered store, router and custom-inspector data of the page's own adapters, if the page uses them.

React props, hooks and state are shown read-only. The only values the panel can change are entries that the page's own
store or custom-inspector adapters register as editable; such an edit is applied to the running page and is not saved.

When developer tools are **closed**, scripts the extension adds to every `http` and `https` page do only two things:
install the React DevTools hook that React looks for, and tell the extension's background page whether React (and a
development build) was detected, so the toolbar icon and popup can show it. That message carries no page content.

## What the extension stores

| Where                                         | What                                                                                                       | Why                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| The panel's `localStorage` (extension origin) | Two keys: `__REACT_DEVTOOLS_CLIENT_STATE__` (panel layout settings) and `__react-devtools-theme__` (theme) | Remember your panel preferences       |
| Memory of the extension's background          | Which browser tabs have React and the connections between a tab and its panel                              | Toolbar state and relaying panel data |

The extension has no storage, cookies or identity permission and holds no cookies, IndexedDB, or session storage. It
writes nothing to the pages you inspect (their cookies, `localStorage`, `sessionStorage` and IndexedDB were unchanged
after a full session). Removing the extension removes its stored preferences.

The clipboard is written only when you press a copy control, with the value you chose to copy.

## What leaves your device

Nothing from the extension. Its pages may only connect to themselves (`connect-src 'self'`), they load no remote code,
fonts, icons or images, and the built files contain no network request APIs other than the standard module-preload
helper, which only reads the extension's own files.

A few controls open ordinary links in your browser when you click them (for example **Star on GitHub**, **Bug Reports**
in the Overview, which go to this project's pages on github.com). Your browser then talks to GitHub under GitHub's own
privacy policy; the extension does not add any page data to those links.

## Who can see what the extension reads

Only you, in your own browser. One limit worth knowing: the extension talks to the inspected page through the page's own
messaging channel, and a page cannot tell its own scripts from other scripts running in it. A hostile script already
running on a page you are inspecting could therefore ask the extension's page-side code for the same read and inspect
data the page already has. It cannot reach anything the page cannot already reach, and the extension gives the page no
extension capability. See `docs/recovery/BRIDGE_SECURITY.md` for what is checked on every message.

## Permissions

The extension requests no extension API permissions. Its only site access is `http://` and `https://` pages, top frame,
for the scripts above. See `docs/store/PERMISSIONS.md` for the reason for each.

## Third-party code

The page hook is the official React DevTools browser hook from Meta (MIT licensed), bundled in the extension and
pinned by checksum. Fonts, icons and libraries are bundled at build time. `THIRD_PARTY_NOTICES.txt` in each download
lists them. None is loaded from a remote host at run time.

## Children

The extension is a developer tool and is not directed to children.

## Changes

Changes to this policy are made in this file's history in the project repository and noted in `CHANGELOG.md`.

## Contact

**[OWNER]** Publisher name, and a support contact (an email address or the project's issue tracker URL).
The project's public issue tracker is https://github.com/jared-leddy/react-devtools/issues.

## How these statements were checked

Each statement above is backed by a check that runs in the repository:

| Statement                                                                    | Check                                                                                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No network request from the extension while the panel is fully used          | `npm run test:extension-privacy` and `:firefox` record requests from the panel and the extension in Chrome (DevTools protocol) and Firefox (channel observer) |
| The browser would refuse one                                                 | Same suite: a `fetch` from the panel is blocked by the content security policy                                                                                |
| Nothing is written to the inspected page                                     | Same suite: page cookies, `localStorage`, `sessionStorage` and IndexedDB compared before and after                                                            |
| No storage or cookies API, and only the two `localStorage` keys listed above | Same suite, run in the panel                                                                                                                                  |
| No network APIs in the built scripts                                         | `npm run firefox:lint` (and `npm run check:external-requests` for outside URLs)                                                                               |
| No permissions                                                               | Manifest test, and the add-on linter on the Firefox build                                                                                                     |
| Data collection declaration for Firefox                                      | `data_collection_permissions: { required: ["none"] }`                                                                                                         |
