import { useEffect, useRef, useState } from 'react';

/** Width of the referenced element in CSS pixels, kept current while it resizes. 0 until measured. */
export function useElementWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        const update = () => setWidth(node.getBoundingClientRect().width);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    return { ref, width };
}
