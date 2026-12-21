import { useEffect } from 'react';

/** Message the client posts to the overlay that hosts it in an iframe. */
export const togglePanelMessage = 'react-devtools:toggle-panel';

/**
 * Port of `rpc.emit('toggle-panel', visible?)`: asks the overlay to show or
 * hide its floating panel (to flip it when `visible` is left out). It does
 * nothing when the client is not inside an overlay, such as in its own window.
 */
export function togglePanel(visible?: boolean) {
    if (typeof window === 'undefined' || window.parent === window) return;
    window.parent.postMessage({ type: togglePanelMessage, visible }, '*');
}

/**
 * Port of the Alt+Shift+D listener in client/src/App.vue. The overlay only
 * hears the shortcut while the page has focus, so the client forwards it while
 * the panel has focus.
 */
export function useTogglePanelShortcut() {
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (event.code === 'KeyD' && event.altKey && event.shiftKey)
                togglePanel();
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);
}
