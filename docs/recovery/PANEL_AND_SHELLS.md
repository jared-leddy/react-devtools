# Panel toggle and the disabled popup

## Panel toggle (client to overlay)

Vue's client sends `rpc.emit('toggle-panel', visible?)` so the overlay shows, hides or flips its floating panel. Ours is a `postMessage` from the client iframe to the overlay, next to the existing `react-devtools:client-state` message.

- **Message:** `{ type: 'react-devtools:toggle-panel', visible?: boolean }`. Client side: `togglePanel(visible?)` in `composables/panel.ts`. It does nothing when the client is not inside an overlay (own window, standalone).
- **Overlay:** accepts it only from its own iframe's window, and only when `visible` is a boolean or missing. Anything else is ignored.
- **Uses:** Alt+Shift+D inside the panel (the overlay only hears the key while the page has focus); the Color Picker command hides the panel before the eyedropper opens.
- **Not used for the component picker.** Vue's client hides the panel around picking because its overlay does not know about picking. Ours does (it follows the page backend's inspect mode and restores the earlier state), and a second hide/show from the client would race with that restore, so the Components page does not send it.

## Disabled popup (detector to toolbar)

Vue's detector reports `devtoolsEnabled` and the background picks `enabled` or `disabled`. For React:

1. `content/detector.ts` (shared by Chrome and Firefox) adds `devtoolsEnabled` to the detection message. It is false when every renderer that reports its build has `bundleType` 0 (a production build). A renderer that does not report it counts as enabled. If a development renderer registers after a production one was reported, the detector signals again.
2. Both `content/proxy.ts` files forward the flag to the background. A message without it means enabled.
3. Both `background.ts` files call `setPopup` with `popups/disabled.html` and set the title "React DevTools - React detected, inspection unavailable". The icon stays coloured, as in Vue.

## Verified

Unit tests: overlay (2 new), client (3 new), Chrome and Firefox entrypoints (detector, proxy and background cases in both). Not run in a real browser: the installed Chrome and Firefox extensions, and the real popup switching on a production React page.

## Not covered

- Pages where React is a production build but does not pass `bundleType` to the hook count as enabled.
- The overlay's own shortcut matches `event.key`, which differs from the `code` check the client uses on macOS when Option is held. Left unchanged.
