import { useEffect, useState, type RefObject } from 'react';

export interface UseHoverOptions {
    enter?: () => void;
    initial?: boolean;
    leave?: () => void;
}

/** Port of client/src/composables/hover.ts. */
export function useHover(
    element: RefObject<HTMLElement | null>,
    options: UseHoverOptions = {}
) {
    const { enter, initial = false, leave } = options;
    const [isHovering, setHovering] = useState(initial);
    useEffect(() => {
        const node = element.current;
        if (!node) return undefined;
        const onEnter = () => {
            setHovering(true);
            enter?.();
        };
        const onLeave = () => {
            setHovering(false);
            leave?.();
        };
        node.addEventListener('mouseenter', onEnter);
        node.addEventListener('mouseleave', onLeave);
        return () => {
            node.removeEventListener('mouseenter', onEnter);
            node.removeEventListener('mouseleave', onLeave);
        };
    }, [element, enter, leave]);
    return { isHovering };
}
