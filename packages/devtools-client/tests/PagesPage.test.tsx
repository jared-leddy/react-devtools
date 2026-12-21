import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { PagesPage } from '../src/pages/pages';
import { DevToolsSessionProvider } from '../src/session';
import { matchRoutes, parseExpressRoute } from '../src/utils/routes';

const routes = [
    { component: 'Home', id: 'a', path: '/' },
    { component: 'User', id: 'b', path: '/users/:id' },
    { id: 'c', path: '/about' },
    { id: 'd', path: '/docs/*' }
];

function renderPage(patch: Record<string, unknown> = { routes }) {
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
                <PagesPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('routes utils', () => {
    it('splits paths into literal and param parts', () => {
        expect(parseExpressRoute('/users/:id/posts')).toEqual([
            '/users/',
            ':id',
            '/posts'
        ]);
    });

    it('matches params, wildcards and trailing slashes', () => {
        expect(matchRoutes(routes, '/users/7').map((r) => r.id)).toEqual(['b']);
        expect(matchRoutes(routes, '/about/').map((r) => r.id)).toEqual(['c']);
        expect(matchRoutes(routes, '/docs/a/b').map((r) => r.id)).toEqual([
            'd'
        ]);
        expect(matchRoutes(routes, '/nope')).toEqual([]);
    });
});

describe('PagesPage', () => {
    it('lists the registered routes sorted, with their names', () => {
        const { container } = renderPage();
        expect(
            screen.getByText('4 routes registered in your application')
        ).toBeInTheDocument();
        const rows = [...container.querySelectorAll('tbody tr')].map(
            (row) => row.textContent
        );
        expect(rows).toHaveLength(4);
        expect(rows[0]).toContain('/');
        expect(rows[0]).toContain('Home');
        expect(screen.getByText('Route Path')).toBeInTheDocument();
    });

    it('flags matching routes as next and reports no match', () => {
        renderPage();
        const input = screen.getByRole('textbox');
        fireEvent.change(input, { target: { value: '/users/3' } });
        expect(screen.getByText('next')).toBeInTheDocument();
        expect(screen.getByText('1 matching route')).toBeInTheDocument();
        fireEvent.change(input, { target: { value: '/zzz' } });
        expect(screen.queryByText('next')).not.toBeInTheDocument();
        expect(screen.getByText('(no match)')).toBeInTheDocument();
    });

    it('fills the input from a static route button', () => {
        renderPage();
        fireEvent.click(screen.getByText('/about'));
        expect(screen.getByRole('textbox')).toHaveValue('/about');
    });

    it('renders params as dashed chips for dynamic routes', () => {
        renderPage();
        expect(screen.getByText('id').className).toContain('border-dashed');
    });

    it('shows no table without routes', () => {
        const { container } = renderPage({ routes: [] });
        expect(container.querySelector('table')).toBeNull();
        expect(
            screen.getByText('0 routes registered in your application')
        ).toBeInTheDocument();
    });
});
