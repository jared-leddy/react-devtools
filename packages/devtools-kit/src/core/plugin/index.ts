import type {
    ContextInspectorState,
    DevToolsContext,
    InspectorTreeNode,
    ReactDevToolsContextHookHandlers
} from '../../ctx/index.js';
import { ReactDevToolsContextHookKeys } from '../../ctx/index.js';
import type {
    CustomInspectorNode,
    CustomInspectorOptions,
    CustomCommand,
    CustomTab,
    DevToolsPlugin,
    EditInspectorStateRequest,
    InspectorState,
    InspectorStateEntry,
    InspectorStateRequest,
    InspectorStateResponse,
    InspectorTreeRequest,
    InspectorTreeResponse,
    PluginDescriptor,
    PluginSettingsStorage,
    PluginSetupFunction,
    PluginSettingValue,
    RegisteredRouterAdapter,
    RouterAdapter,
    RouterNavigateRequest,
    TimelineEventOptions,
    TimelineLayerOptions
} from '../../types/index.js';
import {
    findRouteNode,
    isSafeAppPath,
    toRouteInspectorNodes,
    toRouteInspectorState
} from './router.js';
import {
    clearPluginSettingsMemory,
    initializePluginSettings,
    readPluginSettings,
    writePluginSettings
} from './settings.js';

type MaybePromise<T> = Promise<T> | T;
type InspectorTreeHandler<NodeMetadata = unknown> = (
    payload: InspectorTreeRequest
) => MaybePromise<
    | Array<CustomInspectorNode<NodeMetadata>>
    | InspectorTreeResponse<NodeMetadata>
>;
type InspectorStateHandler = (
    payload: InspectorStateRequest
) => MaybePromise<InspectorState | InspectorStateResponse>;
type EditInspectorStateHandler = (
    payload: EditInspectorStateRequest
) => MaybePromise<void>;

export interface RegisterDevToolsPluginContextOptions {
    context: DevToolsContext;
    hasRoot?: boolean;
    storage?: PluginSettingsStorage | null;
}

export interface SetupDevToolsPluginOptions {
    context?: DevToolsContext | null;
    hasRoot?: boolean;
    storage?: PluginSettingsStorage | null;
}

interface BufferedPlugin {
    descriptor: PluginDescriptor;
    setupFn: PluginSetupFunction;
    storage?: PluginSettingsStorage | null;
}

const DEVTOOLS_PLUGIN_BRIDGE_KEY = '__REACT_DEVTOOLS_PLUGIN_BRIDGE__';

interface PluginBridgeWindow {
    parent?: PluginBridgeWindow;
    [DEVTOOLS_PLUGIN_BRIDGE_KEY]?: DevToolsPluginBridge;
}

export interface DevToolsPluginBridge {
    editCustomInspectorState(payload: EditInspectorStateRequest): Promise<void>;
    getCustomInspectors(): CustomInspectorOptions[];
    getCustomTabs(): CustomTab[];
    sendCustomInspectorState(
        inspectorId: string,
        nodeId: string
    ): Promise<InspectorStateResponse>;
    sendCustomInspectorTree(
        inspectorId: string,
        filter?: string
    ): Promise<InspectorTreeResponse>;
    subscribe(listener: () => void): () => void;
}

interface PluginRegistryState {
    activeContext: DevToolsContext | null;
    activeStorage: PluginSettingsStorage | null | undefined;
    bufferedPlugins: BufferedPlugin[];
    customCommands: Map<string, CustomCommand>;
    customInspectors: Map<string, CustomInspectorOptions>;
    customTabs: Map<string, CustomTab>;
    inspectorApis: Map<string, DevToolsPluginAPI>;
    installedPlugins: Map<string, DevToolsPlugin>;
    pluginBridgeListeners: Set<() => void>;
    registeredContexts: Set<DevToolsContext>;
    rootIsAvailable: boolean;
    routerAdapters: Map<string, RegisteredRouterAdapter>;
    timelineEvents: Array<TimelineEventOptions & { time: number }>;
    timelineLayers: Map<string, TimelineLayerOptions>;
}

const PLUGIN_REGISTRY_KEY = Symbol.for('react-devtools.plugin-registry.v1');

/**
 * One registry per document, not per module copy. The overlay and the
 * inspected app can each bundle their own copy of this module, and a plugin
 * registered through the app's copy must reach the copy that forwards it to
 * the extension session.
 */
/** How many plugin timeline events the registry keeps for a panel that connects late. */
const TIMELINE_EVENT_BUFFER = 500;

const registry = getSharedPluginRegistry();

export class DevToolsPluginAPI {
    readonly descriptor: PluginDescriptor;
    readonly plugin: DevToolsPlugin;
    private readonly context: DevToolsContext;
    private readonly storage: PluginSettingsStorage | null | undefined;
    private readonly editInspectorStateHandlers = new Map<
        string,
        EditInspectorStateHandler
    >();
    private readonly inspectorStateHandlers = new Map<
        string,
        InspectorStateHandler
    >();
    private readonly inspectorTreeHandlers = new Map<
        string,
        InspectorTreeHandler
    >();
    private readonly inspectors = new Map<string, CustomInspectorOptions>();
    private readonly timelineLayers = new Map<string, TimelineLayerOptions>();

    constructor({
        context,
        plugin,
        storage
    }: {
        context: DevToolsContext;
        plugin: DevToolsPlugin;
        storage?: PluginSettingsStorage | null;
    }) {
        this.context = context;
        this.descriptor = plugin.descriptor;
        this.plugin = plugin;
        this.storage = storage;
        initializePluginSettings(this.descriptor, this.storage);
    }

    get app(): unknown {
        return this.descriptor.app;
    }

    get on() {
        return {
            editInspectorState: (
                inspectorId: string,
                handler: EditInspectorStateHandler
            ) => {
                this.editInspectorStateHandlers.set(inspectorId, handler);
            },
            getInspectorState: (
                inspectorId: string,
                handler: InspectorStateHandler
            ) => {
                this.inspectorStateHandlers.set(inspectorId, handler);
            },
            getInspectorTree: (
                inspectorId: string,
                handler: InspectorTreeHandler
            ) => {
                this.inspectorTreeHandlers.set(inspectorId, handler);
            }
        };
    }

    addInspector(options: CustomInspectorOptions): void {
        this.inspectors.set(options.id, options);
        registry.customInspectors.set(options.id, options);
        registry.inspectorApis.set(options.id, this);
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.ADD_INSPECTOR,
            {
                inspector: options,
                plugin: this.plugin
            }
        );
        notifyPluginBridgeListeners();
    }

    registerInspector(options: CustomInspectorOptions): void {
        this.addInspector(options);
    }

    /**
     * Registers a router adapter and a route inspector for it. The returned
     * function removes both, stops listening to route changes and tells the
     * panel to drop the inspector.
     */
    registerRouterAdapter(adapter: RouterAdapter): () => void {
        const key = getRouterAdapterRegistrationId(
            this.descriptor.id,
            adapter.id
        );
        const inspectorId = `router-inspector:${key}`;
        const getSnapshot = async () => {
            const snapshot = await adapter.getSnapshot?.();
            const rootNodes =
                snapshot?.rootNodes ?? (await adapter.getRouteTree());
            const currentRoute =
                snapshot?.currentRoute ?? (await adapter.getCurrentRoute?.());

            return { currentRoute, rootNodes };
        };

        registry.routerAdapters.set(key, {
            adapter,
            pluginId: this.descriptor.id,
            pluginLabel: this.descriptor.label
        });
        this.addInspector({
            icon: 'i-carbon-tree-view',
            id: inspectorId,
            label: adapter.label,
            noSelectionText: 'Select a route to inspect it.',
            stateFilterPlaceholder: 'Filter route state',
            treeFilterPlaceholder: 'Filter routes'
        });
        this.on.getInspectorTree(inspectorId, async () => {
            const { currentRoute, rootNodes } = await getSnapshot();

            return toRouteInspectorNodes(rootNodes, currentRoute);
        });
        this.on.getInspectorState(inspectorId, async ({ nodeId }) => {
            const { currentRoute, rootNodes } = await getSnapshot();

            return toRouteInspectorState(
                findRouteNode(rootNodes, nodeId),
                currentRoute
            );
        });

        const stopListening = adapter.onRouteChange?.(() => {
            emitContextHook(
                this.context,
                ReactDevToolsContextHookKeys.ROUTER_CHANGED,
                { adapterId: key }
            );
            emitContextHook(
                this.context,
                ReactDevToolsContextHookKeys.INSPECTOR_UPDATED,
                { inspectorId, nodeId: '' }
            );
        });

        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.ROUTER_CHANGED,
            { adapterId: key }
        );

        return () => {
            if (registry.routerAdapters.get(key)?.adapter !== adapter) {
                return;
            }

            stopListening?.();
            registry.routerAdapters.delete(key);
            this.inspectors.delete(inspectorId);
            this.inspectorTreeHandlers.delete(inspectorId);
            this.inspectorStateHandlers.delete(inspectorId);
            registry.customInspectors.delete(inspectorId);
            registry.inspectorApis.delete(inspectorId);
            emitContextHook(
                this.context,
                ReactDevToolsContextHookKeys.INSPECTOR_REMOVED,
                { inspectorId }
            );
            emitContextHook(
                this.context,
                ReactDevToolsContextHookKeys.ROUTER_CHANGED,
                { adapterId: key }
            );
            notifyPluginBridgeListeners();
        };
    }

    async sendInspectorTree(
        inspectorId: string,
        filter?: string
    ): Promise<InspectorTreeResponse> {
        const handler = this.inspectorTreeHandlers.get(inspectorId);
        const result = (await handler?.({ filter, inspectorId })) ?? [];
        const response = Array.isArray(result)
            ? { inspectorId, rootNodes: result }
            : result;

        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.INSPECTOR_TREE_RESPONSE,
            {
                inspectorId,
                requestId: `plugin:${this.descriptor.id}:tree`,
                rootNodes: response.rootNodes.map(toContextInspectorTreeNode)
            }
        );

        return response;
    }

    async sendInspectorState(
        inspectorId: string,
        nodeId: string
    ): Promise<InspectorStateResponse> {
        const handler = this.inspectorStateHandlers.get(inspectorId);
        const result = await handler?.({ inspectorId, nodeId });
        const response = isInspectorStateResponse(result)
            ? result
            : { inspectorId, nodeId, state: result ?? {} };

        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.INSPECTOR_STATE_RESPONSE,
            {
                inspectorId,
                nodeId,
                requestId: `plugin:${this.descriptor.id}:state`,
                state: toContextInspectorState(response.state)
            }
        );

        return response;
    }

    setInspectorState(
        inspectorId: string,
        nodeId: string,
        state: InspectorState
    ): void {
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.INSPECTOR_STATE_RESPONSE,
            {
                inspectorId,
                nodeId,
                requestId: `plugin:${this.descriptor.id}:state`,
                state: toContextInspectorState(state)
            }
        );
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.INSPECTOR_UPDATED,
            { inspectorId, nodeId }
        );
    }

    async editInspectorState(
        payload: EditInspectorStateRequest
    ): Promise<void> {
        const handler = this.editInspectorStateHandlers.get(
            payload.inspectorId
        );

        if (!handler) {
            throw new Error(
                `Inspector ${payload.inspectorId} does not accept edits`
            );
        }

        await handler(payload);
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.EDIT_STATE_REQUEST,
            {
                inspectorId: payload.inspectorId,
                nodeId: payload.nodeId,
                path: payload.path,
                type: payload.type,
                value: payload.state
            }
        );
    }

    selectInspectorNode(inspectorId: string, nodeId: string): void {
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.CUSTOM_INSPECTOR_SELECT_NODE,
            {
                inspectorId,
                nodeId,
                plugin: this.plugin
            }
        );
    }

    addTimelineLayer(options: TimelineLayerOptions): void {
        this.timelineLayers.set(options.id, options);
        registry.timelineLayers.set(options.id, options);
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.TIMELINE_LAYER_ADDED,
            {
                layer: options,
                plugin: this.plugin
            }
        );
    }

    addTimelineEvent(options: TimelineEventOptions): void {
        const event = { ...options, time: options.time ?? this.now() };
        registry.timelineEvents.push(event);
        if (registry.timelineEvents.length > TIMELINE_EVENT_BUFFER)
            registry.timelineEvents.shift();
        emitContextHook(
            this.context,
            ReactDevToolsContextHookKeys.TIMELINE_EVENT_ADDED,
            { event, plugin: this.plugin }
        );
    }

    now(): number {
        return Date.now();
    }

    getSettings(): Record<string, PluginSettingValue> {
        return readPluginSettings(this.descriptor, this.storage);
    }

    notify(_message: string): void {}

    setSettings(settings: Record<string, PluginSettingValue>): void {
        writePluginSettings(this.descriptor, settings, this.storage);
    }
}

export function setupDevToolsPlugin<
    AppContext = unknown,
    StateCategory extends string = string,
    StateValue = unknown
>(
    descriptor: PluginDescriptor<AppContext>,
    setupFn: PluginSetupFunction<AppContext, StateCategory, StateValue>,
    options: SetupDevToolsPluginOptions = {}
): void {
    const context = options.context ?? registry.activeContext;
    const storage = options.storage ?? registry.activeStorage;
    // The runtime registry stores heterogeneous plugins; retain generics at registration.
    const registeredSetup = setupFn as PluginSetupFunction;

    if (context && (options.hasRoot ?? registry.rootIsAvailable)) {
        installPlugin(
            { descriptor, setupFn: registeredSetup, storage },
            context
        );
        return;
    }

    registry.bufferedPlugins.push({
        descriptor,
        setupFn: registeredSetup,
        storage
    });
}

export function setupDevtoolsPlugin<
    AppContext = unknown,
    StateCategory extends string = string,
    StateValue = unknown
>(
    descriptor: PluginDescriptor<AppContext>,
    setupFn: PluginSetupFunction<AppContext, StateCategory, StateValue>,
    options: SetupDevToolsPluginOptions = {}
): void {
    setupDevToolsPlugin(descriptor, setupFn, options);
}

export function addCustomTab(tab: CustomTab): void {
    if (registry.customTabs.has(tab.name)) {
        return;
    }

    registry.customTabs.set(tab.name, tab);
    emitContextHook(
        registry.activeContext,
        ReactDevToolsContextHookKeys.CUSTOM_TAB_ADDED,
        { tab }
    );
    notifyPluginBridgeListeners();
}

export function addCustomCommand(command: CustomCommand): void {
    if (registry.customCommands.has(command.id)) {
        return;
    }

    registry.customCommands.set(command.id, command);
    emitContextHook(
        registry.activeContext,
        ReactDevToolsContextHookKeys.CUSTOM_COMMAND_ADDED,
        { command }
    );
}

export function removeCustomCommand(commandId: string): void {
    if (!registry.customCommands.delete(commandId)) {
        return;
    }

    emitContextHook(
        registry.activeContext,
        ReactDevToolsContextHookKeys.CUSTOM_COMMAND_REMOVED,
        { commandId }
    );
}

/**
 * Runs the action of a registered command, including nested ones. The command
 * must exist and have an action: nothing else in the page can be reached by id.
 */
export async function runCustomCommand(commandId: string): Promise<void> {
    const command = findCommand(
        Array.from(registry.customCommands.values()),
        commandId
    );

    if (!command) {
        throw new Error(`Unknown command: ${commandId}`);
    }

    if (!command.action) {
        throw new Error(`Command ${commandId} has no action`);
    }

    await command.action();
}

/**
 * Navigates the inspected app through a registered router adapter. Only
 * in-app paths are accepted, so the panel cannot send the page elsewhere.
 */
export async function navigateRegisteredRouter(
    request: RouterNavigateRequest & { adapterKey?: string }
): Promise<void> {
    if (!isSafeAppPath(request.to)) {
        throw new Error('Navigation target must be an in-app path');
    }

    const adapters = Array.from(registry.routerAdapters.entries()).filter(
        ([key, { adapter }]) =>
            adapter.navigate &&
            (!request.adapterKey || key === request.adapterKey)
    );
    const target = adapters[0]?.[1].adapter;

    if (!target?.navigate) {
        throw new Error('No router adapter can navigate');
    }

    await target.navigate({ replace: request.replace, to: request.to });
}

function findCommand(
    commands: CustomCommand[],
    commandId: string
): CustomCommand | undefined {
    for (const command of commands) {
        if (command.id === commandId) {
            return command;
        }

        const child = findCommand(command.children ?? [], commandId);

        if (child) {
            return child;
        }
    }

    return undefined;
}

export function getCustomCommands(): CustomCommand[] {
    return Array.from(registry.customCommands.values());
}

export function getCustomTabs(): CustomTab[] {
    return Array.from(registry.customTabs.values());
}

export function getCustomInspectors(): CustomInspectorOptions[] {
    return Array.from(registry.customInspectors.values());
}

/** Every timeline layer a plugin has added, so a panel that connects later still lists them. */
export function getTimelineLayers(): TimelineLayerOptions[] {
    return Array.from(registry.timelineLayers.values());
}

/** The newest timeline events plugins have added, so a panel that connects late still sees them. */
export function getTimelineEvents(): Array<
    TimelineEventOptions & { time: number }
> {
    return [...registry.timelineEvents];
}

/** Forgets the buffered timeline events, so a panel that connects after a clear does not get them back. */
export function clearTimelineEvents(): void {
    registry.timelineEvents.length = 0;
}

export function getRegisteredRouterAdapters(): RegisteredRouterAdapter[] {
    return Array.from(registry.routerAdapters.values());
}

export async function sendCustomInspectorTree(
    inspectorId: string,
    filter?: string
): Promise<InspectorTreeResponse> {
    const localApi = registry.inspectorApis.get(inspectorId);

    if (localApi) {
        return localApi.sendInspectorTree(inspectorId, filter);
    }

    const parentBridge = getParentDevToolsPluginBridge();

    if (parentBridge) {
        return parentBridge.sendCustomInspectorTree(inspectorId, filter);
    }

    return {
        inspectorId,
        rootNodes: []
    };
}

export async function sendCustomInspectorState(
    inspectorId: string,
    nodeId: string
): Promise<InspectorStateResponse> {
    const localApi = registry.inspectorApis.get(inspectorId);

    if (localApi) {
        return localApi.sendInspectorState(inspectorId, nodeId);
    }

    const parentBridge = getParentDevToolsPluginBridge();

    if (parentBridge) {
        return parentBridge.sendCustomInspectorState(inspectorId, nodeId);
    }

    return {
        inspectorId,
        nodeId,
        state: {}
    };
}

export async function editCustomInspectorState(
    payload: EditInspectorStateRequest
): Promise<void> {
    const localApi = registry.inspectorApis.get(payload.inspectorId);

    if (localApi) {
        await localApi.editInspectorState(payload);
        return;
    }

    const parentBridge = getParentDevToolsPluginBridge();

    if (!parentBridge) {
        throw new Error(`Unknown inspector ${payload.inspectorId}`);
    }

    await parentBridge.editCustomInspectorState(payload);
}

export function registerDevToolsPluginContext(
    options: RegisterDevToolsPluginContextOptions
): void {
    registry.activeContext = options.context;
    registry.registeredContexts.add(options.context);
    registry.activeStorage = options.storage;
    registry.rootIsAvailable = options.hasRoot ?? true;
    installDevToolsPluginBridge();

    if (!registry.rootIsAvailable) {
        return;
    }

    flushBufferedPlugins();
}

export function markDevToolsRootAvailable(): void {
    registry.rootIsAvailable = true;
    flushBufferedPlugins();
}

export function getRegisteredDevToolsPlugins(): DevToolsPlugin[] {
    return Array.from(registry.installedPlugins.values());
}

export function resetDevToolsPluginRegistry(): void {
    registry.activeContext = null;
    registry.registeredContexts.clear();
    registry.activeStorage = undefined;
    registry.rootIsAvailable = false;
    registry.bufferedPlugins.length = 0;
    registry.customCommands.clear();
    registry.customInspectors.clear();
    registry.customTabs.clear();
    registry.installedPlugins.clear();
    registry.inspectorApis.clear();
    registry.pluginBridgeListeners.clear();
    registry.routerAdapters.clear();
    registry.timelineEvents.length = 0;
    registry.timelineLayers.clear();
    clearPluginSettingsMemory();
}

export function installDevToolsPluginBridge(
    targetWindow: PluginBridgeWindow | undefined = getCurrentWindow()
): DevToolsPluginBridge | undefined {
    if (!targetWindow) {
        return undefined;
    }

    if (targetWindow[DEVTOOLS_PLUGIN_BRIDGE_KEY]) {
        return targetWindow[DEVTOOLS_PLUGIN_BRIDGE_KEY];
    }

    const bridge: DevToolsPluginBridge = {
        editCustomInspectorState,
        getCustomInspectors,
        getCustomTabs,
        sendCustomInspectorState,
        sendCustomInspectorTree,
        subscribe(listener) {
            registry.pluginBridgeListeners.add(listener);

            return () => {
                registry.pluginBridgeListeners.delete(listener);
            };
        }
    };

    targetWindow[DEVTOOLS_PLUGIN_BRIDGE_KEY] = bridge;

    return bridge;
}

export function getParentDevToolsPluginBridge(): DevToolsPluginBridge | null {
    const currentWindow = getCurrentWindow();

    if (
        !currentWindow ||
        !currentWindow.parent ||
        currentWindow.parent === currentWindow
    ) {
        return null;
    }

    try {
        return currentWindow.parent[DEVTOOLS_PLUGIN_BRIDGE_KEY] ?? null;
    } catch {
        return null;
    }
}

/**
 * Delivers a plugin event to every registered context. A later registration
 * (an app or test context) must not cut off an earlier one, such as the
 * context that forwards plugin data to the extension session.
 */
function emitContextHook<Key extends ReactDevToolsContextHookKeys>(
    primary: DevToolsContext | null,
    key: Key,
    ...args: Parameters<ReactDevToolsContextHookHandlers[Key]>
): void {
    const contexts = new Set(registry.registeredContexts);

    if (primary) {
        contexts.add(primary);
    }

    for (const context of contexts) {
        void context.hooks.callHook(key, ...args);
    }
}

function flushBufferedPlugins(): void {
    if (!registry.activeContext || !registry.rootIsAvailable) {
        return;
    }

    while (registry.bufferedPlugins.length > 0) {
        installPlugin(
            registry.bufferedPlugins.shift()!,
            registry.activeContext
        );
    }
}

function notifyPluginBridgeListeners(): void {
    registry.pluginBridgeListeners.forEach((listener) => {
        listener();
    });
}

function getCurrentWindow(): PluginBridgeWindow | undefined {
    return typeof globalThis === 'object' && 'window' in globalThis
        ? (globalThis as { window?: PluginBridgeWindow }).window
        : undefined;
}

function installPlugin(plugin: BufferedPlugin, context: DevToolsContext): void {
    if (registry.installedPlugins.has(plugin.descriptor.id)) {
        return;
    }

    const devtoolsPlugin: DevToolsPlugin = {
        descriptor: plugin.descriptor,
        setup: plugin.setupFn
    };
    const api = new DevToolsPluginAPI({
        context,
        plugin: devtoolsPlugin,
        storage: plugin.storage ?? registry.activeStorage
    });

    registry.installedPlugins.set(plugin.descriptor.id, devtoolsPlugin);
    void plugin.setupFn(api);
}

function getRouterAdapterRegistrationId(
    pluginId: string,
    adapterId: string
): string {
    return `${pluginId}:${adapterId}`;
}

function isInspectorStateResponse(
    value: InspectorState | InspectorStateResponse | undefined
): value is InspectorStateResponse {
    return Boolean(
        value &&
        typeof value === 'object' &&
        'inspectorId' in value &&
        'nodeId' in value &&
        'state' in value
    );
}

function toContextInspectorState(
    state: InspectorState
): ContextInspectorState[] {
    return Object.entries(state).flatMap(([id, entries]) =>
        entries.map((entry: InspectorStateEntry) => ({
            data: entry.value,
            id: entry.key,
            label: id
        }))
    );
}

function toContextInspectorTreeNode(
    node: CustomInspectorNode
): InspectorTreeNode {
    return {
        children: node.children?.map(toContextInspectorTreeNode),
        id: node.id,
        label: node.label,
        tags: node.tags?.map((tag) => tag.label)
    };
}

export * from './settings.js';

function getSharedPluginRegistry(): PluginRegistryState {
    const owner = globalThis as typeof globalThis & {
        [PLUGIN_REGISTRY_KEY]?: PluginRegistryState;
    };

    owner[PLUGIN_REGISTRY_KEY] ??= {
        activeContext: null,
        activeStorage: undefined,
        bufferedPlugins: [],
        customCommands: new Map(),
        customInspectors: new Map(),
        customTabs: new Map(),
        inspectorApis: new Map(),
        installedPlugins: new Map(),
        pluginBridgeListeners: new Set(),
        registeredContexts: new Set(),
        rootIsAvailable: false,
        routerAdapters: new Map(),
        timelineEvents: [],
        timelineLayers: new Map()
    };

    return owner[PLUGIN_REGISTRY_KEY];
}
