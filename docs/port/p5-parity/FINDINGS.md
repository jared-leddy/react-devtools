# Side-by-side parity capture (P5)

Vue DevTools 7.3.2 (`devtools/packages/playground/basic`, port 3000) against the
React client (`apps/vite-playground`, port 9020), both opened in the separate
window at 1920x828, dark mode. Reproduce with:

```sh
node scripts/parity/capture.mjs vue   http://localhost:3000/ docs/port/p5-parity/vue
node scripts/parity/capture.mjs react http://localhost:9020/ docs/port/p5-parity/react
node scripts/parity/compare.mjs docs/port/p5-parity/vue docs/port/p5-parity/react docs/port/p5-parity/diff
```

`pair-<page>.png` is Vue (left) next to React (right). `diff/` holds the
three-up diffs and `report.json`. The differing-pixel share is small on every
page because the background dominates; read the pairs, not the number.

Tabs the session has no data for are not in the rail, so the harness opens
those pages with `?route=/<page>` (the client honours it and skips restoring
the last route).

## What matches

Rail geometry and icons, the page frame, Overview (logo, cards, links,
shortcut hints), the Components search row and split panes, the Assets header
and search, the Graph toolbar and legend, the Settings cards, switches, scale
select and Debug button, and the empty states.

## What differs, and why

| Page       | Difference                                                                                 | Cause                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Overview   | `934 components`, `1 pages`                                                                | fixture content; the React playground is a different app                                                                 |
| Components | Vue shows `Routing` state and colored tags; React shows a `hooks` notice and neutral tags  | React sections are Props/Hooks/State/Context; tags are plain strings                                                     |
| Pages      | Vue lists 9 routes and has a "Current route" box; React has "Route to test" and no routes  | no route source or current-route RPC in the session (P6)                                                                 |
| Timeline   | Vue has the layer list (Mouse, Keyboard, ...) and a recording toggle; React shows neither  | the session has no timeline layers or recording control (P6)                                                             |
| Assets     | Vue lists 4 assets with previews; React says 0                                             | fixed in P6: the Vite plugin feeds assets into the session (`docs/recovery/SESSION_FEEDS.md`)                            |
| Graph      | Vue draws the module graph; React shows an empty canvas                                    | fixed in P6: the Vite plugin feeds the module graph and project root into the session (`docs/recovery/SESSION_FEEDS.md`) |
| Stores     | Vue shows the Pinia tree and Timeline/About tabs; React says no stores inspector           | no stores inspector registered in the session (P6)                                                                       |
| Settings   | Vue has App, Modules and Advanced groups with 11 tabs; React has the App group with 4 tabs | the other tabs are hidden until their data exists                                                                        |
| Rail       | Vue has 12 entries; React has 4-5                                                          | same data gating (Assets, Graph, Router, Stores, custom inspectors)                                                      |
| Accent     | green in Vue, blue in React                                                                | intended: the React logo blue                                                                                            |

No structural difference was found that is not explained by missing session
data. The unexplained-by-data items were the Timeline header (recording controls,
fixed in R25) and the Components tag colors, fixed in P6: a tree row now shows
only the tags that set a component apart (class, memo, forward-ref, lazy,
suspense, offscreen, portal, context provider and consumer, error boundary), in
colour, as Vue does, and custom inspector tags keep the plugin's colours.

## Found by the computed-style probes

Tree rows were 22.5px tall against Vue's 19.7px: the expand icon's inline SVG
made the row's line box taller. `ToggleExpanded` now renders its SVG as a block.
See [STYLE_PROBES.md](STYLE_PROBES.md) and [CLASS_PARITY.md](CLASS_PARITY.md).
