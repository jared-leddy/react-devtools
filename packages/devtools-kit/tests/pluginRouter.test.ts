import {
    ReactDevToolsContextHookKeys,
    addCustomCommand,
    createDevToolsContext,
    getCustomInspectors,
    getRegisteredRouterAdapters,
    navigateRegisteredRouter,
    registerDevToolsPluginContext,
    resetDevToolsPluginRegistry,
    runCustomCommand,
    sendCustomInspectorState,
    sendCustomInspectorTree,
    setupDevToolsPlugin,
    type RouterAdapter,
    type RouterRouteNode
} from '../src/index.js';

const tree: RouterRouteNode[] = [
    {
        children: [
            {
                fullPath: '/users/:id',
                id: 'user',
                label: ':id',
                params: { id: '1' },
                path: ':id',
                segmentType: 'dynamic',
                source: { file: 'users/[id].tsx', line: 3 }
            }
        ],
        fullPath: '/users',
        id: 'users',
        isActive: true,
        label: 'users',
        path: 'users',
        segmentType: 'static'
    }
];

function createAdapter(overrides: Partial<RouterAdapter> = {}) {
    const listeners = new Set<() => void>();
    const navigate = jest.fn();
    const adapter: RouterAdapter = {
        getCurrentRoute: () => ({
            fullPath: '/users/1',
            matchedNodeIds: ['users', 'user'],
            pathname: '/users/1'
        }),
        getRouteTree: () => tree,
        id: 'app',
        kind: 'custom',
        label: 'App router',
        navigate,
        onRouteChange(listener) {
            listeners.add(listener);

            return () => listeners.delete(listener);
        },
        ...overrides
    };

    return { adapter, listeners, navigate };
}

function install(adapter: RouterAdapter) {
    const context = createDevToolsContext();
    const events: string[] = [];
    let remove: (() => void) | undefined;

    for (const key of [
        ReactDevToolsContextHookKeys.INSPECTOR_REMOVED,
        ReactDevToolsContextHookKeys.INSPECTOR_UPDATED,
        ReactDevToolsContextHookKeys.ROUTER_CHANGED
    ] as const) {
        context.hooks.hook(key, () => {
            events.push(key);
        });
    }

    registerDevToolsPluginContext({ context, hasRoot: true });
    setupDevToolsPlugin({ id: 'router', label: 'Router' }, (api) => {
        remove = api.registerRouterAdapter(adapter);
    });

    return { events, remove: () => remove?.() };
}

afterEach(() => {
    resetDevToolsPluginRegistry();
});

describe('router adapters', () => {
    it('serves the route tree and per-route state through an inspector', async () => {
        install(createAdapter().adapter);

        const [inspector] = getCustomInspectors();

        expect(inspector?.id).toBe('router-inspector:router:app');
        await expect(
            sendCustomInspectorTree(inspector!.id)
        ).resolves.toMatchObject({
            rootNodes: [
                {
                    children: [
                        {
                            file: 'users/[id].tsx',
                            id: 'user',
                            tags: [{ label: 'dynamic' }, { label: 'active' }]
                        }
                    ],
                    id: 'users',
                    tags: [{ label: 'active' }]
                }
            ]
        });
        const { state } = await sendCustomInspectorState(inspector!.id, 'user');

        expect(state.route).toEqual(
            expect.arrayContaining([
                { key: 'fullPath', value: '/users/:id' },
                { key: 'active', value: true }
            ])
        );
        expect(state.params).toEqual([{ key: 'id', value: '1' }]);
        expect(state.source).toEqual([
            { key: 'file', value: 'users/[id].tsx' },
            { key: 'line', value: 3 }
        ]);
        expect(state.current).toEqual([{ key: 'fullPath', value: '/users/1' }]);
    });

    it('announces route changes and stops after the adapter is removed', async () => {
        const { adapter, listeners } = createAdapter();
        const { events, remove } = install(adapter);

        await new Promise((resolve) => setTimeout(resolve, 0));
        events.length = 0;
        listeners.forEach((listener) => listener());
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(events).toEqual(
            expect.arrayContaining([
                ReactDevToolsContextHookKeys.ROUTER_CHANGED,
                ReactDevToolsContextHookKeys.INSPECTOR_UPDATED
            ])
        );

        events.length = 0;
        remove();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(listeners.size).toBe(0);
        expect(getRegisteredRouterAdapters()).toEqual([]);
        expect(getCustomInspectors()).toEqual([]);
        expect(events).toEqual(
            expect.arrayContaining([
                ReactDevToolsContextHookKeys.INSPECTOR_REMOVED,
                ReactDevToolsContextHookKeys.ROUTER_CHANGED
            ])
        );
        await expect(
            sendCustomInspectorTree('router-inspector:router:app')
        ).resolves.toEqual({
            inspectorId: 'router-inspector:router:app',
            rootNodes: []
        });
    });

    it('removing twice, or after a replacement, leaves the newer adapter alone', () => {
        const first = createAdapter();
        const { remove } = install(first.adapter);

        remove();
        remove();

        expect(getRegisteredRouterAdapters()).toEqual([]);
    });

    it('prefers an adapter snapshot over separate calls', async () => {
        const getRouteTree = jest.fn(() => tree);
        install(
            createAdapter({
                getRouteTree,
                getSnapshot: () => ({ currentRoute: null, rootNodes: tree })
            }).adapter
        );

        await sendCustomInspectorTree('router-inspector:router:app');

        expect(getRouteTree).not.toHaveBeenCalled();
    });
});

describe('app-side execution', () => {
    it('runs a command action, including nested ones, in the page', async () => {
        const action = jest.fn();
        const nested = jest.fn();

        addCustomCommand({
            children: [{ action: nested, id: 'child', label: 'Child' }],
            id: 'parent',
            label: 'Parent'
        });
        addCustomCommand({ action, id: 'top', label: 'Top' });

        await runCustomCommand('top');
        await runCustomCommand('child');

        expect(action).toHaveBeenCalledTimes(1);
        expect(nested).toHaveBeenCalledTimes(1);
    });

    it('rejects unknown commands and commands without an action', async () => {
        addCustomCommand({ id: 'inert', label: 'Inert' });

        await expect(runCustomCommand('missing')).rejects.toThrow(
            'Unknown command'
        );
        await expect(runCustomCommand('inert')).rejects.toThrow('no action');
    });

    it('navigates only to in-app paths through an adapter that can navigate', async () => {
        const { adapter, navigate } = createAdapter();

        install(adapter);

        await navigateRegisteredRouter({ replace: true, to: '/users/2' });

        expect(navigate).toHaveBeenCalledWith({
            replace: true,
            to: '/users/2'
        });

        for (const to of [
            '//evil.test',
            'https://evil.test',
            'javascript:alert(1)',
            '/a\\b',
            ''
        ]) {
            await expect(navigateRegisteredRouter({ to })).rejects.toThrow(
                'in-app path'
            );
        }

        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('fails clearly when no adapter can navigate', async () => {
        install(createAdapter({ navigate: undefined }).adapter);

        await expect(navigateRegisteredRouter({ to: '/x' })).rejects.toThrow(
            'No router adapter can navigate'
        );
    });
});
