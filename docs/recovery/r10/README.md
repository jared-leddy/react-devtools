# R10 — Official extension coexistence

> The `native-*`, `firefox-*` and `*-smoke` scripts, the `npm run test:*-smoke` commands and the `serve-fixture.mjs` and `fixture.tsx` files named below were removed in R43; they drove the pre-port panel. The `scripts/extension-e2e` suites replace them. This page is kept as the record of that issue.

Issue: [#255](https://github.com/jared-leddy/react-devtools/issues/255).

The previous document-start bootstrap claimed renderer attachment using a
placeholder `{renderer}` interface. When that hook won the global slot, the
official Components panel could not load a tree. The shared kit observer also
re-emitted renderer events that the official hook already owned.

Browser hosts now prepend the published React Developer Tools 8.0.1 browser
installer, pinned separately for Chrome and Firefox at revision `e94ff830eb`.
The overlay uses the Firefox installer. These assets include the real upstream
browser renderer implementation. Our core still owns normalized trees, identity,
read-only selected inspection, sessions, transport and the React frontend. See
[the boundary decision](BACKEND_DECISION.md).

The first hook keeps its object identity, injection function, maps and renderer
interfaces. Our observer delegates commit callbacks once and publishes only the
local commit/unmount notifications. It does not synthesize renderer interfaces
or repeat official renderer/attachment events. Repeated bootstrap execution is
idempotent. Unknown or protected hooks are preserved; our backend returns an
explicit failed handshake instead of showing an empty tree indefinitely.

Conservative initial settings are supplied only when our bootstrap owns the
hook. Existing settings remain owned by the existing installer. The official
agent remains responsible for its frontend and may update settings/filters.

## Compatibility boundary

- Native Chrome and Firefox are tested with official React Developer Tools
  **8.0.1** and a real React **19.1.1** app, in development and minified production.
  The fixture uses ordinary React `displayName` fields, props and state, without
  DevTools DOM annotations or synthetic component data.
- Each panel must select `CoexistCounter`, read `R10 observed prop`, observe the
  state transition **7 → 8**, then reconnect after reload and read **7** again.
  Development editable fields and production read-only fields are both checked.
- Installation order is recorded separately from actual hook ownership. Chrome
  preloads a shipped installer at document start; Firefox uses a disposable
  profile's frame-script preload before `DOMWindowCreated` completes. These
  controls execute real shipped bootstrap bytes. Neither mocks the hook,
  renderer, RPC transport or either frontend. The recorded ownership marker must
  agree with the requested order, or the run fails.
- The official Chrome service worker must finish registering its actual proxy,
  settings and hook scripts before navigation. Merely installing the extension
  does not establish readiness.
- Both installed products and both actual hook owners are exercised. Separate
  controls cover either extension alone, neither extension, and an unknown hook.
  React itself emits an expected outdated-DevTools warning for the deliberately
  incompatible hook; unrelated app errors fail the matrix.
- These results do not establish compatibility with every future official
  extension, React renderer or browser version. Existing top-document/session
  and read-only value limitations remain. Browser-store approval and Vue-style
  visual work are separate recovery issues.

## Reproduction

Build first and provide independently downloaded, pinned official artifacts:

```sh
npm run build
REACT_DEVTOOLS_OFFICIAL_CHROME=/path/to/unpacked-official-chrome \
REACT_DEVTOOLS_OFFICIAL_FIREFOX=/path/to/react_devtools-8.0.1.xpi \
REACT_DEVTOOLS_HOOK_SOURCE=/path/to/unpacked-official-firefox/build/installHook.js \
npm run test:coexistence
```

The matrix starts its own development/production fixture server on loopback port
9060, launches disposable native profiles and saves JSON receipts, logs and
unedited screenshots under `artifacts/r10-native`. It expects macOS Chrome and
Firefox Developer Edition; Chrome's executable can be overridden with
`CHROME_EXECUTABLE_PATH`. Native GUI evidence is a maintainer gate. Ordinary CI
also runs the pinned-hook integrity tests and their unchanged 80% coverage gate.
The test uses actual registered browser panels, not extension HTML opened as a
regular page. Firefox accesses panel DOM through its native Marionette actor.

## Size and provenance review

The pinned bootstrap adds real browser renderer support, not a new UI framework.
Final measured JS/CSS sizes are:

| Bundle  | Raw bytes | Gzip bytes | Previous raw/gzip limits | New raw/gzip limits |
| ------- | --------: | ---------: | -----------------------: | ------------------: |
| Overlay |   452,203 |    134,015 |         282,000 / 90,000 |   470,000 / 145,000 |
| Chrome  |   656,603 |    199,182 |        500,000 / 160,000 |   680,000 / 215,000 |
| Firefox |   657,209 |    199,654 |        500,000 / 160,000 |   680,000 / 215,000 |

Client library and standalone limits remain unchanged. These allowances explicitly
cover the browser-only upstream hook; the report measures JS/CSS and does not
count the separately shipped notices. Chrome's declared minimum moves from 102
to **114**, matching the pinned upstream package's minimum. No permission or
host-access expansion is introduced.

[`vendor/react-devtools-hook/8.0.1/provenance.json`](../../../vendor/react-devtools-hook/8.0.1/provenance.json)
records official package/installer hashes and the source revision. Original
installer bytes and notices are immutable inputs, verified during every build.
Generated scripts omit only the dangling upstream source-map comment. Each host
ships `THIRD_PARTY_NOTICES.txt` with upstream and bundled dependency notices.

There are no automatic upstream upgrades. Maintainers must review the new source
and third-party notices, update provenance, measure the bundle cost, and rerun
both browsers, both owners, both runtime modes, controls and all repository gates
before changing the pinned version. The old Phase 1 simulated-hook prototype is
explicitly historical; it cannot be used as compatibility evidence.

## Validation and delivery

Required checks include formatting, ESLint, typechecks, unit coverage, classic
script and pinned-hook coverage, bundle guards, packaging tests, Firefox UAT
helper tests, compiled session integration, full builds, bundle measurements and
the product smoke suite. No global coverage threshold is reduced.

The evidence manifest records browser versions, tested extension versions and
bootstrap hashes, selected values before/after commits and reload, controls,
builds and packaged archives. Development release versions are root **0.1.16**,
kit **0.0.25**, core **0.0.29**, overlay **0.0.16**, Chrome **0.0.24** and Firefox
**0.0.15**. This is a development release, not browser-store distribution.

See the [build, coverage and archive receipt](evidence/build.json), individual
native-case JSON and unedited screenshots in [the evidence directory](evidence/),
and its [SHA256SUMS](evidence/SHA256SUMS). All 13 native cases pass; Firefox Console
captures at selection, commit and reload contain no errors. Chrome's deliberately
unknown hook records React's expected warning and our explicit connection error.
