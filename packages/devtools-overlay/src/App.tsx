import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    createDevToolsSessionRelay,
    type DevToolsSession
} from '@devtools/core/browser';
import { createPageBackend } from '@devtools/core/page-backend';
import {
    createBroadcastChannelServerChannel,
    createIframeServerChannel
} from '@devtools/kit';
import { FrameBox } from './components/FrameBox';
import { useColorMode } from './composables/colorMode';
import { usePanelVisible } from './composables/panel';
import { usePosition } from './composables/position';
import {
    getFrameState as getFrameStateShape,
    updateFrameState,
    useFrameState
} from './composables/state';
import {
    DEFAULT_CLIENT_URL,
    createLazyIframeController,
    type IframeTransport
} from './iframeTransport';
import { checkIsSafari } from './utils';
import './style.css';

interface OverlayPageActions {
    dispose?: () => void;
    setInspectMode?: (enabled: boolean) => unknown;
    subscribeInspectMode?: (listener: (enabled: boolean) => void) => () => void;
}

const SOURCE_METADATA_ATTRIBUTE = 'data-react-devtools-source';
const COMPONENT_ID_ATTRIBUTE = 'data-react-devtools-component-id';
const ROOT_ID_ATTRIBUTE = 'data-react-devtools-root-id';

/** Message the client posts to its parent when its settings change. */
export const CLIENT_STATE_MESSAGE = 'react-devtools:client-state';
export const TOGGLE_PANEL_MESSAGE = 'react-devtools:toggle-panel';

export interface InspectOverlayTarget {
    componentId?: string;
    displayName?: string;
    domRect: {
        height: number;
        width: number;
        x: number;
        y: number;
    };
    rootId?: string;
    source?: {
        columnNumber: number;
        fileName: string;
        lineNumber: number;
    };
}

export interface DevtoolsOverlayProps {
    session?: DevToolsSession;
    clientUrl?: string;
    defaultInspecting?: boolean;
    defaultOpen?: boolean;
    keepMounted?: boolean;
    onConnect?: (transport: IframeTransport) => void | Promise<void>;
    onInspectTarget?: (target: InspectOverlayTarget) => void | Promise<void>;
    onToggle?: (open: boolean) => void;
    resolveInspectTarget?: (
        element: Element
    ) => InspectOverlayTarget | null | undefined;
    separateWindowUrl?: string;
    toggleShortcut?: string;
}

/**
 * Port of overlay App.vue: the floating panel (logo button, inspector button)
 * and the FrameBox that hosts the client iframe. The page backend, session
 * relay and element picker are React-specific and stay as they were.
 */
export function DevtoolsOverlay({
    clientUrl = DEFAULT_CLIENT_URL,
    defaultInspecting = false,
    defaultOpen = false,
    keepMounted = false,
    onConnect,
    onInspectTarget,
    onToggle,
    resolveInspectTarget = resolveDefaultInspectTarget,
    separateWindowUrl,
    session,
    toggleShortcut = 'alt+shift+d'
}: DevtoolsOverlayProps) {
    const { state } = useFrameState();
    const anchorRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const frameHostRef = useRef<HTMLDivElement>(null);
    const colorMode = useColorMode();
    const {
        anchorStyle,
        bringUp,
        iframeStyle,
        isDragging,
        isHidden,
        isVertical,
        onPointerDown,
        panelStyle
    } = usePosition(panelRef);
    const { panelVisible, togglePanelVisible } = usePanelVisible((event) =>
        matchesShortcut(event, toggleShortcut)
    );
    const [inspecting, setInspecting] = useState(defaultInspecting);
    const pendingInspect = useRef(defaultInspecting);
    const [pickerError, setPickerError] = useState('');
    const nativePicker =
        resolveInspectTarget === resolveDefaultInspectTarget &&
        !onInspectTarget;
    const [channelName] = useState(
        () => `react-devtools:${globalThis.crypto.randomUUID()}`
    );
    const [hoverTarget, setHoverTarget] = useState<InspectOverlayTarget | null>(
        null
    );
    const sessionRelayRef = useRef<OverlayPageActions | undefined>(undefined);
    const previousPanelVisible = useRef(false);

    useEffect(() => {
        if (defaultOpen && !getOpen()) updateFrameState({ open: true });
    }, [defaultOpen]);

    useEffect(() => {
        const channel = createBroadcastChannelServerChannel({ channelName });
        const server = session
            ? createDevToolsSessionRelay(session, channel)
            : createPageBackend(window, channel);
        return () => server.dispose?.();
    }, [channelName, session]);

    const requestNativeInspectMode = useCallback((enabled: boolean) => {
        pendingInspect.current = enabled;
        setInspecting(enabled);
        setPickerError('');
        const actions = sessionRelayRef.current;
        if (actions?.setInspectMode)
            void Promise.resolve()
                .then(() => actions.setInspectMode!(enabled))
                .catch((error: unknown) => {
                    pendingInspect.current = false;
                    setInspecting(false);
                    setPickerError(
                        error instanceof Error
                            ? error.message
                            : 'Picker unavailable'
                    );
                });
    }, []);

    const iframeController = useMemo(
        () =>
            createLazyIframeController({
                clientUrl: getSessionClientUrl(clientUrl),
                async onConnect(transport) {
                    if (!frameHostRef.current?.contains(transport.iframe))
                        return;
                    sessionRelayRef.current?.dispose?.();
                    const backend = session
                        ? createDevToolsSessionRelay(
                              session,
                              createIframeServerChannel({
                                  iframe: transport.iframe
                              })
                          )
                        : createPageBackend(
                              window,
                              createIframeServerChannel({
                                  iframe: transport.iframe
                              })
                          );
                    const off = nativePicker
                        ? backend.subscribeInspectMode?.((enabled) => {
                              pendingInspect.current = enabled;
                              setInspecting(enabled);
                          })
                        : undefined;
                    sessionRelayRef.current = {
                        ...backend,
                        dispose() {
                            off?.();
                            backend.dispose?.();
                        }
                    };
                    if (nativePicker && pendingInspect.current)
                        requestNativeInspectMode(true);
                    await onConnect?.(transport);
                }
            }),
        [clientUrl, nativePicker, onConnect, requestNativeInspectMode, session]
    );
    useEffect(
        () => () => {
            sessionRelayRef.current?.dispose?.();
            sessionRelayRef.current = undefined;
        },
        [iframeController]
    );
    const client = useMemo(
        () => ({ getIFrame: () => iframeController.setVisible(true) }),
        [iframeController]
    );

    /** Port of the `update-client-state` RPC: settings changed inside the client. */
    useEffect(() => {
        function onMessage(event: MessageEvent) {
            const iframe = frameHostRef.current?.querySelector('iframe');
            if (!iframe || event.source !== iframe.contentWindow) return;
            const data = event.data as
                | {
                      state?: {
                          interactionCloseOnOutsideClick?: boolean;
                          minimizePanelInteractive?: number;
                          reduceMotion?: boolean;
                          showPanel?: boolean;
                      };
                      type?: string;
                      visible?: unknown;
                  }
                | undefined;
            if (data?.type === TOGGLE_PANEL_MESSAGE) {
                const { visible } = data;
                if (visible === undefined || typeof visible === 'boolean')
                    updateFrameState({ open: visible ?? !getOpen() });
                return;
            }
            if (data?.type !== CLIENT_STATE_MESSAGE || !data.state) return;
            const patch = {
                closeOnOutsideClick: data.state.interactionCloseOnOutsideClick,
                minimizePanelInactive: data.state.minimizePanelInteractive,
                preferShowFloatingPanel: data.state.showPanel,
                reduceMotion: data.state.reduceMotion
            };
            updateFrameState(
                Object.fromEntries(
                    Object.entries(patch).filter(
                        ([, value]) => value !== undefined
                    )
                )
            );
        }
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    /** Hide the panel while the picker is active, restore it afterwards (Vue's onEnabled/onDisabled). */
    const wasInspecting = useRef(false);
    useEffect(() => {
        if (inspecting && !wasInspecting.current) {
            previousPanelVisible.current = getOpen();
            updateFrameState({ open: false });
        } else if (!inspecting && wasInspecting.current) {
            updateFrameState({ open: previousPanelVisible.current });
        }
        wasInspecting.current = inspecting;
    }, [inspecting]);

    const onToggleRef = useRef(onToggle);
    onToggleRef.current = onToggle;
    const lastOpen = useRef(state.open);
    useEffect(() => {
        if (lastOpen.current === state.open) return;
        lastOpen.current = state.open;
        onToggleRef.current?.(state.open);
    }, [state.open]);

    function toggleInspector() {
        if (!nativePicker) {
            setInspecting((current) => !current);
            return;
        }
        requestNativeInspectMode(!pendingInspect.current);
    }

    function togglePanel() {
        if (inspecting) {
            if (nativePicker) requestNativeInspectMode(false);
            else setInspecting(false);
            return;
        }
        togglePanelVisible();
    }

    useEffect(() => {
        function onKeyUp(event: KeyboardEvent) {
            if (
                event.key?.toLowerCase() !== 'escape' ||
                !pendingInspect.current
            )
                return;
            if (nativePicker) requestNativeInspectMode(false);
        }
        window.addEventListener('keyup', onKeyUp);
        return () => window.removeEventListener('keyup', onKeyUp);
    }, [nativePicker, requestNativeInspectMode]);

    useEffect(() => {
        if (
            !inspecting ||
            (nativePicker && sessionRelayRef.current?.setInspectMode)
        ) {
            setHoverTarget(null);
            return undefined;
        }

        function resolveEventTarget(event: Event) {
            const target = event.target;

            if (!(target instanceof Element)) {
                return null;
            }

            if (target.closest('[data-react-devtools-overlay]')) {
                return null;
            }

            return resolveInspectTarget(target) ?? null;
        }

        function handlePointerMove(event: PointerEvent) {
            setHoverTarget(resolveEventTarget(event));
        }

        function handleClick(event: MouseEvent) {
            const target = resolveEventTarget(event);

            if (!target) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            setInspecting(false);
            setHoverTarget(null);
            void onInspectTarget?.(target);
            void iframeController.connect().then(() =>
                iframeController.getIframe().contentWindow?.postMessage(
                    {
                        method: 'selectInspectTarget',
                        payload: target,
                        type: 'react-devtools:inspect-target'
                    },
                    '*'
                )
            );
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                pendingInspect.current = false;
                setInspecting(false);
                setHoverTarget(null);
            }
        }

        function handleBlur(event: FocusEvent) {
            if (event.target === window) {
                pendingInspect.current = false;
                setInspecting(false);
                setHoverTarget(null);
            }
        }

        window.addEventListener('pointermove', handlePointerMove, true);
        window.addEventListener('click', handleClick, true);
        window.addEventListener('keydown', handleKeyDown, true);
        window.addEventListener('blur', handleBlur, true);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove, true);
            window.removeEventListener('click', handleClick, true);
            window.removeEventListener('keydown', handleKeyDown, true);
            window.removeEventListener('blur', handleBlur, true);
        };
    }, [
        iframeController,
        inspecting,
        nativePicker,
        onInspectTarget,
        resolveInspectTarget
    ]);

    const standaloneUrl = new URL(
        separateWindowUrl ?? clientUrl,
        window.location.href
    );
    standaloneUrl.searchParams.set('__devtools_session', 'broadcast-channel');
    standaloneUrl.searchParams.set('__devtools_channel', channelName);
    const separateWindowHref = standaloneUrl.href;
    const shown = state.preferShowFloatingPanel ? true : panelVisible;
    const cssVars = {
        '--react-devtools-widget-bg':
            colorMode === 'dark' ? '#121212' : '#ffffff',
        '--react-devtools-widget-border':
            colorMode === 'dark' ? '#3336' : '#efefef',
        '--react-devtools-widget-fg': colorMode === 'dark' ? '#F5F5F5' : '#111',
        '--react-devtools-widget-shadow':
            colorMode === 'dark' ? 'rgba(0,0,0,0.3)' : 'rgba(128,128,128,0.1)'
    } as React.CSSProperties;
    const classes = [
        'react-devtools__anchor',
        isVertical && 'react-devtools__anchor--vertical',
        isHidden && 'react-devtools__anchor--hide',
        state.reduceMotion && 'reduce-motion',
        colorMode === 'dark' && 'dark'
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <>
            {hoverTarget ? (
                <div
                    aria-hidden="true"
                    className="react-devtools-overlay__inspect-box"
                    data-testid="react-devtools-inspect-box"
                    style={{
                        height: hoverTarget.domRect.height,
                        left: hoverTarget.domRect.x,
                        top: hoverTarget.domRect.y,
                        width: hoverTarget.domRect.width
                    }}
                />
            ) : null}
            {pickerError ? (
                <p className="react-devtools-overlay__error" role="alert">
                    {pickerError}
                </p>
            ) : null}
            <div
                className={classes}
                data-open={state.open}
                data-react-devtools-overlay="true"
                data-testid="react-devtools-overlay"
                onMouseMove={bringUp}
                ref={anchorRef}
                style={{
                    ...anchorStyle,
                    ...cssVars,
                    display: shown ? undefined : 'none'
                }}
            >
                {!checkIsSafari() ? (
                    <div
                        className="react-devtools__anchor--glowing"
                        style={isDragging ? { opacity: 0.6 } : undefined}
                    />
                ) : null}
                <div
                    className="react-devtools__panel"
                    onPointerDown={onPointerDown}
                    ref={panelRef}
                    style={panelStyle}
                >
                    <div
                        aria-label="Toggle devtools panel"
                        className="react-devtools__anchor-btn panel-entry-btn"
                        onClick={togglePanel}
                        role="button"
                        style={
                            state.open ? undefined : { filter: 'saturate(0)' }
                        }
                        title="Toggle React DevTools"
                    >
                        <svg
                            fill="none"
                            viewBox="-11.5 -10.23174 23 20.46348"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <circle fill="#61dafb" r="2.05" />
                            <g fill="none" stroke="#61dafb">
                                <ellipse rx="11" ry="4.2" />
                                <ellipse
                                    rx="11"
                                    ry="4.2"
                                    transform="rotate(60)"
                                />
                                <ellipse
                                    rx="11"
                                    ry="4.2"
                                    transform="rotate(120)"
                                />
                            </g>
                        </svg>
                    </div>
                    <div className="react-devtools__panel-content react-devtools__panel-divider" />
                    <div
                        aria-label="Toggle component inspector"
                        aria-pressed={inspecting}
                        className={`react-devtools__anchor-btn react-devtools__panel-content react-devtools__inspector-button${inspecting ? ' active' : ''}`}
                        onClick={toggleInspector}
                        role="button"
                        title="Toggle Component Inspector"
                    >
                        <svg
                            style={{
                                color: inspecting ? '#61dafb' : undefined,
                                height: '1.1em',
                                opacity: inspecting ? 1 : 0.5,
                                width: '1.1em'
                            }}
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <g
                                fill="none"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                            >
                                <circle
                                    cx="12"
                                    cy="12"
                                    fill="currentColor"
                                    r=".5"
                                />
                                <path d="M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0m7-9v2m-9 7h2m7 7v2m7-9h2" />
                            </g>
                        </svg>
                    </div>
                    {state.open ? (
                        <a
                            aria-label="Open React DevTools in separate window"
                            className="react-devtools__anchor-btn react-devtools__panel-content"
                            href={separateWindowHref}
                            rel="noreferrer"
                            target="_blank"
                            title="Open in separate window"
                        >
                            <svg
                                style={{
                                    height: '1.1em',
                                    opacity: 0.5,
                                    width: '1.1em'
                                }}
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <path
                                    d="M14 3h7v7m0-7L10 14M5 5h5M5 5v14h14v-5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                />
                            </svg>
                        </a>
                    ) : null}
                </div>
                <FrameBox
                    client={client}
                    hostRef={frameHostRef}
                    isDragging={isDragging}
                    keepMounted={keepMounted}
                    style={iframeStyle}
                />
            </div>
        </>
    );
}

function getOpen() {
    return getFrameStateShape().open;
}

export function resolveDefaultInspectTarget(
    element: Element
): InspectOverlayTarget | null {
    const inspectElement = element.closest(
        `[${COMPONENT_ID_ATTRIBUTE}], [${SOURCE_METADATA_ATTRIBUTE}]`
    );

    if (!inspectElement) {
        return null;
    }

    const rect = inspectElement.getBoundingClientRect();
    const source = parseSourceLocation(
        inspectElement.getAttribute(SOURCE_METADATA_ATTRIBUTE)
    );
    const componentId = inspectElement.getAttribute(COMPONENT_ID_ATTRIBUTE);
    const rootId = inspectElement.getAttribute(ROOT_ID_ATTRIBUTE);

    return {
        componentId: componentId ?? undefined,
        displayName:
            inspectElement.getAttribute('data-react-devtools-display-name') ??
            inspectElement.tagName.toLocaleLowerCase(),
        domRect: {
            height: rect.height,
            width: rect.width,
            x: rect.x,
            y: rect.y
        },
        rootId: rootId ?? undefined,
        source
    };
}

export function getSessionClientUrl(clientUrl: string): string {
    const url = new URL(clientUrl, window.location.href);
    url.searchParams.set('__devtools_session', 'iframe');
    return url.href;
}

function parseSourceLocation(
    value: null | string
): InspectOverlayTarget['source'] {
    if (!value) {
        return undefined;
    }

    const [column, line, ...fileParts] = value.split(':').reverse();
    const columnNumber = Number(column);
    const lineNumber = Number(line);
    const fileName = fileParts.reverse().join(':');

    if (
        !fileName ||
        !Number.isFinite(lineNumber) ||
        !Number.isFinite(columnNumber)
    ) {
        return undefined;
    }

    return {
        columnNumber,
        fileName,
        lineNumber
    };
}

function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
    const parts = shortcut.toLowerCase().split('+');
    const key = parts.at(-1);
    const wantsAlt = parts.includes('alt') || parts.includes('option');
    const wantsCtrl = parts.includes('ctrl') || parts.includes('control');
    const wantsMeta = parts.includes('meta') || parts.includes('cmd');
    const wantsShift = parts.includes('shift');

    return (
        Boolean(key) &&
        event.key.toLowerCase() === key &&
        event.altKey === wantsAlt &&
        event.ctrlKey === wantsCtrl &&
        event.metaKey === wantsMeta &&
        event.shiftKey === wantsShift
    );
}
