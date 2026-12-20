import type { HTMLAttributes } from 'react';
import { IconSvg } from '../icons';
import { cx } from './cx';

export interface IconProps extends HTMLAttributes<HTMLElement> {
    /** Make the icon dimmer on hover and show a pointer. */
    action?: boolean;
    /** Iconify token as used by Vue DevTools, for example `i-carbon-add`. */
    icon?: string;
    /** Render a span instead of a div. */
    inline?: boolean;
}

/** Port of ui/src/components/Icon.vue */
export function Icon({
    action = false,
    className,
    icon,
    inline,
    ...props
}: IconProps) {
    const Tag = inline ? 'span' : 'div';
    return (
        <Tag
            className={cx(
                'ui-base',
                action && 'cursor-pointer hover:opacity-50',
                className
            )}
            {...props}
        >
            {icon ? <IconSvg name={icon} /> : null}
        </Tag>
    );
}
