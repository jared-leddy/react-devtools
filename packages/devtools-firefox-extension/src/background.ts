interface FirefoxExtensionApiLike {
    action?: ToolbarActionLike;
    browserAction?: ToolbarActionLike;
    runtime?: {
        id?: string;
        onConnect?: {
            addListener?: (listener: (port: ExtensionPortLike) => void) => void;
        };
        onMessage?: {
            addListener?: (
                listener: (message: unknown, sender?: unknown) => void
            ) => void;
        };
    };
    tabs?: {
        onRemoved?: {
            addListener?: (listener: (tabId: number) => void) => void;
        };
        onUpdated?: {
            addListener?: (
                listener: (tabId: number, changeInfo?: unknown) => void
            ) => void;
        };
    };
}

interface ToolbarActionLike {
    setIcon?: (details: {
        path: Record<string, string>;
        tabId?: number;
    }) => void;
    setPopup?: (details: { popup: string; tabId?: number }) => void;
    setTitle?: (details: { tabId?: number; title: string }) => void;
}

interface ExtensionEventTargetLike<Handler extends (...args: never[]) => void> {
    addListener: (handler: Handler) => void;
    removeListener?: (handler: Handler) => void;
}

interface ExtensionPortLike {
    name?: string;
    disconnect?: () => void;
    onDisconnect: ExtensionEventTargetLike<() => void>;
    onMessage: ExtensionEventTargetLike<(message: unknown) => void>;
    postMessage: (message: unknown) => void;
    sender?: unknown;
}

interface ReactDetectedRuntimeMessage {
    devtoolsEnabled?: unknown;
    source?: unknown;
    type?: unknown;
}

interface TabPorts {
    devtoolsPort?: ExtensionPortLike;
    pagePort?: ExtensionPortLike;
}

const REACT_DETECTED_MESSAGE_SOURCE = 'react-devtools-extension';
const REACT_DETECTED_MESSAGE_TYPE = 'react-devtools:react-detected';
const CONTENT_SCRIPT_PORT_NAME = 'content-script';
const ENABLED_POPUP_PATH = 'popups/enabled.html';
const DISABLED_POPUP_PATH = 'popups/disabled.html';
const NOT_FOUND_POPUP_PATH = 'popups/not-found.html';
const REACT_DETECTED_TITLE = 'React DevTools - React detected';
const REACT_DISABLED_TITLE =
    'React DevTools - React detected, inspection unavailable';
const REACT_NOT_DETECTED_TITLE = 'React DevTools';
const detectedReactTabs = new Set<number>();
const portsByTab = new Map<number, TabPorts>();

self.addEventListener('install', () => undefined);
self.addEventListener('activate', () => undefined);

const extensionApi = getFirefoxExtensionApi();

extensionApi?.runtime?.onMessage?.addListener?.((message, sender) => {
    if (!isReactDetectedRuntimeMessage(message)) {
        return;
    }

    const tabId = getSenderTabId(sender);

    if (tabId !== undefined) {
        markReactDetected(tabId, message.devtoolsEnabled !== false);
    }
});

extensionApi?.runtime?.onConnect?.addListener?.((port) => {
    if (!isOwnExtensionSender(extensionApi, port.sender)) return;
    const tabId = getPortTabId(port);

    if (tabId === undefined) {
        return;
    }

    const tabPorts = getTabPorts(tabId);

    const key =
        port.name === CONTENT_SCRIPT_PORT_NAME ? 'pagePort' : 'devtoolsPort';
    const previous = tabPorts[key];
    if (key === 'devtoolsPort' && previous && previous !== port) {
        port.disconnect?.();
        return;
    }
    if (previous && previous !== port) {
        tabPorts[key] = port;
        try {
            previous.postMessage({
                event: '__react-devtools-extension-disconnect__'
            });
        } catch {
            /* retired document */
        }
        previous.disconnect?.();
    }
    if (key === 'pagePort' && previous) {
        try {
            tabPorts.devtoolsPort?.postMessage({
                event: '__react-devtools-extension-disconnect__'
            });
        } catch {
            /* panel gone */
        }
    }
    tabPorts[key] = port;
    attachPortRelay(tabId, port);
});

extensionApi?.tabs?.onRemoved?.addListener?.((tabId) => {
    clearTabState(tabId);
});

extensionApi?.tabs?.onUpdated?.addListener?.((tabId, changeInfo) => {
    if (isRecord(changeInfo) && changeInfo.status === 'loading') {
        // Navigation events can arrive after the new document-start port.
        detectedReactTabs.delete(tabId);
        setToolbarState(tabId, false);
    }
});

function markReactDetected(tabId: number, devtoolsEnabled = true) {
    detectedReactTabs.add(tabId);
    setToolbarState(tabId, true, devtoolsEnabled);
}

function clearTabState(tabId: number) {
    detectedReactTabs.delete(tabId);
    const ports = portsByTab.get(tabId);
    portsByTab.delete(tabId);
    for (const port of [ports?.pagePort, ports?.devtoolsPort]) {
        try {
            port?.postMessage({
                event: '__react-devtools-extension-disconnect__'
            });
        } catch {
            /*closed*/
        }
        port?.disconnect?.();
    }
    setToolbarState(tabId, false);
}

/**
 * `devtoolsEnabled` is false for a page whose React is a production build: the
 * toolbar then shows the disabled popup instead of the enabled one.
 */
function setToolbarState(
    tabId: number,
    hasReact: boolean,
    devtoolsEnabled = true
) {
    const action = getFirefoxExtensionApi()?.browserAction;

    action?.setIcon?.({
        path: {
            '16': hasReact ? 'icons/16.png' : 'icons/16-gray.png',
            '48': hasReact ? 'icons/48.png' : 'icons/48-gray.png',
            '128': hasReact ? 'icons/128.png' : 'icons/128-gray.png'
        },
        tabId
    });
    action?.setPopup?.({
        popup: !hasReact
            ? NOT_FOUND_POPUP_PATH
            : devtoolsEnabled
              ? ENABLED_POPUP_PATH
              : DISABLED_POPUP_PATH,
        tabId
    });
    action?.setTitle?.({
        tabId,
        title: !hasReact
            ? REACT_NOT_DETECTED_TITLE
            : devtoolsEnabled
              ? REACT_DETECTED_TITLE
              : REACT_DISABLED_TITLE
    });
}

function getTabPorts(tabId: number): TabPorts {
    let tabPorts = portsByTab.get(tabId);

    if (!tabPorts) {
        tabPorts = {};
        portsByTab.set(tabId, tabPorts);
    }

    return tabPorts;
}

function attachPortRelay(tabId: number, port: ExtensionPortLike) {
    const relayMessage = (message: unknown) => {
        if (!isRelayablePayload(message)) return;
        const counterpart = getCounterpartPort(tabId, port);

        try {
            counterpart?.postMessage(message);
        } catch {
            // Ports can disconnect between lookup and delivery during reloads.
        }
    };
    const disconnect = () => {
        const tabPorts = portsByTab.get(tabId);

        if (!tabPorts) {
            return;
        }

        if (tabPorts.devtoolsPort === port) {
            try {
                tabPorts.pagePort?.postMessage({
                    event: '__react-devtools-extension-disconnect__'
                });
            } catch {
                /* The page may already be gone during navigation. */
            }
            delete tabPorts.devtoolsPort;
        }

        if (tabPorts.pagePort === port) {
            delete tabPorts.pagePort;
            try {
                tabPorts.devtoolsPort?.postMessage({
                    event: '__react-devtools-extension-disconnect__'
                });
            } catch {
                /* panel gone */
            }
        }

        port.onMessage.removeListener?.(relayMessage);
        port.onDisconnect.removeListener?.(disconnect);

        if (!tabPorts.devtoolsPort && !tabPorts.pagePort) {
            portsByTab.delete(tabId);
        }
    };

    port.onMessage.addListener(relayMessage);
    port.onDisconnect.addListener(disconnect);
}

function getCounterpartPort(
    tabId: number,
    port: ExtensionPortLike
): ExtensionPortLike | undefined {
    const tabPorts = portsByTab.get(tabId);

    if (!tabPorts) {
        return undefined;
    }

    if (tabPorts.devtoolsPort === port) return tabPorts.pagePort;
    if (tabPorts.pagePort === port) return tabPorts.devtoolsPort;
    return undefined;
}

const MAX_RELAY_NODES = 600_000;
const MAX_RELAY_DEPTH = 64;

/**
 * The relay only forwards SuperJSON-wrapped RPC payloads (`{ json, meta? }`)
 * of bounded size. Anything else a port sends is dropped, so neither a
 * compromised content script nor a stray page script can push control
 * messages (such as the disconnect event) or oversized data to the other end.
 */
function isRelayablePayload(value: unknown): boolean {
    if (!isRecord(value) || Array.isArray(value)) return false;
    let keys: string[];
    try {
        keys = Object.keys(value);
    } catch {
        return false;
    }
    if (
        !keys.includes('json') ||
        !keys.every((key) => key === 'json' || key === 'meta')
    )
        return false;

    let nodes = 0;
    const stack: Array<[unknown, number]> = [[value, 0]];
    try {
        while (stack.length > 0) {
            const [current, depth] = stack.pop()!;
            nodes += 1;
            if (nodes > MAX_RELAY_NODES || depth > MAX_RELAY_DEPTH)
                return false;
            if (typeof current === 'function' || typeof current === 'symbol')
                return false;
            if (!isRecord(current)) continue;
            for (const key of Object.keys(current)) {
                if (key === '__proto__') return false;
                stack.push([current[key], depth + 1]);
            }
        }
    } catch {
        return false;
    }
    return true;
}

function isOwnExtensionSender(
    api: { runtime?: { id?: string } } | undefined,
    sender: unknown
) {
    const own = api?.runtime?.id;
    if (!own || !isRecord(sender) || sender.id === undefined) return true;
    return sender.id === own;
}

function getPortTabId(port: ExtensionPortLike): number | undefined {
    if (port.name === CONTENT_SCRIPT_PORT_NAME) {
        if (
            isRecord(port.sender) &&
            typeof port.sender.frameId === 'number' &&
            port.sender.frameId !== 0
        )
            return undefined;
        return getSenderTabId(port.sender);
    }

    if (!port.name || !/^\d+$/.test(port.name)) return undefined;
    // Panel pages are extension pages: a port carrying a tab is a web page.
    if (isRecord(port.sender) && port.sender.tab !== undefined)
        return undefined;
    const tabId = Number(port.name);

    return Number.isInteger(tabId) && tabId >= 0 ? tabId : undefined;
}

function getSenderTabId(sender: unknown): number | undefined {
    if (!isRecord(sender)) {
        return undefined;
    }

    if (typeof sender.frameId === 'number' && sender.frameId !== 0)
        return undefined;
    const tab = sender.tab;

    if (!isRecord(tab) || typeof tab.id !== 'number') {
        return undefined;
    }

    return tab.id;
}

function isReactDetectedRuntimeMessage(
    value: unknown
): value is ReactDetectedRuntimeMessage {
    return (
        isRecord(value) &&
        value.source === REACT_DETECTED_MESSAGE_SOURCE &&
        value.type === REACT_DETECTED_MESSAGE_TYPE
    );
}

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
    return typeof value === 'object' && value !== null;
}

function getFirefoxExtensionApi() {
    const target = globalThis as typeof globalThis & {
        browser?: FirefoxExtensionApiLike;
        chrome?: FirefoxExtensionApiLike;
    };

    return target.browser ?? target.chrome;
}

export function hasDetectedReactInTab(tabId: number): boolean {
    return detectedReactTabs.has(tabId);
}

export function hasPortsForTab(tabId: number): boolean {
    return portsByTab.has(tabId);
}

export {};
