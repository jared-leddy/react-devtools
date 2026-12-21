import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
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
