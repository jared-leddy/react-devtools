import { useMemo } from 'react';
import type { CustomCommand, CustomTab } from '@devtools/kit';
import type { DevToolsCoreState } from '@devtools/core/browser';
import { useDevToolsSessionSnapshot } from '../session';

export interface DevToolsStateView {
    commands: CustomCommand[];
    connected: boolean;
    customInspectors: DevToolsCoreState['customInspectors'];
    state: DevToolsCoreState | undefined;
    tabs: CustomTab[];
    /** True when the Vite plugin supplied assets or a module graph. */
    vitePluginDetected: boolean;
}

const none: never[] = [];

/**
 * Adapter for `useDevToolsState()` from `@vue/devtools-core`: the single place
 * where the session snapshot is reshaped into what the ported Vue code reads.
 */
export function useDevToolsState(): DevToolsStateView {
    const snapshot = useDevToolsSessionSnapshot();
    const state = snapshot?.state;
    return useMemo(
        () => ({
            commands: state?.commands ?? none,
            connected: snapshot?.status === 'connected',
            customInspectors: state?.customInspectors ?? none,
            state,
            tabs: state?.customTabs ?? none,
            vitePluginDetected: Boolean(
                state?.assets.length || state?.graph.length
            )
        }),
        [snapshot?.status, state]
    );
}
