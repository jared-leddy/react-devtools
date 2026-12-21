import {
    createDevToolsContext,
    getCustomCommands,
    getCustomInspectors,
    getCustomTabs,
    ReactDevToolsContextHookKeys,
    registerDevToolsPluginContext,
    type CustomCommand,
    type DevToolsContext
} from '@devtools/kit';
import type { DevToolsCoreStateStore } from './state.js';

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
            const { view: _view, ...serializable } = tab;

            store.registerCustomTab(serializable);
        }
    };
    const syncCommands = () => {
        for (const command of getCustomCommands()) {
            store.registerCustomCommand(toSerializableCommand(command));
        }
    };
    const unsubscribers = [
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
    syncTabs();
    syncCommands();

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
