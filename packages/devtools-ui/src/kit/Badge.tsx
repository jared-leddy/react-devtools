import type { HTMLAttributes } from 'react';
import { cx } from './cx';

/** Port of ui/src/components/Badge.vue */
export function Badge({
    className,
    ...props
}: HTMLAttributes<HTMLSpanElement>) {
    return (
        <span
            className={cx(
                'ui-base mx-0.5 inline-block rounded px-1.5 py-0.5 text-xs whitespace-nowrap select-none',
                className
            )}
            {...props}
        />
    );
}
