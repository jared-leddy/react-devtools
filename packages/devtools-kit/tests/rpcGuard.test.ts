import { runInNewContext } from 'node:vm';
import {
    EXTENSION_RPC_EVENT_KEY,
    EXTENSION_RPC_MESSAGE_SOURCE,
    isBoundedRpcPayload,
    isExtensionRpcEnvelope,
    isPlainJsonData,
    isSerializedRpcPayload,
    isValidRpcMessage,
    RPC_PAYLOAD_LIMITS,
    rpcSerializer
} from '../src/index';

const INERT = { i: '__rejected__', t: 's' };

describe('RPC payload guard', () => {
    it('accepts a round-tripped birpc request and response', () => {
        const request = {
            a: [new Map([[1, 2]])],
            i: 'abc',
            m: 'getState',
            t: 'q'
        };
        expect(
            rpcSerializer.deserialize(rpcSerializer.serialize(request))
        ).toEqual(request);
        const response = { i: 'abc', r: { big: 10n }, t: 's' };
        expect(
            rpcSerializer.deserialize(rpcSerializer.serialize(response))
        ).toEqual(response);
    });

    it.each([
        ['a string', 'x'],
        ['null', null],
        ['an array', [1]],
        ['a missing json member', { meta: {} }],
        ['an unexpected member', { extra: 1, json: {} }]
    ])(
        'turns %s into an inert message instead of throwing',
        (_label, payload) => {
            expect(rpcSerializer.deserialize(payload)).toEqual(INERT);
        }
    );

    it('rejects structurally valid payloads that are not birpc messages', () => {
        for (const json of [
            { t: 'q', m: 5, a: [] },
            { t: 'q', m: 'x'.repeat(500), a: [] },
            { t: 'q', m: 'ok', a: 'nope' },
            { t: 'q', m: 'ok', a: new Array(50).fill(0) },
            { t: 'x' },
            { t: 's' },
            'plain'
        ])
            expect(rpcSerializer.deserialize({ json })).toEqual(INERT);
    });

    it('never throws on malformed superjson metadata', () => {
        for (const meta of [
            'garbage',
            { values: 'garbage' },
            { values: { 'no.such.path': ['Map'] } }
        ])
            expect(() =>
                rpcSerializer.deserialize({
                    json: { i: 'a', r: 1, t: 's' },
                    meta
                })
            ).not.toThrow();
    });

    // A Firefox content script reads page messages through wrappers whose
    // prototypes belong to another realm.
    it('accepts plain data from another realm, and nothing else from it', () => {
        const reply = runInNewContext(
            '({ json: { i: "a", r: { rows: [{ name: "App" }] }, t: "s" } })'
        );
        expect(isSerializedRpcPayload(reply)).toBe(true);
        for (const source of [
            '({ a: new Date() })',
            '({ a: new Map() })',
            '({ a: new (class Foo {})() })',
            '({ a: new (class Foo extends Array {})() })',
            '({ a: () => 1 })'
        ])
            expect(isBoundedRpcPayload(runInNewContext(source))).toBe(false);
    });

    it('rejects __proto__ keys, accessors, functions and foreign prototypes', () => {
        expect(
            isBoundedRpcPayload(JSON.parse('{"a":{"__proto__":{"x":1}}}'))
        ).toBe(false);
        expect(
            isBoundedRpcPayload(
                Object.defineProperty({}, 'a', {
                    enumerable: true,
                    get() {
                        throw new Error('getter ran');
                    }
                })
            )
        ).toBe(false);
        expect(isBoundedRpcPayload({ a: () => 1 })).toBe(false);
        expect(isBoundedRpcPayload({ a: Symbol('x') })).toBe(false);
        expect(isBoundedRpcPayload({ a: new Date() })).toBe(false);
        expect(isBoundedRpcPayload({ a: new (class Foo {})() })).toBe(false);
    });

    it('does not run proxy traps that throw, and reports false', () => {
        const hostile = new Proxy(
            {},
            {
                ownKeys() {
                    throw new Error('trap');
                },
                getPrototypeOf() {
                    throw new Error('trap');
                }
            }
        );
        expect(isBoundedRpcPayload({ a: hostile })).toBe(false);
    });

    it('bounds depth, node count and string size within a time budget', () => {
        let deep: unknown = 'leaf';
        for (let index = 0; index < 100; index++) deep = { next: deep };
        expect(isBoundedRpcPayload(deep)).toBe(false);

        const wide = new Array(RPC_PAYLOAD_LIMITS.maxNodes + 50_000).fill(0);
        const started = Date.now();
        expect(isBoundedRpcPayload(wide)).toBe(false);
        expect(isBoundedRpcPayload({ big: 'x'.repeat(5_000_000) })).toBe(false);
        expect(
            isBoundedRpcPayload({
                a: 'x'.repeat(3_000_000),
                b: 'x'.repeat(3_000_000),
                c: 'x'.repeat(3_000_000),
                d: 'x'.repeat(3_000_000),
                e: 'x'.repeat(3_000_000),
                f: 'x'.repeat(3_000_000)
            })
        ).toBe(false);
        expect(Date.now() - started).toBeLessThan(2000);
    });

    it('terminates on cyclic structures', () => {
        const cyclic: Record<string, unknown> = {};
        cyclic.self = cyclic;
        expect(isBoundedRpcPayload(cyclic)).toBe(false);
    });

    it('validates birpc message shapes', () => {
        expect(isValidRpcMessage({ t: 'q', m: 'a', a: [] })).toBe(true);
        expect(isValidRpcMessage({ t: 's', i: 'x' })).toBe(true);
        expect(isValidRpcMessage(null)).toBe(false);
        expect(isValidRpcMessage({ t: 'q', m: '', a: [] })).toBe(false);
        expect(isSerializedRpcPayload({ json: {} })).toBe(true);
    });
});

describe('extension envelope', () => {
    const source = EXTENSION_RPC_MESSAGE_SOURCE.PROXY_TO_SERVER;
    const base = {
        event: EXTENSION_RPC_EVENT_KEY,
        payload: { json: {} },
        source
    };

    it('accepts exactly event, payload and source', () => {
        expect(isExtensionRpcEnvelope(base, source)).toBe(true);
    });

    it.each([
        ['an extra member', { ...base, extra: 1 }],
        ['a non-RPC payload', { ...base, payload: 'text' }],
        ['a wrong source', { ...base, source: 'other' }],
        ['a wrong event', { ...base, event: 'other' }],
        ['an array', [base]],
        ['null', null]
    ])('rejects %s', (_label, value) => {
        expect(isExtensionRpcEnvelope(value, source)).toBe(false);
    });

    it('does not throw on a hostile proxy envelope', () => {
        const hostile = new Proxy(
            {},
            {
                ownKeys() {
                    throw new Error('trap');
                }
            }
        );
        expect(isExtensionRpcEnvelope(hostile, source)).toBe(false);
    });
});

describe('plain data fast path', () => {
    it('recognises data SuperJSON would pass through unchanged', () => {
        expect(
            isPlainJsonData({ a: [1, 'two', null, true], b: { c: 1.5 } })
        ).toBe(true);
        expect(isPlainJsonData(Object.create(null))).toBe(true);
    });

    it('leaves everything with a type annotation to SuperJSON', () => {
        const cyclic: Record<string, unknown> = {};
        cyclic.self = cyclic;
        const sparse: unknown[] = [1];
        sparse[2] = 3;
        class Custom {}

        for (const value of [
            undefined,
            { a: undefined },
            new Date(),
            new Map(),
            new Set(),
            Number.NaN,
            Number.POSITIVE_INFINITY,
            -0,
            10n,
            Symbol('x'),
            () => 1,
            new Custom(),
            sparse,
            cyclic,
            JSON.parse('{"__proto__": {"x": 1}}'),
            { constructor: 1 }
        ])
            expect(isPlainJsonData(value)).toBe(false);
    });

    it('gives up on very deep or very large data instead of walking it', () => {
        let deep: unknown = 1;
        for (let level = 0; level < 100; level++) deep = { next: deep };
        expect(isPlainJsonData(deep)).toBe(false);
        expect(
            isPlainJsonData(new Array(10).fill(0), { maxDepth: 4, maxNodes: 5 })
        ).toBe(false);
    });

    it('serializes plain data without rebuilding it', () => {
        const message = { t: 's', i: '1', r: { components: [{ id: 'a' }] } };
        const wire = rpcSerializer.serialize(message) as {
            json: unknown;
            meta?: unknown;
        };
        expect(wire.json).toBe(message);
        expect(wire).not.toHaveProperty('meta');
        expect(rpcSerializer.deserialize(wire)).toEqual(message);
    });

    it('still routes undefined through SuperJSON', () => {
        const wire = rpcSerializer.serialize({ t: 's', i: '1', r: undefined });
        expect((wire as { json: unknown }).json).not.toEqual({
            t: 's',
            i: '1',
            r: undefined
        });
    });
});
