type ReactDetectedMessageSource = 'react-devtools-extension';
type ReactDetectedMessageType = 'react-devtools:react-detected';

interface ReactDetectedMessage {
    /** False when every renderer on the page is a production build. */
    devtoolsEnabled: boolean;
    source: ReactDetectedMessageSource;
    type: ReactDetectedMessageType;
}

interface ReactDevToolsDetectorHook {
    on?: (event: string, listener: () => void) => void;
    off?: (event: string, listener: () => void) => void;
    rendererInterfaces?: unknown;
    renderers?: unknown;
    supportsFiber?: unknown;
}

interface ReactDevToolsDetectorWindow extends Window {
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
}

const REACT_DETECTED_MESSAGE_SOURCE = 'react-devtools-extension';
const REACT_DETECTED_MESSAGE_TYPE = 'react-devtools:react-detected';
const REACT_DETECTED_READY_EVENT = '__react_devtools_detector_ready__';
const REACT_DEVTOOLS_GLOBAL_HOOK_KEY = '__REACT_DEVTOOLS_GLOBAL_HOOK__';

const stopReactDetection = startReactDetection(window);

window.dispatchEvent(
    new CustomEvent(REACT_DETECTED_READY_EVENT, {
        detail: {
            source: REACT_DETECTED_MESSAGE_SOURCE
        }
    })
);

export function hasDetectedReact(hook: unknown): boolean {
    return (
        isReactDevToolsHook(hook) &&
        (hasRegisteredRenderer(hook.renderers) ||
            hasRegisteredRenderer(hook.rendererInterfaces))
    );
}

function startReactDetection(target: ReactDevToolsDetectorWindow) {
    let lastSignal: boolean | undefined;

    // Signals once per page, and again if a development renderer shows up
    // after a production one was reported.
    const signalReactDetected = () => {
        const hook = target[REACT_DEVTOOLS_GLOBAL_HOOK_KEY];

        if (!hasDetectedReact(hook)) {
            return;
        }

        const devtoolsEnabled = isDevToolsEnabled(hook);

        if (lastSignal === true || lastSignal === devtoolsEnabled) {
            return;
        }

        lastSignal = devtoolsEnabled;
        target.postMessage(createReactDetectedMessage(devtoolsEnabled), '*');
    };

    signalReactDetected();

    const hook = target[REACT_DEVTOOLS_GLOBAL_HOOK_KEY];

    if (!isReactDevToolsHook(hook) || typeof hook.on !== 'function') {
        return () => undefined;
    }

    hook.on('renderer', signalReactDetected);
    hook.on('renderer-attached', signalReactDetected);

    return () => {
        hook.off?.('renderer', signalReactDetected);
        hook.off?.('renderer-attached', signalReactDetected);
    };
}

function createReactDetectedMessage(
    devtoolsEnabled: boolean
): ReactDetectedMessage {
    return {
        devtoolsEnabled,
        source: REACT_DETECTED_MESSAGE_SOURCE,
        type: REACT_DETECTED_MESSAGE_TYPE
    };
}

/**
 * Inspection is off when every renderer that reports its build is a production
 * build (`bundleType` 0). A renderer that does not say counts as enabled.
 */
export function isDevToolsEnabled(hook: unknown): boolean {
    if (!isReactDevToolsHook(hook)) {
        return true;
    }

    const renderers =
        hook.renderers instanceof Map
            ? [...hook.renderers.values()]
            : isRecord(hook.renderers)
              ? Object.values(hook.renderers)
              : [];

    return (
        renderers.length === 0 ||
        renderers.some(
            (renderer) => !isRecord(renderer) || renderer.bundleType !== 0
        )
    );
}

function hasRegisteredRenderer(registry: unknown): boolean {
    if (registry instanceof Map || registry instanceof Set) {
        return registry.size > 0;
    }

    if (Array.isArray(registry)) {
        return registry.length > 0;
    }

    return isRecord(registry) && Object.keys(registry).length > 0;
}

function isReactDevToolsHook(
    value: unknown
): value is ReactDevToolsDetectorHook {
    return isRecord(value) && value.supportsFiber === true;
}

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
    return typeof value === 'object' && value !== null;
}

export { stopReactDetection };
