import type { HTMLAttributes } from 'react';
import { cx } from './cx';

export interface OverlayProps extends HTMLAttributes<HTMLDivElement> {
    blur?: boolean;
    dim?: boolean;
    /** Position of the overlay, default is `fixed`. */
    position?: 'absolute' | 'fixed';
}

/** Port of ui/src/components/Overlay.vue */
export function Overlay({
    blur,
    className,
    dim,
    position = 'fixed',
    ...props
}: OverlayProps) {
    return (
        <div
            className={cx(
                'ui-z-max ui-fcc top-0 left-0 h-full w-full transition-opacity duration-300',
                dim
                    ? 'bg-white/50 dark:bg-[#121212]/50'
                    : 'bg-white/0 dark:bg-[#121212]/0',
                blur && 'backdrop-blur-xs',
                position === 'fixed' ? 'fixed' : 'absolute',
                className
            )}
            {...props}
        />
    );
}
