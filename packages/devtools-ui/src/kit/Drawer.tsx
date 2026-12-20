import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { Icon } from './Icon';
import { Overlay, type OverlayProps } from './Overlay';
import { Transition } from './Transition';
import { useEscape } from './useEscape';

export interface DrawerProps extends Pick<
    OverlayProps,
    'blur' | 'dim' | 'position'
> {
    children?: ReactNode;
    closable?: boolean;
    closeOutside?: boolean;
    contentBlur?: boolean;
    contentClass?: string;
    mountTo?: HTMLElement;
    onChange: (open: boolean) => void;
    open: boolean;
    permanent?: boolean;
    placement?: 'bottom' | 'left' | 'right' | 'top';
    /** Element whose height the drawer starts below (Vue `top`). */
    top?: HTMLElement | null;
}

const placementClasses = {
    bottom: {
        class: 'bottom-0 w-full border-t',
        transition: '[&_.drawer]:translate-y-full'
    },
    left: {
        class: 'left-0 h-full border-r',
        transition: '[&_.drawer]:-translate-x-full'
    },
    right: {
        class: 'right-0 h-full border-l',
        transition: '[&_.drawer]:translate-x-full'
    },
    top: {
        class: 'w-full border-b',
        transition: '[&_.drawer]:-translate-y-full'
    }
};

/** Port of ui/src/components/Drawer.vue (v-model becomes open/onChange). */
export function Drawer({
    blur,
    children,
    closable = true,
    closeOutside = true,
    contentBlur = false,
    contentClass,
    dim,
    mountTo,
    onChange,
    open,
    permanent = false,
    placement = 'right',
    position,
    top
}: DrawerProps) {
    const classes = placementClasses[placement];
    const [topHeight, setTopHeight] = useState(0);
    useEscape(() => onChange(false), open && closable);

    useEffect(() => {
        if (!top) return;
        const observer = new ResizeObserver(() =>
            setTopHeight(top.getBoundingClientRect().height)
        );
        observer.observe(top);
        return () => observer.disconnect();
    }, [top]);

    return createPortal(
        <Transition
            enterFrom={classes.transition}
            leaveTo={classes.transition}
            show={open}
        >
            {(phase) => (
                <Overlay
                    blur={blur}
                    className={cx(permanent && 'pointer-events-none', phase)}
                    dim={dim}
                    onClick={() => {
                        if (closeOutside && closable) onChange(false);
                    }}
                    position={position}
                >
                    <div
                        className={cx(
                            classes.class,
                            contentClass,
                            contentBlur ? 'ui-glass-effect' : 'ui-bg-base',
                            'drawer pointer-events-auto absolute min-w-25 overflow-auto ui-border-base transition-transform duration-300'
                        )}
                        onClick={(event) => event.stopPropagation()}
                        style={{
                            height:
                                placement === 'top' || placement === 'bottom'
                                    ? 'auto'
                                    : `calc(100% - ${topHeight}px)`,
                            top:
                                placement === 'bottom'
                                    ? 'auto'
                                    : `${topHeight}px`
                        }}
                    >
                        {closable ? (
                            <Icon
                                className="ui-z-max ui-text absolute top-1.5 right-1.5 cursor-pointer p-1 text-lg"
                                icon="i-carbon-close"
                                onClick={() => onChange(false)}
                            />
                        ) : null}
                        {children}
                    </div>
                </Overlay>
            )}
        </Transition>,
        mountTo ?? document.body
    );
}
