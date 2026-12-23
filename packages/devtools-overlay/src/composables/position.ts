import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type PointerEvent as ReactPointerEvent,
    type RefObject
} from 'react';
import { clamp } from '../utils';
import { getFrameState, updateFrameState, useFrameState } from './state';
import { useWindowSize } from './windowSize';

function snapToPoints(value: number) {
    const SNAP_THRESHOLD = 2;
    if (value < 5) return 0;
    if (value > 95) return 100;
    if (Math.abs(value - 50) < SNAP_THRESHOLD) return 50;
    return value;
}

/**
 * Port of overlay composables/position.ts. The Vue version also adds the
 * device safe area to the margins; the margins here are fixed at 10px.
 */
export function usePosition(panelRef: RefObject<HTMLElement | null>) {
    const { height: windowHeight, width: windowWidth } = useWindowSize();
    const { state } = useFrameState();
    const [isHovering, setIsHovering] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const dragging = useRef(false);
    const draggingOffset = useRef({ x: 0, y: 0 });
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [panelSize, setPanelSize] = useState({ height: 0, width: 0 });
    const margins = { bottom: 10, left: 10, right: 10, top: 10 };

    useLayoutEffect(() => {
        const element = panelRef.current;
        if (!element) return;
        const next = {
            height: element.clientHeight,
            width: element.clientWidth
        };
        if (next.height !== panelSize.height || next.width !== panelSize.width)
            setPanelSize(next);
    });

    const onPointerDown = (event: ReactPointerEvent) => {
        dragging.current = true;
        setIsDragging(true);
        const { height, left, top, width } =
            panelRef.current!.getBoundingClientRect();
        draggingOffset.current = {
            x: event.clientX - left - width / 2,
            y: event.clientY - top - height / 2
        };
    };

    const bringUp = useCallback(() => {
        setIsHovering(true);
        const inactive = getFrameState().minimizePanelInactive;
        if (inactive < 0) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsHovering(false), +inactive || 0);
    }, []);

    useEffect(() => {
        bringUp();
        return () => clearTimeout(timer.current);
    }, [bringUp]);

    useEffect(() => {
        const stop = () => {
            dragging.current = false;
            setIsDragging(false);
        };
        function onMove(event: PointerEvent) {
            if (!dragging.current) return;
            const centerX = windowWidth / 2;
            const centerY = windowHeight / 2;
            const x = event.clientX - draggingOffset.current.x;
            const y = event.clientY - draggingOffset.current.y;
            const deg = Math.atan2(y - centerY, x - centerX);
            const HORIZONTAL_MARGIN = 70;
            const TL = Math.atan2(0 - centerY + HORIZONTAL_MARGIN, 0 - centerX);
            const TR = Math.atan2(
                0 - centerY + HORIZONTAL_MARGIN,
                windowWidth - centerX
            );
            const BL = Math.atan2(
                windowHeight - HORIZONTAL_MARGIN - centerY,
                0 - centerX
            );
            const BR = Math.atan2(
                windowHeight - HORIZONTAL_MARGIN - centerY,
                windowWidth - centerX
            );
            updateFrameState({
                left: snapToPoints((x / windowWidth) * 100),
                position:
                    deg >= TL && deg <= TR
                        ? 'top'
                        : deg >= TR && deg <= BR
                          ? 'right'
                          : deg >= BR && deg <= BL
                            ? 'bottom'
                            : 'left',
                top: snapToPoints((y / windowHeight) * 100)
            });
        }
        window.addEventListener('pointerup', stop);
        window.addEventListener('pointerleave', stop);
        window.addEventListener('pointermove', onMove);
        return () => {
            window.removeEventListener('pointerup', stop);
            window.removeEventListener('pointerleave', stop);
            window.removeEventListener('pointermove', onMove);
        };
    }, [windowHeight, windowWidth]);

    const isVertical = state.position === 'left' || state.position === 'right';
    const isTouchDevice =
        'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isHidden =
        state.minimizePanelInactive < 0
            ? false
            : state.minimizePanelInactive === 0
              ? true
              : !isDragging &&
                !state.open &&
                !isHovering &&
                !isTouchDevice &&
                !!state.minimizePanelInactive;

    const halfWidth = panelSize.width / 2;
    const halfHeight = panelSize.height / 2;
    const left = (state.left * windowWidth) / 100;
    const top = (state.top * windowHeight) / 100;
    const anchorPos = (() => {
        switch (state.position) {
            case 'top':
                return {
                    left: clamp(
                        left,
                        halfWidth + margins.left,
                        windowWidth - halfWidth - margins.right
                    ),
                    top: margins.top + halfHeight
                };
            case 'right':
                return {
                    left: windowWidth - margins.right - halfHeight,
                    top: clamp(
                        top,
                        halfWidth + margins.top,
                        windowHeight - halfWidth - margins.bottom
                    )
                };
            case 'left':
                return {
                    left: margins.left + halfHeight,
                    top: clamp(
                        top,
                        halfWidth + margins.top,
                        windowHeight - halfWidth - margins.bottom
                    )
                };
            default:
                return {
                    left: clamp(
                        left,
                        halfWidth + margins.left,
                        windowWidth - halfWidth - margins.right
                    ),
                    top: windowHeight - margins.bottom - halfHeight
                };
        }
    })();
    const anchorStyle: CSSProperties = {
        left: `${anchorPos.left}px`,
        top: `${anchorPos.top}px`
    };

    const frameMargin = {
        bottom: margins.bottom + halfHeight,
        left: margins.left + halfHeight,
        right: margins.right + halfHeight,
        top: margins.top + halfHeight
    };
    const marginHorizontal = frameMargin.left + frameMargin.right;
    const marginVertical = frameMargin.top + frameMargin.bottom;
    const frameWidth = Math.min(
        windowWidth - marginHorizontal,
        (state.width * windowWidth) / 100
    );
    const frameHeight = Math.min(
        windowHeight - marginVertical,
        (state.height * windowHeight) / 100
    );
    const iframeStyle: CSSProperties = {
        height: `min(${state.height}vh, calc(100vh - ${marginVertical}px))`,
        pointerEvents: isDragging ? 'none' : 'auto',
        width: `min(${state.width}vw, calc(100vw - ${marginHorizontal}px))`,
        zIndex: -1
    };
    switch (state.position) {
        case 'top':
        case 'bottom':
            iframeStyle.left = 0;
            iframeStyle.transform = 'translate(-50%, 0)';
            if (anchorPos.left - frameMargin.left < frameWidth / 2)
                iframeStyle.left = `${frameWidth / 2 - anchorPos.left + frameMargin.left}px`;
            else if (
                windowWidth - anchorPos.left - frameMargin.right <
                frameWidth / 2
            )
                iframeStyle.left = `${windowWidth - anchorPos.left - frameWidth / 2 - frameMargin.right}px`;
            break;
        case 'right':
        case 'left':
            iframeStyle.top = 0;
            iframeStyle.transform = 'translate(0, -50%)';
            if (anchorPos.top - frameMargin.top < frameHeight / 2)
                iframeStyle.top = `${frameHeight / 2 - anchorPos.top + frameMargin.top}px`;
            else if (
                windowHeight - anchorPos.top - frameMargin.bottom <
                frameHeight / 2
            )
                iframeStyle.top = `${windowHeight - anchorPos.top - frameHeight / 2 - frameMargin.bottom}px`;
            break;
    }
    switch (state.position) {
        case 'top':
            iframeStyle.top = 0;
            break;
        case 'right':
            iframeStyle.right = 0;
            break;
        case 'left':
            iframeStyle.left = 0;
            break;
        default:
            iframeStyle.bottom = 0;
    }

    const panelStyle: CSSProperties = {
        transform: isVertical
            ? `translate(${isHidden ? `calc(-50% ${state.position === 'right' ? '+' : '-'} 15px)` : '-50%'}, -50%) rotate(90deg)`
            : `translate(-50%, ${isHidden ? `calc(-50% ${state.position === 'top' ? '-' : '+'} 15px)` : '-50%'})`
    };
    if (isHidden) {
        if (state.position === 'top' || state.position === 'right') {
            panelStyle.borderTopLeftRadius = 0;
            panelStyle.borderTopRightRadius = 0;
        } else {
            panelStyle.borderBottomLeftRadius = 0;
            panelStyle.borderBottomRightRadius = 0;
        }
    }
    if (isDragging) panelStyle.transition = 'none';

    return {
        anchorStyle,
        bringUp,
        iframeStyle,
        isDragging,
        isHidden,
        isVertical,
        onPointerDown,
        panelStyle
    };
}
