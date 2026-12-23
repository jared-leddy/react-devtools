import {
    createDevToolsContext,
    getCustomCommands,
    getCustomInspectors,
    getCustomTabs,
    getRegisteredRouterAdapters,
    getSessionFeed,
    getTimelineEvents,
    getTimelineLayers,
    ReactDevToolsContextHookKeys,
    registerDevToolsPluginContext,
    subscribeSessionFeed,
    type CustomCommand,
    type DevToolsContext,
    type RouterRouteNode
} from '@devtools/kit';
import type { DevToolsCoreStateStore } from './state.js';
import { toSerializableTab } from './tabs.js';
import type { RouteRecord } from './types.js';

let sharedContext: DevToolsContext | undefined;

/**
 * Connects the page's plugin registry to a backend store so registered
 * inspectors, tabs, commands and timeline data reach the extension session.
 *
 * The kit registry is one per document, so every backend shares one plugin
 * context and subscribes to its hooks. Plugins registered before this call are
 * replayed from the registry; later ones arrive through the hooks.
 *
 * @returns A function that stops forwarding to the store.
 */
export function connectPagePlugins(store: DevToolsCoreStateStore): () => void {
    const context = getSharedPluginContext();
    const syncInspectors = () => {
        for (const inspector of getCustomInspectors()) {
            store.registerCustomInspector(inspector);
        }
    };
    const syncTabs = () => {
        for (const tab of getCustomTabs()) {
            store.registerCustomTab(toSerializableTab(tab));
        }
    };
    let routeSync = 0;
    const syncRoutes = async () => {
        const sync = ++routeSync;

        try {
            const adapters = getRegisteredRouterAdapters();
            const trees = await Promise.all(
                adapters.map(({ adapter }) => adapter.getRouteTree())
            );

            // A newer sync supersedes this one, so a slow tree never overwrites a fresh one.
            if (sync === routeSync) {
                store.setRoutes(
                    trees.flatMap((nodes, index) =>
                        toRouteRecords(adapters[index]!.adapter.id, nodes)
                    )
                );
            }
        } catch {
            // An adapter that cannot read its tree leaves the previous routes in place.
        }
    };
    const syncLayers = () => {
        for (const layer of getTimelineLayers()) {
            store.addTimelineLayer(layer);
        }
    };
    const syncEvents = () => {
        for (const event of getTimelineEvents()) {
            store.addTimelineEvent(event);
        }
    };
    const syncCommands = () => {
        for (const command of getCustomCommands()) {
            store.registerCustomCommand(toSerializableCommand(command));
        }
    };
    /** Copies the dev server's project data into the store, once per change. */
    const syncFeed = (initial = false) => {
        const feed = getSessionFeed();

        if (
            initial &&
            !feed.assets.length &&
            !feed.graph.length &&
            !feed.projectRoot
        )
            return;

        store.setAssets(feed.assets);
        store.setGraph(feed.graph);
        store.setProjectRoot(feed.projectRoot);
    };
    const unsubscribers = [
        subscribeSessionFeed(() => syncFeed()),
        context.hooks.hook(ReactDevToolsContextHookKeys.ADD_INSPECTOR, () => {
            syncInspectors();
        }),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_TAB_ADDED,
            () => {
                syncTabs();
            }
        ),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_COMMAND_ADDED,
            () => {
                syncCommands();
            }
        ),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.INSPECTOR_REMOVED,
            ({ inspectorId }) => {
                store.removeCustomInspector(inspectorId);
            }
        ),
        context.hooks.hook(ReactDevToolsContextHookKeys.ROUTER_CHANGED, () => {
            void syncRoutes();
        }),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.CUSTOM_COMMAND_REMOVED,
            ({ commandId }) => {
                store.removeCustomCommand(commandId);
            }
        ),
        // A plugin pushing new state (its own store changed) asks panels to read again.
        context.hooks.hook(
            ReactDevToolsContextHookKeys.INSPECTOR_UPDATED,
            () => {
                store.touchInspectors();
            }
        ),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.TIMELINE_LAYER_ADDED,
            ({ layer }) => {
                store.addTimelineLayer(layer);
            }
        ),
        context.hooks.hook(
            ReactDevToolsContextHookKeys.TIMELINE_EVENT_ADDED,
            ({ event }) => {
                store.addTimelineEvent(event);
            }
        )
    ];

    syncInspectors();
    syncLayers();
    syncEvents();
    syncTabs();
    syncCommands();
    syncFeed(true);
    void syncRoutes();

    return () => {
        for (const unsubscribe of unsubscribers) {
            unsubscribe();
        }
    };
}

function getSharedPluginContext(): DevToolsContext {
    if (!sharedContext) {
        sharedContext = createDevToolsContext({
            shouldBridgeHookEvents: false
        });
        // An app-side plugin only exists once the app runs, so the root is available.
        registerDevToolsPluginContext({
            context: sharedContext,
            hasRoot: true
        });
    }

    return sharedContext;
}

function toSerializableCommand(command: CustomCommand): CustomCommand {
    const { action: _action, children, ...serializable } = command;

    return children
        ? { ...serializable, children: children.map(toSerializableCommand) }
        : serializable;
}

function toRouteRecords(
    adapterId: string,
    nodes: RouterRouteNode[]
): RouteRecord[] {
    return nodes.flatMap((node) => [
        {
            component: node.name ?? node.label,
            id: `${adapterId}:${node.id}`,
            path: node.fullPath ?? node.path ?? ''
        },
        ...toRouteRecords(adapterId, node.children ?? [])
    ]);
}
