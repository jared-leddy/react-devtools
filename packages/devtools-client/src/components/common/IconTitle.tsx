import type { ReactNode } from 'react';
import { IconSvg } from '@devtools/ui/kit';

export interface IconTitleProps {
    children?: ReactNode;
    className?: string;
    icon?: string;
    text?: string;
}

/** Port of common/IconTitle.vue. */
export function IconTitle({ children, className, icon, text }: IconTitleProps) {
    return (
        <div className={`flex items-center gap-3 ${className ?? ''}`.trim()}>
            {icon ? <IconSvg name={icon} /> : null}
            {children ?? <div>{text}</div>}
        </div>
    );
}
