import {
    createPagePicker,
    type PickerDocument,
    type PickerNode
} from './picker.js';
import {
    createDevToolsCoreServerFunctions,
    type DevToolsCoreServerFunctions
} from './rpc.js';
import {
    capComponents,
    createDevToolsCoreStateStore,
    createInitialDevToolsCoreState,
    type DevToolsCoreStateStore
} from './state.js';
import { createInspectorDispatch } from './inspectorDispatch.js';
import { createPageActions } from './pageActions.js';
import { connectPagePlugins } from './pluginBridge.js';
import { createDevToolsUpdatePublisher } from './updates.js';
import {
    createFiberRootRegistry,
    resolveCurrentFiber
} from './fiber/record.js';
import { createFiberWalker } from './fiberWalker.js';
import { getComponentStateSections } from './fiber/state.js';
import {
    getBoundingRect,
    highlightElement,
    unhighlightElement,
    findNearestHostNode
} from './highlighter.js';
import {
    inspectReactFiberContexts,
    inspectReactFiberDiagnostics,
    validateReactFiberRoot,
    validateReactRenderer,
    type ReactFiber
} from './fiber.js';
import type {
    ComponentNode,
    ComponentStateResponse,
    FiberRootEventRecord,
    RendererRecord
} from './types.js';
import {
    createDevToolsHook,
    createRpcServer,
    type RpcChannel,
    REACT_DEVTOOLS_GLOBAL_HOOK_KEY,
    type ReactDevToolsGlobalHook,
    type ReactDevToolsHookEventMap
} from '@devtools/kit';

const USER_APP_TARGET_ID = 'top';
const USER_APP_SERVER_ID = 'react-devtools-extension-user-app';

export interface UserAppRpcServerBootstrapResult {
    didOpenRpcServer: boolean;
    hookMode: 'disabled' | 'installed' | 'missing' | 'wrapped';
    rendererCount: number;
    rootCount: number;
    setInspectMode?: (enabled: boolean) => unknown;
    subscribeInspectMode?: (listener: (enabled: boolean) => void) => () => void;
    dispose?: () => void;
}

interface UserAppWindow {
    document?: unknown;
    addEventListener(type: string, listener: () => void): void;
    removeEventListener(type: string, listener: () => void): void;
    [REACT_DEVTOOLS_GLOBAL_HOOK_KEY]?: unknown;
}

export function createPageBackend(
    target: UserAppWindow,
    channel: RpcChannel,
    singletonKey?: symbol
): UserAppRpcServerBootstrapResult {
    const owner = target as UserAppWindow & {
        [key: symbol]: UserAppRpcServerBootstrapResult | undefined;
    };
    if (singletonKey && owner[singletonKey]) return owner[singletonKey]!;
    const hookInstallation = resolveReactDevToolsHook(target);

    if (!hookInstallation.hook) {
        const failed = createRpcServer<
            import('./rpc.js').DevToolsCoreClientFunctions,
            Pick<DevToolsCoreServerFunctions, 'handshake'>
        >(
            {
                handshake() {
                    throw new Error(
                        'Existing React DevTools hook is incompatible. Inspection disabled to preserve the application.'
                    );
                }
            },
            { channel, options: { timeout: 5000 } }
        );
        const dispose = () => {
            failed.dispose();
            target.removeEventListener('pagehide', dispose);
        };
        target.addEventListener('pagehide', dispose);
        return {
            didOpenRpcServer: true,
            hookMode: hookInstallation.mode,
            rendererCount: 0,
            rootCount: 0,
            dispose
        };
    }

    const store = createDevToolsCoreStateStore();
    store.addTimelineLayer({
        color: '#58c4dc',
        id: REACT_COMMITS_LAYER_ID,
        label: 'React commits'
    });
    const disconnectPlugins = connectPagePlugins(store);
    const registry = createFiberRootRegistry({
        createRootId: (_root, index) => `react-root:${index.toString(36)}`
    });
    const walker = createFiberWalker();
    const highlightOwner = {};
    let stopHooks: (() => void) | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let lastRefreshAt = Number.NEGATIVE_INFINITY;
    let lastRefreshCostMs = 0;
    const flushRefresh = () => {
        clearTimeout(refreshTimer);
        refreshTimer = undefined;
        const started = clockMs();
        refreshRootsAndComponents({ registry, store, walker, highlightOwner });
        lastRefreshAt = clockMs();
        lastRefreshCostMs = lastRefreshAt - started;
    };
    // The first refresh after a quiet period runs at once. Commits that follow
    // share one later refresh, spaced so that walking the tree stays a small
    // share of the page's time however large the tree is.
    const scheduleRefresh = () => {
        if (refreshTimer !== undefined) return;
        refreshTimer = setTimeout(
            flushRefresh,
            nextRefreshDelayMs({
                lastRefreshAt,
                lastRefreshCostMs,
                now: clockMs()
            })
        );
    };
    const picker = createPagePicker({
        owner: highlightOwner,
        document: target.document as PickerDocument | undefined,
        registry,
        refresh: () => {
            if (refreshTimer !== undefined) flushRefresh();
        },
        select: (selection) => store.recordInspectSelection(selection),
        hover: (hovered) => store.recordInspectHover(hovered),
        cancel: () => store.setInspectMode(false)
    });
    const updates = createDevToolsUpdatePublisher({
        store,
        projectState: () => createSessionState(store),
        publish: (update) => server.broadcast.notifySessionUpdated(update),
        onActiveChange(active) {
            clearTimeout(refreshTimer);
            refreshTimer = undefined;
            stopHooks?.();
            stopHooks = undefined;
            if (!active) {
                picker.stop();
                store.update({
                    inspectMode: {
                        enabled: false,
                        hoveredTarget: null,
                        lastSelectedTarget: null
                    },
                    highlightedComponentId: null
                });
                registry.clear();
                store.setComponents([]);
                store.update({ componentState: {} });
                return;
            }
            registry.clear();
            store.update({
                roots: [],
                selectedRootId: null,
                selectedComponentId: null
            });
            stopHooks = subscribeToHookEvents({
                hook: hookInstallation.hook!,
                registry,
                store,
                walker,
                scheduleRefresh
            });
            syncHookSnapshot({
                hook: hookInstallation.hook!,
                registry,
                store,
                walker,
                scheduleRefresh
            });
            flushRefresh();
        }
    });
    const serverFunctions = createUserAppServerFunctions(
        store,
        registry,
        updates,
        flushRefresh,
        () => refreshTimer !== undefined,
        picker,
        highlightOwner
    );

    const server = createRpcServer<
        import('@devtools/core').DevToolsCoreClientFunctions,
        DevToolsCoreServerFunctions
    >(exposePanelFunctions(serverFunctions), {
        channel,
        options: { timeout: 5000 },
        onDisconnect: () => updates.suspend()
    });
    let disposed = false;
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (singletonKey && owner[singletonKey] === result)
            delete owner[singletonKey];
        picker.stop();
        disconnectPlugins();
        updates.dispose();
        server.dispose();
        target.removeEventListener('pagehide', dispose);
    };
    target.addEventListener('pagehide', dispose);

    const result = {
        setInspectMode(enabled: boolean) {
            if (disposed) throw new Error('Backend disconnected');
            return serverFunctions.setInspectMode(enabled);
        },
        subscribeInspectMode: (listener: (enabled: boolean) => void) =>
            store.subscribe((state) => listener(state.inspectMode.enabled)),
        didOpenRpcServer: true,
        hookMode: hookInstallation.mode,
        rendererCount: hookInstallation.hook.renderers.size,
        rootCount: [...hookInstallation.hook.renderers.keys()].reduce(
            (count, id) =>
                count + hookInstallation.hook!.getFiberRoots(id).size,
            0
        ),
        dispose
    };
    if (singletonKey) owner[singletonKey] = result;
    return result;
}

function resolveReactDevToolsHook(target: UserAppWindow): {
    hook: ReactDevToolsGlobalHook | null;
    mode: UserAppRpcServerBootstrapResult['hookMode'];
} {
    const installation = createDevToolsHook({ target });

    return {
        hook: installation.hook,
        mode: installation.mode
    };
}

function createUserAppServerFunctions(
    store: DevToolsCoreStateStore,
    registry: ReturnType<typeof createFiberRootRegistry>,
    updates: ReturnType<typeof createDevToolsUpdatePublisher>,
    flushRefresh: () => void,
    hasPendingRefresh: () => boolean,
    picker: ReturnType<typeof createPagePicker>,
    highlightOwner: object
): DevToolsCoreServerFunctions {
    const coreFunctions = createDevToolsCoreServerFunctions(
        store,
        USER_APP_SERVER_ID,
        updates
    );

    const getFiber = (request: import('./types.js').HighlightRequest) => {
        const record = registry.records.find(
            (candidate) => candidate.id === request.rootId
        );
        // The panel asks for values after every update. A fiber it already
        // knows is looked up as it is now without walking the tree, so these
        // requests cannot force the throttled refresh to run early.
        const known = record?.peekInstance(request.componentId);
        const current = known && resolveCurrentFiber(known, record!.root);
        if (current) return current;
        if (hasPendingRefresh()) flushRefresh();
        return record?.instanceMap.get(request.componentId);
    };

    return {
        ...coreFunctions,
        ...createInspectorDispatch(store),
        ...createPageActions(store),
        handshake(request) {
            const response = coreFunctions.handshake(request);
            return {
                ...response,
                capabilities: {
                    ...response.capabilities,
                    components: true,
                    componentState: true,
                    highlight: true,
                    execute: true,
                    inspect: true,
                    stores: true
                },
                state: createSessionState(store)
            };
        },
        getComponents(request) {
            if (hasPendingRefresh()) flushRefresh();
            return coreFunctions.getComponents(request);
        },
        getComponentState(request) {
            const fiber = getFiber(request);
            return fiber
                ? createComponentStateResponse(
                      request.componentId,
                      request.rootId,
                      fiber
                  )
                : undefined;
        },
        setInspectMode(enabled) {
            if (enabled) picker.start();
            else picker.stop();
            return store.setInspectMode(enabled);
        },
        toggleInspectMode() {
            return this.setInspectMode(!store.getState().inspectMode.enabled);
        },
        clearHighlight() {
            unhighlightElement(highlightOwner);
            return coreFunctions.clearHighlight();
        },
        scrollToComponent(request) {
            const fiber = getFiber(request);
            const node = fiber
                ? (findNearestHostNode(fiber) as unknown as PickerNode | null)
                : null;
            if (!node?.scrollIntoView) return false;
            node.scrollIntoView({ block: 'center', inline: 'nearest' });
            return true;
        },
        highlightComponent(request) {
            const fiber = getFiber(request);

            if (!fiber) {
                unhighlightElement(highlightOwner);

                return store.update({ highlightedComponentId: null });
            }

            highlightElement(fiber, { owner: highlightOwner });

            return coreFunctions.highlightComponent(request);
        }
    };
}

/**
 * The only methods a remote peer may invoke on the page. Everything else on
 * the server object (store mutators, plugin registration, state replacement)
 * is for in-process use and is never reachable over the wire, because page
 * messaging cannot prove its sender is the extension.
 */
export const PAGE_RPC_ALLOWLIST = [
    'clearHighlight',
    'clearTimeline',
    'disconnectSession',
    'editInspectorState',
    'getComponentState',
    'getComponents',
    'getSessionRevision',
    'getSessionSnapshot',
    'handshake',
    'highlightComponent',
    'navigateApp',
    'runCommand',
    'scrollToComponent',
    'selectComponent',
    'selectRoot',
    'sendInspectorState',
    'sendInspectorTree',
    'setInspectMode',
    'setTimelineRecording',
    'toggleInspectMode'
] as const satisfies ReadonlyArray<keyof DevToolsCoreServerFunctions>;

function exposePanelFunctions(
    functions: DevToolsCoreServerFunctions
): DevToolsCoreServerFunctions {
    // A null prototype keeps names such as `constructor` from resolving.
    const exposed = Object.create(null) as Record<string, unknown>;

    for (const name of PAGE_RPC_ALLOWLIST) exposed[name] = functions[name];

    return exposed as unknown as DevToolsCoreServerFunctions;
}

/**
 * The wire form of the tree is cached per source array, so a state change that
 * leaves the components alone does not rebuild it.
 */
const projectedTrees = new WeakMap<ComponentNode[], ComponentNode[]>();

export function projectComponents(
    components: ComponentNode[]
): ComponentNode[] {
    let projected = projectedTrees.get(components);

    if (!projected) {
        projected = components.map(projectComponent);
        projectedTrees.set(components, projected);
    }

    return projected;
}

function createSessionState(store: DevToolsCoreStateStore) {
    const state = store.getState();
    // Raw Fiber values need the inspection serializer before crossing a port.
    return {
        ...createInitialDevToolsCoreState(),
        assets: state.assets,
        graph: state.graph,
        projectRoot: state.projectRoot,
        renderers: state.renderers,
        roots: state.roots,
        components: projectComponents(state.components),
        componentsRevision: state.componentsRevision,
        inspectMode: state.inspectMode,
        inspectorRevision: state.inspectorRevision,
        highlightedComponentId: state.highlightedComponentId,
        selectedComponentId: state.selectedComponentId,
        selectedRootId: state.selectedRootId,
        performance: state.performance,
        commands: state.commands,
        customInspectors: state.customInspectors,
        customTabs: state.customTabs,
        routes: state.routes,
        timelineDropped: state.timelineDropped,
        timelineEvents: state.timelineEvents.slice(-200),
        timelineLayers: state.timelineLayers,
        timelineRecording: state.timelineRecording,
        diagnostics: state.diagnostics
            .slice(-100)
            .map(({ details: _details, ...diagnostic }) => diagnostic),
        rootEvents: state.rootEvents.slice(-100),
        transportStatus: state.transportStatus
    };
}

/**
 * One flat entry per component. `children` keeps only references: copying each
 * subtree into every ancestor made the snapshot grow with tree size times
 * depth, which is what stopped large apps from connecting.
 */
function projectComponent(node: ComponentNode): ComponentNode {
    const { children, contexts, diagnostics, key, ...rest } = node;
    const projected: ComponentNode = { ...rest };

    // Empty and null fields are left out: every value is paid for on the wire.
    if (key !== null && key !== undefined) projected.key = key;
    if (children?.length)
        projected.children = children.map(({ displayName, id, rootId }) => ({
            displayName,
            id,
            rootId
        }));
    if (contexts?.length)
        projected.contexts = contexts.map(
            ({ value: _value, ...context }) => context
        );
    if (diagnostics?.length)
        projected.diagnostics = diagnostics.map(
            ({ capturedError: _error, ...diagnostic }) => diagnostic
        );

    return projected;
}

function syncHookSnapshot({
    hook,
    registry,
    store,
    walker,
    scheduleRefresh
}: {
    hook: ReactDevToolsGlobalHook;
    registry: ReturnType<typeof createFiberRootRegistry>;
    store: DevToolsCoreStateStore;
    walker: ReturnType<typeof createFiberWalker>;
    scheduleRefresh: () => void;
}): void {
    store.setRenderers(createRendererRecords(hook, store));

    for (const rendererId of hook.renderers.keys()) {
        for (const root of hook.getFiberRoots(rendererId)) {
            recordCommittedRoot({
                lifecycle: 'added',
                rendererId,
                registry,
                root,
                source: 'getFiberRoots',
                store,
                walker,
                scheduleRefresh
            });
        }
    }
}

function subscribeToHookEvents({
    hook,
    registry,
    store,
    walker,
    scheduleRefresh
}: {
    hook: ReactDevToolsGlobalHook;
    registry: ReturnType<typeof createFiberRootRegistry>;
    store: DevToolsCoreStateStore;
    walker: ReturnType<typeof createFiberWalker>;
    scheduleRefresh: () => void;
}): () => void {
    const off: Array<() => void> = [];
    const on = <K extends keyof ReactDevToolsHookEventMap>(
        event: K,
        listener: (payload: ReactDevToolsHookEventMap[K]) => void
    ) => {
        hook.on(event, listener);
        off.push(() => hook.off(event, listener));
    };
    on('renderer', () => {
        store.setRenderers(createRendererRecords(hook, store));
    });
    on('commit-fiber-root', (event) => {
        recordCommittedRoot({
            didError: event.didError,
            lifecycle: 'committed',
            priorityLevel: event.priorityLevel,
            rendererId: event.rendererID,
            registry,
            root: event.root,
            source: 'onCommitFiberRoot',
            store,
            walker,
            scheduleRefresh
        });
    });
    on('post-commit-fiber-root', (event) => {
        recordCommittedRoot({
            lifecycle: 'updated',
            rendererId: event.rendererID,
            registry,
            root: event.root,
            source: 'onPostCommitFiberRoot',
            store,
            walker,
            scheduleRefresh
        });
    });
    on('commit-fiber-unmount', () => scheduleRefresh());
    return () => off.forEach((unsubscribe) => unsubscribe());
}

function createRendererRecords(
    hook: ReactDevToolsGlobalHook,
    store: DevToolsCoreStateStore
): RendererRecord[] {
    return Array.from(hook.renderers.entries())
        .filter(([id]) => {
            const roots = [...hook.getFiberRoots(id)];
            return (
                !roots.length ||
                roots.some(
                    (root) =>
                        (root.containerInfo as { id?: string } | undefined)
                            ?.id !== '__react-devtools-overlay__'
                )
            );
        })
        .map(([id, renderer]) => {
            const validation = validateReactRenderer(renderer, {
                rendererId: id,
                targetId: USER_APP_TARGET_ID,
                timestamp: Date.now()
            });
            if (!validation.ok)
                validation.diagnostics.forEach((diagnostic) =>
                    store.reportDiagnostic(diagnostic)
                );
            const rendererRecord = validation.ok ? validation.value : renderer;

            return {
                bundleType: getNumber(rendererRecord.bundleType),
                capabilities: {
                    hasFiberRoots: true,
                    hasRendererInterface: hook.rendererInterfaces.has(id),
                    supportsProfiling: true
                },
                detectedAt: Date.now(),
                id,
                name: getString(
                    rendererRecord.rendererPackageName,
                    rendererRecord.packageName,
                    'react-renderer'
                ),
                packageName: getString(
                    rendererRecord.rendererPackageName,
                    rendererRecord.packageName
                ),
                targetId: USER_APP_TARGET_ID,
                version: getString(rendererRecord.version)
            };
        });
}

function recordCommittedRoot({
    didError,
    lifecycle,
    priorityLevel,
    rendererId,
    registry,
    root,
    source,
    store,
    scheduleRefresh
}: {
    didError?: boolean;
    lifecycle: FiberRootEventRecord['lifecycle'];
    priorityLevel?: unknown;
    rendererId: number;
    registry: ReturnType<typeof createFiberRootRegistry>;
    root: ReactDevToolsHookEventMap['commit-fiber-root']['root'];
    source: FiberRootEventRecord['source'];
    store: DevToolsCoreStateStore;
    walker: ReturnType<typeof createFiberWalker>;
    scheduleRefresh: () => void;
}): void {
    const validation = validateReactFiberRoot(root, {
        rendererId,
        targetId: USER_APP_TARGET_ID,
        timestamp: Date.now()
    });

    if (
        (root.containerInfo as { id?: string } | undefined)?.id ===
        '__react-devtools-overlay__'
    )
        return;

    if (!validation.ok) {
        for (const diagnostic of validation.diagnostics) {
            store.reportDiagnostic(diagnostic);
        }

        return;
    }

    const rootState = validation.value.current.memoizedState;
    if (
        rootState &&
        typeof rootState === 'object' &&
        'element' in rootState &&
        rootState.element === null
    ) {
        const existing = registry.getRecord(validation.value);
        if (existing) {
            registry.recordUnmount(validation.value);
            store.addTimelineEvent({
                data: { rendererId, rootId: existing.id },
                layerId: REACT_COMMITS_LAYER_ID,
                subtitle: existing.id,
                time: Date.now(),
                title: 'Root unmounted'
            });
            store.recordFiberRootEvent(
                createRootEvent({
                    lifecycle: 'unmounted',
                    rendererId,
                    rootId: existing.id,
                    source
                })
            );
            const state = store.getState();
            const removedSelection =
                state.selectedRootId === existing.id ||
                state.components.some(
                    (component) =>
                        component.id === state.selectedComponentId &&
                        component.rootId === existing.id
                );
            store.update({
                roots: state.roots.filter((root) => root.id !== existing.id),
                ...(removedSelection
                    ? { selectedRootId: null, selectedComponentId: null }
                    : {})
            });
            scheduleRefresh();
        }
        return;
    }
    const record = registry.recordCommit(validation.value);
    scheduleRefresh();
    // One event per commit. The post-commit callback for the same commit
    // ('updated') is not recorded again, and neither is the initial sync.
    if (lifecycle === 'committed')
        store.addTimelineEvent(
            createCommitEvent({
                didError,
                priorityLevel,
                rendererId,
                root: validation.value,
                rootId: record.id
            })
        );
    store.recordFiberRootEvent(
        createRootEvent({
            didError,
            lifecycle,
            priorityLevel,
            rendererId,
            rootId: record.id,
            source
        })
    );
}

/** Fewest milliseconds between two walks of the Fiber tree. */
export const REFRESH_MIN_INTERVAL_MS = 100;
/** Most milliseconds a refresh is put off, however slow the last walk was. */
export const REFRESH_MAX_INTERVAL_MS = 2000;
/** A walk that took X is followed by at least 4X of other work (about 20% duty). */
export const REFRESH_COST_MULTIPLIER = 4;

function clockMs(): number {
    return globalThis.performance?.now() ?? Date.now();
}

/** How long to wait before the next walk of the tree. */
export function nextRefreshDelayMs({
    lastRefreshAt,
    lastRefreshCostMs,
    now
}: {
    lastRefreshAt: number;
    lastRefreshCostMs: number;
    now: number;
}): number {
    const interval = Math.min(
        REFRESH_MAX_INTERVAL_MS,
        Math.max(
            REFRESH_MIN_INTERVAL_MS,
            lastRefreshCostMs * REFRESH_COST_MULTIPLIER
        )
    );

    return Math.max(0, lastRefreshAt + interval - now);
}

/** The timeline layer that holds the app's own React commits. */
export const REACT_COMMITS_LAYER_ID = 'react-commits';

/**
 * A commit event. `renderDurationMs` is only present when React measured it
 * (profiling-capable builds set `actualDuration` on the root fiber); the event
 * time is when the panel's page saw the commit, not a duration.
 */
function createCommitEvent({
    didError,
    priorityLevel,
    rendererId,
    root,
    rootId
}: {
    didError?: boolean;
    priorityLevel?: unknown;
    rendererId: number;
    root: { current: { actualDuration?: unknown } };
    rootId: string;
}) {
    const measured = root.current.actualDuration;
    const renderDurationMs =
        typeof measured === 'number' &&
        Number.isFinite(measured) &&
        measured > 0
            ? Math.round(measured * 100) / 100
            : undefined;

    return {
        data: {
            ...(didError ? { didError: true } : {}),
            ...(typeof priorityLevel === 'number' ? { priorityLevel } : {}),
            rendererId,
            ...(renderDurationMs === undefined ? {} : { renderDurationMs }),
            rootId
        },
        layerId: REACT_COMMITS_LAYER_ID,
        subtitle: rootId,
        time: Date.now(),
        title: 'Commit'
    };
}

function refreshRootsAndComponents({
    registry,
    store,
    walker,
    highlightOwner
}: {
    registry: ReturnType<typeof createFiberRootRegistry>;
    store: DevToolsCoreStateStore;
    walker: ReturnType<typeof createFiberWalker>;
    highlightOwner: object;
}): void {
    const roots = registry.records.map((record) => ({
        ...store.getState().roots.find((root) => root.id === record.id),
        id: record.id,
        label: record.id,
        targetId: USER_APP_TARGET_ID,
        updatedAt: Date.now()
    }));
    const components = registry.records.flatMap((record) =>
        metadataOnly(
            walker.getComponentTree(record.root, {
                rootId: record.id,
                identities: record.identities
            })
        )
    );

    store.setRoots(roots);
    const capped = capComponents(flattenComponents(components));
    const flatComponents = capped.components;
    if (capped.diagnostic) store.reportDiagnostic(capped.diagnostic);
    if (sameComponentTree(store.getState().components, flatComponents))
        store.markComponentsRefreshed();
    else store.setComponents(flatComponents);
    const activeIds = new Set(flatComponents.map((component) => component.id));
    const selected = store.getState().selectedComponentId;
    if (selected && !activeIds.has(selected))
        store.update({ selectedComponentId: null });
    const highlighted = store.getState().highlightedComponentId;
    if (highlighted && !activeIds.has(highlighted)) {
        unhighlightElement(highlightOwner);
        store.update({ highlightedComponentId: null });
    }

    for (const record of registry.records) record.refresh();
}

function sameList<T>(
    a: readonly T[] | undefined,
    b: readonly T[] | undefined,
    same: (left: T, right: T) => boolean
): boolean {
    if (a === b) return true;
    if ((a?.length ?? 0) !== (b?.length ?? 0)) return false;

    return (a ?? []).every((item, index) => same(item, b![index]!));
}

/** True when both flat lists describe the same tree, so nothing needs resending. */
function sameComponentTree(
    current: ComponentNode[],
    next: ComponentNode[]
): boolean {
    return sameList(current, next, (left, right) => {
        const leftSource = left.source;
        const rightSource = right.source;

        return (
            left.id === right.id &&
            left.displayName === right.displayName &&
            left.key === right.key &&
            left.rootId === right.rootId &&
            left.type === right.type &&
            leftSource?.fileName === rightSource?.fileName &&
            leftSource?.lineNumber === rightSource?.lineNumber &&
            leftSource?.columnNumber === rightSource?.columnNumber &&
            sameList(left.tags, right.tags, Object.is) &&
            sameList(left.children, right.children, (a, b) => a.id === b.id) &&
            sameList(
                left.contexts,
                right.contexts,
                (a, b) => JSON.stringify(a) === JSON.stringify(b)
            ) &&
            sameList(
                left.diagnostics,
                right.diagnostics,
                (a, b) => JSON.stringify(a) === JSON.stringify(b)
            )
        );
    });
}

function metadataOnly(nodes: ComponentNode[]): ComponentNode[] {
    return nodes.map((node) => ({
        ...node,
        children: metadataOnly(node.children ?? []),
        contexts: node.contexts?.map(
            ({ value: _value, ...context }) => context
        ),
        diagnostics: node.diagnostics?.map(
            ({ capturedError: _error, ...diagnostic }) => diagnostic
        )
    }));
}

function createComponentStateResponse(
    componentId: string,
    rootId: string,
    fiber: ReactFiber
): ComponentStateResponse {
    const rect = getBoundingRect(fiber);
    return {
        ...(rect
            ? {
                  domRect: {
                      x: rect.x,
                      y: rect.y,
                      width: rect.width,
                      height: rect.height
                  }
              }
            : {}),
        componentId,
        contexts: inspectReactFiberContexts(fiber).map(
            ({ value: _value, ...context }) => context
        ),
        diagnostics: inspectReactFiberDiagnostics(fiber).map(
            ({ capturedError: _error, ...diagnostic }) => diagnostic
        ),
        rootId,
        editing: { props: false, hooks: false, state: false, context: false },
        sections: getComponentStateSections(fiber)
    };
}

function flattenComponents(nodes: ComponentNode[]): ComponentNode[] {
    return nodes.flatMap((node) => [
        node,
        ...flattenComponents(node.children ?? [])
    ]);
}

function createRootEvent({
    didError,
    lifecycle,
    priorityLevel,
    rendererId,
    rootId,
    source
}: {
    didError?: boolean;
    lifecycle: FiberRootEventRecord['lifecycle'];
    priorityLevel?: unknown;
    rendererId: number;
    rootId: string;
    source: FiberRootEventRecord['source'];
}): FiberRootEventRecord {
    const timestamp = Date.now();

    return {
        didError,
        id: `root-event:${rendererId}:${rootId}:${source}:${timestamp}`,
        lifecycle,
        priorityLevel,
        rendererId,
        rootId,
        source,
        targetId: USER_APP_TARGET_ID,
        timestamp
    };
}

function getNumber(value: unknown): number | undefined {
    return typeof value === 'number' ? value : undefined;
}

function getString(
    ...values: Array<string | undefined | unknown>
): string | undefined {
    return values.find((value): value is string => typeof value === 'string');
}

export {};
