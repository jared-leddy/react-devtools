import { useEffect, useState, type HTMLAttributes } from 'react';
import { IcIcon, IconSvg } from '@devtools/ui/kit';

export interface TabIconProps extends HTMLAttributes<HTMLElement> {
    fallback?: string;
    icon?: string;
    showTitle?: boolean;
    title?: string;
}

const CUSTOM_IC_ICON_PREFIX = 'custom-ic-';
const urlPattern = /^(?:https?:|data:|blob:|\/\/|\.{0,2}\/)/;

/** Port of common/TabIcon.vue: image URL, Material `ic` icon, or an Iconify token. */
export function TabIcon({
    className,
    fallback,
    icon,
    showTitle = true,
    title,
    ...props
}: TabIconProps) {
    const [current, setCurrent] = useState(icon);
    useEffect(() => setCurrent(icon), [icon]);
    if (current && urlPattern.test(current))
        return (
            <img
                alt={title}
                className={className}
                onError={() => setCurrent(fallback)}
                src={current}
                style={{ height: '1em', width: '1em' }}
            />
        );
    if (current?.startsWith(CUSTOM_IC_ICON_PREFIX))
        return (
            <IcIcon
                className={className}
                name={current.slice(CUSTOM_IC_ICON_PREFIX.length)}
                title={showTitle ? title : undefined}
                {...props}
            />
        );
    return (
        <span
            className={className}
            style={{ display: 'inline-block', height: '1em', width: '1em' }}
            title={showTitle ? title : undefined}
            {...props}
        >
            <IconSvg
                height="1em"
                name={current || 'i-carbon-bring-forward'}
                width="1em"
            />
        </span>
    );
}
