import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type {
    CustomInspectorRecord,
    DevToolsSession,
    DevToolsSessionSnapshot
} from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import {
    useCustomInspectorNodeState,
    useCustomInspectorTree,
    useEditCustomInspectorState
} from '../src/applet/composables/custom-inspector-data';
import { DevToolsSessionProvider } from '../src/session';

const inspector: CustomInspectorRecord = {
    id: 'stores',
    label: 'Stores',
    state: { state: [{ key: 'cached', value: 'old' }] },
    tree: [{ id: 'cached', label: 'cached' }]
};

function createSession(
    overrides: Partial<DevToolsSession> = {},
    stores = true
) {
    let snapshot: DevToolsSessionSnapshot = {
        capabilities: {
            componentState: true,
            components: true,
            edit: false,
            execute: false,
            highlight: true,
            inspect: true,
            roots: true,
            stores
        },
        sessionId: 's',
        state: {
            ...createInitialDevToolsCoreState(),
            customInspectors: [inspector]
        },
        status: 'connected'
    };
    const listeners = new Set<() => void>();
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        subscribe(listener) {
            listeners.add(listener);

            return () => listeners.delete(listener);
        },
        ...overrides
    };

    return {
        bump() {
            snapshot = {
                ...snapshot,
                state: {
                    ...snapshot.state!,
                    inspectorRevision: snapshot.state!.inspectorRevision + 1
                }
            };
            listeners.forEach((listener) => listener());
        },
        session
    };
}

function wrapper(session: DevToolsSession) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            <DevToolsSessionProvider session={session}>
                {children}
            </DevToolsSessionProvider>
        );
    };
}

describe('custom inspector data', () => {
    it('shows the registered record until the page answers, then the page tree', async () => {
        const inspectCustomInspectorTree = jest.fn(async () => ({
            inspectorId: 'stores',
            rootNodes: [{ id: 'live', label: 'live' }]
        }));
        const { session } = createSession({ inspectCustomInspectorTree });
        const { result } = renderHook(() => useCustomInspectorTree(inspector), {
            wrapper: wrapper(session)
        });

        expect(result.current).toEqual({
            status: 'loading',
            tree: inspector.tree
        });
        await waitFor(() =>
            expect(result.current).toEqual({
                status: 'ready',
                tree: [{ id: 'live', label: 'live' }]
            })
        );
    });

    it('requests the tree and node state again when the inspector revision changes', async () => {
        let count = 1;
        const inspectCustomInspectorState = jest.fn(async () => ({
            inspectorId: 'stores',
            nodeId: 'a',
            state: { state: [{ key: 'count', value: count }] }
        }));
        const { bump, session } = createSession({
            inspectCustomInspectorState
        });
        const { result } = renderHook(
            () => useCustomInspectorNodeState(inspector, 'a'),
            { wrapper: wrapper(session) }
        );

        await waitFor(() => expect(result.current?.state?.[0]?.value).toBe(1));
        count = 2;
        act(() => bump());
        await waitFor(() => expect(result.current?.state?.[0]?.value).toBe(2));
    });

    it('keeps the registered record without the stores capability or on errors', async () => {
        const inspectCustomInspectorTree = jest.fn(async () => {
            throw new Error('page gone');
        });
        const withoutCapability = createSession(
            { inspectCustomInspectorTree },
            false
        );
        const first = renderHook(() => useCustomInspectorTree(inspector), {
            wrapper: wrapper(withoutCapability.session)
        });

        expect(first.result.current).toEqual({
            status: 'static',
            tree: inspector.tree
        });
        expect(inspectCustomInspectorTree).not.toHaveBeenCalled();

        const failing = createSession({ inspectCustomInspectorTree });
        const second = renderHook(() => useCustomInspectorTree(inspector), {
            wrapper: wrapper(failing.session)
        });

        await waitFor(() =>
            expect(second.result.current).toEqual({
                error: 'page gone',
                status: 'error',
                tree: inspector.tree
            })
        );
    });

    it('does not request state without a selected node', () => {
        const inspectCustomInspectorState = jest.fn();
        const { session } = createSession({ inspectCustomInspectorState });
        const { result } = renderHook(
            () => useCustomInspectorNodeState(inspector, ''),
            { wrapper: wrapper(session) }
        );

        expect(inspectCustomInspectorState).not.toHaveBeenCalled();
        expect(result.current).toBe(inspector.state);
    });

    it('returns the page result for an edit and an error when the page cannot edit', async () => {
        const editCustomInspectorState = jest.fn(async (request) => ({
            inspectorId: request.inspectorId,
            nodeId: request.nodeId,
            ok: true as const
        }));
        const { session } = createSession({ editCustomInspectorState });
        const { result } = renderHook(
            () => useEditCustomInspectorState(inspector),
            {
                wrapper: wrapper(session)
            }
        );
        const request = {
            nodeId: 'a',
            path: ['state', 0],
            state: { value: 3 }
        };

        await expect(result.current(request)).resolves.toEqual({
            inspectorId: 'stores',
            nodeId: 'a',
            ok: true
        });
        expect(editCustomInspectorState).toHaveBeenCalledWith({
            ...request,
            inspectorId: 'stores'
        });

        const unsupported = renderHook(
            () => useEditCustomInspectorState(inspector),
            { wrapper: wrapper(createSession().session) }
        );

        await expect(unsupported.result.current(request)).resolves.toEqual({
            error: 'Editing is unavailable',
            ok: false
        });

        const throwing = renderHook(
            () => useEditCustomInspectorState(inspector),
            {
                wrapper: wrapper(
                    createSession({
                        editCustomInspectorState: async () => {
                            throw new Error('Inspector unavailable');
                        }
                    }).session
                )
            }
        );

        await expect(throwing.result.current(request)).resolves.toEqual({
            error: 'Inspector unavailable',
            ok: false
        });
    });
});
