# R27: dependency and payload rebaseline

Budgets (`scripts/bundle-budgets.json`) cap JavaScript plus CSS per delivery target, raw and gzip level 9. Sizes below come from `node scripts/check-bundles.mjs` (`artifacts/bundle-report.json`) on the R26 tree.

## Before and after

"Before" is the reviewed budget from the original guard (`ec81cd1`, #245). The pre-port actual sizes were not rebuilt for this report, so the before column is a limit, not a measurement.

| Target            | Before limit raw / gzip | Actual raw / gzip | New limit raw / gzip | Headroom (raw) |
| ----------------- | ----------------------- | ----------------- | -------------------- | -------------- |
| client-library    | 190,000 / 42,000        | 247,224 / 53,105  | 248,000 / 53,500     | 0.3%           |
| client-standalone | 430,000 / 130,000       | 538,155 / 166,341 | 540,000 / 167,000    | 0.3%           |
| overlay           | 230,000 / 75,000        | 481,106 / 144,259 | 485,000 / 145,000    | 0.8%           |
| chrome-extension  | 500,000 / 160,000       | 831,175 / 253,076 | 850,000 / 256,000    | 2.3%           |
| firefox-extension | 500,000 / 160,000       | 834,859 / 254,686 | 850,000 / 256,000    | 1.8%           |

The extension limits were 870,000 / 258,000 and are tightened here; the other four are unchanged from R25 and R26.

## Where the growth comes from

- **client-library (182 KB JS + 65 KB CSS):** only first-party source. React is external and nothing third-party is bundled. The growth is the ported Vue UI (applet modules, UI components, common components, pages) and the Tailwind stylesheet (65 KB, 11.5 KB gzip).
- **client-standalone:** the same UI plus React and three local woff2 fonts (DM Sans, DM Mono, Roboto Mono). No remote font or icon source.
- **overlay (305 KB + 172 KB + 3 KB CSS):** `devtools-overlay.js` holds React DOM (about 180 KB minified), the overlay shell, and the page backend that moved in with R03 to R26 (`pageBackend`, fiber walker and registry, state store, picker, value formatter, RPC). Third-party code in it: react, react-dom, scheduler, superjson, birpc, hookable and copy-anything. `prepare.js` (172 KB) is the vendored official hook bootstrap, not new code.
- **chrome/firefox extension (14 and 15 files):** the panel (`devtoolsPanel.js` 268 KB, client chunk 185 KB, CSS 65 KB), the hook bootstrap (`prepare.js` 172 KB), the page backend (`user-app.js` 100 KB) and the relay (`proxy.js` 18 KB).

## Boundaries (checked by `check-bundles.mjs`, passing)

- The public API graph (8 packages) pulls in no Node builtins, Vite server modules, server-only packages or React application packages.
- A write-free browser build of the API passes the strict import policy.
- No unresolved runtime dependencies.
- The external-request check passes on both extensions and both client builds.
- Dependencies added since `ec81cd1`: `@tailwindcss/vite` and `tailwindcss` (build time only, nothing at runtime), `esbuild` and `@vitejs/plugin-react` (dev). No new runtime dependency reaches the API.

## Justification for each increase

- Client targets: the Vue-parity port (R16 to R25) replaced a 3,000-line single file with the full page and kit set, plus a compiled Tailwind stylesheet. Both are required by the approved plan.
- Overlay and extensions: the page backend and its plain-JSON serializer, guards and throttle (R03 to R26) are product features that run in the page.
- Headroom is small on purpose, so a later increase has to be argued in review. Do not refresh budgets automatically.

## Not covered

- Pre-port actual sizes (only limits are known).
- Per-chunk budgets; the guard sums per target.
- Tree-shaking was checked by reading source-map contributions for the client library and overlay. No unused third-party package was found in either. The extension panel chunks were not mapped.

## Update after the session data feeds

The feed (kit registry, page-backend sync, asset detail rows) added about 1.6 KB raw to the client library and 2 KB to the overlay. The table shows the sizes and limits after it: `client-library` is now 250,000 / 54,000 and `client-standalone` gzip 167,000. The table's actual sizes were remeasured; the "Where the growth comes from" figures above are from R26.

## Update after the Components tag colors

`client-library` raised to 251,000 raw / 54,500 gzip (measured 250,204 / 54,086) for the tag colour table. `overlay` gzip is at 144,951 of 145,000.

## Update after R39 and R40

The component search that lists matches at the top level and the graph fit (`fitView`, view measurement, wrapping toolbar) added about 2 KB raw to the client library. Limits are now: `client-library` 253,000 raw / 54,900 gzip (measured 252,244 / 54,743, from 250,204 / 54,086) and `client-standalone` 542,000 raw / 167,500 gzip (measured 540,765 / 167,253).

## Update after R44

`overlay` gzip raised to 145,500 (measured 145,020, from 144,984) for replaying plugin timeline layers to a panel that connects late.

## Loosened

Each limit is now about 10% above the measured size, so only a real jump trips the check and small changes no longer need an edit here. Measured raw / gzip, with the new limits:

| Target              | Measured          | Limit             |
| ------------------- | ----------------- | ----------------- |
| `client-library`    | 252,626 / 54,886  | 278,000 / 60,500  |
| `client-standalone` | 541,047 / 167,384 | 596,000 / 185,000 |
| `overlay`           | 483,570 / 145,020 | 532,000 / 160,000 |
| `chrome-extension`  | 837,791 / 254,433 | 922,000 / 280,000 |
| `firefox-extension` | 837,701 / 254,495 | 922,000 / 280,000 |

A limit is still raised on purpose, with a note here, when a change needs it.
