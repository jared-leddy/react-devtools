# R10 browser-hook boundary

R02 retained the local normalized tree/state adapter subject to real coexistence
verification. R10's baseline on main `5593907` demonstrates why the old early hook
cannot remain the browser bootstrap: when it wins, the installed official 8.0.1
Components panel remains at “Loading React Element Tree.” Its placeholder
renderer interface cannot service the official agent.

Official 8.0.1 constructs real renderer interfaces inside its browser hook;
its separately injected compact backend supplies the agent/bridge and consumes
those interfaces. Adding a `rendererInterfaces` or `backends` Map does not provide
the renderer implementation. Re-emitting its renderer events is also incorrect.

The selected bounded correction pins the published browser hook installer from
React Developer Tools 8.0.1, revision `e94ff830eb`, at document start. It keeps the
local Fiber registry, normalized sessions, inspection serializer, transports and
React UI. No official frontend or Node-oriented backend package is added to the
product. The browser hook includes its upstream renderer implementation; this is
an explicit third-party runtime integration, not a claim that a tiny observer
implements the full official contract.

The first installer owns the global hook. Our observer delegates commit callbacks
once, never replaces renderer injection/maps/interfaces, and never fabricates a
`renderer-attached` event. Hook-owned maps and renderer objects remain page-local.
Unknown incompatible or protected hooks stay untouched and receive an explicit
failed handshake rather than an empty or fabricated component tree.

The host supplies conservative initial hook settings only when its own bootstrap
wins. An existing hook retains its settings. The official agent can subsequently
update hook settings and component filters. Browser extension startup and script
registration are asynchronous: tests wait for the actual registered proxy,
settings and hook scripts, then record/control hook execution separately from
extension installation order.

The Chrome and Firefox hook assets are pinned independently to their published
packages; manifests, package and installer hashes, source revision, notices and
update responsibilities are recorded alongside the assets. The web overlay uses
the Firefox installer, whose console formatting uses standard CSS console
formatting available in Chromium as well. Runtime testing, rather than a method
shape or Map, establishes the supported compatibility boundary.

This adds a measured browser-only bootstrap cost. Bundle allowances must be
adjusted explicitly for the hook and notices, with final before/after bytes in
the delivery evidence. Client library allowances and browser permissions do not
change. No silent upstream upgrades are permitted: maintainers must refresh
provenance/notices and repeat both native products, both hook orders,
development/production, absent-extension and unknown-hook checks. Native results
and limitations are recorded in this issue's README at delivery.
