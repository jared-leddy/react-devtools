import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { OverviewPage } from '../src/pages/overview';
import { DevToolsSessionProvider } from '../src/session';

function renderOverview(patch: Record<string, unknown> = {}) {
    const snapshot = {
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), ...patch },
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
                <OverviewPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('OverviewPage', () => {
    it('shows the banner, version, key hints and links', () => {
        const { container } = renderOverview();
        expect(container.textContent).toContain('React DevTools');
        expect(container.textContent).toContain('v0.0.0-test');
        // No router registered: no page count is invented.
        expect(screen.queryByText(/pages?$/)).not.toBeInTheDocument();
        expect(screen.queryByText(/components$/)).not.toBeInTheDocument();
        expect(container.textContent).toContain('to toggle Command Palette');
        expect(container.textContent).toContain('to toggle DevTools');
        expect(screen.getByText('Bug Reports').closest('a')).toHaveAttribute(
            'target',
            '_blank'
        );
        expect(screen.getByText('Settings').closest('a')).toHaveAttribute(
            'href',
            '/settings'
        );
    });

    it('counts routes, components and the renderer version', () => {
        renderOverview({
            components: [
                {
                    children: [{ displayName: 'B', id: 'b', rootId: 'r' }],
                    displayName: 'A',
                    id: 'a',
                    rootId: 'r'
                },
                { displayName: 'B', id: 'b', rootId: 'r' }
            ],
            renderers: [{ detectedAt: 1, id: 1, version: '19.1.1' }],
            routes: [
                { id: '1', path: '/' },
                { id: '2', path: '/x' }
            ]
        });
        expect(screen.getByText('2 pages')).toBeInTheDocument();
        expect(screen.getByText('2 components').closest('a')).toHaveAttribute(
            'href',
            '/components'
        );
        expect(screen.getByText('v19.1.1')).toBeInTheDocument();
    });

    it('explains the count, and says so when the tree was cut', () => {
        renderOverview({
            components: [{ displayName: 'A', id: 'a', rootId: 'r' }],
            diagnostics: [
                {
                    code: 'tree-node-limit-truncated',
                    details: { maxNodeCount: 1, total: 5 },
                    id: 'd',
                    message: 'Showing the first 1 of 5 components.',
                    severity: 'warning',
                    timestamp: 1
                }
            ]
        });
        const card = screen.getByText('1 components').closest('a');
        expect(card).toHaveAttribute(
            'title',
            expect.stringContaining('collapsed rows')
        );
        expect(screen.getByText('of 5 on the page')).toBeInTheDocument();
    });

    it('uses the singular for one route', () => {
        renderOverview({ routes: [{ id: '1', path: '/' }] });
        expect(screen.getByText('1 page')).toBeInTheDocument();
    });
});
