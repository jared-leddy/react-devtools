# R33: development and store builds

`npm run build` makes the development build in each package's `dist`.
`npm run extensions:package` turns it into what a store receives:

- `dist/extensions/<browser>/`, the unpacked store build;
- `dist/extensions/react-devtools-<browser>-extension-v<version>.zip` and its
  `.sha256`.

There is one manifest source per browser, `public/manifest.json`. The store
manifest is derived from it, so the two cannot drift.

## How the two differ

| Difference        | Development build                    | Store build |
| ----------------- | ------------------------------------ | ----------- |
| Chrome `key`      | Present, so the unpacked ID is fixed | Removed     |
| Type declarations | Present                              | Left out    |

Packaging fails if a staged page or script loads a file that was left out.

**Chrome ID.** The Chrome Web Store assigns an ID and refuses a new item whose
manifest has a `key`. After the first upload, the store's public key can be
copied into `public/manifest.json` so development builds use the same ID. That
needs the owner's store account.

## Audit

| Item                     | Before                                                                 | Now                            |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------ |
| Permissions              | `activeTab`, `scripting` (Firefox: `activeTab`)                        | None                           |
| Web-accessible resources | `smoke.html`, `user-app.js` (Firefox also `detector.js`, `prepare.js`) | None                           |
| Frames                   | Every frame                                                            | Top frame only                 |
| Page injection           | The panel added a `<script>` to the page                               | Removed; content scripts do it |
| Test resources           | Smoke page with a made-up tree                                         | Deleted                        |
| Unused files             | `prepare-loader.js`, library `index.js`                                | Not built                      |

No code called `chrome.scripting` or used `activeTab`. Access to pages comes only
from the content scripts' `http` and `https` matches. Only the top document is
inspected, so hooks in child frames had no reader.

Unchanged, and why:

- **Main world.** The hook and the page backend have to share the page's
  JavaScript world. Only the relay, `proxy.js`, runs isolated.
- **Extension page CSP.** Already limited to the extension's own files.
- **Icons.** 16, 48 and 128 px, in colour and grey.

## Proof

The extension jobs in CI load the store build, not the development build
(`REACT_DEVTOOLS_STORE_BUILD=1`), and upload the archives they tested. The panel
suite includes a page whose policy is `default-src 'none'` with only same-origin
scripts and styles: tree, picker and highlight work there with no violation. It
also asks each browser what the toolbar button shows, which needs no permission.

To run a suite against the store build locally:

```sh
npm run extensions:package
REACT_DEVTOOLS_STORE_BUILD=1 npm run test:extension-e2e
```

## Left for later items

- The Gecko ID, Firefox version range and data collection declaration (R34).
- The name, description and listing text, which need the owner's decisions
  (R36).
