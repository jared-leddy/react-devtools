import { useEffect } from 'react';

/** Replaces vueuse `onKeyStroke('Escape')`. */
export function useEscape(handler: () => void, enabled = true) {
    useEffect(() => {
        if (!enabled) return;
        const listener = (event: KeyboardEvent) => {
            if (event.key === 'Escape') handler();
        };
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, [enabled, handler]);
}
