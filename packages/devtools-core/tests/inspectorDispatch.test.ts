import type * as Kit from '@devtools/kit';
import type { createInspectorDispatch as CreateInspectorDispatch } from '../src/inspectorDispatch.js';
import type { DevToolsCoreStateStore } from '../src/state.js';
import type { connectPagePlugins as ConnectPagePlugins } from '../src/pluginBridge.js';

interface Fixture {
    dispatch: ReturnType<typeof CreateInspectorDispatch>;
    edits: unknown[];
    kit: typeof Kit;
    store: DevToolsCoreStateStore;
    values: { count: number };
}

function setup(): Fixture {
    let fixture: Fixture | undefined;

    jest.isolateModules(() => {
        const kit = jest.requireActual<typeof Kit>('@devtools/kit');
        const state = jest.requireActual<{
            createDevToolsCoreStateStore: () => DevToolsCoreStateStore;
        }>('../src/state.js');
        const bridge = jest.requireActual<{
            connectPagePlugins: typeof ConnectPagePlugins;
        }>('../src/pluginBridge.js');
        const dispatchModule = jest.requireActual<{
            createInspectorDispatch: typeof CreateInspectorDispatch;
        }>('../src/inspectorDispatch.js');

        kit.resetDevToolsPluginRegistry();
        const store = state.createDevToolsCoreStateStore();
        const edits: unknown[] = [];
        const values = { count: 1 };

        kit.setupDevToolsPlugin({ id: 'plug', label: 'Plug' }, (api) => {
            api.addInspector({ id: 'stores', label: 'Stores' });
            api.on.getInspectorTree('stores', () => [
                { id: 'counter', label: 'counter' }
            ]);
            api.on.getInspectorState('stores', ({ nodeId }) => ({
                inspectorId: 'stores',
                nodeId,
                state: {
                    getters: [{ key: 'double', value: values.count * 2 }],
                    state: [
                        { key: 'count', value: values.count },
                        { editable: false, key: 'frozen', value: 1 }
                    ]
                }
            }));
            api.on.editInspectorState('stores', (payload) => {
                edits.push(payload);
                values.count = Number(payload.state.value);
            });
        });
        bridge.connectPagePlugins(store);
        fixture = {
            dispatch: dispatchModule.createInspectorDispatch(store),
            edits,
            kit,
            store,
            values
        };
    });

    return fixture!;
}

const edit = (path: Array<number | string>, value: unknown = 5) => ({
    inspectorId: 'stores',
    nodeId: 'counter',
    path,
    state: { value }
});

describe('inspector dispatch', () => {
    it('reads the tree and state from the page callbacks, not cached records', async () => {
        const { dispatch, values } = setup();

        await expect(
            dispatch.sendInspectorTree({ inspectorId: 'stores' })
        ).resolves.toEqual({
            inspectorId: 'stores',
            rootNodes: [{ id: 'counter', label: 'counter' }]
        });

        values.count = 7;
        const response = await dispatch.sendInspectorState({
            inspectorId: 'stores',
            nodeId: 'counter'
        });

        expect(response.state.state?.[0]?.value).toBe(7);
    });

    it('rejects reads for unknown inspectors and malformed ids', async () => {
        const { dispatch } = setup();

        await expect(
            dispatch.sendInspectorTree({ inspectorId: 'missing' })
        ).rejects.toThrow('Unknown inspector');
        await expect(
            dispatch.sendInspectorState({ inspectorId: 'stores', nodeId: '' })
        ).rejects.toThrow('Invalid node id');
    });

    it('applies an edit through the plugin and bumps the inspector revision', async () => {
        const { dispatch, edits, store, values } = setup();
        const before = store.getState().inspectorRevision;

        await expect(
            dispatch.editInspectorState(edit(['state', 0, 'value'], 9))
        ).resolves.toEqual({
            inspectorId: 'stores',
            nodeId: 'counter',
            ok: true
        });

        expect(edits).toHaveLength(1);
        expect(values.count).toBe(9);
        expect(store.getState().inspectorRevision).toBe(before + 1);
    });

    it.each([
        ['getters stay read-only', ['getters', 0, 'value'], 'read-only'],
        ['entries marked read-only', ['state', 'frozen'], 'read-only'],
        [
            'prototype segments',
            ['state', '__proto__', 'x'],
            'Invalid edit path'
        ],
        ['constructor segments', ['constructor'], 'Invalid edit path'],
        ['unknown categories', ['nope', 0], 'Unknown state category'],
        ['unknown entries', ['state', 9], 'Unknown state entry'],
        ['empty paths', [], 'Invalid edit path'],
        ['negative indexes', ['state', -1], 'Invalid edit path'],
        ['non-string categories', [0, 0], 'start with a state category']
    ])('refuses %s', async (_label, path, message) => {
        const { dispatch, edits } = setup();
        const response = await dispatch.editInspectorState(
            edit(path as Array<number | string>)
        );

        expect(response).toEqual({
            error: expect.stringContaining(message),
            ok: false
        });
        expect(edits).toHaveLength(0);
    });

    it.each([
        ['functions', () => 1],
        ['symbols', Symbol('x')],
        ['class instances', new Date()],
        ['non-finite numbers', Infinity],
        ['forbidden keys', JSON.parse('{"__proto__":{"polluted":true}}')],
        [
            'deep nesting',
            (() => {
                let value: unknown = 1;
                for (let index = 0; index < 30; index += 1) value = { value };
                return value;
            })()
        ]
    ])('refuses %s as an edit value', async (_label, value) => {
        const { dispatch, edits } = setup();
        const response = await dispatch.editInspectorState(
            edit(['state', 0, 'value'], value)
        );

        expect(response.ok).toBe(false);
        expect(edits).toHaveLength(0);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('refuses edits for unknown inspectors and malformed requests', async () => {
        const { dispatch } = setup();

        await expect(
            dispatch.editInspectorState({
                ...edit(['state', 0]),
                inspectorId: 'missing'
            })
        ).resolves.toEqual({
            error: 'Unknown inspector: missing',
            ok: false
        });
        await expect(
            dispatch.editInspectorState(
                null as unknown as Parameters<
                    typeof dispatch.editInspectorState
                >[0]
            )
        ).resolves.toMatchObject({ ok: false });
    });

    it('reports a plugin failure as an error response', async () => {
        const { dispatch, kit } = setup();

        kit.setupDevToolsPlugin({ id: 'ro', label: 'Read only' }, (api) => {
            api.addInspector({ id: 'ro-inspector', label: 'RO' });
            api.on.getInspectorState('ro-inspector', ({ nodeId }) => ({
                inspectorId: 'ro-inspector',
                nodeId,
                state: { state: [{ key: 'a', value: 1 }] }
            }));
        });
        await new Promise((resolve) => setTimeout(resolve, 0));

        await expect(
            dispatch.editInspectorState({
                inspectorId: 'ro-inspector',
                nodeId: 'n',
                path: ['state', 0],
                state: { value: 2 }
            })
        ).resolves.toEqual({
            error: 'Inspector ro-inspector does not accept edits',
            ok: false
        });
    });
});
