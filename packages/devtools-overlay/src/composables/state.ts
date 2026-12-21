import { useSyncExternalStore } from 'react';

/** Port of overlay composables/state.ts (`useFrameState`). */
export interface DevToolsFrameState {
    closeOnOutsideClick: boolean;
    height: number;
    isFirstVisit: boolean;
    left: number;
    minimizePanelInactive: number;
    open: boolean;
    position: 'bottom' | 'left' | 'right' | 'top';
    preferShowFloatingPanel: boolean;
    reduceMotion: boolean;
    route: string;
    top: number;
    width: number;
}

export const FRAME_STATE_KEY = '__react-devtools-frame-state__';

export function frameStateFactory(): DevToolsFrameState {
    return {
        closeOnOutsideClick: false,
        height: 60,
        isFirstVisit: true,
        left: 50,
        minimizePanelInactive: 5000,
        open: false,
        position: 'bottom',
        preferShowFloatingPanel: true,
        reduceMotion: false,
        route: '/',
        top: 0,
        width: 80
    };
}

const positions = ['bottom', 'left', 'right', 'top'];

function read(): DevToolsFrameState {
    const defaults = frameStateFactory();
    try {
        const raw = localStorage.getItem(FRAME_STATE_KEY);
        if (!raw) return defaults;
        const stored = JSON.parse(raw) as Partial<DevToolsFrameState>;
        if (typeof stored !== 'object' || stored === null) return defaults;
        const merged = { ...defaults, ...stored };
        if (!positions.includes(merged.position))
            merged.position = defaults.position;
        return merged;
    } catch {
        return defaults;
    }
}

let current = read();
const listeners = new Set<() => void>();

export function getFrameState(): DevToolsFrameState {
    return current;
}

export function updateFrameState(patch: Partial<DevToolsFrameState>): void {
    current = { ...current, ...patch };
    try {
        localStorage.setItem(FRAME_STATE_KEY, JSON.stringify(current));
    } catch {
        // storage can be unavailable in sandboxed frames
    }
    listeners.forEach((listener) => listener());
}

/** Drops the stored state and returns to the defaults. */
export function resetFrameState(): void {
    try {
        localStorage.removeItem(FRAME_STATE_KEY);
    } catch {
        // storage can be unavailable in sandboxed frames
    }
    current = frameStateFactory();
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function useFrameState() {
    const state = useSyncExternalStore(subscribe, getFrameState, getFrameState);
    return { state, updateState: updateFrameState };
}
