# R28: real-app fixture matrix

`npm run test:fixtures` builds the repo and runs every fixture in Chromium. `node scripts/fixtures/verify.mjs results.json` also writes the results.

## What the harness does

Each page gets the two scripts the extension puts in a page's main world, `prepare.js` then `user-app.js`, before any page script. The harness talks to that backend over the same `postMessage` channel the extension's proxy uses.

It does **not** load the extension, the isolated-world proxy, the background or the panel. Those belong to R29 (Chrome) and R30 (Firefox).

The React and Next fixtures import only React and Next: no DevTools package, plugin or DOM annotation. The store fixture is the exception, because a store reaches DevTools only through an adapter.

## Matrix

| Fixture                    | What it is                                                                        | Known names and values                                                                                                                                                                                      | Interaction checked                      |
| -------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `react-development`        | React 19.1.1 development build                                                    | `MatrixApp`, `HookCounter` (hook 7, context `dark`, prop `Hook count`), `ClassCounter` (`total` 11), `MemoBadge`, `ForwardField`, `LazyPanel`, `PortalContent`, `SecondRootWidget` (`second root`); 2 roots | Click: hook 7 becomes 8                  |
| `react-production`         | Minified production build with `keepNames`                                        | Same as above                                                                                                                                                                                               | Same                                     |
| `react-production-mangled` | Minified production build without `keepNames`                                     | Names are mangled, as expected; 2 roots; props still readable                                                                                                                                               | None                                     |
| `csp`                      | Development build under `default-src 'none'; script-src 'self'; style-src 'self'` | Same as development; no CSP violations                                                                                                                                                                      | Click                                    |
| `stores`                   | Nekuta store `cart` (`items` 3) registered through `@devtools/nekuta-plugin`      | `cart` store listed and read                                                                                                                                                                                | Edit `items` to 5; page shows `Items: 5` |
| `no-react`                 | Plain HTML                                                                        | No roots, no components                                                                                                                                                                                     | Handshake succeeds                       |
| `empty-root`               | `root.render(null)`                                                               | No components                                                                                                                                                                                               | Handshake succeeds                       |
| `incompatible-hook`        | A hook with `supportsFiber: false` is already installed                           | Handshake refused                                                                                                                                                                                           | App still renders and responds           |
| `next-app-router`          | Next 15.5 App Router, dev server                                                  | `NextAppCounter` (21)                                                                                                                                                                                       | Click: 22                                |
| `next-pages-router`        | Next 15.5 Pages Router, dev server                                                | `NextPagesCounter` (31)                                                                                                                                                                                     | Click: 32                                |

## Findings

- A bundler can rename a component: esbuild turned `const MemoBadge = memo(function MemoBadge…)` into `MemoBadge2` until `keepNames` was set. Production builds without `keepNames` lose names entirely; DevTools cannot recover them.
- With `root.render(null)`, no root is reported at all.

## Not covered

- Next production builds (names are mangled like any production build).
- React 18 and older. Only the installed React 19.1.1 is exercised.
- Firefox, and the installed extension (R29, R30).
- The CSP case covers the page scripts' own behaviour. Injected scripts run through the browser's automation channel, not as an installed extension's content scripts.
