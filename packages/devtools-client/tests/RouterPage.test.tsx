import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { filterRouteNodes } from '../src/applet/utils/tree';
import { getPageComponent } from '../src/pages/registry';
import { RouterPage } from '../src/pages/router';
import { DevToolsSessionProvider } from '../src/session';

const inspector = {
    id: 'router-inspector',
    label: 'Router',
    state: { route: [{ key: 'path', value: '/users/:id' }] },
    tree: [
        {
            children: [{ id: 'user', label: '/users/:id' }],
            id: 'root',
            label: '/'
        },
        { id: 'about', label: '/about' }
    ]
};

function renderPage(patch: Record<string, unknown> = {}) {
    const snapshot = {
        sessionId: 's',
        state: {
            ...createInitialDevToolsCoreState(),
            customInspectors: [inspector],
            timelineEvents: [
                { layerId: 'router-inspector', time: 1000, title: 'navigate' }
            ],
            timelineLayers: [{ id: 'router-inspector', label: 'Router' }],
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
                <RouterPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('RouterPage', () => {
    it('shows the route tree and the selected route state', () => {
        renderPage();
        expect(screen.getByPlaceholderText('Search routes')).toBeTruthy();
        expect(screen.getByText('/about')).toBeTruthy();
        expect(screen.getByText('path')).toBeTruthy();
    });

    it('filters routes after the debounce', () => {
        jest.useFakeTimers();
        renderPage();
        fireEvent.change(screen.getByPlaceholderText('Search routes'), {
            target: { value: 'about' }
        });
        act(() => {
            jest.advanceTimersByTime(350);
        });
        expect(screen.getByText('/about')).toBeTruthy();
        expect(screen.queryByText('/')).toBeNull();
        jest.useRealTimers();
    });

    it('keeps the parent of a match and marks the match, as vue-router does', () => {
        jest.useFakeTimers();
        renderPage();
        fireEvent.change(screen.getByPlaceholderText('Search routes'), {
            target: { value: 'users' }
        });
        act(() => {
            jest.advanceTimersByTime(350);
        });
        expect(screen.getByText('/')).toBeTruthy();
        expect(screen.getByText('/users/:id')).toBeTruthy();
        expect(screen.getByText('matches')).toBeTruthy();
        expect(screen.queryByText('/about')).toBeNull();
        jest.useRealTimers();
    });

    it('filters a route tree to whole subtrees and marks only the routes that match', () => {
        const tree = [
            {
                children: [
                    { id: 'a', name: '/admin/users' },
                    { id: 'b', name: '/admin/billing', tags: ['active'] }
                ],
                id: 'admin',
                name: '/admin'
            },
            { id: 'home', name: '/', tags: ['home'] }
        ];
        const result = filterRouteNodes(tree, 'USERS');
        expect(result.map((node) => node.id)).toEqual(['admin']);
        // Siblings that do not match stay, because the subtree is kept.
        expect(result[0]?.children?.map((node) => node.id)).toEqual(['a', 'b']);
        expect(result[0]?.tags).toEqual([]);
        expect(result[0]?.children?.[0]?.tags).toEqual(['matches']);
        expect(result[0]?.children?.[1]?.tags).toEqual(['active']);
        // A route name matches too, but a state tag does not.
        expect(filterRouteNodes(tree, 'home').map((node) => node.id)).toEqual([
            'home'
        ]);
        expect(filterRouteNodes(tree, 'active')).toEqual([]);
        // A search that starts with a slash matches a path prefix, not a middle.
        expect(filterRouteNodes(tree, '/users')).toEqual([]);
        expect(filterRouteNodes(tree, '/admin').map((n) => n.id)).toEqual([
            'admin'
        ]);
        expect(filterRouteNodes(tree, '')).toBe(tree);
    });

    it('shows the empty state without selection data', () => {
        renderPage({ customInspectors: [{ ...inspector, tree: [] }] });
        expect(screen.getByText('No Data')).toBeTruthy();
    });

    it('switches to the Timeline and About views', () => {
        renderPage();
        fireEvent.click(screen.getAllByText('About')[0]!);
        expect(screen.getByText('Router DevTools')).toBeTruthy();
        fireEvent.click(screen.getByText('Timeline'));
        expect(screen.getByText('navigate')).toBeTruthy();
    });

    it('explains when no router inspector is registered', () => {
        renderPage({ customInspectors: [] });
        expect(
            screen.getByText('No router inspector registered.')
        ).toBeTruthy();
    });

    it('falls back to a not-found page for unknown paths', () => {
        const Page = getPageComponent('nope');
        render(<Page />);
        expect(screen.getByText('Page not found.')).toBeTruthy();
    });
});
