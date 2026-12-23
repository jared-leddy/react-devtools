import {
    Children,
    isValidElement,
    useCallback,
    useRef,
    type KeyboardEvent,
    type PointerEvent,
    type ReactElement,
    type ReactNode
} from 'react';

export interface PaneProps {
    children?: ReactNode;
    className?: string;
    minSize?: number;
    size?: number;
}

/** A pane of `Splitpanes`; `size` is a percentage of the container. */
export function Pane({ children, className }: PaneProps) {
    return <div className={className}>{children}</div>;
}

export interface SplitpanesProps {
    children: ReactNode;
    className?: string;
    /** Stack the panes vertically (splitpanes `horizontal`). */
    horizontal?: boolean;
    onResize?: (sizes: number[]) => void;
}

/**
 * Minimal replacement for `splitpanes` (horizontal split with one draggable
 * splitter), styled like the overrides in client/src/assets/styles/main.css.
 */
export function Splitpanes({
    children,
    className,
    horizontal = false,
    onResize
}: SplitpanesProps) {
    const panes = Children.toArray(children).filter(
        isValidElement
    ) as ReactElement<PaneProps>[];
    const container = useRef<HTMLDivElement>(null);
    const sizes =
        panes.length === 1
            ? [100]
            : panes.map((pane) => pane.props.size ?? 100 / panes.length);
    const minSize = panes[0]?.props.minSize ?? 0;
    const firstSize = sizes[0] ?? 50;

    const onPointerDown = useCallback(
        (event: PointerEvent<HTMLDivElement>) => {
            const rect = container.current?.getBoundingClientRect();
            if (!rect || panes.length !== 2) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const move = (moveEvent: globalThis.PointerEvent) => {
                const ratio = horizontal
                    ? (moveEvent.clientY - rect.top) / rect.height
                    : (moveEvent.clientX - rect.left) / rect.width;
                const first = Math.min(
                    100 - minSize,
                    Math.max(minSize, ratio * 100)
                );
                onResize?.([first, 100 - first]);
            };
            const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
        },
        [horizontal, minSize, onResize, panes.length]
    );

    const onKeyDown = useCallback(
        (event: KeyboardEvent<HTMLDivElement>) => {
            if (panes.length !== 2) return;
            const grow = horizontal ? 'ArrowDown' : 'ArrowRight';
            const shrink = horizontal ? 'ArrowUp' : 'ArrowLeft';
            const step = event.shiftKey ? 10 : 2;
            let next: number | undefined;
            if (event.key === grow) next = firstSize + step;
            else if (event.key === shrink) next = firstSize - step;
            else if (event.key === 'Home') next = minSize;
            else if (event.key === 'End') next = 100 - minSize;
            if (next === undefined) return;
            event.preventDefault();
            const first = Math.min(100 - minSize, Math.max(minSize, next));
            onResize?.([first, 100 - first]);
        },
        [firstSize, horizontal, minSize, onResize, panes.length]
    );

    return (
        <div
            className={`flex h-full w-full ${horizontal ? 'flex-col' : ''} ${className ?? ''}`.trim()}
            ref={container}
        >
            {panes.map((pane, index) => (
                <div
                    className={`flex min-w-0 ${horizontal ? 'min-h-0 w-full flex-col' : 'h-full'}`}
                    key={pane.key ?? index}
                    style={{ flex: `0 0 ${sizes[index]}%` }}
                >
                    <div
                        className={`h-full w-full overflow-hidden ${horizontal ? 'min-h-0 flex-1' : ''} ${pane.props.className ?? ''}`.trim()}
                    >
                        {pane.props.children}
                    </div>
                    {index < panes.length - 1 ? (
                        <div
                            className={
                                horizontal
                                    ? "border-base relative z-1 h-0 w-full min-w-0 shrink-0 cursor-row-resize touch-none border-b before:absolute before:top-[-5px] before:right-0 before:bottom-[-4px] before:left-0 before:w-full before:transition-opacity before:duration-400 before:content-[''] hover:before:bg-[#8881]"
                                    : "border-base relative z-1 h-full w-0 min-w-0 shrink-0 cursor-col-resize touch-none border-r before:absolute before:top-0 before:right-[-4px] before:left-[-5px] before:h-full before:transition-opacity before:duration-400 before:content-[''] hover:before:bg-[#8881]"
                            }
                            aria-label="Resize panes"
                            aria-orientation={
                                horizontal ? 'horizontal' : 'vertical'
                            }
                            aria-valuemax={100 - minSize}
                            aria-valuemin={minSize}
                            aria-valuenow={Math.round(firstSize)}
                            onKeyDown={onKeyDown}
                            onPointerDown={onPointerDown}
                            role="separator"
                            tabIndex={0}
                        />
                    ) : null}
                </div>
            ))}
        </div>
    );
}
