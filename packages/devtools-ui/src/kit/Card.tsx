import type { HTMLAttributes } from 'react';
import { cx } from './cx';

/** Port of ui/src/components/Card.vue */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cx(
                'ui-base ui-border-base rounded border shadow-xs',
                className
            )}
            {...props}
        />
    );
}
