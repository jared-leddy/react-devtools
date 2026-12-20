import { useState, type ReactNode } from 'react';
import { IconSvg } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';
import { IconTitle } from './IconTitle';

export interface SectionBlockProps {
    actions?: ReactNode;
    children?: ReactNode;
    collapse?: boolean;
    containerClass?: string;
    description?: ReactNode;
    details?: ReactNode;
    footer?: ReactNode;
    icon?: string;
    onOpenChange?: (open: boolean) => void;
    open?: boolean;
    padding?: boolean | string;
    text: string;
    textSlot?: ReactNode;
}

/** Port of common/SectionBlock.vue (`v-lazy-show` becomes render-after-first-open). */
export function SectionBlock({
    actions,
    children,
    collapse = true,
    containerClass = '',
    description,
    details,
    footer,
    icon,
    onOpenChange,
    open: initialOpen = true,
    padding = true,
    text,
    textSlot
}: SectionBlockProps) {
    const [open, setOpen] = useState(initialOpen);
    const [everOpened, setEverOpened] = useState(initialOpen);
    return (
        <>
            <details
                className="group border-none"
                onToggle={(event) => {
                    const next = event.currentTarget.open;
                    setOpen(next);
                    if (next) setEverOpened(true);
                    onOpenChange?.(next);
                }}
                open={open}
            >
                <summary
                    className={cx(
                        'hover:bg-active cursor-pointer list-none border-none p-4 select-none [&::-webkit-details-marker]:hidden',
                        !collapse && 'pointer-events-none'
                    )}
                >
                    <IconTitle
                        className={cx(
                            'text-xl transition',
                            open ? 'opacity-100' : 'opacity-60'
                        )}
                        icon={icon}
                        text={text}
                    >
                        <div>
                            <div className="text-base-color">
                                {textSlot ?? text}
                            </div>
                            {description ? (
                                <div className="text-sm opacity-50">
                                    {description}
                                </div>
                            ) : null}
                        </div>
                        <div className="flex-auto" />
                        {actions}
                        {collapse ? (
                            <IconSvg
                                className="text-base-color cursor-pointer self-start opacity-75 transition duration-500 group-open:rotate-180"
                                name="i-carbon-chevron-down"
                            />
                        ) : null}
                    </IconTitle>
                </summary>
                {everOpened ? (
                    <div
                        className={cx(
                            'flex flex-col gap-2 pt-2 pb-6',
                            !open && 'hidden',
                            typeof padding === 'string'
                                ? padding
                                : padding && 'px-4'
                        )}
                    >
                        {details}
                        <div className={cx('mt-1', containerClass)}>
                            {children}
                        </div>
                        {footer}
                    </div>
                ) : null}
            </details>
            <div className="x-divider" />
        </>
    );
}
