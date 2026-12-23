import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { StoresPage } from '../src/pages/stores';
import {
    isStoresInspector,
    toInspectorStateGroups,
    toInspectorTreeNodes
} from '../src/applet/utils/inspector';
import { getBuiltinTab } from '../src/constants/tab';
import { DevToolsSessionProvider } from '../src/session';

const inspector = {
    id: 'nekuta-stores',
    label: 'Nekuta Stores',
    noSelectionText: 'Select a store',
    state: {
        getters: [],
        state: [
            { editable: true, key: 'items', value: 3 },
            { editable: true, key: 'owner', value: 'ann' }
        ]
    },
    stateFilterPlaceholder: 'Filter state',
    tree: [
        { id: 'cart', label: 'cart', tags: [{ label: 'store' }] },
        { id: 'user', label: 'user' }
    ],
    treeFilterPlaceholder: 'Filter stores'
};

function renderPage(patch: Record<string, unknown> = {}) {
    const snapshot = {
        sessionId: 's',
        state: {
            ...createInitialDevToolsCoreState(),
            customInspectors: [inspector],
            timelineEvents: [
                { layerId: 'nekuta-actions', time: 1000, title: 'cart/add' },
                { layerId: 'other', time: 1000, title: 'nope' }
            ],
            timelineLayers: [
                { id: 'nekuta-actions', label: 'Nekuta actions' },
                { id: 'other', label: 'Other' }
            ],
            ...patch
        },
        status: 'connected' as const
    };
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        subscribe: () => () => {}
    };
    return render(
        <MemoryRouter>
            <DevToolsSessionProvider session={session}>
                <StoresPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('stores inspector utils', () => {
    it('recognises the stores inspector ids', () => {
        expect(isStoresInspector({ id: 'stores' })).toBe(true);
        expect(isStoresInspector({ id: 'nekuta-stores' })).toBe(true);
        expect(isStoresInspector({ id: 'router-inspector' })).toBe(false);
    });

    it('converts nodes and drops empty state groups', () => {
        expect(toInspectorTreeNodes(inspector.tree)[0]).toMatchObject({
            id: 'cart',
            name: 'cart',
            tags: ['store']
        });
        expect(Object.keys(toInspectorStateGroups(inspector.state))).toEqual([
            'state'
        ]);
    });

    it('shows the Stores tab only when a stores inspector exists', () => {
        const names = (tabs: ReturnType<typeof getBuiltinTab>) =>
            tabs.flatMap(([, items]) => items.map((tab) => tab.name));
        expect(
            names(
                getBuiltinTab(false, false, [
                    {
                        category: 'modules',
                        icon: '',
                        name: 'nekuta-stores',
                        order: 0,
                        path: 'x',
                        title: 'Nekuta Stores'
                    }
                ])
            )
        ).toContain('stores');
        expect(names(getBuiltinTab(false, false, []))).not.toContain('stores');
    });
});

describe('StoresPage', () => {
    it('shows an empty pane without a stores inspector', () => {
        renderPage({ customInspectors: [] });
        expect(
            screen.getByText('No stores inspector registered.')
        ).toBeInTheDocument();
    });

    it('lists stores, selects the first and shows its state', () => {
        renderPage();
        expect(screen.getByText('cart')).toBeInTheDocument();
        expect(screen.getByText('user')).toBeInTheDocument();
        expect(screen.getByText('items')).toBeInTheDocument();
        expect(
            screen.getByPlaceholderText('Filter stores')
        ).toBeInTheDocument();
        fireEvent.change(screen.getByPlaceholderText('Filter state'), {
            target: { value: 'owner' }
        });
        expect(screen.queryByText('items')).not.toBeInTheDocument();
        expect(screen.getByText('owner')).toBeInTheDocument();
    });

    it('filters stores by name', () => {
        renderPage();
        fireEvent.change(screen.getByPlaceholderText('Filter stores'), {
            target: { value: 'us' }
        });
        expect(screen.queryByText('cart')).not.toBeInTheDocument();
        expect(screen.getByText('user')).toBeInTheDocument();
    });

    it('shows the empty state when the inspector has no state', () => {
        renderPage({ customInspectors: [{ ...inspector, state: {} }] });
        expect(screen.getByText('Select a store')).toBeInTheDocument();
    });

    it('switches to the timeline and about views', () => {
        renderPage();
        fireEvent.click(screen.getByText('Timeline'));
        expect(screen.getByText('cart/add')).toBeInTheDocument();
        expect(screen.queryByText('nope')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('About'));
        expect(screen.getByText('Nekuta Stores DevTools')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Store'));
        expect(screen.getByText('items')).toBeInTheDocument();
    });
});
