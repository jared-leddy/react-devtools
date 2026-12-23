import { useEffect, useRef, useState, type RefObject } from 'react';
import { PANEL_MAX, PANEL_MIN } from '../constants';
import { useFrameState } from '../composables/state';

type Resizing =
    | false
    | {
          bottom?: boolean;
          left?: boolean;
          right?: boolean;
          top?: boolean;
      };

export interface FrameBoxProps {
    client: { getIFrame: () => HTMLIFrameElement };
    /** The element the iframe is appended to. */
    hostRef: RefObject<HTMLDivElement | null>;
    isDragging: boolean;
    keepMounted?: boolean;
    style?: React.CSSProperties;
}

const handles: {
    corner?: true;
    cursor?: string;
    edge: Resizing;
    hide: (position: string) => boolean;
    style: React.CSSProperties;
    vertical?: true;
}[] = [
    {
        edge: { top: true },
        hide: (p) => p === 'top',
        style: { top: 0 }
    },
    {
        edge: { bottom: true },
        hide: (p) => p === 'bottom',
        style: { bottom: 0 }
    },
    {
        edge: { left: true },
        hide: (p) => p === 'left',
        style: { left: 0 },
        vertical: true
    },
    {
        edge: { right: true },
        hide: (p) => p === 'right',
        style: { right: 0 },
        vertical: true
    },
    {
        corner: true,
        edge: { left: true, top: true },
        hide: (p) => p === 'top' || p === 'left',
        style: { cursor: 'nwse-resize', left: 0, top: 0 }
    },
    {
        corner: true,
        edge: { right: true, top: true },
        hide: (p) => p === 'top' || p === 'right',
        style: { cursor: 'nesw-resize', right: 0, top: 0 }
    },
    {
        corner: true,
        edge: { bottom: true, left: true },
        hide: (p) => p === 'bottom' || p === 'left',
        style: { bottom: 0, cursor: 'nesw-resize', left: 0 }
    },
    {
        corner: true,
        edge: { bottom: true, right: true },
        hide: (p) => p === 'bottom' || p === 'right',
        style: { bottom: 0, cursor: 'nwse-resize', right: 0 }
    }
];

/** Port of overlay components/FrameBox.vue: the iframe host with its resize handles. */
export function FrameBox({
    client,
    hostRef,
    isDragging,
    keepMounted,
    style
}: FrameBoxProps) {
    const { state, updateState } = useFrameState();
    const [resizing, setResizing] = useState<Resizing>(false);
    const resizingRef = useRef<Resizing>(false);
    resizingRef.current = resizing;
    const stateRef = useRef(state);
    stateRef.current = state;

    useEffect(() => {
        const container = hostRef.current;
        if (!container || !(state.open || keepMounted)) return;
        const iframe = client.getIFrame();
        iframe.style.pointerEvents = resizing || isDragging ? 'none' : 'auto';
        if (!Array.from(container.children).includes(iframe))
            container.appendChild(iframe);
    });

    useEffect(() => {
        function onMouseDown(event: MouseEvent) {
            const current = stateRef.current;
            if (!current.closeOnOutsideClick) return;
            if (!current.open || resizingRef.current) return;
            const matched = event.composedPath().find((target) => {
                const element = target as HTMLElement;
                return (
                    Array.from(element.classList || []).some((name) =>
                        name.startsWith('react-devtools')
                    ) || element.tagName?.toLowerCase() === 'iframe'
                );
            });
            if (!matched) updateState({ open: false });
        }
        function onMouseMove(event: MouseEvent) {
            const edge = resizingRef.current;
            if (!edge || !stateRef.current.open) return;
            const box = client.getIFrame().getBoundingClientRect();
            const clampSize = (value: number) =>
                Math.min(PANEL_MAX, Math.max(PANEL_MIN, value));
            if (edge.right)
                updateState({
                    width: clampSize(
                        (Math.abs(event.clientX - (box.left || 0)) /
                            window.innerWidth) *
                            100
                    )
                });
            else if (edge.left)
                updateState({
                    width: clampSize(
                        (Math.abs((box.right || 0) - event.clientX) /
                            window.innerWidth) *
                            100
                    )
                });
            if (edge.top)
                updateState({
                    height: clampSize(
                        (Math.abs((box.bottom || 0) - event.clientY) /
                            window.innerHeight) *
                            100
                    )
                });
            else if (edge.bottom)
                updateState({
                    height: clampSize(
                        (Math.abs(event.clientY - (box.top || 0)) /
                            window.innerHeight) *
                            100
                    )
                });
        }
        const stop = () => setResizing(false);
        window.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', stop);
        window.addEventListener('mouseleave', stop);
        return () => {
            window.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', stop);
            window.removeEventListener('mouseleave', stop);
        };
    }, [client, updateState]);

    return (
        <div
            className="react-devtools-frame"
            ref={hostRef}
            style={{ ...style, display: state.open ? undefined : 'none' }}
        >
            {handles.map((handle) => (
                <div
                    className={
                        handle.corner
                            ? 'react-devtools-resize react-devtools-resize-corner'
                            : handle.vertical
                              ? 'react-devtools-resize react-devtools-resize--vertical'
                              : 'react-devtools-resize react-devtools-resize--horizontal'
                    }
                    data-resize={Object.keys(handle.edge).join('-')}
                    key={Object.keys(handle.edge).join('-')}
                    onMouseDown={(event) => {
                        event.preventDefault();
                        setResizing(handle.edge);
                    }}
                    style={{
                        ...handle.style,
                        display: handle.hide(state.position)
                            ? 'none'
                            : undefined
                    }}
                />
            ))}
        </div>
    );
}
