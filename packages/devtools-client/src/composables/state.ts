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

const MAX_STORED_STRING = 256;
const MAX_STORED_ARRAY = 200;
const MINIMIZE_VALUES = [0, 1000, 2000, 5000, 10000, -1];

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * Reads a stored value against the shape and type of its default. Anything of
 * the wrong type, an unknown key, an oversized string or array, or a number
 * out of range falls back to the default, so a corrupt or hand-edited entry
 * cannot crash the panel or blow up the layout.
 */
function sanitize<T>(defaults: T, stored: unknown): T {
    if (Array.isArray(defaults)) {
        if (!Array.isArray(stored) || stored.length > MAX_STORED_ARRAY)
            return defaults;
        const kind = typeof defaults[0] === 'number' ? 'number' : 'string';
        return stored.every((item) =>
            kind === 'number'
                ? typeof item === 'number' && Number.isFinite(item)
                : typeof item === 'string' && item.length <= MAX_STORED_STRING
        )
            ? (stored as T)
            : defaults;
    }
    if (isRecord(defaults)) {
        if (!isRecord(stored)) return defaults;
        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(defaults))
            result[key] = sanitize(value, stored[key]);
        return result as T;
    }
    if (typeof defaults === 'string')
        return (
            typeof stored === 'string' && stored.length <= MAX_STORED_STRING
                ? stored
                : defaults
        ) as T;
    if (typeof defaults === 'number')
        return (
            typeof stored === 'number' && Number.isFinite(stored)
                ? stored
                : defaults
        ) as T;
    if (typeof defaults === 'boolean')
        return (typeof stored === 'boolean' ? stored : defaults) as T;
    return defaults;
}

/** Ranges and allowed values that the type alone cannot express. */
function bound(
    state: DevtoolsClientState,
    defaults: DevtoolsClientState
): DevtoolsClientState {
    const size = state.splitScreen.size;
    return {
        ...state,
        componentsSplit: clamp(state.componentsSplit, 10, 90),
        minimizePanelInteractive: MINIMIZE_VALUES.includes(
            state.minimizePanelInteractive
        )
            ? state.minimizePanelInteractive
            : defaults.minimizePanelInteractive,
        route: state.route.startsWith('/') ? state.route : defaults.route,
        scale: clamp(state.scale, 0.5, 2),
        splitScreen: {
            ...state.splitScreen,
            size:
                size.length === 2
                    ? [clamp(size[0]!, 10, 90), clamp(size[1]!, 10, 90)]
                    : defaults.splitScreen.size
        }
    };
}

function read(): DevtoolsClientState {
    const defaults = clientStateFactory();
    try {
        const raw = globalThis.localStorage?.getItem(clientStateKey);
        return raw
            ? bound(sanitize(defaults, JSON.parse(raw)), defaults)
            : defaults;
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
