import type * as Kit from '@devtools/kit';
import type { DevToolsCoreStateStore } from '../src/state.js';

interface Loaded {
    createPageActions: typeof import('../src/pageActions.js').createPageActions;
    connectPagePlugins: (store: DevToolsCoreStateStore) => () => void;
    createDevToolsCoreStateStore: () => DevToolsCoreStateStore;
    kit: typeof Kit;
}

function load(): Loaded {
    let loaded: Loaded | undefined;

    jest.isolateModules(() => {
        loaded = {
            ...(jest.requireActual('../src/pluginBridge.js') as Pick<
                Loaded,
                'connectPagePlugins'
            >),
            ...(jest.requireActual('../src/pageActions.js') as Pick<
                Loaded,
                'createPageActions'
            >),
            ...(jest.requireActual('../src/state.js') as Pick<
                Loaded,
                'createDevToolsCoreStateStore'
            >),
            kit: jest.requireActual('@devtools/kit')
        };
    });

    // The plugin registry is shared per document, so isolated copies still see old entries.
    loaded!.kit.resetDevToolsPluginRegistry();

    return loaded!;
}

describe('page plugin bridge', () => {
    it('does not replay events the panel cleared to a panel that connects later', async () => {
        const {
            connectPagePlugins,
            createDevToolsCoreStateStore,
            createPageActions,
            kit
        } = load();

        kit.setupDevToolsPlugin({ id: 'timed', label: 'Timed' }, (api) => {
            api.addTimelineLayer({ id: 'layer', label: 'Layer' });
            api.addTimelineEvent({ layerId: 'layer', time: 1, title: 'old' });
        });
        const first = createDevToolsCoreStateStore();
        connectPagePlugins(first);
        expect(first.getState().timelineEvents).toHaveLength(1);

        await createPageActions(first).clearTimeline();
        const second = createDevToolsCoreStateStore();
        connectPagePlugins(second);

        expect(second.getState().timelineEvents).toEqual([]);
        expect(second.getState().timelineLayers).toHaveLength(1);
    });

    it('replays plugins registered before the store connects', () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();

        kit.addCustomTab({ name: 'early', title: 'Early', view: () => null });
        kit.addCustomCommand({
            action: jest.fn(),
            id: 'early',
            label: 'Early'
        });
        kit.setupDevToolsPlugin({ id: 'early', label: 'Early' }, (api) => {
            api.addInspector({ id: 'early-inspector', label: 'Early' });
            api.addTimelineLayer({ id: 'early-layer', label: 'Early layer' });
            api.addTimelineEvent({
                layerId: 'early-layer',
                time: 7,
                title: 'at setup'
            });
        });
        const store = createDevToolsCoreStateStore();
        connectPagePlugins(store);

        const state = store.getState();

        expect(state.customInspectors.map(({ id }) => id)).toEqual([
            'early-inspector'
        ]);
        expect(state.timelineLayers.map(({ id }) => id)).toEqual([
            'early-layer'
        ]);
        expect(state.timelineEvents).toEqual([
            { layerId: 'early-layer', time: 7, title: 'at setup' }
        ]);
        expect(state.customTabs).toEqual([{ name: 'early', title: 'Early' }]);
        expect(state.commands).toEqual([{ id: 'early', label: 'Early' }]);
    });

    it('forwards plugins registered after the store connects', () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const store = createDevToolsCoreStateStore();

        connectPagePlugins(store);
        kit.setupDevToolsPlugin({ id: 'late', label: 'Late' }, (api) => {
            api.addInspector({ id: 'late-inspector', label: 'Late' });
            api.addTimelineLayer({ id: 'late-layer', label: 'Late layer' });
            api.addTimelineEvent({
                layerId: 'late-layer',
                time: 5,
                title: 'tick'
            });
        });
        kit.addCustomTab({ name: 'late', title: 'Late' });
        kit.addCustomCommand({
            children: [{ action: jest.fn(), id: 'child', label: 'Child' }],
            id: 'late',
            label: 'Late'
        });

        const state = store.getState();

        expect(state.customInspectors.map(({ id }) => id)).toEqual([
            'late-inspector'
        ]);
        expect(state.customTabs.map(({ name }) => name)).toEqual(['late']);
        expect(state.commands).toEqual([
            {
                children: [{ id: 'child', label: 'Child' }],
                id: 'late',
                label: 'Late'
            }
        ]);
        expect(state.timelineLayers).toEqual([
            { id: 'late-layer', label: 'Late layer' }
        ]);
        expect(state.timelineEvents).toEqual([
            { layerId: 'late-layer', time: 5, title: 'tick' }
        ]);
    });

    it('removes commands and stops forwarding after disconnect', () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const store = createDevToolsCoreStateStore();
        const disconnect = connectPagePlugins(store);

        kit.addCustomCommand({ id: 'gone', label: 'Gone' });
        kit.removeCustomCommand('gone');

        expect(store.getState().commands).toEqual([]);

        disconnect();
        kit.addCustomTab({ name: 'after', title: 'After' });

        expect(store.getState().customTabs).toEqual([]);
    });

    it('feeds every connected store from the one document registry', async () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const first = createDevToolsCoreStateStore();
        const second = createDevToolsCoreStateStore();

        connectPagePlugins(first);
        connectPagePlugins(second);
        kit.addCustomTab({ name: 'shared', title: 'Shared' });
        // Hook handlers run serially, so later subscribers run a tick later.
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(first.getState().customTabs).toHaveLength(1);
        expect(second.getState().customTabs).toHaveLength(1);
    });

    it('bumps the inspector revision when a plugin pushes new state, not when it is read', async () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const store = createDevToolsCoreStateStore();
        let push: ((value: number) => void) | undefined;

        connectPagePlugins(store);
        kit.setupDevToolsPlugin({ id: 'push', label: 'Push' }, (api) => {
            api.addInspector({ id: 'push-inspector', label: 'Push' });
            api.on.getInspectorState('push-inspector', ({ nodeId }) => ({
                inspectorId: 'push-inspector',
                nodeId,
                state: {}
            }));
            push = (value) => {
                api.setInspectorState('push-inspector', 'node', {
                    state: [{ key: 'count', value }]
                });
            };
        });
        const before = store.getState().inspectorRevision;

        await kit.sendCustomInspectorState('push-inspector', 'node');
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(store.getState().inspectorRevision).toBe(before);

        push?.(2);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(store.getState().inspectorRevision).toBe(before + 1);
    });

    it('keeps routes in step with the router adapters and clears them on removal', async () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const store = createDevToolsCoreStateStore();
        const listeners = new Set<() => void>();
        let paths = ['/a'];
        let remove: (() => void) | undefined;

        connectPagePlugins(store);
        kit.setupDevToolsPlugin({ id: 'rt', label: 'Router' }, (api) => {
            remove = api.registerRouterAdapter({
                getRouteTree: () =>
                    paths.map((path) => ({
                        fullPath: path,
                        id: path,
                        label: path
                    })),
                id: 'app',
                kind: 'custom',
                label: 'App',
                onRouteChange(listener) {
                    listeners.add(listener);

                    return () => listeners.delete(listener);
                }
            });
        });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(store.getState().routes).toEqual([
            { component: '/a', id: 'app:/a', path: '/a' }
        ]);
        expect(store.getState().customInspectors.map(({ id }) => id)).toEqual([
            'router-inspector:rt:app'
        ]);

        paths = ['/a', '/b'];
        listeners.forEach((listener) => listener());
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(store.getState().routes.map(({ path }) => path)).toEqual([
            '/a',
            '/b'
        ]);

        remove?.();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(store.getState().routes).toEqual([]);
        expect(store.getState().customInspectors).toEqual([]);
        expect(listeners.size).toBe(0);
    });

    it('sends tabs with only a loadable frame address', () => {
        const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
            load();
        const store = createDevToolsCoreStateStore();

        kit.addCustomTab({
            iframeUrl: 'javascript:alert(1)',
            name: 'bad',
            title: 'Bad'
        });
        kit.addCustomTab({
            name: 'good',
            title: 'Good',
            view: { src: 'https://ok.test', type: 'iframe' }
        });
        connectPagePlugins(store);

        expect(store.getState().customTabs).toEqual([
            { name: 'bad', title: 'Bad' },
            { iframeUrl: 'https://ok.test', name: 'good', title: 'Good' }
        ]);
    });
    describe('project data feed', () => {
        const owner = globalThis as Record<symbol, unknown>;
        const feedKey = Symbol.for('react-devtools.session-feed.v1');

        afterEach(() => {
            delete owner[feedKey];
        });

        it('leaves the store alone when no dev server feeds it', () => {
            const { connectPagePlugins, createDevToolsCoreStateStore } = load();
            const store = createDevToolsCoreStateStore();
            const listener = jest.fn();
            store.subscribe(listener);
            connectPagePlugins(store);

            expect(listener).not.toHaveBeenCalled();
        });

        it('copies data that was fed before and after the store connects', () => {
            const { connectPagePlugins, createDevToolsCoreStateStore, kit } =
                load();
            const store = createDevToolsCoreStateStore();
            kit.setSessionFeed({ projectRoot: '/app' });
            const stop = connectPagePlugins(store);

            expect(store.getState().projectRoot).toBe('/app');

            kit.setSessionFeed({
                assets: [{ id: 'a', path: '/a.png', type: 'image' }],
                graph: [{ id: '/app/src/a.ts' }]
            });

            expect(store.getState().assets).toEqual([
                { id: 'a', path: '/a.png', type: 'image' }
            ]);
            expect(store.getState().graph).toEqual([{ id: '/app/src/a.ts' }]);

            stop();
            kit.setSessionFeed({ projectRoot: '/other' });

            expect(store.getState().projectRoot).toBe('/app');
        });
    });
});
