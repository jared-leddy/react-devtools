import type { ReactNode } from 'react';
import { IconSvg } from '@devtools/ui/kit';

export interface EmptyPaneProps {
    children?: ReactNode;
    icon?: string;
}

/** Port of common/EmptyPane.vue. */
export function EmptyPane({ children, icon }: EmptyPaneProps) {
    return (
        <div className="flex h-full flex-col items-center justify-center space-y-6 p-12 text-center text-gray-400 dark:text-gray-600">
            {icon ? (
                <div className="ui-base">
                    <IconSvg name={icon} />
                </div>
            ) : null}
            <div>{children}</div>
        </div>
    );
}
