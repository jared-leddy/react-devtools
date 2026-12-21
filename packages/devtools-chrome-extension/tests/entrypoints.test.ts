jest.mock('@devtools/client', () => ({
    mountDevToolsClient: jest.fn(() => ({ unmount: jest.fn() })),
    setClientRouteEnvironment: jest.fn()
}));

jest.mock('@devtools/client/style.css', () => ({}), { virtual: true });

jest.mock('@devtools/core/browser', () => ({
    ...jest.requireActual('@devtools/core/browser'),
    createDevToolsSession: jest.fn(() => ({
        connect: jest.fn(),
        dispose: jest.fn()
    }))
}));

jest.mock('@devtools/kit', () => ({
    ...jest.requireActual('@devtools/kit'),
    createRpcServer: jest.fn(() => ({
        broadcast: {
            notifyStateUpdated: jest.fn(async () => {}),
            notifySessionUpdated: jest.fn(async () => {})
        },
        dispose: jest.fn()
    }))
}));

const { EXTENSION_RPC_EVENT_KEY, EXTENSION_RPC_MESSAGE_SOURCE } =
    jest.requireActual('@devtools/kit') as typeof import('@devtools/kit');

describe('extension entrypoints', () => {
    afterEach(() => {
        window.dispatchEvent(new Event('pagehide'));
        delete (
            window as Window & {
                __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
            }
        ).__REACT_DEVTOOLS_GLOBAL_HOOK__;
        delete (globalThis as typeof globalThis & { chrome?: unknown }).chrome;
        document.body.innerHTML = '';
        jest.useRealTimers();
        jest.restoreAllMocks();
        jest.resetModules();
    });

    it('registers service worker lifecycle listeners', async () => {
        const addEventListener = jest.spyOn(self, 'addEventListener');
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;

        const background = await import('../src/background');

        expect(addEventListener).toHaveBeenCalledWith(
            'install',
            expect.any(Function)
        );
        expect(addEventListener).toHaveBeenCalledWith(
            'activate',
            expect.any(Function)
        );

        for (const [, listener] of addEventListener.mock.calls) {
            if (typeof listener === 'function') {
                listener(new Event('test'));
            }
        }

        expect(chrome.runtimeMessageListeners).toHaveLength(1);
        chrome.emitRuntimeMessage(
            {
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            },
            { tab: { id: 42 } }
        );
        chrome.emitRuntimeMessage(
            {
                source: 'react-devtools-extension',
                type: 'ignored'
            },
            { tab: { id: 99 } }
        );

        expect(background.hasDetectedReactInTab(42)).toBe(true);
        expect(background.hasDetectedReactInTab(99)).toBe(false);
        expect(chrome.action.setPopup).toHaveBeenCalledWith({
            popup: 'popups/enabled.html',
            tabId: 42
        });
        expect(chrome.action.setTitle).toHaveBeenCalledWith({
            tabId: 42,
            title: 'React DevTools - React detected'
        });
        expect(chrome.action.setIcon).toHaveBeenCalledWith({
            path: {
                '16': 'icons/16.png',
                '48': 'icons/48.png',
                '128': 'icons/128.png'
            },
            tabId: 42
        });
    });

    it('shows the disabled popup for a production build and the enabled one again after an upgrade', async () => {
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;
        await import('../src/background');
        const detected = (devtoolsEnabled: boolean) =>
            chrome.emitRuntimeMessage(
                {
                    devtoolsEnabled,
                    source: 'react-devtools-extension',
                    type: 'react-devtools:react-detected'
                },
                { tab: { id: 7 } }
            );

        detected(false);
        expect(chrome.action.setPopup).toHaveBeenLastCalledWith({
            popup: 'popups/disabled.html',
            tabId: 7
        });
        expect(chrome.action.setTitle).toHaveBeenLastCalledWith({
            tabId: 7,
            title: 'React DevTools - React detected, inspection unavailable'
        });
        detected(true);
        expect(chrome.action.setPopup).toHaveBeenLastCalledWith({
            popup: 'popups/enabled.html',
            tabId: 7
        });
    });

    it('relays only bounded RPC payloads and ignores spoofed ports', async () => {
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;
        await import('../src/background');
        const panel = createMockBackgroundPort('101');
        const page = createMockBackgroundPort('content-script', 101);
        chrome.connect(panel);
        chrome.connect(page);

        const deep: Record<string, unknown> = {};
        let cursor = deep;
        for (let index = 0; index < 200; index++) {
            cursor.next = {};
            cursor = cursor.next as Record<string, unknown>;
        }
        const hostile = JSON.parse('{"json":{"__proto__":{"polluted":true}}}');
        for (const payload of [
            'text',
            42,
            null,
            [1, 2],
            { event: '__react-devtools-extension-disconnect__' },
            { json: 1, extra: true },
            { json: () => undefined },
            { json: deep },
            hostile
        ]) {
            page.emitMessage(payload);
            panel.emitMessage(payload);
        }
        expect(panel.sentMessages).toEqual([]);
        expect(page.sentMessages).toEqual([]);

        page.emitMessage({ json: { t: 's' }, meta: { values: [] } });
        expect(panel.sentMessages).toHaveLength(1);

        const webPagePanel = createMockBackgroundPort('202');
        webPagePanel.sender = { tab: { id: 202 } };
        const pagePort202 = createMockBackgroundPort('content-script', 202);
        chrome.connect(webPagePanel);
        chrome.connect(pagePort202);
        webPagePanel.emitMessage({ json: 'from-a-web-page' });
        expect(pagePort202.sentMessages).toEqual([]);

        const foreign = createMockBackgroundPort('content-script', 303);
        foreign.sender = { id: 'another-extension', tab: { id: 303 } };
        const foreignPanel = createMockBackgroundPort('303');
        chrome.connect(foreign);
        chrome.connect(foreignPanel);
        foreignPanel.emitMessage({ json: 'x' });
        expect(foreign.sentMessages).toEqual([]);
    });

    it('relays background ports only within the same tab', async () => {
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;

        await import('../src/background');

        const tabOnePanelPort = createMockBackgroundPort('101');
        const tabOnePagePort = createMockBackgroundPort('content-script', 101);
        const tabTwoPanelPort = createMockBackgroundPort('202');
        const tabTwoPagePort = createMockBackgroundPort('content-script', 202);

        chrome.connect(tabOnePanelPort);
        chrome.connect(tabTwoPanelPort);
        chrome.connect(tabOnePagePort);
        chrome.connect(tabTwoPagePort);
        chrome.updateTab(101, { status: 'loading' });

        tabOnePanelPort.emitMessage({ json: { from: 'panel-101' } });
        tabOnePagePort.emitMessage({ json: { from: 'page-101' } });
        tabTwoPanelPort.emitMessage({ json: { from: 'panel-202' } });
        tabTwoPagePort.emitMessage({ json: { from: 'page-202' } });

        expect(tabOnePagePort.sentMessages).toEqual([
            { json: { from: 'panel-101' } }
        ]);
        expect(tabOnePanelPort.sentMessages).toEqual([
            { json: { from: 'page-101' } }
        ]);
        expect(tabTwoPagePort.sentMessages).toEqual([
            { json: { from: 'panel-202' } }
        ]);
        expect(tabTwoPanelPort.sentMessages).toEqual([
            { json: { from: 'page-202' } }
        ]);
    });

    it('isolates frames and retired documents and rejects a second live panel', async () => {
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;
        await import('../src/background');
        const panel = createMockBackgroundPort('101');
        const page = createMockBackgroundPort('content-script', 101);
        chrome.connect(panel);
        chrome.connect(page);
        const frame = createMockBackgroundPort('content-script', 101);
        frame.sender = { tab: { id: 101 }, frameId: 3 };
        chrome.connect(frame);
        frame.emitMessage({ json: 'foreign-frame' });
        panel.emitMessage({ json: 'top-only' });
        expect(page.sentMessages).toEqual([{ json: 'top-only' }]);
        expect(frame.sentMessages).toEqual([]);
        const next = createMockBackgroundPort('content-script', 101);
        chrome.connect(next);
        page.emitMessage({ json: 'retired-document' });
        next.emitMessage({ json: 'new-document' });
        expect(panel.sentMessages).toContainEqual({ json: 'new-document' });
        expect(panel.sentMessages).not.toContainEqual({
            json: 'retired-document'
        });
        const duplicate = createMockBackgroundPort('101');
        chrome.connect(duplicate);
        duplicate.emitMessage({ json: 'duplicate-panel' });
        expect(next.sentMessages).not.toContainEqual({
            json: 'duplicate-panel'
        });
        chrome.removeTab(101);
        next.emitMessage({ json: 'closed-tab' });
        expect(panel.sentMessages).not.toContainEqual({ json: 'closed-tab' });
    });

    it('cleans background tab state on disconnect, close, and navigation', async () => {
        const chrome = createMockBackgroundChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;

        const background = await import('../src/background');
        const panelPort = createMockBackgroundPort('101');
        const pagePort = createMockBackgroundPort('content-script', 101);

        chrome.connect(panelPort);
        chrome.connect(pagePort);
        expect(background.hasPortsForTab(101)).toBe(true);

        panelPort.disconnect();
        expect(background.hasPortsForTab(101)).toBe(true);

        pagePort.disconnect();
        expect(background.hasPortsForTab(101)).toBe(false);

        chrome.emitRuntimeMessage(
            {
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            },
            { tab: { id: 101 } }
        );
        expect(background.hasDetectedReactInTab(101)).toBe(true);

        chrome.removeTab(101);
        expect(background.hasDetectedReactInTab(101)).toBe(false);
        expect(chrome.action.setPopup).toHaveBeenLastCalledWith({
            popup: 'popups/not-found.html',
            tabId: 101
        });
        expect(chrome.action.setIcon).toHaveBeenLastCalledWith({
            path: {
                '16': 'icons/16-gray.png',
                '48': 'icons/48-gray.png',
                '128': 'icons/128-gray.png'
            },
            tabId: 101
        });

        chrome.emitRuntimeMessage(
            {
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            },
            { tab: { id: 202 } }
        );
        expect(background.hasDetectedReactInTab(202)).toBe(true);

        chrome.updateTab(202, { status: 'loading' });
        expect(background.hasDetectedReactInTab(202)).toBe(false);
    });

    it('announces the MAIN-world prepare script readiness', async () => {
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_prepare_ready__', onReady);

        await import('../src/content/prepare');

        expect(window).toHaveProperty('__REACT_DEVTOOLS_GLOBAL_HOOK__');
        expect(
            (
                window as Window & {
                    __REACT_DEVTOOLS_GLOBAL_HOOK__?: {
                        inject?: unknown;
                        supportsFiber?: unknown;
                    };
                }
            ).__REACT_DEVTOOLS_GLOBAL_HOOK__
        ).toEqual(
            expect.objectContaining({
                inject: expect.any(Function),
                supportsFiber: true
            })
        );
        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    mode: 'installed',
                    reason: undefined,
                    source: 'react-devtools-extension'
                }
            })
        );
    });

    it('installs a usable MAIN-world React hook before announcing readiness', async () => {
        const order: string[] = [];
        const onReady = jest.fn(() => {
            expect(window).toHaveProperty('__REACT_DEVTOOLS_GLOBAL_HOOK__');
            order.push('ready');
        });
        window.addEventListener('__react_devtools_prepare_ready__', onReady);

        await import('../src/content/prepare');

        const hook = (
            window as unknown as Window & {
                __REACT_DEVTOOLS_GLOBAL_HOOK__: {
                    emit: (event: string, payload: unknown) => void;
                    getFiberRoots: (rendererID: number) => Set<unknown>;
                    inject: (renderer: Record<string, unknown>) => number;
                    off: (
                        event: string,
                        listener: (payload: unknown) => void
                    ) => void;
                    on: (
                        event: string,
                        listener: (payload: unknown) => void
                    ) => void;
                    once: (
                        event: string,
                        listener: (payload: unknown) => void
                    ) => void;
                    onCommitFiberRoot: (
                        rendererID: number,
                        root: Record<string, unknown>,
                        priorityLevel?: unknown,
                        didError?: boolean
                    ) => void;
                    onCommitFiberUnmount: (
                        rendererID: number,
                        fiber: Record<string, unknown>
                    ) => void;
                    onPostCommitFiberRoot: (
                        rendererID: number,
                        root: Record<string, unknown>
                    ) => void;
                    sub: (
                        event: string,
                        listener: (payload: unknown) => void
                    ) => () => void;
                };
            }
        ).__REACT_DEVTOOLS_GLOBAL_HOOK__;
        const renderer = { rendererPackageName: 'react-dom' };
        const root = { current: {} };
        const fiber = { tag: 0 };
        const rendererListener = jest.fn();
        const attachedListener = jest.fn();
        const commitListener = jest.fn();
        const subscribedCommitListener = jest.fn();
        const onceCommitListener = jest.fn();
        const postCommitListener = jest.fn();
        const unmountListener = jest.fn();
        const removedListener = jest.fn();

        hook.on('renderer', rendererListener);
        hook.on('renderer-attached', attachedListener);
        hook.on('commit-fiber-root', commitListener);
        hook.once('commit-fiber-root', onceCommitListener);
        hook.on('post-commit-fiber-root', postCommitListener);
        hook.on('commit-fiber-unmount', unmountListener);
        hook.on('renderer', removedListener);
        hook.off('renderer', removedListener);

        const rendererID = hook.inject(renderer);
        const unsubscribe = hook.sub(
            'commit-fiber-root',
            subscribedCommitListener
        );
        hook.onCommitFiberRoot(rendererID, root, 'normal-priority', false);
        unsubscribe();
        hook.onCommitFiberRoot(rendererID, root);
        hook.onPostCommitFiberRoot(rendererID, root);
        hook.onCommitFiberUnmount(rendererID, fiber);
        hook.emit('post-commit-fiber-root', { rendererID, root });

        expect(order).toEqual(['ready']);
        expect(rendererID).toBe(1);
        expect(hook.getFiberRoots(rendererID).has(root)).toBe(true);
        expect(rendererListener).toHaveBeenCalledWith({
            id: rendererID,
            renderer
        });
        expect(attachedListener).not.toHaveBeenCalled();
        expect(commitListener).toHaveBeenCalledTimes(2);
        expect(subscribedCommitListener).toHaveBeenCalledTimes(1);
        expect(onceCommitListener).toHaveBeenCalledTimes(1);
        expect(postCommitListener).toHaveBeenCalledTimes(2);
        expect(unmountListener).toHaveBeenCalledWith({ fiber, rendererID });
        expect(removedListener).not.toHaveBeenCalled();
    });

    it('wraps an existing compatible MAIN-world React hook', async () => {
        const renderer = { rendererPackageName: 'react-dom' };
        const rendererInterfaces = new Map([[7, { renderer }]]);
        const existingHook = {
            emit: jest.fn(),
            getFiberRoots: jest.fn(() => new Set()),
            inject: jest.fn((_renderer: Record<string, unknown>) => 7),
            off: jest.fn(),
            on: jest.fn(),
            once: jest.fn(),
            onCommitFiberRoot: jest.fn(),
            onCommitFiberUnmount: jest.fn(),
            onPostCommitFiberRoot: jest.fn(),
            rendererInterfaces,
            renderers: new Map(),
            sub: jest.fn(),
            supportsFiber: true
        };
        Object.defineProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__', {
            configurable: true,
            enumerable: false,
            value: existingHook
        });
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_prepare_ready__', onReady);

        await import('../src/content/prepare');

        const hook = (
            window as unknown as Window & {
                __REACT_DEVTOOLS_GLOBAL_HOOK__: typeof existingHook;
            }
        ).__REACT_DEVTOOLS_GLOBAL_HOOK__;
        const root = { current: {} };
        const fiber = { tag: 0 };

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    mode: 'wrapped',
                    reason: undefined,
                    source: 'react-devtools-extension'
                }
            })
        );

        expect(hook.inject(renderer)).toBe(7);
        hook.onCommitFiberRoot(7, root, 'normal-priority', true);
        hook.onCommitFiberUnmount(7, fiber);
        hook.onPostCommitFiberRoot(7, root);

        expect(existingHook.inject).toHaveBeenCalledTimes(1);
        expect(existingHook.rendererInterfaces).toBe(rendererInterfaces);
        expect(existingHook.emit.mock.calls.map(([event]) => event)).toEqual([
            'commit-fiber-root',
            'commit-fiber-unmount',
            'post-commit-fiber-root'
        ]);
        expect(existingHook.emit).toHaveBeenCalledWith('commit-fiber-root', {
            didError: true,
            priorityLevel: 'normal-priority',
            rendererID: 7,
            root
        });
        expect(existingHook.emit).toHaveBeenCalledWith('commit-fiber-unmount', {
            fiber,
            rendererID: 7
        });
        expect(existingHook.emit).toHaveBeenCalledWith(
            'post-commit-fiber-root',
            { rendererID: 7, root }
        );
    });

    it('reports disabled mode when another incompatible hook is already present', async () => {
        Object.defineProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__', {
            configurable: true,
            enumerable: false,
            value: { supportsFiber: false }
        });
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_prepare_ready__', onReady);

        await import('../src/content/prepare');

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    mode: 'disabled',
                    reason: 'Existing __REACT_DEVTOOLS_GLOBAL_HOOK__ is not compatible with React Fiber devtools.',
                    source: 'react-devtools-extension'
                }
            })
        );
    });

    it('detects React when the MAIN-world hook has a registered renderer', async () => {
        const { hasDetectedReact } = await import('../src/content/detector');

        expect(
            hasDetectedReact({
                renderers: new Map([[1, { rendererPackageName: 'react-dom' }]]),
                supportsFiber: true
            })
        ).toBe(true);
        expect(
            hasDetectedReact({
                rendererInterfaces: new Map([
                    [1, { renderer: { rendererPackageName: 'react-dom' } }]
                ]),
                supportsFiber: true
            })
        ).toBe(true);
        expect(hasDetectedReact(undefined)).toBe(false);
        expect(
            hasDetectedReact({
                renderers: new Map(),
                supportsFiber: true
            })
        ).toBe(false);
        expect(
            hasDetectedReact({
                renderers: new Map([[1, {}]]),
                supportsFiber: false
            })
        ).toBe(false);
    });

    it('posts a MAIN-world React detection message after renderer registration', async () => {
        const postedMessages: unknown[] = [];
        jest.spyOn(window, 'postMessage').mockImplementation((message) => {
            postedMessages.push(message);
        });

        await import('../src/content/prepare');
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_detector_ready__', onReady);

        await import('../src/content/detector');

        const hook = (
            window as unknown as Window & {
                __REACT_DEVTOOLS_GLOBAL_HOOK__: {
                    inject: (renderer: Record<string, unknown>) => number;
                };
            }
        ).__REACT_DEVTOOLS_GLOBAL_HOOK__;

        expect(postedMessages).toEqual([]);

        hook.inject({ rendererPackageName: 'react-dom' });
        hook.inject({ rendererPackageName: 'react-dom' });

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    source: 'react-devtools-extension'
                }
            })
        );
        expect(postedMessages).toEqual([
            {
                devtoolsEnabled: true,
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            }
        ]);
    });

    it('reports a production-only page as disabled and upgrades when a development renderer registers', async () => {
        const postedMessages: unknown[] = [];
        jest.spyOn(window, 'postMessage').mockImplementation((message) => {
            postedMessages.push(message);
        });

        await import('../src/content/prepare');
        await import('../src/content/detector');

        const hook = (
            window as unknown as Window & {
                __REACT_DEVTOOLS_GLOBAL_HOOK__: {
                    inject: (renderer: Record<string, unknown>) => number;
                };
            }
        ).__REACT_DEVTOOLS_GLOBAL_HOOK__;

        hook.inject({ bundleType: 0, rendererPackageName: 'react-dom' });
        hook.inject({ bundleType: 0, rendererPackageName: 'react-dom' });
        hook.inject({ bundleType: 1, rendererPackageName: 'react-dom' });
        hook.inject({ bundleType: 1, rendererPackageName: 'react-dom' });

        expect(
            postedMessages.map(
                (message) =>
                    (message as { devtoolsEnabled: boolean }).devtoolsEnabled
            )
        ).toEqual([false, true]);
    });

    it('treats hooks without renderer details as enabled', async () => {
        const { isDevToolsEnabled } = await import('../src/content/detector');
        const hook = (renderers: unknown) => ({
            renderers,
            supportsFiber: true
        });

        expect(isDevToolsEnabled(undefined)).toBe(true);
        expect(isDevToolsEnabled(hook(new Map()))).toBe(true);
        expect(isDevToolsEnabled(hook(new Map([[1, { bundleType: 0 }]])))).toBe(
            false
        );
        expect(isDevToolsEnabled(hook(new Map([[1, 'odd']])))).toBe(true);
        expect(isDevToolsEnabled(hook({ 1: { bundleType: 0 } }))).toBe(false);
        expect(isDevToolsEnabled(hook([{ bundleType: 0 }]))).toBe(false);
        expect(isDevToolsEnabled(hook('x'))).toBe(true);
        expect(isDevToolsEnabled(hook({ 1: { bundleType: 0 }, 2: {} }))).toBe(
            true
        );
    });

    it('opens the isolated-world proxy relay and preserves React detection forwarding', async () => {
        const sentMessages: unknown[] = [];
        const postedMessages: unknown[] = [];
        const proxyPort = createMockBackgroundPort('content-script', 42);
        jest.spyOn(window, 'postMessage').mockImplementation((message) => {
            postedMessages.push(message);
        });
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome = {
            runtime: {
                connect: jest.fn(() => proxyPort),
                sendMessage(message: unknown) {
                    sentMessages.push(message);
                }
            }
        };
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_proxy_ready__', onReady);

        await import('../src/content/proxy');

        window.dispatchEvent(
            new MessageEvent('message', {
                source: window,
                data: {
                    source: 'react-devtools-extension',
                    type: 'react-devtools:react-detected'
                }
            })
        );
        window.dispatchEvent(
            new MessageEvent('message', {
                source: window,
                data: {
                    devtoolsEnabled: false,
                    source: 'react-devtools-extension',
                    type: 'react-devtools:react-detected'
                }
            })
        );
        window.dispatchEvent(
            new MessageEvent('message', {
                source: window,
                data: {
                    event: EXTENSION_RPC_EVENT_KEY,
                    payload: { json: { from: 'page' } },
                    source: EXTENSION_RPC_MESSAGE_SOURCE.SERVER_TO_PROXY
                }
            })
        );
        window.dispatchEvent(
            new MessageEvent('message', {
                source: window,
                data: {
                    event: EXTENSION_RPC_EVENT_KEY,
                    payload: { json: { ignored: true } },
                    source: EXTENSION_RPC_MESSAGE_SOURCE.PROXY_TO_SERVER
                }
            })
        );
        proxyPort.emitMessage({ json: { from: 'background' } });
        proxyPort.disconnect();
        proxyPort.emitMessage({ json: { ignored: 'after-disconnect' } });

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    didOpenProxyRelay: true,
                    source: 'react-devtools-extension'
                }
            })
        );
        expect(proxyPort.sentMessages).toEqual([{ json: { from: 'page' } }]);
        expect(postedMessages).toContainEqual({
            event: EXTENSION_RPC_EVENT_KEY,
            payload: { json: { from: 'background' } },
            source: EXTENSION_RPC_MESSAGE_SOURCE.PROXY_TO_SERVER
        });
        expect(sentMessages).toEqual([
            {
                devtoolsEnabled: true,
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            },
            {
                devtoolsEnabled: false,
                source: 'react-devtools-extension',
                type: 'react-devtools:react-detected'
            }
        ]);
    });

    it('announces when the isolated-world proxy relay cannot open without chrome runtime ports', async () => {
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome = {
            runtime: {
                sendMessage: jest.fn()
            }
        };
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_proxy_ready__', onReady);

        await import('../src/content/proxy');

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    didOpenProxyRelay: false,
                    source: 'react-devtools-extension'
                }
            })
        );
    });

    it('creates the DevTools panel once React is detected in the inspected window', async () => {
        jest.useFakeTimers();
        const chrome = createMockDevToolsChrome([false, true]);
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;
        const onReady = jest.fn();
        globalThis.addEventListener(
            '__react_devtools_devtools_page_ready__',
            onReady
        );

        const devtools = await import('../src/devtools-background');
        expect(chrome.panels.create).toHaveBeenCalledTimes(1);
        chrome.panels.create.mockClear();
        devtools.startDevToolsPanelDetection();

        expect(chrome.inspectedWindow.eval).toHaveBeenCalledTimes(1);
        expect(chrome.panels.create).not.toHaveBeenCalled();

        jest.advanceTimersByTime(250);

        expect(chrome.inspectedWindow.eval).toHaveBeenCalledTimes(2);
        expect(chrome.panels.create).toHaveBeenCalledWith(
            'React',
            '',
            'devtools-panel.html'
        );
        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    source: 'react-devtools-extension'
                }
            })
        );
    });

    it('stops polling the inspected window when React is not detected', async () => {
        jest.useFakeTimers();
        const chrome = createMockDevToolsChrome([false, false, false]);
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;

        const { DEFAULT_MAX_DETECTION_ATTEMPTS, startDevToolsPanelDetection } =
            await import('../src/devtools-background');
        chrome.panels.create.mockClear();
        startDevToolsPanelDetection();

        jest.advanceTimersByTime(250 * DEFAULT_MAX_DETECTION_ATTEMPTS);

        expect(chrome.inspectedWindow.eval).toHaveBeenCalledTimes(
            DEFAULT_MAX_DETECTION_ATTEMPTS
        );
        expect(chrome.panels.create).not.toHaveBeenCalled();
    });

    it('uses the native source API with zero-based lines only when available', async () => {
        document.body.innerHTML = '<div id="root"></div>';
        const host = createMockDevToolsPanelChrome();
        const openResource = jest.fn();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome = {
            ...host.api,
            devtools: { ...host.api.devtools, panels: { openResource } }
        };
        await import('../src/devtools-panel');
        const { createDevToolsSession } = jest.requireMock(
            '@devtools/core/browser'
        ) as { createDevToolsSession: jest.Mock };
        const options = createDevToolsSession.mock.calls.at(-1)![0];
        await options.openSource({
            fileName: 'http://localhost/app.tsx',
            lineNumber: 7,
            columnNumber: 2
        });
        expect(openResource).toHaveBeenCalledWith(
            'http://localhost/app.tsx',
            6
        );
        await expect(
            options.openSource({ fileName: '', lineNumber: 0 })
        ).rejects.toThrow('unavailable');
    });

    it('bootstraps the DevTools panel client and inspected-page user app', async () => {
        document.body.innerHTML = '<div id="root"></div>';
        const chrome = createMockDevToolsPanelChrome();
        (globalThis as typeof globalThis & { chrome?: unknown }).chrome =
            chrome.api;
        const onReady = jest.fn();
        globalThis.addEventListener('__react_devtools_panel_ready__', onReady);

        await import('../src/devtools-panel');
        const { mountDevToolsClient } = jest.requireMock(
            '@devtools/client'
        ) as {
            mountDevToolsClient: jest.Mock;
        };
        const { createDevToolsSession } = jest.requireMock(
            '@devtools/core/browser'
        ) as {
            createDevToolsSession: jest.Mock;
        };

        expect(chrome.scripting.executeScript).not.toHaveBeenCalled();
        expect(chrome.runtime.getURL).toHaveBeenCalledWith('user-app.js');
        expect(chrome.inspectedWindow.eval).toHaveBeenCalledWith(
            expect.stringContaining(
                'chrome-extension://react-devtools/user-app.js'
            ),
            // a callback, so Chrome does not hand back a rejecting promise
            expect.any(Function)
        );
        expect(chrome.inspectedWindow.eval).toHaveBeenCalledWith(
            expect.stringContaining('__react-devtools-user-app__'),
            expect.any(Function)
        );
        expect(mountDevToolsClient).toHaveBeenCalledWith(
            document.getElementById('root'),
            { session: expect.any(Object) }
        );
        expect(createDevToolsSession).toHaveBeenCalledWith({
            preset: 'extension'
        });
        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: {
                    didInjectProxy: false,
                    didInjectUserApp: true,
                    didMountClient: true,
                    didOpenRpcClient: true,
                    source: 'react-devtools-extension'
                }
            })
        );
    });

    it('announces the inspected-page user app readiness', async () => {
        const onReady = jest.fn();
        window.addEventListener('__react_devtools_user_app_ready__', onReady);

        await import('../src/content/user-app');

        expect(onReady).toHaveBeenCalledWith(
            expect.objectContaining({
                detail: expect.objectContaining({
                    didOpenRpcServer: true,
                    source: 'react-devtools-extension'
                })
            })
        );
    });

    it('serves React hook renderers, roots, components, and component state from the user app RPC server', async () => {
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } =
            await import('../src/content/user-app');

        const result = bootstrapUserAppRpcServer(target);
        const serverFunctions = createRpcServer.mock.calls.at(-1)?.[0];

        expect(result).toEqual({
            didOpenRpcServer: true,
            hookMode: 'wrapped',
            rendererCount: 1,
            rootCount: 1,
            setInspectMode: expect.any(Function),
            subscribeInspectMode: expect.any(Function),
            dispose: expect.any(Function)
        });
        expect(createRpcServer).toHaveBeenLastCalledWith(serverFunctions, {
            channel: expect.any(Object),
            options: { timeout: 5000 },
            onDisconnect: expect.any(Function)
        });
        expect(serverFunctions.handshake({ clientId: 'panel' })).toMatchObject({
            capabilities: {
                roots: true,
                components: true,
                componentState: true
            },
            serverId: 'react-devtools-extension-user-app',
            state: {
                componentState: {},
                components: [expect.objectContaining({ displayName: 'App' })],
                renderers: [
                    expect.objectContaining({
                        id: 1,
                        packageName: 'react-dom',
                        targetId: 'top',
                        version: '19.1.1'
                    })
                ],
                roots: [
                    expect.objectContaining({
                        id: 'react-root:1',
                        targetId: 'top'
                    })
                ]
            }
        });
        expect(
            serverFunctions.getComponents({ rootId: 'react-root:1' })
        ).toEqual({
            components: [
                expect.objectContaining({
                    displayName: 'App',
                    id: expect.stringMatching(/^c:[0-9a-f-]{36}:[0-9a-z]+$/),
                    rootId: 'react-root:1',
                    type: 'function'
                })
            ]
        });
        expect(
            serverFunctions.getComponentState({
                componentId: serverFunctions.getComponents({
                    rootId: 'react-root:1'
                }).components[0].id,
                rootId: 'react-root:1'
            })
        ).toMatchObject({
            componentId: serverFunctions.getComponents({
                rootId: 'react-root:1'
            }).components[0].id,
            rootId: 'react-root:1',
            sections: [
                {
                    fields: [{ name: 'title', value: 'Home' }],
                    name: 'props'
                },
                {
                    fields: [{ name: 'Hook 0 (state)', value: 1 }],
                    name: 'hooks'
                }
            ]
        });
        result.dispose?.();
    });
    it('coalesces commit bursts, preserves root metadata, lazily reads values, and stops on native disconnect', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const on = jest.spyOn(hook, 'on');
        const off = jest.spyOn(hook, 'off');
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('@devtools/core').ReactFiberRoot;
        const readValue = jest.fn(() => 'on-demand');
        Object.defineProperty(root.current.child!.memoizedProps!, 'callback', {
            enumerable: true,
            get: readValue
        });
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } =
            await import('../src/content/user-app');
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const options = createRpcServer.mock.calls.at(-1)![1];
        const publish = createRpcServer.mock.results.at(-1)!.value.broadcast
            .notifySessionUpdated as jest.Mock;
        expect(on).not.toHaveBeenCalled();
        const initial = functions.handshake({ clientId: 'panel' });
        expect(on).toHaveBeenCalledTimes(4);
        for (let count = 0; count < 20; count++)
            hook.emit('commit-fiber-root', { rendererID: 1, root });
        hook.emit('post-commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(publish).toHaveBeenCalledTimes(1);
        expect(publish.mock.calls[0][0]).toMatchObject({
            baseRevision: initial.revision,
            sessionId: 'panel',
            streamId: initial.streamId,
            patch: {
                roots: [
                    expect.objectContaining({ rendererId: 1, commitCount: 20 })
                ]
            }
        });
        expect(publish.mock.calls[0][0].patch).not.toHaveProperty(
            'componentState'
        );
        expect(readValue).not.toHaveBeenCalled();
        functions.getComponentState({
            componentId: functions.getComponents({ rootId: 'react-root:1' })
                .components[0].id,
            rootId: 'react-root:1'
        });
        expect(readValue).not.toHaveBeenCalled();
        expect(
            functions.getComponentState({
                componentId: functions.getComponents({ rootId: 'react-root:1' })
                    .components[0].id,
                rootId: 'wrong-root'
            })
        ).toBeUndefined();
        options.onDisconnect();
        expect(off).toHaveBeenCalledTimes(4);
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(100);
        expect(publish).toHaveBeenCalledTimes(1);
        expect(jest.getTimerCount()).toBe(0);
        const fresh = functions.handshake({ clientId: 'new-panel' });
        expect(fresh.streamId).not.toBe(initial.streamId);
        expect(() => functions.getSessionSnapshot(initial)).toThrow(
            'no longer active'
        );
        functions.disconnectSession(fresh);
        expect(off).toHaveBeenCalledTimes(8);
        result.dispose?.();
    });
    it('keeps a root when a child unmounts and removes it only for an actual root unmount', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } =
            await import('../src/content/user-app');
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const initial = functions.handshake({ clientId: 'panel' });
        const root = [
            ...hook.getFiberRoots(1)
        ][0] as import('@devtools/core').ReactFiberRoot;
        hook.emit('renderer', { id: 1, renderer: {} });
        hook.emit('commit-fiber-unmount', {
            rendererID: 1,
            fiber: root.current.child
        });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toHaveLength(
            1
        );
        functions.selectRoot('react-root:1');
        functions.selectComponent(
            functions.getComponents({ rootId: 'react-root:1' }).components[0].id
        );
        root.current.memoizedState = { element: null };
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([]);
        expect(
            functions.getSessionSnapshot(initial).state.selectedRootId
        ).toBeNull();
        expect(
            functions.getSessionSnapshot(initial).state.selectedComponentId
        ).toBeNull();
        hook.emit('commit-fiber-root', { rendererID: 1, root });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([]);
        result.dispose?.();
    });
    it('preserves multiple renderer links through later commits and post-commit refresh', async () => {
        jest.useFakeTimers();
        const target = createMockUserAppWindow();
        const hook = createMockReactHook();
        target.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
        const { createRpcServer } = jest.requireMock('@devtools/kit') as {
            createRpcServer: jest.Mock;
        };
        const { bootstrapUserAppRpcServer } =
            await import('../src/content/user-app');
        const result = bootstrapUserAppRpcServer(target);
        const functions = createRpcServer.mock.calls.at(-1)![0];
        const initial = functions.handshake({ clientId: 'panel' });
        const first = [...hook.getFiberRoots(1)][0];
        const second = [...createMockReactHook().getFiberRoots(1)][0];
        hook.renderers.set(2, {
            bundleType: 1,
            rendererPackageName: 'react-dom',
            version: '19.1.1'
        });
        hook.emit('renderer', { id: 2 });
        hook.emit('commit-fiber-root', { rendererID: 2, root: second });
        hook.emit('post-commit-fiber-root', { rendererID: 1, root: first });
        jest.advanceTimersByTime(16);
        expect(functions.getSessionSnapshot(initial).state.roots).toEqual([
            expect.objectContaining({ id: 'react-root:1', rendererId: 1 }),
            expect.objectContaining({ id: 'react-root:2', rendererId: 2 })
        ]);
        result.dispose?.();
    });
});

function createMockDevToolsChrome(detectionResults: boolean[]) {
    const inspectedWindow = {
        eval: jest.fn(
            (_expression: string, callback: (result: unknown) => void) => {
                callback(detectionResults.shift() ?? false);
            }
        )
    };
    const panels = {
        create: jest.fn()
    };

    return {
        api: {
            devtools: {
                inspectedWindow,
                panels
            }
        },
        inspectedWindow,
        panels
    };
}

function createMockDevToolsPanelChrome() {
    const inspectedWindow = {
        eval: jest.fn(),
        tabId: 42
    };
    const runtime = {
        getURL: jest.fn(
            (path: string) => `chrome-extension://react-devtools/${path}`
        )
    };
    const scripting = {
        executeScript: jest.fn()
    };

    return {
        api: {
            devtools: {
                inspectedWindow
            },
            runtime,
            scripting
        },
        inspectedWindow,
        runtime,
        scripting
    };
}

function createMockUserAppWindow() {
    return {
        addEventListener: jest.fn(),
        postMessage: jest.fn(),
        removeEventListener: jest.fn()
    } as unknown as Window & {
        __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
    };
}

function createMockReactHook() {
    const { ReactFiberTag } = jest.requireActual(
        '@devtools/core'
    ) as typeof import('@devtools/core');
    function App() {}
    function basicStateReducer() {}

    const hostRoot = createMockFiber({
        tag: ReactFiberTag.HostRoot,
        type: null
    });
    const app = createMockFiber({
        memoizedProps: { title: 'Home' },
        memoizedState: {
            memoizedState: 1,
            next: null,
            queue: { lastRenderedReducer: basicStateReducer }
        },
        returnFiber: hostRoot,
        tag: ReactFiberTag.FunctionComponent,
        type: App
    });
    hostRoot.child = app;

    const root = {
        current: hostRoot,
        identifierPrefix: 'test'
    };
    const listeners = new Map<string, Set<(payload: unknown) => void>>();

    return {
        emit(event: string, payload: unknown) {
            for (const listener of listeners.get(event) ?? []) {
                listener(payload);
            }
        },
        getFiberRoots(rendererId: number) {
            return rendererId === 1 ? new Set([root]) : new Set();
        },
        inject: jest.fn(() => 1),
        off(event: string, listener: (payload: unknown) => void) {
            listeners.get(event)?.delete(listener);
        },
        on(event: string, listener: (payload: unknown) => void) {
            let eventListeners = listeners.get(event);

            if (!eventListeners) {
                eventListeners = new Set();
                listeners.set(event, eventListeners);
            }

            eventListeners.add(listener);
        },
        once: jest.fn(),
        onCommitFiberRoot: jest.fn(),
        onCommitFiberUnmount: jest.fn(),
        onPostCommitFiberRoot: jest.fn(),
        rendererInterfaces: new Map([[1, { renderer: {} }]]),
        renderers: new Map([
            [
                1,
                {
                    bundleType: 1,
                    rendererPackageName: 'react-dom',
                    version: '19.1.1'
                }
            ]
        ]),
        sub: jest.fn(),
        supportsFiber: true
    };
}

function createMockFiber({
    memoizedProps = null,
    memoizedState = null,
    returnFiber = null,
    tag,
    type
}: {
    memoizedProps?: unknown;
    memoizedState?: unknown;
    returnFiber?: null | Record<string, unknown>;
    tag: number;
    type: unknown;
}): Record<string, unknown> {
    return {
        alternate: null,
        child: null,
        elementType: type,
        flags: 0,
        index: 0,
        key: null,
        memoizedProps,
        memoizedState,
        mode: 0,
        pendingProps: null,
        return: returnFiber,
        sibling: null,
        stateNode: null,
        tag,
        type
    };
}

interface MockBackgroundPort {
    disconnect(): void;
    emitMessage(message: unknown): void;
    name: string;
    onDisconnect: MockExtensionEvent<() => void>;
    onMessage: MockExtensionEvent<(message: unknown) => void>;
    postMessage(message: unknown): void;
    sender?: unknown;
    sentMessages: unknown[];
}

interface MockExtensionEvent<Handler extends (...args: never[]) => void> {
    addListener(handler: Handler): void;
    removeListener(handler: Handler): void;
}

function createMockBackgroundChrome() {
    const runtimeMessageListeners: Array<
        (message: unknown, sender?: unknown) => void
    > = [];
    const connectListeners: Array<(port: MockBackgroundPort) => void> = [];
    const removedListeners: Array<(tabId: number) => void> = [];
    const updatedListeners: Array<
        (tabId: number, changeInfo?: unknown) => void
    > = [];
    const action = {
        setIcon: jest.fn(),
        setPopup: jest.fn(),
        setTitle: jest.fn()
    };

    return {
        action,
        api: {
            action,
            runtime: {
                id: 'react-devtools',
                onConnect: {
                    addListener(listener: (port: MockBackgroundPort) => void) {
                        connectListeners.push(listener);
                    }
                },
                onMessage: {
                    addListener(
                        listener: (message: unknown, sender?: unknown) => void
                    ) {
                        runtimeMessageListeners.push(listener);
                    }
                }
            },
            tabs: {
                onRemoved: {
                    addListener(listener: (tabId: number) => void) {
                        removedListeners.push(listener);
                    }
                },
                onUpdated: {
                    addListener(
                        listener: (tabId: number, changeInfo?: unknown) => void
                    ) {
                        updatedListeners.push(listener);
                    }
                }
            }
        },
        connect(port: MockBackgroundPort) {
            for (const listener of connectListeners) {
                listener(port);
            }
        },
        emitRuntimeMessage(message: unknown, sender?: unknown) {
            for (const listener of runtimeMessageListeners) {
                listener(message, sender);
            }
        },
        removeTab(tabId: number) {
            for (const listener of removedListeners) {
                listener(tabId);
            }
        },
        runtimeMessageListeners,
        updateTab(tabId: number, changeInfo?: unknown) {
            for (const listener of updatedListeners) {
                listener(tabId, changeInfo);
            }
        }
    };
}

function createMockBackgroundPort(
    name: string,
    tabId?: number
): MockBackgroundPort {
    const messageListeners = new Set<(message: unknown) => void>();
    const disconnectListeners = new Set<() => void>();
    const port: MockBackgroundPort = {
        disconnect() {
            for (const listener of disconnectListeners) {
                listener();
            }
        },
        emitMessage(message) {
            for (const listener of messageListeners) {
                listener(message);
            }
        },
        name,
        onDisconnect: {
            addListener(listener) {
                disconnectListeners.add(listener);
            },
            removeListener(listener) {
                disconnectListeners.delete(listener);
            }
        },
        onMessage: {
            addListener(listener) {
                messageListeners.add(listener);
            },
            removeListener(listener) {
                messageListeners.delete(listener);
            }
        },
        postMessage(message) {
            port.sentMessages.push(message);
        },
        sentMessages: []
    };

    if (tabId !== undefined) {
        port.sender = { tab: { id: tabId } };
    }

    return port;
}
