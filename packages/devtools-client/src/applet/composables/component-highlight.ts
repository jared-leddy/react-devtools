import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useDevToolsSession } from '../../session';

const THROTTLE_TIME = 200;

/** Port of `useComponentHighlight()`: debounced highlight and unhighlight through the session. */
export function useComponentHighlight(
    resolve: (id: string) => undefined | { componentId: string; rootId: string }
) {
    const session = useDevToolsSession();
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const highlight = useCallback(
        (id: string) => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                const target = resolve(id);
                if (target) void session?.highlightComponent?.(target);
            }, THROTTLE_TIME);
        },
        [resolve, session]
    );
    const unhighlight = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            void session?.clearHighlight?.();
        }, THROTTLE_TIME);
    }, [session]);
    return useMemo(
        () => ({ highlight, unhighlight }),
        [highlight, unhighlight]
    );
}
