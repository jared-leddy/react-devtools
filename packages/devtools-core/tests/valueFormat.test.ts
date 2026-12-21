import { formatDisplayableValue } from '../src/index.js';

describe('displayable value formatter', () => {
    it('returns JSON-safe primitive values directly', () => {
        expect(formatDisplayableValue(null)).toBeNull();
        expect(formatDisplayableValue('hello')).toBe('hello');
        expect(formatDisplayableValue(42)).toBe(42);
        expect(formatDisplayableValue(true)).toBe(true);
    });

    it('formats non-JSON primitive values as custom placeholders', () => {
        expect(formatDisplayableValue(undefined)).toEqual({
            _custom: {
                display: 'undefined',
                type: 'undefined'
            }
        });
        expect(formatDisplayableValue(10n)).toEqual({
            _custom: {
                display: '10n',
                type: 'bigint'
            }
        });
        expect(formatDisplayableValue(Symbol('token'))).toEqual({
            _custom: {
                display: 'Symbol(token)',
                type: 'symbol'
            }
        });
        expect(formatDisplayableValue(Number.POSITIVE_INFINITY)).toEqual({
            _custom: {
                display: 'Infinity',
                type: 'number'
            }
        });
    });

    it('formats plain objects and arrays recursively', () => {
        expect(
            formatDisplayableValue({
                count: 2,
                items: ['a', 'b'],
                nested: { enabled: false }
            })
        ).toEqual({
            _custom: {
                display: 'Object',
                type: 'object',
                value: {
                    count: 2,
                    items: {
                        _custom: {
                            display: 'Array(2)',
                            type: 'array',
                            value: ['a', 'b']
                        }
                    },
                    nested: {
                        _custom: {
                            display: 'Object',
                            type: 'object',
                            value: {
                                enabled: false
                            }
                        }
                    }
                }
            }
        });
    });

    it('formats maps as entry placeholders', () => {
        expect(
            formatDisplayableValue(
                new Map<unknown, unknown>([
                    ['theme', 'dark'],
                    [{ id: 1 }, new Set(['read'])]
                ])
            )
        ).toEqual({
            _custom: {
                display: 'Map(2)',
                type: 'map',
                value: [
                    {
                        _custom: {
                            display: 'Entry 0',
                            type: 'map-entry',
                            value: ['theme', 'dark']
                        }
                    },
                    {
                        _custom: {
                            display: 'Entry 1',
                            type: 'map-entry',
                            value: [
                                {
                                    _custom: {
                                        display: 'Object',
                                        type: 'object',
                                        value: { id: 1 }
                                    }
                                },
                                {
                                    _custom: {
                                        display: 'Set(1)',
                                        type: 'set',
                                        value: ['read']
                                    }
                                }
                            ]
                        }
                    }
                ]
            }
        });
    });

    it('formats sets as ordered values', () => {
        expect(formatDisplayableValue(new Set(['read', 'write']))).toEqual({
            _custom: {
                display: 'Set(2)',
                type: 'set',
                value: ['read', 'write']
            }
        });
    });

    it('formats functions as read-only placeholders without source text', () => {
        function handleClick(): string {
            return 'source should not leak';
        }

        expect(formatDisplayableValue(handleClick)).toEqual({
            _custom: {
                display: 'ƒ handleClick()',
                readOnly: true,
                type: 'function'
            }
        });
    });

    it('formats DOM-like nodes as read-only tag placeholders', () => {
        expect(
            formatDisplayableValue({
                nodeName: 'BUTTON',
                nodeType: 1,
                tagName: 'BUTTON',
                textContent: 'Do not serialize me'
            })
        ).toEqual({
            _custom: {
                display: '<button>',
                readOnly: true,
                type: 'dom-node'
            }
        });
    });

    it('formats class instances with constructor name and own properties', () => {
        class CounterModel {
            count = 3;
            label = 'Clicks';

            increment(): void {
                this.count += 1;
            }
        }

        expect(formatDisplayableValue(new CounterModel())).toEqual({
            _custom: {
                display: 'CounterModel',
                type: 'instance',
                value: {
                    count: 3,
                    label: 'Clicks'
                }
            }
        });
    });

    it('stops at the configured depth and does not follow cycles', () => {
        const value: Record<string, unknown> = { label: 'root' };
        value.self = value;
        value.child = { child: { child: { child: 'too deep' } } };

        expect(formatDisplayableValue(value, { maxDepth: 2 })).toEqual({
            _custom: {
                display: 'Object',
                type: 'object',
                value: {
                    child: {
                        _custom: {
                            display: 'Object',
                            type: 'object',
                            value: {
                                child: {
                                    _custom: {
                                        display: '[MaxDepth]',
                                        truncated: true,
                                        readOnly: true,
                                        type: 'Object'
                                    }
                                }
                            }
                        }
                    },
                    label: 'root',
                    self: {
                        _custom: {
                            display: '[Circular]',
                            type: 'circular'
                        }
                    }
                }
            }
        });
    });

    it('limits formatted collection and object entry counts', () => {
        expect(
            formatDisplayableValue(
                {
                    a: 1,
                    b: 2,
                    c: 3
                },
                { maxEntries: 2 }
            )
        ).toEqual({
            _custom: {
                display: 'Object',
                truncated: true,
                type: 'object',
                value: {
                    a: 1,
                    b: 2
                }
            }
        });
        expect(formatDisplayableValue([1, 2, 3], { maxEntries: 2 })).toEqual({
            _custom: {
                display: 'Array(3)',
                truncated: true,
                type: 'array',
                value: [1, 2]
            }
        });
    });
    describe('hostile values', () => {
        it('never invokes getters, setters or toString/toJSON', () => {
            const calls = jest.fn();
            const value = {
                get exploding() {
                    calls();
                    throw new Error('getter ran');
                },
                toJSON: calls,
                toString: calls
            };

            expect(() => formatDisplayableValue(value)).not.toThrow();
            expect(calls).not.toHaveBeenCalled();
        });

        it('survives proxies whose traps throw', () => {
            const trap = () => {
                throw new Error('trap');
            };
            const hostile = new Proxy(
                {},
                {
                    get: trap,
                    getOwnPropertyDescriptor: trap,
                    getPrototypeOf: trap,
                    has: trap,
                    ownKeys: trap
                }
            );

            expect(() => formatDisplayableValue(hostile)).not.toThrow();
            expect(() =>
                formatDisplayableValue({ nested: hostile })
            ).not.toThrow();
        });

        it('reads only a bounded number of keys from a huge object', () => {
            const huge: Record<string, number> = {};
            for (let index = 0; index < 200_000; index++)
                huge[`k${index}`] = index;
            let reads = 0;
            const watched = new Proxy(huge, {
                get(target, key) {
                    reads += 1;
                    return Reflect.get(target, key);
                }
            });
            const result = formatDisplayableValue(watched, { maxEntries: 10 });

            expect(reads).toBeLessThan(100);
            expect(result).toMatchObject({
                _custom: { truncated: true, type: 'object' }
            });
            expect(
                Object.keys(
                    (result as { _custom: { value: object } })._custom.value
                )
            ).toHaveLength(10);
        });

        it('bounds huge arrays, maps and sets', () => {
            const started = Date.now();
            const array = new Array(5_000_000).fill(0);
            const map = new Map(
                Array.from({ length: 100_000 }, (_, index) => [index, index])
            );
            const set = new Set(
                Array.from({ length: 100_000 }, (_, index) => index)
            );

            for (const value of [array, map, set])
                expect(
                    formatDisplayableValue(value, { maxEntries: 10 })
                ).toMatchObject({ _custom: { truncated: true } });
            expect(Date.now() - started).toBeLessThan(2000);
        });

        it('handles deep nesting, cycles, BigInt and symbols', () => {
            let deep: unknown = 'leaf';
            for (let index = 0; index < 10_000; index++) deep = { deep };
            const cyclic: Record<string, unknown> = { n: 1n, s: Symbol('s') };
            cyclic.self = cyclic;

            expect(() => formatDisplayableValue(deep)).not.toThrow();
            expect(() => formatDisplayableValue(cyclic)).not.toThrow();
            expect(JSON.stringify(formatDisplayableValue(cyclic))).toContain(
                'self'
            );
        });

        it('clips unbounded names and keys', () => {
            const long = 'x'.repeat(100_000);
            const fn = Object.defineProperty(() => 0, 'name', { value: long });
            const result = JSON.stringify(
                formatDisplayableValue({ [long]: fn, re: new RegExp(long) })
            );

            expect(result.length).toBeLessThan(5_000);
        });

        it('does not evaluate DOM-like accessors', () => {
            const read = jest.fn();
            const node = Object.defineProperties(
                {},
                {
                    nodeName: { enumerable: true, value: 'DIV' },
                    nodeType: { enumerable: true, value: 1 },
                    tagName: { enumerable: true, value: 'DIV' },
                    innerHTML: { enumerable: true, get: read },
                    ownerDocument: { enumerable: true, get: read }
                }
            );

            expect(() => formatDisplayableValue(node)).not.toThrow();
            expect(read).not.toHaveBeenCalled();
        });
    });
});
