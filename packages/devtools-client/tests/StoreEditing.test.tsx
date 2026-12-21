import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type {
    CustomInspectorEditRequest,
    DevToolsSession,
    DevToolsSessionSnapshot
} from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { getEditableKind, parseEditedValue } from '../src/applet/utils/edit';
import { StoresPage } from '../src/pages/stores';
import { DevToolsSessionProvider } from '../src/session';

const inspector = {
    id: 'nekuta-stores',
    label: 'Nekuta Stores',
    stateFilterPlaceholder: 'Filter state',
    tree: [{ id: 'cart', label: 'cart' }],
    treeFilterPlaceholder: 'Filter stores'
};

function renderStores({
    edit = jest.fn(
        async (
            request: CustomInspectorEditRequest
        ): Promise<
            ReturnType<NonNullable<DevToolsSession['editCustomInspectorState']>>
        > => ({
            inspectorId: request.inspectorId,
            nodeId: request.nodeId,
            ok: true
        })
    ),
    tree = async () => ({
        inspectorId: 'nekuta-stores',
        rootNodes: [{ id: 'cart', label: 'cart' }]
    })
}: {
    edit?: jest.Mock;
    tree?: () => Promise<unknown>;
} = {}) {
    const snapshot: DevToolsSessionSnapshot = {
        capabilities: {
            componentState: true,
            components: true,
            edit: false,
            execute: false,
            highlight: true,
            inspect: true,
            roots: true,
            stores: true
        },
        sessionId: 's',
        state: {
            ...createInitialDevToolsCoreState(),
            customInspectors: [inspector]
        },
        status: 'connected'
    };
    const session = {
        connect: async () => {},
        dispose: () => {},
        editCustomInspectorState: edit,
        getSnapshot: () => snapshot,
        inspectCustomInspectorState: async () => ({
            inspectorId: 'nekuta-stores',
            nodeId: 'cart',
            state: {
                getters: [{ editable: false, key: 'total', value: 6 }],
                state: [
                    { editable: true, key: 'items', value: 3 },
                    { editable: true, key: 'owner', value: 'ann' },
                    { editable: true, key: 'open', value: true }
                ]
            }
        }),
        inspectCustomInspectorTree: tree,
        subscribe: () => () => {}
    } as unknown as DevToolsSession;

    render(
        <MemoryRouter>
            <DevToolsSessionProvider session={session}>
                <StoresPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );

    return { edit };
}

async function startEditing(key: string) {
    const row = (await screen.findByText(key)).parentElement!;

    fireEvent.mouseEnter(row);
    fireEvent.click(within(row).getAllByRole('button')[0]!);
    fireEvent.click(await screen.findByText('Edit Value'));
}

function within(element: HTMLElement) {
    return {
        getAllByRole: (role: string) =>
            Array.from(element.querySelectorAll(`[role="${role}"], ${role}`))
    } as { getAllByRole: (role: string) => HTMLElement[] };
}

describe('edit value parsing', () => {
    it('reads text as the kind the field already has', () => {
        expect(parseEditedValue('number', '4.5')).toEqual({
            ok: true,
            value: 4.5
        });
        expect(parseEditedValue('number', '')).toEqual({ ok: false });
        expect(parseEditedValue('number', 'abc')).toEqual({ ok: false });
        expect(parseEditedValue('boolean', 'true')).toEqual({
            ok: true,
            value: true
        });
        expect(parseEditedValue('boolean', 'yes')).toEqual({ ok: false });
        expect(parseEditedValue('string', ' hi ')).toEqual({
            ok: true,
            value: ' hi '
        });
        expect(parseEditedValue('null', '{"a":1}')).toEqual({
            ok: true,
            value: { a: 1 }
        });
        expect(parseEditedValue('null', '{')).toEqual({ ok: false });
    });

    it('only edits primitive values', () => {
        expect(getEditableKind(1)).toBe('number');
        expect(getEditableKind(null)).toBe('null');
        expect(getEditableKind({})).toBeUndefined();
        expect(getEditableKind(undefined)).toBeUndefined();
    });
});

describe('Stores editing and lifecycle', () => {
    it('shows a truthful empty state when the page has no stores', async () => {
        renderStores({
            tree: async () => ({ inspectorId: 'nekuta-stores', rootNodes: [] })
        });

        expect(
            await screen.findByText(/Nothing is registered yet/)
        ).toBeInTheDocument();
    });

    it('says the page could not be read when the request fails', async () => {
        renderStores({
            tree: async () => {
                throw new Error('page gone');
            }
        });

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not read the page: page gone'
        );
    });

    it('edits a number in place and sends the plugin path to the page', async () => {
        const { edit } = renderStores();

        await startEditing('items');
        const input = await screen.findByDisplayValue('3');

        fireEvent.change(input, { target: { value: '8' } });
        fireEvent.keyDown(input, { key: 'Enter' });

        await waitFor(() =>
            expect(edit).toHaveBeenCalledWith({
                inspectorId: 'nekuta-stores',
                nodeId: 'cart',
                path: ['state', 0, 'value'],
                state: { value: 8 }
            })
        );
        await waitFor(() =>
            expect(screen.queryByDisplayValue('8')).not.toBeInTheDocument()
        );
    });

    it('keeps the editor open and shows the page error when an edit is refused', async () => {
        const edit = jest.fn(async () => ({
            error: 'State entry items is read-only',
            ok: false as const
        }));

        renderStores({ edit });
        await startEditing('items');
        const input = await screen.findByDisplayValue('3');

        fireEvent.change(input, { target: { value: '9' } });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'State entry items is read-only'
        );
        expect(screen.getByDisplayValue('9')).toBeInTheDocument();
    });

    it('does not send text that is not a number, and Escape cancels', async () => {
        const { edit } = renderStores();

        await startEditing('items');
        const input = await screen.findByDisplayValue('3');

        fireEvent.change(input, { target: { value: 'many' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        act(() => {});

        expect(edit).not.toHaveBeenCalled();
        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() =>
            expect(screen.queryByDisplayValue('many')).not.toBeInTheDocument()
        );
    });

    it('offers no edit for read-only getters', async () => {
        renderStores();

        const row = (await screen.findByText('total')).parentElement!;

        fireEvent.mouseEnter(row);
        const buttons = row.querySelectorAll('button');

        if (buttons[0]) fireEvent.click(buttons[0]);

        expect(screen.queryByText('Edit Value')).not.toBeInTheDocument();
    });
});
