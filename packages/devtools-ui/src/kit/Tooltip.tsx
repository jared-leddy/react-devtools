import type { ReactNode } from 'react';
import { Popper, type FloatingCommonProps } from './Popper';

export interface TooltipProps extends FloatingCommonProps {
    children: ReactNode;
    className?: string;
    /** Content of the popper (the Vue `popper` slot). */
    popper: ReactNode;
}

/** Port of ui/src/components/Tooltip.vue (floating-vue Tooltip). */
export function Tooltip({
    children,
    className,
    popper,
    trigger,
    ...props
}: TooltipProps) {
    return (
        <Popper
            className={className}
            content={() => popper}
            theme="tooltip"
            trigger={trigger}
            {...props}
        >
            {children}
        </Popper>
    );
}
