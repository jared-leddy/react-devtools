import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession, ModuleGraphNode } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { fitView } from '../src/components/graph/GraphCanvas';
import { forceLayout } from '../src/utils/forceLayout';
import {
    buildVisibleGraph,
    collectDependencies,
    getDrawerData,
    inferRoot,
    isValidModule,
    parseGraph,
    removeVerbosePath
} from '../src/utils/graph';
import { GraphPage } from '../src/pages/graph';
import { DevToolsSessionProvider } from '../src/session';
import { resetDevtoolsClientState } from '../src/composables';

const modules: ModuleGraphNode[] = [
    {
        id: '/proj/src/main.tsx?t=1',
        imports: ['/proj/src/App.tsx', '/proj/node_modules/react/index.js']
    },
    { id: '/proj/src/App.tsx', imports: ['/proj/src/util.ts', '\0virtual:x'] },
    { id: '/proj/src/util.ts' },
    { id: '/proj/node_modules/react/index.js' },
    { id: '\0virtual:x' },
    { id: '/other/lib.js' }
];
const all = { lib: true, node_modules: true, virtual: true };

function renderPage(list: ModuleGraphNode[] = modules) {
    const snapshot = {
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), graph: list },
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
                <GraphPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('graph utils', () => {
    it('strips query, hash and duplicate slashes', () => {
        expect(removeVerbosePath('/a//b.ts?x=1#h')).toBe('/a/b.ts');
    });

    it('infers the project root from own modules', () => {
        expect(inferRoot(['/proj/src/a.ts', '/proj/lib/b.ts'])).toBe('/proj');
        expect(inferRoot(['/x/node_modules/y.js'])).toBe('');
    });

    it('parses modules with references and merges duplicates', () => {
        const model = parseGraph([
            ...modules,
            { id: '/proj/src/util.ts', imports: ['/proj/src/main.tsx'] }
        ]);
        expect(model.modules.get('/proj/src/main.tsx')?.refs).toEqual([
            '/proj/src/util.ts'
        ]);
        expect(model.modules.get('/proj/src/App.tsx')?.displayPath).toBe(
            '/src/App.tsx'
        );
    });

    it('prefers the project root from the session over the inferred one', () => {
        const model = parseGraph(modules, '/proj/');
        expect(model.root).toBe('/proj');
        expect(model.modules.get('/proj/src/App.tsx')?.displayPath).toBe(
            '/src/App.tsx'
        );
        const nested = parseGraph(modules, '/proj/src');
        expect(nested.modules.get('/proj/src/App.tsx')?.displayPath).toBe(
            '/App.tsx'
        );
        expect(parseGraph(modules, null).root).toBe('/proj');
    });

    it('applies the show settings', () => {
        const model = parseGraph(modules);
        const ids = (settings: typeof all) =>
            buildVisibleGraph(model, { settings })
                .nodes.map((node) => node.id)
                .sort();
        expect(
            ids({ lib: false, node_modules: false, virtual: false })
        ).toEqual([
            '/proj/src/App.tsx',
            '/proj/src/main.tsx',
            '/proj/src/util.ts'
        ]);
        expect(ids(all)).toHaveLength(6);
        expect(
            isValidModule(model, model.modules.get('/other/lib.js')!, {
                ...all,
                lib: false
            })
        ).toBe(false);
    });

    it('shapes nodes by kind and colours them by extension', () => {
        const graph = buildVisibleGraph(parseGraph(modules), { settings: all });
        const byId = new Map(graph.nodes.map((node) => [node.id, node]));
        expect(byId.get('/proj/node_modules/react/index.js')?.shape).toBe(
            'hexagon'
        );
        expect(byId.get('\0virtual:x')?.shape).toBe('diamond');
        expect(byId.get('/proj/src/App.tsx')?.color).toBe('#4FC7FF');
    });

    it('searches, highlights hits and keeps their dependencies', () => {
        const graph = buildVisibleGraph(parseGraph(modules), {
            search: 'App',
            settings: all
        });
        expect(graph.nodes.map((node) => node.id).sort()).toEqual([
            '\0virtual:x',
            '/proj/src/App.tsx',
            '/proj/src/util.ts'
        ]);
        expect([...graph.highlighted]).toEqual(['/proj/src/App.tsx']);
    });

    it('filters to a module and its dependencies', () => {
        const model = parseGraph(modules);
        expect(
            [...collectDependencies(model, '/proj/src/App.tsx')].sort()
        ).toEqual(['\0virtual:x', '/proj/src/App.tsx', '/proj/src/util.ts']);
        expect(collectDependencies(model, 'nope').size).toBe(0);
        expect(
            buildVisibleGraph(model, {
                filterId: '/proj/src/App.tsx',
                settings: all
            }).nodes
        ).toHaveLength(3);
    });

    it('builds drawer data', () => {
        const model = parseGraph(modules);
        const data = getDrawerData(model, '/proj/src/App.tsx', all);
        expect(data?.name).toBe('App.tsx');
        expect(data?.deps.map((dep) => dep.path)).toContain(
            '/proj/src/util.ts'
        );
        expect(data?.refs.map((ref) => ref.path)).toEqual([
            '/proj/src/main.tsx'
        ]);
        expect(getDrawerData(model, 'nope', all)).toBeUndefined();
    });

    it('lays out nodes without overlap on identical points', () => {
        const positions = forceLayout(
            [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
            [
                { from: 'a', to: 'b' },
                { from: 'a', to: 'zzz' }
            ],
            20
        );
        expect(positions.size).toBe(3);
        expect(positions.get('a')).not.toEqual(positions.get('b'));
    });
});

describe('GraphPage', () => {
    beforeEach(() => resetDevtoolsClientState());

    it('shows project modules, the legend, and toggles settings', () => {
        const { container } = renderPage();
        expect(screen.getByText('main.tsx')).toBeTruthy();
        expect(screen.queryByText('index.js')).toBeNull();
        expect(screen.getByText('tsx')).toBeTruthy();
        fireEvent.click(
            screen.getByText('Show node_modules').previousElementSibling!
        );
        expect(screen.getByText('index.js')).toBeTruthy();
        expect(
            container.querySelectorAll('[data-node-id]').length
        ).toBeGreaterThan(3);
    });

    it('selects a node, then filters to it and clears the filter', async () => {
        renderPage();
        const node = screen.getByText('App.tsx').closest('g')!;
        fireEvent.pointerUp(node);
        expect(await screen.findByText('Filter to this module')).toBeTruthy();
        expect(screen.getByText('references')).toBeTruthy();
        fireEvent.click(screen.getByText('Filter to this module'));
        expect(await screen.findByText('Clear filter')).toBeTruthy();
        expect(screen.queryByText('main.tsx')).toBeNull();
        fireEvent.click(screen.getByText('Clear filter'));
        expect(screen.getByText('main.tsx')).toBeTruthy();
    });

    it('searches after the debounce and pans and zooms the canvas', () => {
        jest.useFakeTimers();
        const { container } = renderPage();
        fireEvent.change(screen.getByPlaceholderText('Search modules...'), {
            target: { value: 'util' }
        });
        act(() => {
            jest.advanceTimersByTime(400);
        });
        expect(screen.queryByText('main.tsx')).toBeNull();
        const svg = container.querySelector('svg')!;
        fireEvent.wheel(svg, { deltaY: -100 });
        fireEvent.wheel(svg, { deltaY: 100 });
        fireEvent.pointerDown(svg, { clientX: 0, clientY: 0 });
        fireEvent.pointerMove(svg, { clientX: 30, clientY: 10 });
        fireEvent.pointerUp(svg);
        fireEvent.pointerDown(svg);
        fireEvent.pointerLeave(svg);
        jest.useRealTimers();
    });

    it('collapses the legend', () => {
        renderPage();
        fireEvent.click(screen.getByTitle('Toggle file types'));
        expect(screen.getByTitle('Toggle file types')).toBeTruthy();
    });
});

describe('fitView', () => {
    const nodes = [
        { label: 'a.tsx', size: 10, x: -1000, y: -600 },
        { label: 'b.tsx', size: 10, x: 1000, y: 600 }
    ];

    it('puts every node inside a narrow view, below the navbar and above the legend', () => {
        const view = fitView(nodes, 360, 700, { bottom: 90, top: 80 });
        expect(view.k).toBeLessThan(1);
        for (const node of nodes) {
            const x = node.x * view.k + view.x;
            const y = node.y * view.k + view.y;
            expect(x - node.size * view.k).toBeGreaterThanOrEqual(0);
            expect(x + node.size * view.k).toBeLessThanOrEqual(360);
            expect(y - node.size * view.k).toBeGreaterThanOrEqual(80);
            expect(y + node.size * view.k).toBeLessThanOrEqual(610);
        }
    });

    it('never zooms in past 1 and centres an empty graph', () => {
        expect(fitView([{ size: 10, x: 0, y: 0 }], 800, 600).k).toBe(1);
        expect(fitView([], 360, 700)).toEqual({ k: 1, x: 180, y: 350 });
    });
});
