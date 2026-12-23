import {
    DevToolsPluginAPI,
    ReactDevToolsContextHookKeys,
    addCustomCommand,
    addCustomTab,
    createDevToolsContext,
    getCustomCommands,
    getCustomTabs,
    getPluginSettingsKey,
    getRegisteredDevToolsPlugins,
    getRegisteredRouterAdapters,
    clearTimelineEvents,
    getTimelineEvents,
    getTimelineLayers,
    registerDevToolsPluginContext,
    removeCustomCommand,
    resetDevToolsPluginRegistry,
    setupDevToolsPlugin,
    setupDevtoolsPlugin,
    type PluginSettingsStorage
} from '../src/index.js';

describe('DevToolsPluginAPI', () => {
    afterEach(() => {
        resetDevToolsPluginRegistry();
    });

    it('buffers plugin setup until a devtools context and root are available', () => {
        const context = createDevToolsContext();
        const setup = jest.fn();

        setupDevToolsPlugin(
            {
                id: 'early-plugin',
                label: 'Early Plugin'
            },
            setup
        );

        expect(setup).not.toHaveBeenCalled();

        registerDevToolsPluginContext({ context, hasRoot: false });
        expect(setup).not.toHaveBeenCalled();

        registerDevToolsPluginContext({ context, hasRoot: true });
        expect(setup).toHaveBeenCalledTimes(1);
        expect(setup.mock.calls[0][0]).toBeInstanceOf(DevToolsPluginAPI);
        expect(getRegisteredDevToolsPlugins()).toHaveLength(1);
    });

    it('preserves a typed application instance for buffered and immediate setup', () => {
        const app = {
            count: 0,
            increment() {
                this.count += 1;
            }
        };
        setupDevToolsPlugin(
            { id: 'typed-buffered', label: 'Typed', app },
            (api) => {
                expect(api.app).toBe(app);
                api.app?.increment();
            }
        );
        registerDevToolsPluginContext({
            context: createDevToolsContext(),
            hasRoot: true
        });
        setupDevtoolsPlugin(
            { id: 'typed-immediate', label: 'Typed Alias', app },
            (api) => {
                expect(api.app).toBe(app);
                api.app?.increment();
            }
        );
        expect(app.count).toBe(2);
    });

    it('runs setup once when a plugin is registered before any root appears', () => {
        const context = createDevToolsContext();
        const setup = jest.fn();

        setupDevToolsPlugin(
            {
                id: 'rootless-plugin',
                label: 'Rootless Plugin'
            },
            setup
        );
        registerDevToolsPluginContext({ context, hasRoot: false });

        expect(setup).not.toHaveBeenCalled();
        expect(getRegisteredDevToolsPlugins()).toHaveLength(0);

        registerDevToolsPluginContext({ context, hasRoot: true });
        registerDevToolsPluginContext({ context, hasRoot: true });

        expect(setup).toHaveBeenCalledTimes(1);
        expect(setup.mock.calls[0][0]).toBeInstanceOf(DevToolsPluginAPI);
        expect(getRegisteredDevToolsPlugins()).toHaveLength(1);
        expect(getRegisteredDevToolsPlugins()[0]?.descriptor.id).toBe(
            'rootless-plugin'
        );
    });

    it('keeps delivering plugin events to an earlier context after a later registration', async () => {
        const earlier = createDevToolsContext();
        const later = createDevToolsContext();
        const earlierTabs = jest.fn();
        const laterTabs = jest.fn();

        earlier.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_TAB_ADDED,
            earlierTabs
        );
        later.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_TAB_ADDED,
            laterTabs
        );
        registerDevToolsPluginContext({ context: earlier, hasRoot: true });
        registerDevToolsPluginContext({ context: later, hasRoot: true });
        addCustomTab({ name: 'both', title: 'Both' });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(earlierTabs).toHaveBeenCalledTimes(1);
        expect(laterTabs).toHaveBeenCalledTimes(1);
    });

    it('shares one registry between separate copies of the module', () => {
        const copies: Array<typeof import('../src/index.js')> = [];

        for (let index = 0; index < 2; index += 1) {
            jest.isolateModules(() => {
                copies.push(jest.requireActual('../src/index.js'));
            });
        }
        const [overlay, app] = copies;

        expect(overlay).not.toBe(app);
        app!.addCustomTab({ name: 'from-app', title: 'From app' });
        app!.setupDevToolsPlugin(
            { id: 'from-app', label: 'From app' },
            (api) => {
                api.addInspector({
                    id: 'from-app-inspector',
                    label: 'From app'
                });
            }
        );
        overlay!.registerDevToolsPluginContext({
            context: overlay!.createDevToolsContext(),
            hasRoot: true
        });

        expect(overlay!.getCustomTabs().map(({ name }) => name)).toEqual([
            'from-app'
        ]);
        expect(overlay!.getCustomInspectors().map(({ id }) => id)).toEqual([
            'from-app-inspector'
        ]);
    });

    it('deduplicates duplicate plugin ids buffered before any root appears', () => {
        const context = createDevToolsContext();
        const firstSetup = jest.fn();
        const duplicateSetup = jest.fn();

        setupDevToolsPlugin(
            {
                id: 'buffered-once',
                label: 'Buffered Once'
            },
            firstSetup
        );
        setupDevToolsPlugin(
            {
                id: 'buffered-once',
                label: 'Buffered Duplicate'
            },
            duplicateSetup
        );

        expect(firstSetup).not.toHaveBeenCalled();
        expect(duplicateSetup).not.toHaveBeenCalled();

        registerDevToolsPluginContext({ context, hasRoot: true });

        expect(firstSetup).toHaveBeenCalledTimes(1);
        expect(duplicateSetup).not.toHaveBeenCalled();
        expect(getRegisteredDevToolsPlugins()).toHaveLength(1);
        expect(getRegisteredDevToolsPlugins()[0]?.descriptor.label).toBe(
            'Buffered Once'
        );
    });

    it('supports the setupDevtoolsPlugin alias', () => {
        const context = createDevToolsContext();
        const setup = jest.fn();

        registerDevToolsPluginContext({ context });
        setupDevtoolsPlugin({ id: 'alias', label: 'Alias' }, setup);

        expect(setup).toHaveBeenCalledTimes(1);
    });

    it('does not run setup more than once for the same plugin id', () => {
        const context = createDevToolsContext();
        const setup = jest.fn();

        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin({ id: 'once', label: 'Once' }, setup);
        setupDevToolsPlugin({ id: 'once', label: 'Once Again' }, setup);

        expect(setup).toHaveBeenCalledTimes(1);
        expect(getRegisteredDevToolsPlugins()).toHaveLength(1);
    });

    it('adds inspectors and retrieves inspector tree callback results', async () => {
        const context = createDevToolsContext();
        const addedInspectors: unknown[] = [];
        const treeResponses: unknown[] = [];
        let api: DevToolsPluginAPI | null = null;

        context.hooks.hook(
            ReactDevToolsContextHookKeys.ADD_INSPECTOR,
            (payload) => {
                addedInspectors.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.INSPECTOR_TREE_RESPONSE,
            (payload) => {
                treeResponses.push(payload);
            }
        );
        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin(
            { id: 'tree-plugin', label: 'Tree Plugin' },
            (pluginApi) => {
                api = pluginApi as unknown as DevToolsPluginAPI;
                pluginApi.addInspector({
                    icon: 'component',
                    id: 'fiber-tree',
                    label: 'Fiber Tree'
                });
                pluginApi.on.getInspectorTree('fiber-tree', ({ filter }) => [
                    {
                        id: 'fiber:1',
                        label: filter ? `App:${filter}` : 'App'
                    }
                ]);
            }
        );

        const response = await api!.sendInspectorTree('fiber-tree', 'app');

        expect(addedInspectors).toHaveLength(1);
        expect(response).toEqual({
            inspectorId: 'fiber-tree',
            rootNodes: [{ id: 'fiber:1', label: 'App:app' }]
        });
        expect(treeResponses).toEqual([
            {
                inspectorId: 'fiber-tree',
                requestId: 'plugin:tree-plugin:tree',
                rootNodes: [{ id: 'fiber:1', label: 'App:app' }]
            }
        ]);
    });

    it('retrieves inspector state and invokes edit handlers', async () => {
        const context = createDevToolsContext();
        const stateResponses: unknown[] = [];
        const edits: unknown[] = [];
        let api: DevToolsPluginAPI | null = null;

        context.hooks.hook(
            ReactDevToolsContextHookKeys.INSPECTOR_STATE_RESPONSE,
            (payload) => {
                stateResponses.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.EDIT_STATE_REQUEST,
            (payload) => {
                edits.push(payload);
            }
        );
        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin(
            { id: 'state-plugin', label: 'State Plugin' },
            (pluginApi) => {
                api = pluginApi as unknown as DevToolsPluginAPI;
                pluginApi.on.getInspectorState('fiber-tree', ({ nodeId }) => ({
                    hooks: [{ editable: true, key: 'nodeId', value: nodeId }]
                }));
                pluginApi.on.editInspectorState('fiber-tree', (payload) => {
                    edits.push({ handled: payload.path });
                });
            }
        );

        const state = await api!.sendInspectorState('fiber-tree', 'fiber:1');
        await api!.editInspectorState({
            inspectorId: 'fiber-tree',
            nodeId: 'fiber:1',
            path: ['hooks', 0, 'value'],
            state: { value: 'fiber:2' }
        });

        expect(state).toEqual({
            inspectorId: 'fiber-tree',
            nodeId: 'fiber:1',
            state: {
                hooks: [{ editable: true, key: 'nodeId', value: 'fiber:1' }]
            }
        });
        expect(stateResponses).toEqual([
            {
                inspectorId: 'fiber-tree',
                nodeId: 'fiber:1',
                requestId: 'plugin:state-plugin:state',
                state: [{ data: 'fiber:1', id: 'nodeId', label: 'hooks' }]
            }
        ]);
        expect(edits).toEqual([
            { handled: ['hooks', 0, 'value'] },
            {
                inspectorId: 'fiber-tree',
                nodeId: 'fiber:1',
                path: ['hooks', 0, 'value'],
                type: undefined,
                value: { value: 'fiber:2' }
            }
        ]);
    });

    it('selects inspector nodes and emits timeline updates', () => {
        const context = createDevToolsContext();
        const selectedNodes: unknown[] = [];
        const layers: unknown[] = [];
        const events: unknown[] = [];
        let api: DevToolsPluginAPI | null = null;

        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_INSPECTOR_SELECT_NODE,
            (payload) => {
                selectedNodes.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.TIMELINE_LAYER_ADDED,
            (payload) => {
                layers.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.TIMELINE_EVENT_ADDED,
            (payload) => {
                events.push(payload);
            }
        );
        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin(
            { id: 'timeline', label: 'Timeline' },
            (pluginApi) => {
                api = pluginApi as unknown as DevToolsPluginAPI;
            }
        );

        api!.selectInspectorNode('fiber-tree', 'fiber:1');
        api!.addTimelineLayer({
            color: '#61dafb',
            id: 'react',
            label: 'React'
        });
        api!.addTimelineEvent({
            data: { count: 1 },
            layerId: 'react',
            title: 'Render'
        });

        expect(selectedNodes).toHaveLength(1);
        expect(layers).toHaveLength(1);
        expect(events).toHaveLength(1);
        expect(api!.now()).toEqual(expect.any(Number));
        expect(getTimelineLayers()).toEqual([
            { color: '#61dafb', id: 'react', label: 'React' }
        ]);
        expect(getTimelineEvents()).toEqual([
            {
                data: { count: 1 },
                layerId: 'react',
                time: expect.any(Number),
                title: 'Render'
            }
        ]);
        clearTimelineEvents();
        expect(getTimelineEvents()).toEqual([]);
        expect(getTimelineLayers()).toHaveLength(1);
        resetDevToolsPluginRegistry();
        expect(getTimelineLayers()).toEqual([]);
        expect(getTimelineEvents()).toEqual([]);
    });

    it('keeps only the newest plugin timeline events', () => {
        const context = createDevToolsContext();
        let api: DevToolsPluginAPI | null = null;

        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin({ id: 'busy', label: 'Busy' }, (pluginApi) => {
            api = pluginApi as unknown as DevToolsPluginAPI;
        });
        for (let index = 0; index < 600; index += 1) {
            api!.addTimelineEvent({
                layerId: 'busy',
                time: index,
                title: `event ${index}`
            });
        }

        const kept = getTimelineEvents();

        expect(kept).toHaveLength(500);
        expect(kept[0]?.title).toBe('event 100');
        expect(kept.at(-1)?.title).toBe('event 599');
    });

    it('returns settings defaults and persists updates', () => {
        const context = createDevToolsContext();
        const storage = createMemoryStorage();
        let api: DevToolsPluginAPI | null = null;

        registerDevToolsPluginContext({ context, storage });
        setupDevToolsPlugin(
            {
                id: 'settings',
                label: 'Settings',
                settings: {
                    enabled: {
                        defaultValue: true,
                        label: 'Enabled',
                        type: 'boolean'
                    },
                    limit: { defaultValue: 25, label: 'Limit', type: 'number' },
                    mode: {
                        defaultValue: 'compact',
                        label: 'Mode',
                        options: [{ label: 'Compact', value: 'compact' }],
                        type: 'choice'
                    }
                }
            },
            (pluginApi) => {
                api = pluginApi as unknown as DevToolsPluginAPI;
            }
        );

        expect(api!.getSettings()).toEqual({
            enabled: true,
            limit: 25,
            mode: 'compact'
        });

        api!.setSettings({ enabled: false, limit: 50, mode: 'compact' });

        expect(
            JSON.parse(storage.getItem(getPluginSettingsKey('settings'))!)
        ).toEqual({
            enabled: false,
            limit: 50,
            mode: 'compact'
        });
        expect(api!.getSettings()).toEqual({
            enabled: false,
            limit: 50,
            mode: 'compact'
        });
    });

    it('falls back safely when no inspector handler is registered', async () => {
        const context = createDevToolsContext();
        let api: DevToolsPluginAPI | null = null;

        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin({ id: 'empty', label: 'Empty' }, (pluginApi) => {
            api = pluginApi as unknown as DevToolsPluginAPI;
        });

        await expect(api!.sendInspectorTree('missing')).resolves.toEqual({
            inspectorId: 'missing',
            rootNodes: []
        });
        await expect(
            api!.sendInspectorState('missing', 'node')
        ).resolves.toEqual({
            inspectorId: 'missing',
            nodeId: 'node',
            state: {}
        });
    });

    it('registers custom tabs and commands idempotently', () => {
        const context = createDevToolsContext();
        const tabs: unknown[] = [];
        const commands: unknown[] = [];
        const removedCommands: unknown[] = [];

        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_TAB_ADDED,
            (payload) => {
                tabs.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_COMMAND_ADDED,
            (payload) => {
                commands.push(payload);
            }
        );
        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_COMMAND_REMOVED,
            (payload) => {
                removedCommands.push(payload);
            }
        );
        registerDevToolsPluginContext({ context });

        addCustomTab({ name: 'routes', title: 'Routes' });
        addCustomTab({ name: 'routes', title: 'Routes Again' });
        addCustomCommand({ id: 'open-docs', label: 'Open Docs', url: '/docs' });
        addCustomCommand({ id: 'open-docs', label: 'Open Docs Again' });
        removeCustomCommand('missing');
        removeCustomCommand('open-docs');

        expect(getCustomTabs()).toEqual([{ name: 'routes', title: 'Routes' }]);
        expect(getCustomCommands()).toEqual([]);
        expect(tabs).toEqual([{ tab: { name: 'routes', title: 'Routes' } }]);
        expect(commands).toEqual([
            {
                command: {
                    id: 'open-docs',
                    label: 'Open Docs',
                    url: '/docs'
                }
            }
        ]);
        expect(removedCommands).toEqual([{ commandId: 'open-docs' }]);
    });

    it('registers framework-neutral router adapters for shared route panels', async () => {
        const context = createDevToolsContext();

        registerDevToolsPluginContext({ context });
        setupDevToolsPlugin({ id: 'routes', label: 'Routes' }, (api) => {
            api.registerRouterAdapter({
                getCurrentRoute() {
                    return {
                        fullPath: '/teams/react?tab=routes',
                        matchedNodeIds: ['root', 'teams', 'team-detail'],
                        params: { teamId: 'react' },
                        pathname: '/teams/react',
                        query: { tab: 'routes' },
                        search: '?tab=routes'
                    };
                },
                getRouteTree() {
                    return [
                        {
                            children: [
                                {
                                    actions: [
                                        {
                                            source: {
                                                column: 1,
                                                file: 'src/routes/teams.$teamId.tsx',
                                                line: 12
                                            },
                                            type: 'open-file'
                                        },
                                        {
                                            to: '/teams/react',
                                            type: 'navigate'
                                        }
                                    ],
                                    fullPath: '/teams/:teamId',
                                    id: 'team-detail',
                                    isActive: true,
                                    isExact: true,
                                    label: 'Team Detail',
                                    params: { teamId: 'react' },
                                    parentId: 'teams',
                                    path: ':teamId',
                                    segmentType: 'dynamic',
                                    source: {
                                        file: 'src/routes/teams.$teamId.tsx'
                                    }
                                }
                            ],
                            fullPath: '/teams',
                            id: 'teams',
                            label: 'Teams',
                            parentId: 'root',
                            path: 'teams',
                            segmentType: 'static'
                        }
                    ];
                },
                id: 'react-router',
                kind: 'react-router',
                label: 'React Router',
                navigate: jest.fn(),
                openFile: jest.fn()
            });
        });

        const [registration] = getRegisteredRouterAdapters();

        expect(getRegisteredRouterAdapters()).toHaveLength(1);
        expect(registration?.pluginId).toBe('routes');
        expect(registration?.pluginLabel).toBe('Routes');
        await expect(
            Promise.resolve(registration?.adapter.getRouteTree())
        ).resolves.toEqual([
            expect.objectContaining({
                children: [
                    expect.objectContaining({
                        actions: [
                            expect.objectContaining({ type: 'open-file' }),
                            expect.objectContaining({ type: 'navigate' })
                        ],
                        id: 'team-detail',
                        isActive: true,
                        segmentType: 'dynamic'
                    })
                ],
                id: 'teams'
            })
        ]);
        await expect(
            Promise.resolve(registration?.adapter.getCurrentRoute?.())
        ).resolves.toEqual(
            expect.objectContaining({
                fullPath: '/teams/react?tab=routes',
                matchedNodeIds: ['root', 'teams', 'team-detail']
            })
        );

        resetDevToolsPluginRegistry();
        expect(getRegisteredRouterAdapters()).toEqual([]);
    });
});

function createMemoryStorage(): PluginSettingsStorage {
    const values = new Map<string, string>();

    return {
        getItem(key) {
            return values.get(key) ?? null;
        },
        setItem(key, value) {
            values.set(key, value);
        }
    };
}
