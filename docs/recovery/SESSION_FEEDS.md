# Session data feeds: assets, module graph, project root

The Assets and Graph pages read `state.assets`, `state.graph` and `state.projectRoot` from the session. Before this change nothing filled them: the Vite plugin answered asset and graph requests, but no code in the page asked, and the page's session snapshot left the fields out.

## Path

1. **Vite plugin (server).** Unchanged: asset list, module graph, update events. New: a `devtools:feed:root` request that answers with `server.config.root` (`installViteFeedRpc`).
2. **Feed script (page).** The plugin serves a virtual module (`virtual:react-devtools-feed`) and injects it into `index.html`, or into the `appendTo` module on the same line as the overlay import, so line numbers do not move. It runs `startViteSessionFeed` over `import.meta.hot`. It asks for assets, the graph and the root, asks again on the server's update events, and drops answers to superseded requests. It converts them to the session shapes. Importers of an asset come from the graph. It is skipped when `assets` and `graph` are both `false`.
3. **Kit registry.** The script stores plain data under `Symbol.for('react-devtools.session-feed.v1')` on `globalThis`. `@devtools/kit` exports `getSessionFeed`, `setSessionFeed` and `subscribeSessionFeed`. Reads re-validate everything, because the page can write to that key.
4. **Page backend.** `connectPagePlugins` copies the feed into the store (`setAssets`, `setGraph`, `setProjectRoot`) once on connect, if there is anything, and on each change. `createSessionState` now includes `assets`, `graph` and `projectRoot`.
5. **Panel.** Assets details show file size, last modified, image size and aspect ratio when reported. The graph uses `state.projectRoot` and falls back to inferring it from the module paths.

## Limits

The receiver allows 600,000 nodes and 16 million characters per message. A full 12,000-component tree takes about 60% of the nodes. The feed is cut to fit what is left: at most 3,000 assets, 3,000 modules, 25 links per module and 2,048 characters per string, and 4 million characters in total (entries after that are dropped). `wireBudget.test.ts` checks the worst case with a full tree. Nothing tells the panel when the feed was cut.

## Privacy

Absolute file paths (module ids, project root) go to the page and the panel. This only happens on a Vite dev server, which already served the same paths to the graph RPC. Production builds have no plugin and no feed.

## Verified

- Unit tests: kit registry (6), plugin feed (11 new, 3 updated), core bridge and snapshot (3 new), client (2 new).
- Live in Chromium against the playground: 65 assets, 70 modules and the project root reached the page; the Assets page listed 65 assets; the Graph page drew the module graph; the details drawer showed `Image Size 160 x 96`, `Aspect Ratio 5:3`, `File size 513 B`, a modified time and the importer. Screenshots: `docs/port/p6-feed-assets.png`, `p6-feed-graph.png`, `p6-feed-asset-details.png`.

## Not covered

- The installed Chrome and Firefox extensions. The feed needs the page to run the Vite plugin's script, and the extension relay path was not run in a real browser.
- The asset scanner lists every file under the project root, including config and docs, not only browser assets. That is existing plugin behavior.
- Next.js and React Router plugins have no feed.
