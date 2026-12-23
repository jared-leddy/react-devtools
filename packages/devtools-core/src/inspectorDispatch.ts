import {
    editCustomInspectorState,
    sendCustomInspectorState,
    sendCustomInspectorTree
} from '@devtools/kit';
import type { DevToolsCoreServerFunctions } from './rpc.js';
import type { DevToolsCoreStateStore } from './state.js';
import type { CustomInspectorEditRequest } from './types.js';

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const READ_ONLY_CATEGORIES = new Set(['actions', 'getters']);
const MAX_ID_LENGTH = 512;
const MAX_PATH_LENGTH = 32;
const MAX_VALUE_DEPTH = 20;

type InspectorDispatch = Pick<
    DevToolsCoreServerFunctions,
    'editInspectorState' | 'sendInspectorState' | 'sendInspectorTree'
>;

/**
 * Serves custom inspector reads and edits by calling the page's plugin
 * callbacks, rather than returning records cached in the store.
 *
 * Every request names an inspector the session knows. Edits are checked before
 * they reach the plugin: the path may not touch prototypes, read-only
 * categories (getters, actions) or entries marked `editable: false`, and the
 * value must be plain data. The plugin still owns what an edit means.
 */
export function createInspectorDispatch(
    store: DevToolsCoreStateStore
): InspectorDispatch {
    const requireInspector = (inspectorId: unknown): string => {
        const id = requireString(inspectorId, 'inspector id');

        if (!store.getState().customInspectors.some((item) => item.id === id)) {
            throw new Error(`Unknown inspector: ${id}`);
        }

        return id;
    };

    return {
        async editInspectorState(request) {
            try {
                const edit = validateEditRequest(request);

                requireInspector(edit.inspectorId);
                await assertEditable(edit);
                await editCustomInspectorState(edit);
                store.touchInspectors();

                return {
                    inspectorId: edit.inspectorId,
                    nodeId: edit.nodeId,
                    ok: true
                };
            } catch (error) {
                return {
                    error:
                        error instanceof Error
                            ? error.message
                            : 'Inspector edit failed',
                    ok: false
                };
            }
        },
        async sendInspectorState(request) {
            const inspectorId = requireInspector(request.inspectorId);
            const nodeId = requireString(request.nodeId, 'node id');
            const response = await sendCustomInspectorState(
                inspectorId,
                nodeId
            );

            if (
                response.inspectorId !== inspectorId ||
                response.nodeId !== nodeId
            ) {
                throw new Error('Invalid inspector state response');
            }

            return response;
        },
        async sendInspectorTree(request) {
            const inspectorId = requireInspector(request.inspectorId);
            const response = await sendCustomInspectorTree(
                inspectorId,
                typeof request.filter === 'string' ? request.filter : undefined
            );

            if (
                response.inspectorId !== inspectorId ||
                !Array.isArray(response.rootNodes)
            ) {
                throw new Error('Invalid inspector tree response');
            }

            return response;
        }
    };
}

async function assertEditable(edit: CustomInspectorEditRequest): Promise<void> {
    const [category, indexOrKey] = edit.path;

    if (typeof category !== 'string') {
        throw new Error('Edit path must start with a state category');
    }

    if (READ_ONLY_CATEGORIES.has(category)) {
        throw new Error(`${category} are read-only`);
    }

    const { state } = await sendCustomInspectorState(
        edit.inspectorId,
        edit.nodeId
    );
    const entries = Object.hasOwn(state, category)
        ? state[category]
        : undefined;

    if (!entries) {
        throw new Error(`Unknown state category: ${category}`);
    }

    if (indexOrKey === undefined) {
        throw new Error('Edit path must name an entry');
    }

    const entry =
        typeof indexOrKey === 'number'
            ? entries[indexOrKey]
            : entries.find((item) => item.key === indexOrKey);

    if (!entry) {
        throw new Error(`Unknown state entry: ${String(indexOrKey)}`);
    }

    if (entry.editable === false) {
        throw new Error(`State entry ${entry.key} is read-only`);
    }
}

function validateEditRequest(
    request: CustomInspectorEditRequest
): CustomInspectorEditRequest {
    if (!isRecord(request)) {
        throw new Error('Invalid edit request');
    }

    const inspectorId = requireString(request.inspectorId, 'inspector id');
    const nodeId = requireString(request.nodeId, 'node id');

    if (
        !Array.isArray(request.path) ||
        request.path.length === 0 ||
        request.path.length > MAX_PATH_LENGTH
    ) {
        throw new Error('Invalid edit path');
    }

    for (const segment of request.path) {
        const valid =
            typeof segment === 'string'
                ? !FORBIDDEN_SEGMENTS.has(segment)
                : Number.isSafeInteger(segment) && segment >= 0;

        if (!valid) {
            throw new Error('Invalid edit path');
        }
    }

    if (!isRecord(request.state)) {
        throw new Error('Invalid edit payload');
    }

    const { newKey, remove, value } = request.state;

    if (
        newKey !== undefined &&
        newKey !== null &&
        (typeof newKey !== 'string' || FORBIDDEN_SEGMENTS.has(newKey))
    ) {
        throw new Error('Invalid edit key');
    }

    if (remove !== undefined && typeof remove !== 'boolean') {
        throw new Error('Invalid edit payload');
    }

    assertPlainData(value, 0);

    return {
        inspectorId,
        nodeId,
        path: [...request.path],
        state: { newKey, remove, value },
        type: typeof request.type === 'string' ? request.type : undefined
    };
}

function assertPlainData(value: unknown, depth: number): void {
    if (depth > MAX_VALUE_DEPTH) {
        throw new Error('Edit value is too deeply nested');
    }

    if (value === null || value === undefined) {
        return;
    }

    switch (typeof value) {
        case 'boolean':
        case 'string':
            return;
        case 'number':
            if (!Number.isFinite(value)) {
                throw new Error('Edit value must be finite');
            }

            return;
        case 'object':
            break;
        default:
            throw new Error('Edit value must be plain data');
    }

    if (Array.isArray(value)) {
        for (const item of value) {
            assertPlainData(item, depth + 1);
        }

        return;
    }

    const prototype = Object.getPrototypeOf(value);

    if (prototype !== Object.prototype && prototype !== null) {
        throw new Error('Edit value must be plain data');
    }

    for (const key of Object.keys(value)) {
        if (FORBIDDEN_SEGMENTS.has(key)) {
            throw new Error('Edit value uses a forbidden key');
        }

        assertPlainData(
            Object.getOwnPropertyDescriptor(value, key)?.value,
            depth + 1
        );
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function requireString(value: unknown, label: string): string {
    if (
        typeof value !== 'string' ||
        value.length === 0 ||
        value.length > MAX_ID_LENGTH
    ) {
        throw new Error(`Invalid ${label}`);
    }

    return value;
}
