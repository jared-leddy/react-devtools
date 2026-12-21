import type { ReactNode } from 'react';
import { IconSvg } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

/** Port of applet components/basic/Empty.vue. */
export function Empty({
    children,
    className
}: {
    children?: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cx(
                'flex h-full flex-col items-center justify-center opacity-50',
                className
            )}
        >
            <i className="ui-base">
                <IconSvg name="i-lets-icons:blank-light" />
            </i>
            <span>{children}</span>
        </div>
    );
}
