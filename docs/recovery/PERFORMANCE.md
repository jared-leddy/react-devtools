# R26: backend and panel overhead

Measured with `scripts/perf/measure.mjs`; budgets in `scripts/perf/budgets.json`.

## Machine

Intel Core i9-9980HK @ 2.40 GHz, 16 cores, 32 GB, Node v24.22.3, macOS (Darwin 24.5.0), Chromium 153.0.8010.12. Raw numbers: `docs/recovery/perf/results.json`.

## Method

- Fixture: `apps/vite-playground` with `?perf=N` (1 to 50,000). N renders exactly N components (fan-out 8, no wrapper DOM). `window.__perfBurst(commits, intervalMs)` updates one state value repeatedly.
- Page cost and panel cost are measured separately through CDP `Performance.getMetrics` (`TaskDuration`, `JSHeapUsedSize`) on the fixture page and on the panel page.
- Runs per metric: open 3, search 5, select 5, burst 3. Reported as p50 and p95.
- Burst = 200 commits at 16 ms. A control burst runs before the panel connects, so DevTools overhead is the difference.

## Results (p50 / p95)

| Metric                             | 300         | 1,000       | 10,000      |
| ---------------------------------- | ----------- | ----------- | ----------- |
| Open: panel ready (ms)             | 122 / 124   | 135 / 136   | 395 / 403   |
| Open: page task (ms)               | 205 / 231   | 261 / 264   | 719 / 730   |
| Open: panel task (ms)              | 109 / 110   | 123 / 124   | 208 / 211   |
| Search (ms)                        | 321 / 324   | 312 / 324   | 324 / 325   |
| Select (ms)                        | 39 / 45     | 39 / 42     | 38 / 45     |
| Burst page task, DevTools off (ms) | 201 / 238   | 194 / 222   | 160 / 166   |
| Burst page task, DevTools on (ms)  | 1155 / 1193 | 1229 / 1345 | 2028 / 2045 |
| Burst panel task (ms)              | 511 / 545   | 503 / 513   | 461 / 495   |
| Burst page heap growth (MB)        | 0.3 / 1.2   | 0.3 / 1.18  | 0.31 / 1.14 |

Search is dominated by the client's 300 ms debounce, not backend work.

## Before

At 300 components a 200-commit burst cost 48,931 ms of page task and 9,205 ms of panel task. At 1,000 and 10,000 components the panel never connected ("DevTools handshake timed out").

## Root causes and fixes

1. Every flat component carried its whole nested subtree on the wire (O(N x depth)). Flat entries now hold child references only.
2. The receiver guard (`maxNodes` 250,000) rejected large snapshots. Raised to 600,000 (kit guard and both extension relays). A 12,000-component worst case stays under 60% of it (`tests/wireBudget.test.ts`).
3. SuperJSON walked plain data. `rpcSerializer.serialize` now sends plain JSON data directly (`isPlainJsonData`).
4. A full tree walk and identity reconcile ran on every commit. Commits now only mark the root stale (`noteCommit`); reconciliation happens on read.
5. The whole tree was resent on every refresh. Unchanged trees are skipped; `componentsRevision` tells the panel to drop cached values.
6. Panel value requests forced the throttled refresh. Fibers are now resolved from the instance map first.
7. The 1 s heartbeat compared against the unflushed revision and triggered repeated full resyncs. It now compares the published revision.
8. `rootEvents` grew without bound. Capped at 200.

Refreshes are throttled: the first after a quiet period runs at once, later ones wait `max(100 ms, 4 x last cost)`, capped at 2 s.

## Limits

- Trees over 12,000 components are cut; the Components page shows "Showing the first N of M components." (`tree-node-limit-truncated`).
- Root events: 200.

## Budgets

p95 ceilings, about 2.5x the measured values: see `scripts/perf/budgets.json`. Run `npm run perf` after `npx turbo build`; it starts the playground, measures and checks. It is not part of the standard gate because it needs a browser.

## Bundle budgets

The core changes (reference children, throttle, plain-JSON serializer) and the truncation notice raised `client-library` to 248,000 raw / 53,500 gzip and `overlay` raw to 485,000 (measured 481,106; gzip 144,259 is still under 145,000).

## Not covered

- Real extension relay paths in Chrome and Firefox (R28 onward).
- Machines other than the one above; the budgets are only meaningful relative to it.
- Recording (timeline) cost beyond the bounded event buffers.
