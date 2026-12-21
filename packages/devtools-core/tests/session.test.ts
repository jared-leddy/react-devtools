import {
    createDevToolsSession,
    createDevToolsCoreStateStore,
    createDevToolsCoreServer,
    createDevToolsCoreServerFunctions,
    type RpcChannel
} from '../src/index.js';
import { DEVTOOLS_PROTOCOL_VERSION } from '../src/session.js';
import { createRpcServer } from '@devtools/kit';
import { createDevToolsUpdatePublisher } from '../src/updates.js';
import type {
    DevToolsCoreClientFunctions,
    DevToolsCoreServerFunctions
} from '../src/index.js';
import { createDevToolsSessionRelay } from '../src/sessionRelay.js';

function channels(): [RpcChannel, RpcChannel, Set<(data: unknown) => void>] {
    const left = new Set<(data: unknown) => void>();
    const right = new Set<(data: unknown) => void>();
    return [
        {
            on: (fn) => {
                left.add(fn);
            },
            off: (fn) => {
                left.delete(fn);
            },
            post: (data) => {
                right.forEach((fn) => fn(data));
            }
        },
        {
            on: (fn) => {
                right.add(fn);
            },
            off: (fn) => {
                right.delete(fn);
            },
            post: (data) => {
                left.forEach((fn) => fn(data));
            }
        },
        left
    ];
}

describe('backend-confirmed sessions', () => {
    it('clears obsolete values on disconnect and automatically negotiates a fresh snapshot', async () => {
        const [channel, backend, listeners] = channels();
        const store = createDevToolsCoreStateStore();
        store.setRoots([{ id: 'old-document' }]);
        const server = createDevToolsCoreServer({ channel: backend, store });
        let disconnected: (() => void) | undefined;
        const session = createDevToolsSession({
            channel: {
                ...channel,
                subscribeDisconnect(fn) {
                    disconnected = fn;
                    return () => {
                        disconnected = undefined;
                    };
                }
            },
            reconnectMs: 10
        });
        try {
            await session.connect();
            expect(session.getSnapshot().state?.roots[0].id).toBe(
                'old-document'
            );
            const delivered = new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(
                    () => reject(Error('Fresh snapshot missing')),
                    1000
                );
                const unsubscribe = session.subscribe(() => {
                    if (
                        session.getSnapshot().status === 'connected' &&
                        session.getSnapshot().state?.roots[0]?.id ===
                            'new-document'
                    ) {
                        clearTimeout(timeout);
                        unsubscribe();
                        resolve();
                    }
                });
            });
            disconnected?.();
            expect(session.getSnapshot()).toMatchObject({
                status: 'disconnected'
            });
            expect(session.getSnapshot().state).toBeUndefined();
            expect(listeners.size).toBe(0);
            store.setRoots([{ id: 'new-document' }]);
            await delivered;
        } finally {
            session.dispose();
            server.dispose();
        }
        expect(listeners.size).toBe(0);
        expect(disconnected).toBeUndefined();
    });
    it.each([0, -1, NaN, Infinity])(
        'rejects invalid reconnect delay %s',
        (reconnectMs) => {
            expect(() => createDevToolsSession({ reconnectMs })).toThrow(
                'positive'
            );
        }
    );
    it('uses distinct session identities when clients reuse the same display alias', async () => {
        const [channel, backend] = channels();
        const store = createDevToolsCoreStateStore();
        const server = createDevToolsCoreServer({ channel: backend, store });
        const first = createDevToolsSession({
            channel,
            clientId: 'same-alias'
        });
        const second = createDevToolsSession({
            channel,
            clientId: 'same-alias'
        });
        try {
            expect(first.getSnapshot().sessionId).not.toBe(
                second.getSnapshot().sessionId
            );
            await first.connect();
            await second.connect();
            first.dispose();
            store.setRoots([{ id: 'still-active' }]);
            await new Promise((resolve) => setTimeout(resolve, 25));
            expect(second.getSnapshot()).toMatchObject({
                status: 'connected',
                state: { roots: [{ id: 'still-active' }] }
            });
        } finally {
            first.dispose();
            second.dispose();
            server.dispose();
        }
    });
    it.each([0, -1, Infinity, NaN])(
        'rejects invalid timeout %s before allocating a transport',
        (timeoutMs) => {
            expect(() => createDevToolsSession({ timeoutMs })).toThrow(
                'positive finite'
            );
        }
    );
    it('disposes an in-flight handshake and settles without late connected state', async () => {
        const [client, , listeners] = channels();
        const session = createDevToolsSession({ channel: client });
        const connecting = session.connect();
        session.dispose();
        await connecting;
        expect(session.getSnapshot().status).toBe('disconnected');
        expect(listeners.size).toBe(0);
    });
    it('invalidates an in-flight handshake on transport disconnect', async () => {
        const [client, backend] = channels();
        let disconnect: (() => void) | undefined;
        const server = createDevToolsCoreServer({ channel: backend });
        const onDisconnect = jest.fn();
        const session = createDevToolsSession({
            channel: {
                ...client,
                subscribeDisconnect(listener) {
                    disconnect = listener;
                    return () => {
                        disconnect = undefined;
                    };
                }
            },
            onDisconnect
        });
        const connecting = session.connect();
        disconnect?.();
        await connecting;
        expect(session.getSnapshot().status).toBe('disconnected');
        expect(onDisconnect).toHaveBeenCalledTimes(1);
        session.dispose();
        server.dispose();
    });
    it('relays a borrowed host session without claiming unsupported inspector operations or owning the host', async () => {
        const [hostClient, hostBackend] = channels();
        const store = createDevToolsCoreStateStore();
        const backend = createDevToolsCoreServer({
            channel: hostBackend,
            store
        });
        const host = createDevToolsSession({
            channel: hostClient,
            clientId: 'host'
        });
        const [frameClient, frameBackend] = channels();
        const relay = createDevToolsSessionRelay(host, frameBackend);
        const frame = createDevToolsSession({
            channel: frameClient,
            clientId: 'frame'
        });
        await frame.connect();
        expect(frame.getSnapshot()).toMatchObject({
            status: 'connected',
            capabilities: { components: true }
        });
        await new Promise<void>((resolve, reject) => {
            let unsubscribe = () => {};
            const timeout = setTimeout(() => {
                unsubscribe();
                reject(
                    new Error('Borrowed host root update was not delivered')
                );
            }, 1000);
            unsubscribe = frame.subscribe(() => {
                if (frame.getSnapshot().state?.roots[0]?.id === 'host-root') {
                    clearTimeout(timeout);
                    unsubscribe();
                    resolve();
                }
            });
            store.setRoots([{ id: 'host-root' }]);
        });
        expect(frame.getSnapshot().state?.roots[0].id).toBe('host-root');
        relay.dispose();
        expect(host.getSnapshot().status).toBe('connected');
        frame.dispose();
        host.dispose();
        backend.dispose();
    });
    it('delivers the initial snapshot, capabilities and live updates through one idempotent connection', async () => {
        const [client, backend, listeners] = channels();
        const store = createDevToolsCoreStateStore();
        store.setRoots([{ id: 'actual-root' }]);
        const server = createDevToolsCoreServer({ channel: backend, store });
        const session = createDevToolsSession({
            channel: client,
            clientId: 'panel'
        });
        const listener = jest.fn();
        const off = session.subscribe(listener);
        expect(session.getSnapshot().status).toBe('waiting');
        const connecting = session.connect();
        expect(session.connect()).toBe(connecting);
        await connecting;
        expect(session.getSnapshot()).toMatchObject({
            status: 'connected',
            sessionId: expect.any(String),
            capabilities: { edit: false, execute: false, stores: false },
            state: { roots: [{ id: 'actual-root' }] }
        });
        store.setRoots([{ id: 'updated-root' }]);
        await new Promise((resolve) => setTimeout(resolve, 25));
        expect(session.getSnapshot().state?.roots[0].id).toBe('updated-root');
        off();
        const calls = listener.mock.calls.length;
        session.dispose();
        session.dispose();
        await session.connect();
        session.subscribe(listener)();
        expect(listener).toHaveBeenCalledTimes(calls);
        expect(listeners.size).toBe(0);
        expect(session.getSnapshot().status).toBe('disconnected');
        server.dispose();
    });

    it('serves inspector reads and edits only once the backend advertises stores', async () => {
        const [client, backend] = channels();
        const store = createDevToolsCoreStateStore();
        const unavailable = createDevToolsSession({ channel: client });
        const server = createDevToolsCoreServer({ channel: backend, store });

        await unavailable.connect();
        await expect(
            unavailable.inspectCustomInspectorTree?.({ inspectorId: 'a' })
        ).rejects.toThrow('Inspector unavailable');
        unavailable.dispose();
        server.dispose();

        const [secondClient, secondBackend] = channels();
        const updates = createDevToolsUpdatePublisher({
            store,
            publish: () => {}
        });
        const functions = createDevToolsCoreServerFunctions(
            store,
            'stores-backend',
            updates
        );
        const stores = createRpcServer<
            DevToolsCoreClientFunctions,
            DevToolsCoreServerFunctions
        >(
            {
                ...functions,
                editInspectorState: (request) => ({
                    inspectorId: request.inspectorId,
                    nodeId: request.nodeId,
                    ok: true
                }),
                handshake: (request) => {
                    const response = functions.handshake(request);

                    return {
                        ...response,
                        capabilities: {
                            ...response.capabilities,
                            stores: true
                        }
                    };
                },
                sendInspectorState: (request) => ({
                    ...request,
                    state: { state: [{ key: 'count', value: 1 }] }
                }),
                sendInspectorTree: (request) => ({
                    inspectorId:
                        request.inspectorId === 'liar'
                            ? 'other'
                            : request.inspectorId,
                    rootNodes: [{ id: 'n', label: 'n' }]
                })
            },
            { channel: secondBackend }
        );
        const session = createDevToolsSession({ channel: secondClient });

        await session.connect();
        await expect(
            session.inspectCustomInspectorTree?.({ inspectorId: 'a' })
        ).resolves.toEqual({
            inspectorId: 'a',
            rootNodes: [{ id: 'n', label: 'n' }]
        });
        await expect(
            session.inspectCustomInspectorTree?.({ inspectorId: 'liar' })
        ).rejects.toThrow();
        await expect(
            session.inspectCustomInspectorState?.({
                inspectorId: 'a',
                nodeId: 'n'
            })
        ).resolves.toMatchObject({ nodeId: 'n' });
        await expect(
            session.editCustomInspectorState?.({
                inspectorId: 'a',
                nodeId: 'n',
                path: ['state', 0],
                state: { value: 2 }
            })
        ).resolves.toEqual({ inspectorId: 'a', nodeId: 'n', ok: true });
        session.dispose();
        stores.dispose();
        updates.dispose();
    });

    it('runs page actions only once the backend advertises execute', async () => {
        const [client, backend] = channels();
        const store = createDevToolsCoreStateStore();
        const server = createDevToolsCoreServer({ channel: backend, store });
        const unavailable = createDevToolsSession({ channel: client });

        await unavailable.connect();
        await expect(unavailable.runCommand?.('x')).resolves.toEqual({
            error: 'Page actions unavailable',
            ok: false
        });
        await expect(unavailable.clearTimeline?.()).resolves.toEqual({
            error: 'Page actions unavailable',
            ok: false
        });
        await expect(
            unavailable.setTimelineRecording?.(false)
        ).resolves.toEqual({
            error: 'Page actions unavailable',
            ok: false
        });
        unavailable.dispose();
        server.dispose();

        const [secondClient, secondBackend] = channels();
        const updates = createDevToolsUpdatePublisher({
            store,
            publish: () => {}
        });
        const functions = createDevToolsCoreServerFunctions(
            store,
            'actions-backend',
            updates
        );
        const actions = createRpcServer<
            DevToolsCoreClientFunctions,
            DevToolsCoreServerFunctions
        >(
            {
                ...functions,
                handshake: (request) => {
                    const response = functions.handshake(request);

                    return {
                        ...response,
                        capabilities: {
                            ...response.capabilities,
                            execute: true
                        }
                    };
                },
                clearTimeline: () => ({ ok: true }),
                setTimelineRecording: () => ({ ok: true }),
                navigateApp: (request) =>
                    request.to.startsWith('/')
                        ? { ok: true }
                        : { error: 'in-app only', ok: false },
                runCommand: () => {
                    throw new Error('exploded');
                }
            },
            { channel: secondBackend }
        );
        const session = createDevToolsSession({ channel: secondClient });

        await session.connect();
        await expect(session.navigateApp?.({ to: '/a' })).resolves.toEqual({
            ok: true
        });
        await expect(session.navigateApp?.({ to: 'x' })).resolves.toEqual({
            error: 'in-app only',
            ok: false
        });
        await expect(session.runCommand?.('c')).resolves.toMatchObject({
            ok: false
        });
        await expect(session.clearTimeline?.()).resolves.toEqual({ ok: true });
        await expect(session.setTimelineRecording?.(false)).resolves.toEqual({
            ok: true
        });
        session.dispose();
        actions.dispose();
        updates.dispose();
    });

    it.each(['mismatch', 'rejection', 'missing-capability'])(
        'never connects on %s',
        async (mode) => {
            const [client, backend] = channels();
            const functions = createDevToolsCoreServerFunctions(
                createDevToolsCoreStateStore()
            );
            createRpcServer(
                {
                    ...functions,
                    handshake: (request: { clientId: string }) => {
                        if (mode === 'rejection')
                            throw new Error('Backend rejected');
                        const response = functions.handshake({
                            clientId: request.clientId
                        });
                        return {
                            ...response,
                            protocolVersion:
                                mode === 'mismatch'
                                    ? DEVTOOLS_PROTOCOL_VERSION + 1
                                    : DEVTOOLS_PROTOCOL_VERSION,
                            capabilities:
                                mode === 'missing-capability'
                                    ? undefined
                                    : response.capabilities
                        };
                    }
                },
                { channel: backend }
            );
            const session = createDevToolsSession({ channel: client });
            await session.connect();
            expect(session.getSnapshot()).toMatchObject({ status: 'error' });
            expect(session.getSnapshot().state).toBeUndefined();
            session.dispose();
        }
    );

    it('times out an absent backend and ignores responses after disposal', async () => {
        const [client, , listeners] = channels();
        const session = createDevToolsSession({
            channel: client,
            timeoutMs: 5
        });
        await session.connect();
        expect(session.getSnapshot()).toMatchObject({
            status: 'error',
            error: 'DevTools handshake timed out'
        });
        expect(listeners.size).toBe(0);
        session.dispose();
    });

    it('rejects unsupported protocol requests before marking the store connected', () => {
        const store = createDevToolsCoreStateStore();
        expect(() =>
            createDevToolsCoreServerFunctions(store).handshake({
                clientId: 'bad',
                protocolVersion: 99
            })
        ).toThrow('Unsupported');
        expect(store.getState().transportStatus).not.toBe('connected');
    });
});

it('gates page actions by backend capabilities and routes enabled actions without substituting state', async () => {
    const [channel, backend] = channels();
    const store = createDevToolsCoreStateStore();
    const { createDevToolsUpdatePublisher } = await import('../src/updates.js');
    const updates = createDevToolsUpdatePublisher({ store, publish() {} });
    const functions = createDevToolsCoreServerFunctions(
        store,
        'actions-test',
        updates
    );
    const highlight = jest.fn(functions.highlightComponent);
    const scroll = jest.fn(() => true);
    const clear = jest.fn(functions.clearHighlight);
    const inspectMode = jest.fn(functions.setInspectMode);
    const server = createRpcServer<
        import('../src/rpc.js').DevToolsCoreClientFunctions,
        import('../src/rpc.js').DevToolsCoreServerFunctions
    >(
        {
            ...functions,
            handshake(request: Parameters<typeof functions.handshake>[0]) {
                const response = functions.handshake(request);
                return {
                    ...response,
                    capabilities: {
                        ...response.capabilities,
                        highlight: true,
                        inspect: true
                    }
                };
            },
            highlightComponent: highlight,
            scrollToComponent: scroll,
            clearHighlight: clear,
            setInspectMode: inspectMode
        },
        { channel: backend }
    );
    const openSource = jest.fn(async () => {});
    const session = createDevToolsSession({ channel, openSource });
    const request = { rootId: 'root', componentId: 'card' };
    await expect(session.highlightComponent!(request)).rejects.toThrow(
        'unavailable'
    );
    await session.connect();
    await session.highlightComponent!(request);
    await session.clearHighlight!();
    await session.setInspectMode!(true);
    expect(await session.scrollToComponent!(request)).toBe(true);
    expect(highlight).toHaveBeenCalledWith(request);
    expect(scroll).toHaveBeenCalledWith(request);
    expect(clear).toHaveBeenCalled();
    expect(inspectMode).toHaveBeenCalledWith(true);
    await session.openSource!({
        fileName: '/app.tsx',
        lineNumber: 2,
        columnNumber: 1
    });
    expect(openSource).toHaveBeenCalled();
    session.dispose();
    server.dispose();
    updates.dispose();
    await expect(session.setInspectMode!(true)).rejects.toThrow('unavailable');
});

it('forwards supported borrowed-session page actions and cancels only owned picker work', async () => {
    const [channel, backend] = channels();
    const store = createDevToolsCoreStateStore();
    store.setTransportStatus('connected');
    const setInspectMode = jest.fn(async () => {});
    const clearHighlight = jest.fn(async () => {});
    const highlightComponent = jest.fn(async () => {});
    const scrollToComponent = jest.fn(async () => true);
    const dispose = jest.fn();
    const host: import('../src/session.js').DevToolsSession = {
        getSnapshot: () => ({
            sessionId: 'host',
            serverId: 'backend',
            status: 'connected',
            state: store.getState(),
            capabilities: {
                roots: true,
                components: true,
                componentState: false,
                highlight: true,
                inspect: true,
                edit: false,
                execute: false,
                stores: false
            }
        }),
        subscribe: () => () => {},
        connect: async () => {},
        dispose,
        setInspectMode,
        clearHighlight,
        highlightComponent,
        scrollToComponent
    };
    const relay = createDevToolsSessionRelay(host, backend);
    const session = createDevToolsSession({ channel });
    await session.connect();
    expect(session.getSnapshot().capabilities).toMatchObject({
        highlight: true,
        inspect: true
    });
    await session.highlightComponent!({ componentId: 'card', rootId: 'root' });
    await session.clearHighlight!();
    expect(
        await session.scrollToComponent!({
            componentId: 'card',
            rootId: 'root'
        })
    ).toBe(true);
    await session.setInspectMode!(true);
    relay.dispose();
    expect(setInspectMode).toHaveBeenLastCalledWith(false);
    expect(dispose).not.toHaveBeenCalled();
    session.dispose();
});
