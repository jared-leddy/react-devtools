# Bridge and value-serialization security

## Threat model

The page backend talks to the panel over `window.postMessage` (page to content
script), a `runtime.connect` port (content script to background, and
background to panel). **Page-level messaging cannot authenticate its sender
against hostile code running in the same page.** Any script in the page can
post a message that looks like ours. We therefore never rely on "the message
came from the extension" for safety. We rely on three things instead:

1. Every inbound payload is treated as untrusted data and bounded.
2. The page only exposes a short allowlist of read and inspect operations.
3. The extension holds no capability the page does not already have, and the
   page backend never receives extension-only capabilities.

## What is enforced

| Layer                                        | Check                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Window envelope (`isExtensionRpcEnvelope`)   | Exactly `event`, `payload`, `source`; the event key and direction must match; the payload must be a SuperJSON wrapper (`{ json, meta? }`) within limits. Messages from another window (`event.source !== window`) are ignored.                                                                                                                                   |
| Payload guard (`isBoundedRpcPayload`)        | Plain data only: no functions, symbols, accessors, class instances or `__proto__` keys; depth ≤ 64; ≤ 600,000 nodes; strings ≤ 4 MB each and 16 MB total. It never throws, never runs an accessor, and treats a throwing proxy trap as a rejection.                                                                                                              |
| Deserializer (`rpcSerializer.deserialize`)   | Never throws. A payload that fails the guard, fails SuperJSON, or is not a birpc message (`t` of `q` or `s`, method name ≤ 128 chars, ≤ 8 arguments) becomes an inert acknowledgement for an id nobody is waiting on, so it cannot reach a handler or crash the page.                                                                                            |
| Page RPC surface (`PAGE_RPC_ALLOWLIST`)      | The server object is built from an allowlist with a null prototype. Store mutators (`updateState`, `updateRoots`, `registerCustom*`, `recordFiberRootEvent`, `addTimeline*`) and `getState` are not reachable remotely, and `constructor` or `__proto__` do not resolve.                                                                                         |
| Inspector edits (R12) and page actions (R14) | Path and value validation, forbidden segments, read-only categories, in-app navigation only, command ids validated.                                                                                                                                                                                                                                              |
| Background relay (Chrome and Firefox)        | Content-script ports must come from the top frame of a tab. Panel ports must be named with a numeric tab id and must not carry a `sender.tab` (a web page cannot pose as a panel). Ports from another extension id are ignored. Only bounded RPC payloads are relayed; the background's own disconnect event cannot be injected by a port. Each tab is isolated. |
| Value formatting (`valueFormat.ts`)          | Depth 4, 50 entries, 500 nodes, 10,000-character strings; cycles are tracked; accessors are shown as "[Accessor not evaluated]" and never run; keys are read with a bounded `for…in` instead of `Object.keys`; names, keys and RegExp sources are clipped to 200 characters.                                                                                     |

## Known limits (stated, not fixed)

- A script in the page can still read anything the page backend sends, and can
  call the allowlisted methods. The allowlist is read, inspect, highlight,
  edit-with-validation and run-registered-command only.
- A page can use a `Proxy` whose traps run page code during formatting. Our
  formatter wraps each read in `try/catch` and bounds the node budget, but it
  cannot stop page code from running when we touch a proxy the page made.
- The content script is the only place allowed to relay between the page and
  the extension. It does not hold more privilege than a normal content script.
