# Permissions, single purpose and store form answers

_Draft for the owner. Answers are taken from the shipped manifests and from
`npm run test:extension-privacy`. Where a store's form wording could not be
checked from here it says so; the owner confirms each answer in the dashboard._

## Single purpose

Add a **React** panel to the browser's developer tools for inspecting the React components, props, hooks and state
of the page being developed.

Everything the extension does serves that purpose: the page-side scripts exist so that React can find the inspection
hook and the panel can read the tab's components; the toolbar icon and popup say whether the current tab has React.

## Permissions

| Permission                                        | Requested | Reason                                                                                                                                                                                                                                                                       |
| ------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension API permissions (`permissions`)         | None      | The extension uses no API that needs one. It does not request `tabs`, `activeTab`, `scripting`, `storage`, `cookies`, `webRequest`, `downloads` or `clipboardWrite`.                                                                                                         |
| Host permissions (`host_permissions`)             | None      |                                                                                                                                                                                                                                                                              |
| Optional permissions                              | None      |                                                                                                                                                                                                                                                                              |
| Content scripts on `http://*/*` and `https://*/*` | Yes       | React looks for its hook, `__REACT_DEVTOOLS_GLOBAL_HOOK__`, **before the page's scripts run**, so the hook has to be installed at `document_start` in the page's own world on every web page; a script added only when developer tools open would miss React's first render. |
| `devtools_page`                                   | Yes       | The way an extension adds a panel to the browser's developer tools.                                                                                                                                                                                                          |
| Web-accessible resources                          | None      | No page can load a file from the extension.                                                                                                                                                                                                                                  |

Scope of the content scripts: top frame only (`all_frames` is off), `http` and `https` only. They do not run on
`file://`, browser pages, extension pages, or store pages.

**Chrome Web Store, host permission justification.** Expect the store to treat the content-script match patterns as
broad host access (the dashboard's wording was not checked from here). Suggested answer: "Content scripts on all http(s) pages install the React DevTools global hook at
document start, which React requires to register before the page's scripts run, and report whether a React renderer
registered so the toolbar can show it. They send no page content anywhere."

## Remote code

None. No script, module, style, font or image is loaded from a remote host. Extension pages run under
`default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; connect-src 'self'` (and `frame-src` and
`child-src` 'self'), which the browser enforces: the privacy suite shows a `fetch` from the panel is refused.

The page hook is bundled with the extension (React DevTools browser hook 8.0.1, pinned and checked by checksum), not
fetched.

## Data (Chrome Web Store "Privacy practices")

The Chrome form asks which user-data categories are collected. Measured: nothing is transmitted off the device by the
extension and nothing is stored beyond two panel-preference keys, so the suggested answer is that **no category is
collected**. The extension does read website content (component data) in memory to show it to the user; whether the
dashboard treats on-device reading as "collection" is for the owner to confirm against the form's current wording.
The three certifications (no sale to third parties, no use unrelated to the single purpose, no creditworthiness use)
are true.

The privacy policy URL field needs a public URL for `docs/store/PRIVACY.md` **[OWNER]**.

## Firefox (Mozilla Add-ons)

- `browser_specific_settings.gecko.data_collection_permissions` is `{ "required": ["none"] }`.
- No API permissions and no `host_permissions`/`permissions` entries in the manifest. Firefox derives the site access
  the user is asked to approve from the content-script matches (all http and https sites); the wording of that prompt
  has not been checked here and should be read from the first signed build.
- Source code submission: required, because the built files are minified. `npm run release:reproduce` writes the
  archive and `BUILDING.md` is its build instructions.
- Notes for the reviewer (suggested): the linter's `UNSAFE_VAR_ASSIGNMENT` warnings come from react-dom's
  `dangerouslySetInnerHTML` handling and react-router's route-module `import()`, not from code that is given page
  data. See `docs/recovery/FIREFOX_SIGNING.md`.

## Items for the owner

- Publisher or developer name and verified contact (**[OWNER]**).
- Extension name: the manifests say "React DevTools", which is close to Meta's official "React Developer Tools". A store
  may reject a name that looks like the official extension. The listing says plainly that this is an independent
  project; the name is the owner's call (**[OWNER]**).
- Privacy policy URL, support URL, homepage URL (**[OWNER]**). Proposed support URL: the issue tracker.
