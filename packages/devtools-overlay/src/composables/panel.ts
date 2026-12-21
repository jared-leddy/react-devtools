import { useEffect } from 'react';
import { getFrameState, updateFrameState, useFrameState } from './state';

/** Port of overlay composables/panel.ts. */
export function usePanelVisible(
    matchesShortcut: (event: KeyboardEvent) => boolean
) {
    const { state } = useFrameState();
    const visible = state.open;

    const togglePanelVisible = (next?: boolean) => {
        updateFrameState({ open: next ?? !visible });
    };
    const closePanel = () => {
        if (visible) updateFrameState({ open: false });
    };

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (!matchesShortcut(event)) return;
            event.preventDefault();
            updateFrameState({ open: !getFrameState().open });
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

    return { closePanel, panelVisible: visible, togglePanelVisible };
}
