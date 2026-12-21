import { useEffect, useSyncExternalStore } from 'react';

export interface GraphSettings {
    lib: boolean;
    node_modules: boolean;
    virtual: boolean;
}

export interface TabSettings {
    hiddenTabCategories: string[];
    hiddenTabs: string[];
    pinnedTabs: string[];
}

export interface DevtoolsClientState {
    /** Width of the Components tree pane, as a percentage. */
    componentsSplit: number;
    expandSidebar: boolean;
    graphSettings: GraphSettings;
    interactionCloseOnOutsideClick: boolean;
    isFirstVisit: boolean;
    minimizePanelInteractive: number;
    reduceMotion: boolean;
    route: string;
    scale: number;
    scrollableSidebar: boolean;
    showPanel: boolean;
    splitScreen: {
        enabled: boolean;
        size: [number, number];
        view: string;
    };
    tabSettings: TabSettings;
}

export const clientStateKey = '__REACT_DEVTOOLS_CLIENT_STATE__';
export const clientStateMessage = 'react-devtools:client-state';

/** Port of `clientStateFactory()`. */
export function clientStateFactory(): DevtoolsClientState {
    return {
        componentsSplit: 50,
        expandSidebar: false,
        graphSettings: { lib: false, node_modules: false, virtual: false },
        interactionCloseOnOutsideClick: false,
        isFirstVisit: true,
        minimizePanelInteractive: 5000,
        reduceMotion: false,
        route: '/',
        scale: 1,
        scrollableSidebar: true,
        showPanel: true,
        splitScreen: { enabled: false, size: [50, 50], view: 'overview' },
        tabSettings: { hiddenTabCategories: [], hiddenTabs: [], pinnedTabs: [] }
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Like VueUse's `mergeDefaults`: stored values win, missing keys come from defaults. */
function mergeDefaults<T>(defaults: T, stored: unknown): T {
    if (!isRecord(defaults) || !isRecord(stored))
        return (stored === undefined ? defaults : stored) as T;
    const result: Record<string, unknown> = { ...defaults };
    for (const [key, value] of Object.entries(stored))
        result[key] = mergeDefaults(result[key], value);
    return result as T;
}

function read(): DevtoolsClientState {
    const defaults = clientStateFactory();
    try {
        const raw = globalThis.localStorage?.getItem(clientStateKey);
        return raw ? mergeDefaults(defaults, JSON.parse(raw)) : defaults;
    } catch {
        return defaults;
    }
}

let current: DevtoolsClientState = read();
const listeners = new Set<() => void>();
notifyParentOfClientState(current);

/**
 * Port of the `update-client-state` RPC: the overlay that hosts this client in
 * an iframe mirrors the settings it needs (panel behaviour, motion).
 */
export function notifyParentOfClientState(state: DevtoolsClientState) {
    if (typeof window === 'undefined' || window.parent === window) return;
    window.parent.postMessage(
        {
            state: {
                interactionCloseOnOutsideClick:
                    state.interactionCloseOnOutsideClick,
                minimizePanelInteractive: state.minimizePanelInteractive,
                reduceMotion: state.reduceMotion,
                showPanel: state.showPanel
            },
            type: clientStateMessage
        },
        '*'
    );
}

function commit(next: DevtoolsClientState) {
    current = next;
    notifyParentOfClientState(next);
    try {
        globalThis.localStorage?.setItem(clientStateKey, JSON.stringify(next));
    } catch {
        // storage unavailable: keep the in-memory state
    }
    listeners.forEach((listener) => listener());
}

export function getDevtoolsClientState(): DevtoolsClientState {
    return current;
}

/** Shallow-merge a patch (arrays and nested objects are replaced by the caller). */
export function updateDevtoolsClientState(
    patch:
        | Partial<DevtoolsClientState>
        | ((state: DevtoolsClientState) => Partial<DevtoolsClientState>)
) {
    const next = typeof patch === 'function' ? patch(current) : patch;
    const merged = { ...current, ...next };
    if (current.splitScreen.enabled && !merged.splitScreen.enabled)
        merged.splitScreen = { ...merged.splitScreen, size: [50, 50] };
    commit(merged);
}

export function resetDevtoolsClientState() {
    commit(clientStateFactory());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Replaces the `devtoolsClientState` ref. */
export function useDevtoolsClientState() {
    const state = useSyncExternalStore(
        subscribe,
        getDevtoolsClientState,
        getDevtoolsClientState
    );
    useEffect(() => {
        const query = globalThis.matchMedia?.(
            '(prefers-reduced-motion: reduce)'
        );
        if (!query) return undefined;
        const sync = () =>
            updateDevtoolsClientState({ reduceMotion: query.matches });
        sync();
        query.addEventListener('change', sync);
        return () => query.removeEventListener('change', sync);
    }, []);
    return [state, updateDevtoolsClientState] as const;
}
