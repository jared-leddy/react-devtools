import {
    createPageBackend,
    nextRefreshDelayMs,
    PAGE_RPC_ALLOWLIST,
    REFRESH_MAX_INTERVAL_MS,
    REFRESH_MIN_INTERVAL_MS
} from '../src/pageBackend.js';
import { createExtensionServerChannel } from '@devtools/kit';
jest.mock('@devtools/kit', () => ({
    ...jest.requireActual('@devtools/kit'),
    createRpcServer: jest.fn(() => ({
        broadcast: { notifySessionUpdated: jest.fn(async () => {}) },
        dispose: jest.fn()
    }))
}));
describe('shared page backend', () => {
    it('reports an incompatible hook through the handshake without replacing it', () => {
        const target = createMockUserAppWindow();
        const unknown = { supportsFiber: false };
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = unknown;
        const warning = jest
            .spyOn(console, 'warn')
            .mockImplementation(() => {});
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        try {
            const backend = createPageBackend(
                target,
                createExtensionServerChannel()
            );
            expect(backend).toMatchObject({
                didOpenRpcServer: true,
                hookMode: 'disabled',
                rendererCount: 0,
                rootCount: 0
            });
            expect(target.__REACT_DEVTOOLS_GLOBAL_HOOK__).toBe(unknown);
            const functions = createRpcServer.mock.calls.at(-1)![0];
            expect(() => functions.handshake()).toThrow(
                'Existing React DevTools hook is incompatible'
            );
            const server = createRpcServer.mock.results.at(-1)!.value;
            backend.dispose?.();
            expect(server.dispose).toHaveBeenCalledTimes(1);
        } finally {
            warning.mockRestore();
        }
    });
    it('exposes only the panel allowlist over RPC', () => {
        const target = createMockUserAppWindow();
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const backend = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const exposed = createRpcServer.mock.calls.at(-1)![0] as Record<
            string,
            unknown
        >;

        expect(Object.keys(exposed).sort()).toEqual(
            [...PAGE_RPC_ALLOWLIST].sort()
        );
        for (const name of [
            'updateState',
            'updateRoots',
            'updateRenderers',
            'registerCustomInspector',
            'registerCustomCommand',
            'registerCustomTab',
            'removeCustomCommand',
            'recordFiberRootEvent',
            'addTimelineEvent',
            'addTimelineLayer',
            'getState',
            'constructor',
            'hasOwnProperty',
            '__proto__'
        ])
            expect(exposed[name]).toBeUndefined();
        expect(Object.getPrototypeOf(exposed)).toBeNull();
        backend.dispose?.();
    });
    it('keeps separately owned channels independent in the same document', () => {
        const target = createMockUserAppWindow();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = createMockReactHook();
        const iframe = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const standalone = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        expect(iframe).not.toBe(standalone);
        iframe.dispose?.();
        standalone.dispose?.();
    });
    it('shares one backend per document and replaces it only after disposal', () => {
        const target = createMockUserAppWindow();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = createMockReactHook();
        const first = createPageBackend(
            target,
            createExtensionServerChannel(),
            Symbol.for('native-test')
        );
        const again = createPageBackend(
            target,
            createExtensionServerChannel(),
            Symbol.for('native-test')
        );
        expect(again).toBe(first);
        first.dispose?.();
        first.dispose?.();
        const fresh = createPageBackend(
            target,
            createExtensionServerChannel(),
            Symbol.for('native-test')
        );
        expect(fresh).not.toBe(first);
        fresh.dispose?.();
    });
    it('pushes context metadata without raw values and inspects them only on demand', () => {
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('../src/index.js').ReactFiberRoot;
        root.current.child!.dependencies = {
            firstContext: {
                context: { displayName: 'ObservedTheme' },
                memoizedValue: { marker: 'observed-context-value' },
                next: null
            }
        };
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const backend = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const response = functions.handshake({ clientId: 'metadata-only' });
        expect(JSON.stringify(response)).not.toContain(
            'observed-context-value'
        );
        const id = functions.getComponents({ rootId: 'react-root:1' })
            .components[0].id;
        const inspection = functions.getComponentState({
            rootId: 'react-root:1',
            componentId: id
        });
        expect(JSON.stringify(inspection.sections)).toContain(
            'observed-context-value'
        );
        expect(inspection.editing).toEqual({
            props: false,
            hooks: false,
            state: false,
            context: false
        });
        backend.dispose?.();
    });
    it('serves app-side plugin registrations in the session before and after connect', async () => {
        const target = createMockUserAppWindow();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = createMockReactHook();
        const kit = jest.requireActual(
            '@devtools/kit'
        ) as typeof import('@devtools/kit');
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        kit.addCustomTab({ name: 'before-open', title: 'Before' });
        const backend = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const first = functions.handshake({ clientId: 'panel' });
        expect(
            first.state.customTabs.map(({ name }: { name: string }) => name)
        ).toContain('before-open');
        kit.addCustomTab({ name: 'after-open', title: 'After' });
        await new Promise((resolve) => setTimeout(resolve, 0));
        const next = functions.getSessionSnapshot(first);
        expect(
            next.state.customTabs.map(({ name }: { name: string }) => name)
        ).toEqual(expect.arrayContaining(['before-open', 'after-open']));
        backend.dispose?.();
    });
    it('puts the dev server feed (assets, module graph, project root) in the session', async () => {
        const target = createMockUserAppWindow();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = createMockReactHook();
        const kit = jest.requireActual(
            '@devtools/kit'
        ) as typeof import('@devtools/kit');
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        kit.setSessionFeed({ projectRoot: '/app' });
        const backend = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const first = functions.handshake({ clientId: 'panel' });
        expect(first.state.projectRoot).toBe('/app');
        expect(first.state.assets).toEqual([]);
        kit.setSessionFeed({
            assets: [{ id: 'a', path: '/a.png', type: 'image' }],
            graph: [{ id: '/app/src/a.ts' }]
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        const next = functions.getSessionSnapshot(first);
        expect(next.state.assets).toEqual([
            { id: 'a', path: '/a.png', type: 'image' }
        ]);
        expect(next.state.graph).toEqual([{ id: '/app/src/a.ts' }]);
        backend.dispose?.();
        kit.setSessionFeed({ assets: [], graph: [], projectRoot: null });
    });
    it('roundtrips observed DOM bounds, rejects wrong roots, and retires removed selections and highlights', () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('../src/index.js').ReactFiberRoot;
        const app = root.current.child!;
        app.child = {
            ...app,
            tag: 5,
            type: 'article',
            child: null,
            sibling: null,
            return: app,
            stateNode: {
                nodeType: 1,
                tagName: 'ARTICLE',
                getBoundingClientRect: () => ({
                    x: 10,
                    y: 20,
                    width: 30,
                    height: 40
                })
            }
        };
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const backend = createPageBackend(
            target,
            createExtensionServerChannel()
        );
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const session = functions.handshake({ clientId: 'identity-test' });
        const id = functions.getComponents({ rootId: 'react-root:1' })
            .components[0].id;
        expect(
            functions.getComponentState({
                rootId: 'react-root:1',
                componentId: id
            })
        ).toMatchObject({ domRect: { x: 10, y: 20, width: 30, height: 40 } });
        functions.selectComponent(id);
        functions.highlightComponent({
            rootId: 'react-root:1',
            componentId: id
        });
        expect(
            functions.highlightComponent({
                rootId: 'other-root',
                componentId: id
            }).highlightedComponentId
        ).toBeNull();
        functions.highlightComponent({
            rootId: 'react-root:1',
            componentId: id
        });
        root.current.child = null;
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS + 16);
        const state = functions.getSessionSnapshot(session).state;
        expect(state.selectedComponentId).toBeNull();
        expect(state.highlightedComponentId).toBeNull();
        expect(
            functions.getComponentState({
                rootId: 'react-root:1',
                componentId: id
            })
        ).toBeUndefined();
        backend.dispose?.();
    });
    afterEach(() => {
        jest.useRealTimers();
        jest.clearAllMocks();
    });
    it('serves React hook renderers, roots, components, and component state from the user app RPC server', async () => {
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } = await Promise.resolve({
            bootstrapUserAppRpcServer: (
                target: Parameters<typeof createPageBackend>[0]
            ) => createPageBackend(target, createExtensionServerChannel())
        });

        const result = bootstrapUserAppRpcServer(target);
        const serverFunctions = createRpcServer.mock.calls.at(-1)?.[0];

        expect(result).toEqual({
            didOpenRpcServer: true,
            hookMode: 'wrapped',
            rendererCount: 1,
            rootCount: 1,
            setInspectMode: expect.any(Function),
            subscribeInspectMode: expect.any(Function),
            dispose: expect.any(Function)
        });
        expect(createRpcServer).toHaveBeenLastCalledWith(serverFunctions, {
            channel: expect.any(Object),
            options: { timeout: 5000 },
            onDisconnect: expect.any(Function)
        });
        expect(serverFunctions.handshake({ clientId: 'panel' })).toMatchObject({
            capabilities: {
                roots: true,
                components: true,
                componentState: true
            },
            serverId: 'react-devtools-extension-user-app',
            state: {
                componentState: {},
                components: [expect.objectContaining({ displayName: 'App' })],
                renderers: [
                    expect.objectContaining({
                        id: 1,
                        packageName: 'react-dom',
                        targetId: 'top',
                        version: '19.1.1'
                    })
                ],
                roots: [
                    expect.objectContaining({
                        id: 'react-root:1',
                        targetId: 'top'
                    })
                ]
            }
        });
        expect(
            serverFunctions.getComponents({ rootId: 'react-root:1' })
        ).toEqual({
            components: [
                expect.objectContaining({
                    displayName: 'App',
                    id: expect.stringMatching(/^c:[0-9a-f-]{36}:[0-9a-z]+$/),
                    rootId: 'react-root:1',
                    type: 'function'
                })
            ]
        });
        expect(
            serverFunctions.getComponentState({
                componentId: serverFunctions.getComponents({
                    rootId: 'react-root:1'
                }).components[0].id,
                rootId: 'react-root:1'
            })
        ).toMatchObject({
            componentId: serverFunctions.getComponents({
                rootId: 'react-root:1'
            }).components[0].id,
            rootId: 'react-root:1',
            sections: [
                {
                    fields: [{ name: 'title', value: 'Home' }],
                    name: 'props'
                },
                {
                    fields: [{ name: 'Hook 0 (state)', value: 1 }],
                    name: 'hooks'
                }
            ]
        });
        result.dispose?.();
    });
    it('coalesces commit bursts, preserves root metadata, lazily reads values, and stops on native disconnect', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const on = jest.spyOn(hook, 'on');
        const off = jest.spyOn(hook, 'off');
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('../src/index.js').ReactFiberRoot;
        const readValue = jest.fn(() => 'on-demand');
        Object.defineProperty(root.current.child!.memoizedProps!, 'callback', {
            enumerable: true,
            get: readValue
        });
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } = await Promise.resolve({
            bootstrapUserAppRpcServer: (
                target: Parameters<typeof createPageBackend>[0]
            ) => createPageBackend(target, createExtensionServerChannel())
        });
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const options = createRpcServer.mock.calls.at(-1)![1];
        const publish = createRpcServer.mock.results.at(-1)!.value.broadcast
            .notifySessionUpdated as jest.Mock;
        expect(on).not.toHaveBeenCalled();
        const initial = functions.handshake({ clientId: 'panel' });
        expect(on).toHaveBeenCalledTimes(4);
        for (let count = 0; count < 20; count++)
            hook.emit('commit-fiber-root', { rendererID: 1, root });
        hook.emit('post-commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(publish).toHaveBeenCalledTimes(1);
        expect(publish.mock.calls[0][0]).toMatchObject({
            baseRevision: initial.revision,
            sessionId: 'panel',
            streamId: initial.streamId,
            patch: {
                roots: [
                    expect.objectContaining({ rendererId: 1, commitCount: 20 })
                ]
            }
        });
        expect(publish.mock.calls[0][0].patch).not.toHaveProperty(
            'componentState'
        );
        expect(readValue).not.toHaveBeenCalled();
        functions.getComponentState({
            componentId: functions.getComponents({ rootId: 'react-root:1' })
                .components[0].id,
            rootId: 'react-root:1'
        });
        expect(readValue).not.toHaveBeenCalled();
        expect(
            functions.getComponentState({
                componentId: functions.getComponents({ rootId: 'react-root:1' })
                    .components[0].id,
                rootId: 'wrong-root'
            })
        ).toBeUndefined();
        options.onDisconnect();
        expect(off).toHaveBeenCalledTimes(4);
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(100);
        expect(publish).toHaveBeenCalledTimes(1);
        expect(jest.getTimerCount()).toBe(0);
        const fresh = functions.handshake({ clientId: 'new-panel' });
        expect(fresh.streamId).not.toBe(initial.streamId);
        expect(() => functions.getSessionSnapshot(initial)).toThrow(
            'no longer active'
        );
        functions.disconnectSession(fresh);
        expect(off).toHaveBeenCalledTimes(8);
        result.dispose?.();
    });
    describe('refresh spacing', () => {
        it('runs the first refresh at once and spaces later ones by the cost of the last', () => {
            const quiet = {
                lastRefreshAt: Number.NEGATIVE_INFINITY,
                lastRefreshCostMs: 0,
                now: 1000
            };
            expect(nextRefreshDelayMs(quiet)).toBe(0);
            const cheap = {
                lastRefreshAt: 1000,
                lastRefreshCostMs: 5,
                now: 1010
            };
            expect(nextRefreshDelayMs(cheap)).toBe(
                REFRESH_MIN_INTERVAL_MS - 10
            );
            const costly = {
                lastRefreshAt: 1000,
                lastRefreshCostMs: 200,
                now: 1100
            };
            expect(nextRefreshDelayMs(costly)).toBe(700);
            const huge = {
                lastRefreshAt: 1000,
                lastRefreshCostMs: 9000,
                now: 1000
            };
            expect(nextRefreshDelayMs(huge)).toBe(REFRESH_MAX_INTERVAL_MS);
            const overdue = {
                lastRefreshAt: 0,
                lastRefreshCostMs: 50,
                now: 5000
            };
            expect(nextRefreshDelayMs(overdue)).toBe(0);
        });
    });

    describe('large trees', () => {
        function setupTree() {
            jest.useFakeTimers();
            const { ReactFiberTag } = jest.requireActual(
                '../src/index.js'
            ) as typeof import('../src/index.js');
            const target = createMockUserAppWindow();
            const hook = createMockReactHook();
            target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
            const root = [...hook.getFiberRoots(1)][0] as unknown as {
                current: { child: Record<string, unknown> };
            };
            const app = root.current.child;
            function Child() {}
            function GrandChild() {}
            const child = createMockFiber({
                returnFiber: app,
                tag: ReactFiberTag.FunctionComponent,
                type: Child
            });
            const grand = createMockFiber({
                returnFiber: child,
                tag: ReactFiberTag.FunctionComponent,
                type: GrandChild
            });
            app.child = child;
            child.child = grand;
            const { createRpcServer } = jest.requireMock('@devtools/kit') as {
                createRpcServer: jest.Mock;
            };
            const result = createPageBackend(
                target,
                createExtensionServerChannel()
            );
            const functions = createRpcServer.mock.calls.at(-1)![0];
            const initial = functions.handshake({ clientId: 'panel' });
            const published = createRpcServer.mock.results.at(-1)!.value
                .broadcast.notifySessionUpdated as jest.Mock;
            jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS + 20);
            const state = () => functions.getSessionSnapshot(initial).state;

            return { app, child, grand, hook, published, result, root, state };
        }

        it('sends each component once, with its children as references', () => {
            const { result, state } = setupTree();
            const components = state().components as Array<{
                children?: Array<Record<string, unknown>>;
                displayName: string;
            }>;

            expect(components.map((node) => node.displayName)).toEqual([
                'App',
                'Child',
                'GrandChild'
            ]);
            expect(components[0]!.children).toEqual([
                expect.objectContaining({ displayName: 'Child' })
            ]);
            for (const node of components)
                for (const reference of node.children ?? [])
                    expect(reference).not.toHaveProperty('children');
            result.dispose?.();
        });

        it('does not resend an unchanged tree, but tells the panel to drop cached values', () => {
            const { hook, published, result, root, state } = setupTree();
            const before = state();
            published.mockClear();

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS + 20);

            const patches = published.mock.calls.map(
                ([update]) => update.patch
            );
            expect(patches.length).toBeGreaterThan(0);
            for (const patch of patches)
                expect(patch).not.toHaveProperty('components');
            expect(
                patches.some(
                    (patch) =>
                        patch.componentsRevision ===
                        before.componentsRevision + 1
                )
            ).toBe(true);
            expect(state().components).toEqual(before.components);
            result.dispose?.();
        });

        it('resends the tree when it changes', () => {
            const { child, hook, published, result, root, state } = setupTree();
            published.mockClear();
            (child as { child: unknown }).child = null;

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS + 20);

            expect(
                published.mock.calls.some(
                    ([update]) => 'components' in update.patch
                )
            ).toBe(true);
            expect(
                state().components.map(
                    (node: { displayName: string }) => node.displayName
                )
            ).toEqual(['App', 'Child']);
            result.dispose?.();
        });

        it('answers value requests for a known component without forcing the throttled refresh', () => {
            const { app, child, hook, root, state } = setupTree();
            const { createRpcServer } = jest.requireMock('@devtools/kit') as {
                createRpcServer: jest.Mock;
            };
            const functions = createRpcServer.mock.calls.at(-1)![0];
            const id = state().components[0].id as string;
            const { ReactFiberTag } = jest.requireActual(
                '../src/index.js'
            ) as typeof import('../src/index.js');
            function Added() {}

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(1);
            (app as { memoizedProps: unknown }).memoizedProps = {
                title: 'Now'
            };
            (child as { child: unknown }).child = createMockFiber({
                returnFiber: child,
                tag: ReactFiberTag.FunctionComponent,
                type: Added
            });
            hook.emit('commit-fiber-root', { rendererID: 1, root });

            const response = functions.getComponentState({
                componentId: id,
                rootId: 'react-root:1'
            });

            expect(response.sections[0].fields).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ name: 'title', value: 'Now' })
                ])
            );
            const names = () =>
                state().components.map(
                    (node: { displayName: string }) => node.displayName
                );
            // The new component is not in the tree yet: no early refresh ran.
            expect(names()).not.toContain('Added');
            jest.advanceTimersByTime(REFRESH_MAX_INTERVAL_MS + 1);
            expect(names()).toContain('Added');
        });

        it('falls back to a refresh when it cannot place the component', () => {
            const { child, hook, root, state } = setupTree();
            const { createRpcServer } = jest.requireMock('@devtools/kit') as {
                createRpcServer: jest.Mock;
            };
            const functions = createRpcServer.mock.calls.at(-1)![0];
            const { ReactFiberTag } = jest.requireActual(
                '../src/index.js'
            ) as typeof import('../src/index.js');
            function Added() {}
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(1);
            (child as { child: unknown }).child = createMockFiber({
                returnFiber: child,
                tag: ReactFiberTag.FunctionComponent,
                type: Added
            });
            hook.emit('commit-fiber-root', { rendererID: 1, root });

            expect(
                functions.getComponentState({
                    componentId: 'unknown',
                    rootId: 'react-root:1'
                })
            ).toBeUndefined();
            expect(
                state().components.map(
                    (node: { displayName: string }) => node.displayName
                )
            ).toContain('Added');
        });

        it('walks the tree once for a burst of commits', () => {
            const { child, hook, result, root, state } = setupTree();
            (child as { child: unknown }).child = null;

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(1);
            expect(state().components).toHaveLength(2);

            const { ReactFiberTag } = jest.requireActual(
                '../src/index.js'
            ) as typeof import('../src/index.js');
            function Late() {}
            (child as { child: unknown }).child = createMockFiber({
                returnFiber: child,
                tag: ReactFiberTag.FunctionComponent,
                type: Late
            });
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS / 2);
            expect(state().components).toHaveLength(2);
            jest.advanceTimersByTime(REFRESH_MIN_INTERVAL_MS);
            expect(state().components).toHaveLength(3);
            result.dispose?.();
        });
    });

    describe('timeline recording', () => {
        async function setup() {
            jest.useFakeTimers();
            const target = createMockUserAppWindow();
            const hook = createMockReactHook();
            target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
            const { createRpcServer } = jest.requireMock('@devtools/kit') as {
                createRpcServer: jest.Mock;
            };
            const result = createPageBackend(
                target,
                createExtensionServerChannel()
            );
            const functions = createRpcServer.mock.calls.at(-1)![0];
            const initial = functions.handshake({ clientId: 'panel' });
            const root = [
                ...hook.getFiberRoots(1)
            ][0] as import('../src/index.js').ReactFiberRoot;
            const state = () => functions.getSessionSnapshot(initial).state;

            return { functions, hook, initial, result, root, state };
        }

        it('records one event per commit, attributed to its root, and not the post-commit callback', async () => {
            const { hook, result, root, state } = await setup();

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            hook.emit('post-commit-fiber-root', { rendererID: 1, root });
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            hook.emit('post-commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(100);

            const events = state().timelineEvents;
            expect(events).toHaveLength(2);
            expect(events[0]).toMatchObject({
                layerId: 'react-commits',
                subtitle: 'react-root:1',
                title: 'Commit'
            });
            expect(events[0].data).toMatchObject({
                rendererId: 1,
                rootId: 'react-root:1'
            });
            expect(state().timelineLayers).toContainEqual(
                expect.objectContaining({ id: 'react-commits' })
            );
            result.dispose?.();
        });

        it('reports a render duration only when React measured one', async () => {
            const { hook, result, root, state } = await setup();

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            (root.current as { actualDuration?: number }).actualDuration = 0;
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            (root.current as { actualDuration?: number }).actualDuration =
                1.2345;
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(100);

            const data = state().timelineEvents.map(
                (event: { data: Record<string, unknown> }) => event.data
            );
            expect(data[0]).not.toHaveProperty('renderDurationMs');
            expect(data[1]).not.toHaveProperty('renderDurationMs');
            expect(data[2].renderDurationMs).toBe(1.23);
            result.dispose?.();
        });

        it('pauses, resumes and clears through the panel API, and refuses bad input', async () => {
            const { functions, hook, result, root, state } = await setup();

            hook.emit('commit-fiber-root', { rendererID: 1, root });
            expect(await functions.setTimelineRecording(false)).toEqual({
                ok: true
            });
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(100);
            expect(state().timelineRecording).toBe(false);
            expect(state().timelineEvents).toHaveLength(1);

            await functions.setTimelineRecording(true);
            hook.emit('commit-fiber-root', { rendererID: 1, root });
            jest.advanceTimersByTime(100);
            expect(state().timelineEvents).toHaveLength(2);

            expect(await functions.clearTimeline()).toEqual({ ok: true });
            expect(state().timelineEvents).toEqual([]);
            expect(await functions.setTimelineRecording('yes')).toMatchObject({
                ok: false
            });
            result.dispose?.();
        });
    });

    it('keeps a root when a child unmounts and removes it only for an actual root unmount', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } = await Promise.resolve({
            bootstrapUserAppRpcServer: (
                target: Parameters<typeof createPageBackend>[0]
            ) => createPageBackend(target, createExtensionServerChannel())
        });
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const initial = functions.handshake({ clientId: 'panel' });
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('../src/index.js').ReactFiberRoot;
        hook.emit('renderer', { id: 1, renderer: {} });
        hook.emit('commit-fiber-unmount', {
            rendererID: 1,
            fiber: root.current.child
        });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toHaveLength(
            1
        );
        functions.selectRoot('react-root:1');
        functions.selectComponent(
            functions.getComponents({ rootId: 'react-root:1' }).components[0].id
        );
        root.current.memoizedState = { element: null };
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([]);
        expect(
            functions.getSessionSnapshot(initial).state.selectedRootId
        ).toBeNull();
        expect(
            functions.getSessionSnapshot(initial).state.selectedComponentId
        ).toBeNull();
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([]);
        result.dispose?.();
    });
    it('preserves multiple renderer links through later commits and post-commit refresh', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } = await Promise.resolve({
            bootstrapUserAppRpcServer: (
                target: Parameters<typeof createPageBackend>[0]
            ) => createPageBackend(target, createExtensionServerChannel())
        });
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const initial = functions.handshake({ clientId: 'panel' });
        const first = [...hook.getFiberRoots(1)][0];
        const second = [...createMockReactHook().getFiberRoots(1)][0];
        hook.renderers.set(2, {
            bundleType: 1,
            rendererPackageName: 'react-dom',
            version: '19.1.1'
        });
        hook.emit('renderer', { id: 2 });
        hook.emit('commit-fiber-root', { rendererID: 2, root: second });
        hook.emit('post-commit-fiber-root', { rendererID: 1, root: first });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([
            expect.objectContaining({ id: 'react-root:1', rendererId: 1 }),
            expect.objectContaining({ id: 'react-root:2', rendererId: 2 })
        ]);
        result.dispose?.();
    });
});
function createMockUserAppWindow() {
    return {
        addEventListener: jest.fn(),
        postMessage: jest.fn(),
        removeEventListener: jest.fn()
    } as unknown as Parameters<typeof createPageBackend>[0] & {
        __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
    };
}

function createMockReactHook() {
    const { ReactFiberTag } = jest.requireActual(
        '../src/index.js'
    ) as typeof import('../src/index.js');
    function App() {}
    function basicStateReducer() {}

    const hostRoot = createMockFiber({
        tag: ReactFiberTag.HostRoot,
        type: null
    });
    const app = createMockFiber({
        memoizedProps: { title: 'Home' },
        memoizedState: {
            memoizedState: 1,
            next: null,
            queue: { lastRenderedReducer: basicStateReducer }
        },
        returnFiber: hostRoot,
        tag: ReactFiberTag.FunctionComponent,
        type: App
    });
    hostRoot.child = app;

    const root = {
        current: hostRoot,
        identifierPrefix: 'test'
    };
    const listeners = new Map<string, Set<(payload: unknown) => void>>();

    return {
        emit(event: string, payload: unknown) {
            for (const listener of listeners.get(event) ?? []) {
                listener(payload);
            }
        },
        getFiberRoots(rendererId: number) {
            return rendererId === 1 ? new Set([root]) : new Set();
        },
        inject: jest.fn(() => 1),
        off(event: string, listener: (payload: unknown) => void) {
            listeners.get(event)?.delete(listener);
        },
        on(event: string, listener: (payload: unknown) => void) {
            let eventListeners = listeners.get(event);

            if (!eventListeners) {
                eventListeners = new Set();
                listeners.set(event, eventListeners);
            }

            eventListeners.add(listener);
        },
        once: jest.fn(),
        onCommitFiberRoot: jest.fn(),
        onCommitFiberUnmount: jest.fn(),
        onPostCommitFiberRoot: jest.fn(),
        rendererInterfaces: new Map([[1, { renderer: {} }]]),
        renderers: new Map([
            [
                1,
                {
                    bundleType: 1,
                    rendererPackageName: 'react-dom',
                    version: '19.1.1'
                }
            ]
        ]),
        sub: jest.fn(),
        supportsFiber: true
    };
}

function createMockFiber({
    memoizedProps = null,
    memoizedState = null,
    returnFiber = null,
    tag,
    type
}: {
    memoizedProps?: unknown;
    memoizedState?: unknown;
    returnFiber?: null | Record<string, unknown>;
    tag: number;
    type: unknown;
}): Record<string, unknown> {
    return {
        alternate: null,
        child: null,
        elementType: type,
        flags: 0,
        index: 0,
        key: null,
        memoizedProps,
        memoizedState,
        mode: 0,
        pendingProps: null,
        return: returnFiber,
        sibling: null,
        stateNode: null,
        tag,
        type
    };
}
