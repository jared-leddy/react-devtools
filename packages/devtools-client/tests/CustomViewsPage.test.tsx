import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { inspectorLayerIds } from '../src/applet/utils/inspector';
import { CustomInspectorTabViewPage } from '../src/pages/custom-inspector-tab-view';
import { CustomTabViewPage } from '../src/pages/custom-tab-view';
import { DevToolsSessionProvider } from '../src/session';

const inspector = {
    id: 'router-inspector',
    label: 'Router',
    pluginId: 'router',
    state: { state: [{ key: 'path', value: '/home' }] },
    tree: [{ id: 'home', label: 'home' }]
};

function Where() {
    return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderAt(path: string, patch: Record<string, unknown> = {}) {
    const snapshot = {
        sessionId: 's',
        state: {
            ...createInitialDevToolsCoreState(),
            customInspectors: [inspector],
            customTabs: [
                {
                    category: 'app',
                    icon: 'i-carbon-cube',
                    name: 'my-tab',
                    title: 'My Tab',
                    view: { src: 'https://example.test/x', type: 'iframe' }
                }
            ],
            timelineLayers: [{ id: 'router-events', label: 'Router events' }],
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
        <MemoryRouter initialEntries={[path]}>
            <DevToolsSessionProvider session={session}>
                <Routes>
                    <Route
                        element={<CustomInspectorTabViewPage />}
                        path="/custom-inspector-tab-view/:name"
                    />
                    <Route
                        element={<CustomTabViewPage />}
                        path="/custom-tab-view/:name"
                    />
                    <Route element={<Where />} path="/overview" />
                </Routes>
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('inspectorLayerIds', () => {
    it('matches layers by inspector id or plugin id', () => {
        expect(
            inspectorLayerIds(inspector, [
                { id: 'router' },
                { id: 'router-events' },
                { id: 'router-inspector-x' },
                { id: 'routers' },
                { id: 'other' }
            ])
        ).toEqual(['router', 'router-events', 'router-inspector-x']);
        expect(inspectorLayerIds({ id: 'a' }, [{ id: 'b' }])).toEqual([]);
    });
});

describe('CustomInspectorTabViewPage', () => {
    it('shows the state view, and the About and Timeline views', () => {
        renderAt('/custom-inspector-tab-view/router-inspector');
        expect(screen.getByText('path')).toBeTruthy();
        fireEvent.click(screen.getAllByText('About')[0]!);
        expect(screen.getByText('Router DevTools')).toBeTruthy();
        fireEvent.click(screen.getByText('Timeline'));
        expect(screen.getByText('No events')).toBeTruthy();
    });

    it('omits Timeline when the inspector has no layers', () => {
        renderAt('/custom-inspector-tab-view/router-inspector', {
            timelineLayers: []
        });
        fireEvent.click(screen.getAllByText('About')[0]!);
        expect(screen.queryByText('Timeline')).toBeNull();
    });

    it('reports an unknown inspector and redirects to the overview', () => {
        jest.useFakeTimers();
        renderAt('/custom-inspector-tab-view/nope');
        expect(screen.getByText('nope')).toBeTruthy();
        act(() => {
            jest.advanceTimersByTime(2100);
        });
        expect(screen.getByTestId('where').textContent).toBe('/overview');
        jest.useRealTimers();
    });
});

describe('CustomTabViewPage', () => {
    it('renders a registered tab', () => {
        const { container } = renderAt('/custom-tab-view/my-tab');
        expect(container.querySelector('iframe, div')).toBeTruthy();
        expect(screen.queryByText('Tab not found')).toBeNull();
    });

    it('redirects to the overview when the tab does not exist', () => {
        jest.useFakeTimers();
        renderAt('/custom-tab-view/missing');
        expect(screen.getByText('Tab not found')).toBeTruthy();
        act(() => {
            jest.advanceTimersByTime(2100);
        });
        expect(screen.getByTestId('where').textContent).toBe('/overview');
        jest.useRealTimers();
    });
});
