import {
    arrow,
    autoUpdate,
    flip,
    FloatingArrow,
    FloatingPortal,
    offset,
    shift,
    useClick,
    useDismiss,
    useFloating,
    useFocus,
    useHover,
    useInteractions,
    useTransitionStyles,
    type Placement
} from '@floating-ui/react';
import {
    useCallback,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode
} from 'react';
import { cx } from './cx';

export interface FloatingCommonProps {
    /** Distance from the reference along the main axis, in px. */
    distance?: number;
    disabled?: boolean;
    placement?: Placement;
    /** Controlled visibility. */
    shown?: boolean;
    /** Offset along the cross axis, in px. */
    skidding?: number;
    trigger?: 'click' | 'hover';
}

export interface PopperProps extends FloatingCommonProps {
    /** Class for the reference wrapper (floating-vue puts it on its root). */
    className?: string;
    content: (controls: { hide: () => void }) => ReactNode;
    onShownChange?: (shown: boolean) => void;
    children: ReactNode;
    /** `tooltip` has padding and a hover delay; `dropdown` does not. */
    theme: 'dropdown' | 'tooltip';
    wrapperStyle?: CSSProperties;
}

const innerBase =
    'rounded border border-base bg-white text-black shadow-[0_6px_30px_#0000001a] dark:bg-[#121212] dark:text-white';

/**
 * floating-vue equivalent for the kit's Tooltip and Dropdown, built on
 * Floating UI. Defaults mirror floating-vue: distance 5px, tooltip delay 200ms,
 * 150ms opacity transition, arrow shown.
 */
export function Popper({
    children,
    className,
    content,
    disabled = false,
    distance = 5,
    onShownChange,
    placement,
    shown,
    skidding = 0,
    theme,
    trigger,
    wrapperStyle
}: PopperProps) {
    const resolvedTrigger =
        trigger ?? (theme === 'tooltip' ? 'hover' : 'click');
    const [internalOpen, setInternalOpen] = useState(false);
    const open = !disabled && (shown ?? internalOpen);
    const arrowRef = useRef<SVGSVGElement>(null);
    const setOpen = useCallback(
        (next: boolean) => {
            setInternalOpen(next);
            onShownChange?.(next);
        },
        [onShownChange]
    );
    const { context, floatingStyles, refs } = useFloating({
        middleware: [
            offset({ crossAxis: skidding, mainAxis: distance }),
            flip(),
            shift(),
            arrow({ element: arrowRef })
        ],
        onOpenChange: setOpen,
        open,
        placement: placement ?? (theme === 'tooltip' ? 'top' : 'bottom'),
        whileElementsMounted: autoUpdate
    });
    const { isMounted, styles } = useTransitionStyles(context, {
        duration: 150,
        initial: { opacity: 0 }
    });
    const hover = useHover(context, {
        delay: theme === 'tooltip' ? { close: 0, open: 200 } : 0,
        enabled: resolvedTrigger === 'hover'
    });
    const focus = useFocus(context, { enabled: theme === 'tooltip' });
    const click = useClick(context, { enabled: resolvedTrigger === 'click' });
    const dismiss = useDismiss(context, {
        referencePress: theme === 'tooltip'
    });
    const { getFloatingProps, getReferenceProps } = useInteractions([
        hover,
        focus,
        click,
        dismiss
    ]);

    return (
        <>
            <div
                className={className}
                ref={refs.setReference}
                style={wrapperStyle}
                {...getReferenceProps()}
            >
                {children}
            </div>
            {isMounted ? (
                <FloatingPortal>
                    <div
                        className="ui-z-max-override"
                        ref={refs.setFloating}
                        style={{ ...floatingStyles, ...styles }}
                        {...getFloatingProps()}
                    >
                        <div
                            className={cx(
                                innerBase,
                                theme === 'tooltip' && 'px-3 pt-[7px] pb-[6px]'
                            )}
                            onClick={
                                resolvedTrigger === 'click'
                                    ? (event) => event.stopPropagation()
                                    : undefined
                            }
                        >
                            {content({ hide: () => setOpen(false) })}
                        </div>
                        <FloatingArrow
                            className="fill-white stroke-gray/20 dark:fill-[#121212]"
                            context={context}
                            height={7}
                            ref={arrowRef}
                            strokeWidth={1}
                            width={14}
                        />
                    </div>
                </FloatingPortal>
            ) : null}
        </>
    );
}
