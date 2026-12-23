import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { Icon } from './Icon';
import { Overlay, type OverlayProps } from './Overlay';
import { Transition } from './Transition';
import { useEscape } from './useEscape';

export interface DialogProps extends Pick<
    OverlayProps,
    'blur' | 'dim' | 'position'
> {
    autoClose?: boolean;
    children?: ReactNode;
    closable?: boolean;
    /** Custom footer (Vue `footer` slot). */
    footer?: ReactNode;
    height?: string;
    mountTo?: HTMLElement;
    onChange?: (open: boolean) => void;
    open?: boolean;
    title?: ReactNode;
    width?: string;
}

/** Port of ui/src/components/Dialog.vue (v-model becomes open/onChange). */
export function Dialog({
    autoClose = true,
    blur,
    children,
    closable = true,
    dim,
    footer,
    height = '18rem',
    mountTo,
    onChange,
    open = false,
    position,
    title = 'Dialog',
    width = '32rem'
}: DialogProps) {
    const close = () => {
        if (open && autoClose) onChange?.(false);
    };
    useEscape(close, open);

    useEffect(() => {
        const root = document.documentElement;
        const previous = root.style.overflow;
        if (open) root.style.overflow = 'hidden';
        return () => {
            root.style.overflow = previous;
        };
    }, [open]);

    return createPortal(
        <Transition
            enterFrom="opacity-0 [&_.modal]:scale-95 [&_.content,&_.footer]:-translate-y-2.5 [&_.content,&_.footer]:opacity-0"
            enterTo="opacity-100 [&_.modal]:scale-100"
            leaveFrom="opacity-100 [&_.modal]:scale-100"
            leaveTo="opacity-0 [&_.modal]:scale-95"
            show={open}
        >
            {(phase) => (
                <Overlay
                    blur={blur}
                    className={phase}
                    dim={dim}
                    position={position}
                >
                    <div
                        className="modal ui-base relative grid max-h-[calc(100vh-6.25rem)] max-w-[calc(100vw-6.25rem)] min-h-[6.25rem] min-w-[12.5rem] grid-rows-[1.875rem_1fr_2.5rem] gap-2.5 rounded-md bg-white px-6 py-4.5 text-gray-800 shadow-2xl transition-transform duration-300 dark:bg-gray-900 dark:text-gray-200"
                        style={{ height, width }}
                    >
                        <div className="ui-fbc h-7.5 w-full">
                            <div className="text-[1.125rem]">{title}</div>
                            {closable ? (
                                <div
                                    className="ui-fcc h-6 w-6 cursor-pointer rounded-full transition-colors hover:bg-primary-100 dark:hover:bg-gray-700"
                                    onClick={close}
                                >
                                    <Icon icon="i-carbon-close" />
                                </div>
                            ) : null}
                        </div>
                        <div className="content transition-all duration-300">
                            {children}
                        </div>
                        <div className="footer h-8 w-full transition-all delay-250 duration-300">
                            {footer ?? (
                                <div className="ui-fcc">
                                    <Button onClick={close} variant="primary">
                                        close
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </Overlay>
            )}
        </Transition>,
        mountTo ?? document.body
    );
}
