/**
 * Structural limits for RPC payloads that arrive from another context.
 *
 * Page-level messaging cannot authenticate its sender against hostile code
 * running in the same page, so every inbound payload is treated as untrusted
 * data: it is checked for shape and size before it is deserialized, and the
 * receiving side only ever dispatches to an explicit method allowlist.
 */
export const RPC_PAYLOAD_LIMITS = {
    maxArguments: 8,
    maxDepth: 64,
    maxMethodLength: 128,
    maxNodes: 600_000,
    maxStringLength: 4_000_000,
    maxTotalStringLength: 16_000_000
} as const;

const FORBIDDEN_KEYS = new Set(['__proto__']);

/**
 * `Object.prototype` of any realm: the only object here with no prototype of
 * its own. A Firefox content script reads page messages through wrappers, so
 * their `Object.prototype` is not the script's.
 */
function isRootPrototype(prototype: unknown): boolean {
    return Object.getPrototypeOf(prototype) === null;
}

/** `Array.prototype` of any realm: itself an array, one step below the root. */
function isArrayPrototype(prototype: unknown): boolean {
    return (
        Array.isArray(prototype) &&
        isRootPrototype(Object.getPrototypeOf(prototype))
    );
}

/**
 * Walks a structured-clone payload without invoking accessors and reports
 * whether it is plain data within the limits. Never throws.
 */
export function isBoundedRpcPayload(
    payload: unknown,
    limits: typeof RPC_PAYLOAD_LIMITS = RPC_PAYLOAD_LIMITS
): boolean {
    let nodes = 0;
    let totalString = 0;
    const stack: Array<{ depth: number; value: unknown }> = [
        { depth: 0, value: payload }
    ];

    try {
        while (stack.length > 0) {
            const { depth, value } = stack.pop()!;
            nodes += 1;

            if (nodes > limits.maxNodes || depth > limits.maxDepth)
                return false;

            if (typeof value === 'string') {
                totalString += value.length;
                if (
                    value.length > limits.maxStringLength ||
                    totalString > limits.maxTotalStringLength
                )
                    return false;
                continue;
            }

            if (typeof value === 'function' || typeof value === 'symbol')
                return false;
            if (typeof value !== 'object' || value === null) continue;

            const prototype = Object.getPrototypeOf(value);
            const isArray = Array.isArray(value);

            if (
                prototype !== null &&
                !isRootPrototype(prototype) &&
                !(isArray && isArrayPrototype(prototype))
            )
                return false;

            if (isArray) {
                if ((value as unknown[]).length + nodes > limits.maxNodes)
                    return false;
                for (
                    let index = 0;
                    index < (value as unknown[]).length;
                    index++
                ) {
                    const descriptor = Object.getOwnPropertyDescriptor(
                        value,
                        index
                    );
                    if (descriptor && 'get' in descriptor) return false;
                    stack.push({ depth: depth + 1, value: descriptor?.value });
                }
                continue;
            }

            for (const key of Object.keys(value)) {
                if (FORBIDDEN_KEYS.has(key)) return false;
                totalString += key.length;
                const descriptor = Object.getOwnPropertyDescriptor(value, key);
                if (!descriptor || 'get' in descriptor || 'set' in descriptor)
                    return false;
                stack.push({ depth: depth + 1, value: descriptor.value });
            }
        }
    } catch {
        return false;
    }

    return totalString <= limits.maxTotalStringLength;
}

/**
 * The wire form of an RPC message after SuperJSON serialization: a plain
 * object with a `json` member and an optional `meta` member.
 */
export function isSerializedRpcPayload(payload: unknown): boolean {
    if (typeof payload !== 'object' || payload === null) return false;
    if (Array.isArray(payload)) return false;
    const keys = Object.keys(payload);

    return (
        keys.includes('json') &&
        keys.every((key) => key === 'json' || key === 'meta') &&
        isBoundedRpcPayload(payload)
    );
}

/** Checks the decoded birpc message ("request" or "response") structure. */
export function isValidRpcMessage(message: unknown): boolean {
    if (typeof message !== 'object' || message === null) return false;
    const record = message as Record<string, unknown>;

    if (record.t === 'q') {
        return (
            typeof record.m === 'string' &&
            record.m.length > 0 &&
            record.m.length <= RPC_PAYLOAD_LIMITS.maxMethodLength &&
            Array.isArray(record.a) &&
            record.a.length <= RPC_PAYLOAD_LIMITS.maxArguments &&
            (record.i === undefined ||
                (typeof record.i === 'string' && record.i.length <= 64))
        );
    }

    if (record.t === 's')
        return typeof record.i === 'string' && record.i.length <= 64;

    return false;
}

const SUPERJSON_FORBIDDEN_KEYS = new Set([
    '__proto__',
    'constructor',
    'prototype'
]);

/**
 * True when SuperJSON would pass the value through unchanged: strings,
 * booleans, null, ordinary finite numbers, and plain objects and arrays of
 * those, without cycles. Walking such data through SuperJSON only rebuilds it
 * (it copies a path array for every value), which costs seconds for a large
 * component tree. Anything else, including `undefined`, Dates, Maps, NaN,
 * `-0` and sparse arrays, takes the SuperJSON route.
 */
export function isPlainJsonData(
    payload: unknown,
    limits: { maxDepth: number; maxNodes: number } = {
        maxDepth: 48,
        maxNodes: 2_000_000
    }
): boolean {
    let nodes = 0;
    const stack: Array<{ depth: number; value: unknown }> = [
        { depth: 0, value: payload }
    ];

    while (stack.length > 0) {
        const { depth, value } = stack.pop()!;
        nodes += 1;
        if (nodes > limits.maxNodes || depth > limits.maxDepth) return false;

        if (value === null) continue;
        const kind = typeof value;
        if (kind === 'string' || kind === 'boolean') continue;
        if (kind === 'number') {
            if (!Number.isFinite(value) || Object.is(value, -0)) return false;
            continue;
        }
        if (kind !== 'object') return false;

        if (Array.isArray(value)) {
            if (Object.getPrototypeOf(value) !== Array.prototype) return false;
            for (let index = 0; index < value.length; index++) {
                if (!(index in value)) return false;
                stack.push({ depth: depth + 1, value: value[index] });
            }
            continue;
        }

        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) return false;
        for (const key of Object.keys(value as object)) {
            if (SUPERJSON_FORBIDDEN_KEYS.has(key)) return false;
            stack.push({
                depth: depth + 1,
                value: (value as Record<string, unknown>)[key]
            });
        }
    }

    return true;
}
