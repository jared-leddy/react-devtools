# Changelog

## 0.1.17

- Put every package, both extension manifests and the root on one version.
- Remove the vendored Vue DevTools source and the scripts that read it
  (icon, theme and port-manifest generators, the parity tools). Its MIT
  licence stays in `scripts/licenses/Vue-DevTools-MIT.txt`.
- Show the floating panel in Firefox: the page now answers a panel whose ready
  signal arrived before it listened.
- Forget cleared Timeline events so a panel opened later does not replay them.
- Replay plugin timeline layers and events to a panel that connects late.
- Set the durable Firefox add-on ID and use the store description in both
  manifests. Extensions: Chrome 0.1.17 and Firefox 0.1.17.

## 0.1.16

- Replace the browser hook placeholder with pinned official 8.0.1 browser
  installers while retaining the local normalized tree, inspection and session
  backend. Preserve existing renderer injection, interfaces and event ownership.
- Observe commits once across repeated installs, reject protected hooks without
  modifying them, and surface an explicit incompatible-hook connection failure.
- Add a native Chrome/Firefox coexistence matrix for both hook owners,
  development/production, real selected values, commits, reload and controls.
- Ship verified upstream notices and provenance; explicitly account for the
  browser-renderer bundle cost. Chrome now requires version 114 or newer.
- Development extension versions: Chrome 0.0.24 and Firefox 0.0.15.

## 0.1.15

- Connect real page picking, hover highlights and scroll actions to current Fiber
  identities; reveal picked rows through filters and collapsed ancestors.
- Capture nested and portal targets, including same-origin frame portals, and
  remove picker listeners and overlays on cancellation, navigation or disconnect.
- Open available source locations through native browser DevTools resources; hide
  actions without source metadata or host support and display action failures.
- Serialize selected inspections during continuous app commits and retain observed
  values until replacement, without accepting obsolete selections or sessions.
- Add native Chrome and Firefox page-action evidence and a Chromium picker CI
  gate. Development extensions: Chrome 0.0.23 and Firefox 0.0.14.

## 0.1.14

- Reconnect native sessions with fresh snapshots after document/port changes and
  worker restarts; clear obsolete values and selections immediately on disconnect.
- Bootstrap a passive, idempotent page backend at document start and restore it
  after page lifecycle teardown. Reuse isolated relay listeners across reconnects.
- Enforce top-document routing, reject foreign-window messages and retired ports,
  and clean up owned listeners, requests and reconnect timers on disposal.
- Add actual multi-tab/frame, reload, React Fast Refresh, worker stop/start,
  restricted-document and DevTools reopen evidence. Native Chromium lifecycle
  checks join CI. Development extensions: Chrome 0.0.22 and Firefox 0.0.13.

## 0.1.13

- Inspect committed props, nested hook slots, reducer values, class state and
  observed context in separate read-only sections, fetched only on demand.
- Preserve typed values and show explicit unavailable/truncated markers. Bound
  collection, depth, string and total expansion; skip property accessors.
- Stop treating class state as hook lists or guessing production reducer kinds.
  Keep raw context values out of pushed component-tree metadata.
- Add development/production value fixtures, web-host CI scenarios and real native
  Chrome/Firefox inspection evidence. Development builds: Chrome 0.0.21,
  Firefox 0.0.12; not approved browser-store releases.

## 0.1.12

- Give components opaque root-scoped identities that survive alternate Fibers,
  keyed reordering and display-name changes. Retire identities on unmount.
- Preserve available wrapper names and tags, source locations and React keys;
  retain truthful minified or anonymous labels when richer metadata is absent.
- Resolve inspection and highlighting through the same root-scoped Fiber map,
  keeping DOM lookup inside the selected subtree. Include observed DOM bounds
  in on-demand inspection replies.
- Add real development and production identity regressions across overlay and
  standalone hosts, plus native extension diagnostics. Development artifacts:
  Chrome 0.0.20 and Firefox 0.0.11; browser-store readiness remains separate work.

## 0.1.11

- Replace production demo components and parent-DOM tree polling with real,
  session-backed component models. Keep synthetic trees in tests only.
- Show selected components' observed props and hook values on demand, with
  revision/selection guards against stale replies and honest failure states.
- Share the page backend across native extensions, overlay and isolated
  standalone windows. Exclude the overlay's own root/renderer from app facts.
- Install the overlay hook before the app's React bundle; remove fabricated
  renderer/version/root/timing facts and panel-derived app route counts.
- Add unannotated development/minified-production/empty/non-React host checks,
  production-output guards and native Chrome/Firefox inspector evidence.
- Raise only the overlay payload budget to account for its real page backend;
  unit coverage gates remain unchanged. Development extension artifacts:
  Chrome 0.0.19 and Firefox 0.0.10, not approved browser-store releases.

## 0.1.10

- Add protocol-v2 session/stream identities, atomic revisions, coalesced updates,
  snapshot reconciliation and revision-only heartbeats for missed final updates.
- Stop page producers and queued work when native DevTools closes; rehydrate a
  fresh stream when a new session opens. Retain legacy direct RPC compatibility
  without advertising an invented versioned stream.
- Preserve renderer/root metadata and observed commit counts; distinguish child
  removal from real root unmount and do not reuse root IDs within an active stream.
- Invalidate component caches on commits and inspect values on demand instead of
  collecting every component value on each commit. Inspector UI remains R05/R06.
- Add native live-update/disconnect/reopen evidence and real compiled transport
  regression tests. Coverage gates and bundle budgets remain unchanged.
- Fix Firefox's fast-page hook startup race with native MAIN-world injection;
  Firefox 128 or newer is now required.
- Development artifacts: Chrome 0.0.18 and Firefox 0.0.9. Not store-approved builds.

## 0.1.9

- Add versioned, backend-confirmed sessions, explicit capabilities, subscriptions
  and disposal; connect native Chrome/Firefox panels to the client provider.
- Render actual renderer/root metadata and honest handshake failure states.
  Component inspection remains explicitly unavailable in session-backed panels
  until the recovery inspection work is complete.
- Fix native Chrome framing, classic content-script isolation, Firefox script
  delivery, document-start proxy injection and the navigation relay startup race.
- Add typed embedding examples, StrictMode/disposal/failure tests and classic
  script build coverage. Existing coverage and bundle gates remain unchanged.
- Development builds: Chrome 0.0.17, Firefox 0.0.8. These are unpacked/temporary
  extension artifacts, not approved browser-store releases or a finished UI.
