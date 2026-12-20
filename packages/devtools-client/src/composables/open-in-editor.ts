import type { ComponentSourceLocation } from '@devtools/core/browser';
import { useCallback } from 'react';
import { useDevToolsSession } from '../session';

/**
 * Port of `openInEditor(file)`. Vue sends an RPC to the Vite plugin; ours asks
 * the session to open a component source location.
 */
export function useOpenInEditor() {
    const session = useDevToolsSession();
    return useCallback(
        async (source: ComponentSourceLocation) => {
            await session?.openSource?.(source);
        },
        [session]
    );
}
