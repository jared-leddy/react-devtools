import { useCallback, useEffect, useState } from 'react';
import type {
    CustomInspectorEditRequest,
    CustomInspectorEditResponse,
    CustomInspectorRecord
} from '@devtools/core/browser';
import type { CustomInspectorNode, InspectorState } from '@devtools/kit';
import { useDevToolsSession, useDevToolsSessionSnapshot } from '../../session';

export type CustomInspectorTreeStatus =
    /** The page answered. */
    | 'ready'
    /** Waiting for the first answer from the page. */
    | 'loading'
    /** The page could not read the tree; the registered record is shown. */
    | 'error'
    /** No connected page that can answer; the registered record is shown. */
    | 'static';

export interface CustomInspectorTreeResult {
    error?: string;
    status: CustomInspectorTreeStatus;
    tree: CustomInspectorNode[];
}

/**
 * The tree of a custom inspector. With a connected page it is requested from
 * the plugin's own callback and requested again when the page reports an
 * inspector change; otherwise the record registered in the session is shown.
 * `status` tells the view which lifecycle state to describe.
 */
export function useCustomInspectorTree(
    inspector: CustomInspectorRecord
): CustomInspectorTreeResult {
    const session = useDevToolsSession();
    const snapshot = useDevToolsSessionSnapshot();
    const revision = snapshot?.state?.inspectorRevision;
    const remote =
        snapshot?.status === 'connected' && snapshot.capabilities?.stores;
    const [loaded, setLoaded] = useState<{
        error?: string;
        id: string;
        tree?: CustomInspectorNode[];
    }>();
    const inspectCustomInspectorTree = session?.inspectCustomInspectorTree;

    useEffect(() => {
        if (!remote || !inspectCustomInspectorTree) return undefined;
        let current = true;

        inspectCustomInspectorTree
            .call(session, { inspectorId: inspector.id })
            .then((response) => {
                if (current && response)
                    setLoaded({
                        id: inspector.id,
                        tree: response.rootNodes
                    });
            })
            .catch((error: unknown) => {
                if (current)
                    setLoaded((previous) => ({
                        error:
                            error instanceof Error
                                ? error.message
                                : 'Could not read the inspector',
                        id: inspector.id,
                        tree:
                            previous?.id === inspector.id
                                ? previous.tree
                                : undefined
                    }));
            });

        return () => {
            current = false;
        };
    }, [inspectCustomInspectorTree, inspector.id, remote, revision, session]);

    if (!remote || !inspectCustomInspectorTree)
        return { status: 'static', tree: inspector.tree ?? [] };
    if (loaded?.id !== inspector.id)
        return { status: 'loading', tree: inspector.tree ?? [] };
    if (loaded.error)
        return {
            error: loaded.error,
            status: 'error',
            tree: loaded.tree ?? inspector.tree ?? []
        };
    return { status: 'ready', tree: loaded.tree ?? [] };
}

/** The state of one node of a custom inspector, fetched like the tree. */
export function useCustomInspectorNodeState(
    inspector: CustomInspectorRecord,
    nodeId: string
): InspectorState | undefined {
    const session = useDevToolsSession();
    const snapshot = useDevToolsSessionSnapshot();
    const revision = snapshot?.state?.inspectorRevision;
    const remote =
        snapshot?.status === 'connected' && snapshot.capabilities?.stores;
    const [loaded, setLoaded] = useState<{
        id: string;
        nodeId: string;
        state: InspectorState;
    }>();
    const inspectCustomInspectorState = session?.inspectCustomInspectorState;

    useEffect(() => {
        if (!remote || !inspectCustomInspectorState || !nodeId)
            return undefined;
        let current = true;

        inspectCustomInspectorState
            .call(session, { inspectorId: inspector.id, nodeId })
            .then((response) => {
                if (current && response)
                    setLoaded({
                        id: inspector.id,
                        nodeId,
                        state: response.state
                    });
            })
            .catch(() => {});

        return () => {
            current = false;
        };
    }, [
        inspectCustomInspectorState,
        inspector.id,
        nodeId,
        remote,
        revision,
        session
    ]);

    return remote && loaded?.id === inspector.id && loaded.nodeId === nodeId
        ? loaded.state
        : inspector.state;
}

/**
 * Sends an edit to the page. The page checks it and answers with a result, so
 * a refusal reaches the caller as `{ ok: false, error }` instead of a silent no-op.
 */
export function useEditCustomInspectorState(
    inspector: CustomInspectorRecord
): (
    request: Omit<CustomInspectorEditRequest, 'inspectorId'>
) => Promise<CustomInspectorEditResponse> {
    const session = useDevToolsSession();

    return useCallback(
        async (request) => {
            if (!session?.editCustomInspectorState)
                return { error: 'Editing is unavailable', ok: false };
            try {
                return await session.editCustomInspectorState({
                    ...request,
                    inspectorId: inspector.id
                });
            } catch (error) {
                return {
                    error:
                        error instanceof Error ? error.message : 'Edit failed',
                    ok: false
                };
            }
        },
        [inspector.id, session]
    );
}

/** Whether the page can take edits for custom inspectors right now. */
export function useCanEditCustomInspector(): boolean {
    const session = useDevToolsSession();
    const snapshot = useDevToolsSessionSnapshot();

    return Boolean(
        session?.editCustomInspectorState &&
        snapshot?.status === 'connected' &&
        snapshot.capabilities?.stores
    );
}
