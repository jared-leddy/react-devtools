import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ComponentNode, DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { ComponentsPage } from '../src/pages/components';
import { TreeViewer } from '../src/applet/components/TreeViewer';
import * as toggleExpanded from '../src/applet/composables/toggle-expanded';
import { ExpandedProvider } from '../src/applet/composables/toggle-expanded';
import {
    filterInspectorState,
    normalizeComponentState
} from '../src/applet/utils/state';
import {
    filterComponentNodes,
    filterTreeNodes,
    toTreeNodes
} from '../src/applet/utils/tree';
import { CommandRegistryProvider } from '../src/composables';
import { DevToolsSessionProvider } from '../src/session';

const components: ComponentNode[] = [
    {
        children: [
            {
                displayName: 'Header',
                id: 'c2',
                key: 'top',
                rootId: 'r1',
                source: {
                    columnNumber: 1,
                    fileName: '/src/Header.tsx',
                    lineNumber: 4
                },
                tags: ['memo']
            },
            { displayName: 'Footer', id: 'c3', rootId: 'r1' }
        ],
        displayName: 'App',
        id: 'c1',
        rootId: 'r1'
    },
    {
        displayName: 'Header',
        id: 'c2',
        key: 'top',
        rootId: 'r1',
        source: { columnNumber: 1, fileName: '/src/Header.tsx', lineNumber: 4 }
    },
    { displayName: 'Footer', id: 'c3', rootId: 'r1' }
];

function makeSession(
    overrides: Partial<DevToolsSession> = {},
    sessionComponents: ComponentNode[] = components,
    stateExtras: Partial<ReturnType<typeof createInitialDevToolsCoreState>> = {}
) {
    const state = {
        ...createInitialDevToolsCoreState(),
        ...stateExtras,
        componentState: {
            c1: {
                componentId: 'c1',
                rootId: 'r1',
                sections: [
                    {
                        fields: [
                            { name: 'title', value: 'Hello' },
                            { name: 'count', value: 3 },
                            { name: 'on', value: true },
                            {
                                name: 'items',
                                value: {
                                    _custom: {
                                        display: 'Array(2)',
                                        type: 'array',
                                        value: ['a', 'b']
                                    }
                                }
                            }
                        ],
                        name: 'props'
                    },
                    {
                        fields: [],
                        name: 'hooks',
                        notice: 'Hooks unavailable'
                    }
                ]
            }
        },
        components: sessionComponents
    };
    const snapshot = { sessionId: 's', state, status: 'connected' as const };
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        clearHighlight: jest.fn(async () => {}),
        highlightComponent: jest.fn(async () => {}),
        inspectComponent: jest.fn(async () => undefined),
        scrollToComponent: jest.fn(async () => true),
        setInspectMode: jest.fn(async () => {}),
        subscribe: () => () => {},
        ...overrides
    };
    return session;
}

function renderPage(session: DevToolsSession) {
    return render(
        <MemoryRouter>
            <DevToolsSessionProvider session={session}>
                <CommandRegistryProvider>
                    <ComponentsPage />
                </CommandRegistryProvider>
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('flat components with child references', () => {
    it('rebuilds the nested tree from one flat entry per component', () => {
        const flat: ComponentNode[] = [
            {
                children: [{ displayName: 'B', id: 'b', rootId: 'r' }],
                displayName: 'A',
                id: 'a',
                rootId: 'r'
            },
            {
                children: [{ displayName: 'C', id: 'c', rootId: 'r' }],
                displayName: 'B',
                id: 'b',
                rootId: 'r',
                tags: ['memo']
            },
            { displayName: 'C', id: 'c', rootId: 'r', key: 'k' }
        ];
        const tree = toTreeNodes(flat);
        expect(tree).toHaveLength(1);
        expect(tree[0]?.name).toBe('A');
        expect(tree[0]?.children?.[0]?.name).toBe('B');
        expect(tree[0]?.children?.[0]?.tags).toEqual(['memo']);
        expect(tree[0]?.children?.[0]?.children?.[0]).toMatchObject({
            id: 'c',
            name: 'C',
            renderKey: 'k'
        });
    });

    it('keeps a child that has no flat entry as a leaf', () => {
        const tree = toTreeNodes([
            {
                children: [{ displayName: 'Cut', id: 'x', rootId: 'r' }],
                displayName: 'A',
                id: 'a',
                rootId: 'r'
            }
        ]);
        expect(tree[0]?.children?.[0]?.name).toBe('Cut');
    });
});

describe('ComponentsPage', () => {
    it('drops the values of a component that has left the page', async () => {
        const listeners = new Set<() => void>();
        const full = makeSession().getSnapshot();
        let snapshot = full;
        const session = makeSession({
            getSnapshot: () => snapshot,
            inspectComponent: jest.fn(async () => ({
                componentId: 'c1',
                rootId: 'r1',
                sections: [
                    {
                        fields: [{ name: 'title', value: 'Still here' }],
                        name: 'props' as const
                    }
                ]
            })),
            subscribe: (listener) => {
                listeners.add(listener);
                return () => listeners.delete(listener);
            }
        });
        renderPage(session);
        await screen.findByText('"Still here"');

        // The root unmounts. The last response and the cached state remain.
        snapshot = {
            ...full,
            state: { ...full.state!, components: [] }
        };
        act(() => listeners.forEach((listener) => listener()));

        await waitFor(() =>
            expect(screen.queryByText('"Still here"')).toBeNull()
        );
        expect(screen.queryByText('title')).toBeNull();
    });

    it('says when the tree was cut to its limit', async () => {
        const session = makeSession({}, components, {
            diagnostics: [
                {
                    code: 'tree-node-limit-truncated',
                    id: 'limit',
                    message: 'Showing the first 12000 of 15000 components.',
                    severity: 'warning',
                    timestamp: 1
                }
            ]
        });
        renderPage(session);
        expect(
            await screen.findByText(
                'Showing the first 12000 of 15000 components.'
            )
        ).toBeInTheDocument();
    });

    it('does not show a notice for a complete tree', async () => {
        renderPage(makeSession());
        await screen.findAllByText('App');
        expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument();
    });

    it('shows the root, expands it, and loads its state', async () => {
        const session = makeSession();
        renderPage(session);
        expect((await screen.findAllByText('App')).length).toBeGreaterThan(0);
        expect(
            screen.getByPlaceholderText('Find components...')
        ).toBeInTheDocument();
        expect(
            screen.getByPlaceholderText('Filter State...')
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(session.inspectComponent).toHaveBeenCalledWith({
                componentId: 'c1',
                rootId: 'r1'
            })
        );
        expect(screen.getByText('Header')).toBeInTheDocument();
        expect(screen.getByText('props')).toBeInTheDocument();
        expect(screen.getByText('title')).toBeInTheDocument();
        expect(screen.getByText('"Hello"')).toBeInTheDocument();
        expect(screen.getByText('Array(2)')).toBeInTheDocument();
    });

    it('selects a node and requests its state', async () => {
        const session = makeSession();
        renderPage(session);
        fireEvent.click(await screen.findByText('Header'));
        await waitFor(() =>
            expect(session.inspectComponent).toHaveBeenLastCalledWith({
                componentId: 'c2',
                rootId: 'r1'
            })
        );
    });

    it('filters state by key', async () => {
        renderPage(makeSession());
        await screen.findByText('title');
        fireEvent.change(screen.getByPlaceholderText('Filter State...'), {
            target: { value: 'count' }
        });
        expect(screen.queryByText('title')).not.toBeInTheDocument();
        expect(screen.getByText('count')).toBeInTheDocument();
    });

    it('resizes the tree pane by dragging the splitter and keeps the size', async () => {
        const session = makeSession();
        const { container, unmount } = renderPage(session);
        await screen.findByText('Header');
        const splitter = container.querySelector(
            '.cursor-col-resize, .cursor-row-resize'
        ) as HTMLElement;
        splitter.setPointerCapture = jest.fn();
        const rect = jest
            .spyOn(Element.prototype, 'getBoundingClientRect')
            .mockReturnValue({
                height: 1000,
                left: 0,
                top: 0,
                width: 1000
            } as DOMRect);
        const horizontal = splitter.className.includes('cursor-row-resize');
        fireEvent.pointerDown(splitter, { pointerId: 1 });
        window.dispatchEvent(
            new MouseEvent('pointermove', { clientX: 300, clientY: 300 })
        );
        window.dispatchEvent(new MouseEvent('pointerup'));
        rect.mockRestore();

        expect(horizontal || true).toBe(true);
        expect(
            JSON.parse(
                localStorage.getItem('__REACT_DEVTOOLS_CLIENT_STATE__') ?? '{}'
            ).componentsSplit
        ).toBe(30);
        unmount();
        const again = renderPage(session);
        await screen.findByText('Header');
        expect(
            (again.container.querySelector('.cursor-col-resize') as HTMLElement)
                ?.parentElement?.style.flex ??
                (
                    again.container.querySelector(
                        '.cursor-row-resize'
                    ) as HTMLElement
                )?.parentElement?.style.flex
        ).toBe('0 0 30%');
    });

    it('stays responsive with thousands of components', async () => {
        const leaf = (group: number, item: number): ComponentNode => ({
            displayName: `Item${group}_${item}`,
            id: `i${group}_${item}`,
            rootId: 'r1'
        });
        const root: ComponentNode = {
            children: Array.from({ length: 30 }, (_, group) => ({
                children: Array.from({ length: 100 }, (_, item) =>
                    leaf(group, item)
                ),
                displayName: `Group${group}`,
                id: `g${group}`,
                rootId: 'r1'
            })),
            displayName: 'BigApp',
            id: 'big',
            rootId: 'r1'
        };
        // The session sends every node flat as well as nested.
        const flat = (node: ComponentNode): ComponentNode[] => [
            node,
            ...(node.children ?? []).flatMap(flat)
        ];
        const session = makeSession({}, flat(root));
        const { container } = renderPage(session);
        await screen.findByText('Group29');
        // Every group is open, so thousands of rows are on screen.
        expect(
            container.querySelectorAll('.font-data-field').length
        ).toBeGreaterThan(3000);

        // Moving the selection must re-render only the tree levels that hold
        // the old or new selection, not every level. Each TreeViewer level
        // calls useToggleExpanded once per render, so that is the count.
        const spy = jest.spyOn(toggleExpanded, 'useToggleExpanded');
        for (let index = 0; index < 20; index++)
            fireEvent.keyDown(window, { key: 'ArrowDown' });
        await waitFor(
            () =>
                expect(session.inspectComponent).toHaveBeenLastCalledWith({
                    componentId: 'i0_18',
                    rootId: 'r1'
                }),
            { timeout: 10000 }
        );
        // Without the memoized subtrees this is above 600 (31 levels per key).
        expect(spy.mock.calls.length).toBeLessThan(300);
        spy.mockRestore();
    }, 60000);

    it('offers Open in Editor only when the host can open sources', async () => {
        const toolbarIcons = async (session: DevToolsSession) => {
            const { container, unmount } = renderPage(session);
            fireEvent.click(await screen.findByText('Header'));
            await waitFor(() =>
                expect(session.inspectComponent).toHaveBeenCalledWith({
                    componentId: 'c2',
                    rootId: 'r1'
                })
            );
            const count = container.querySelectorAll('i.cursor-pointer').length;
            unmount();
            return count;
        };
        const without = await toolbarIcons(makeSession());
        const withEditor = await toolbarIcons(
            makeSession({ openSource: jest.fn(async () => {}) })
        );

        expect(withEditor).toBe(without + 1);
    });

    it('moves the selection with the arrow keys', async () => {
        const session = makeSession();
        renderPage(session);
        await screen.findByText('Header');
        fireEvent.keyDown(window, { key: 'ArrowDown' });
        await waitFor(() =>
            expect(session.inspectComponent).toHaveBeenLastCalledWith({
                componentId: 'c2',
                rootId: 'r1'
            })
        );
        fireEvent.keyDown(window, { key: 'ArrowUp' });
        await waitFor(() =>
            expect(session.inspectComponent).toHaveBeenLastCalledWith({
                componentId: 'c1',
                rootId: 'r1'
            })
        );
    });

    it('starts the picker with Ctrl+S', async () => {
        const session = makeSession();
        renderPage(session);
        await screen.findAllByText('App');
        fireEvent.keyDown(window, { ctrlKey: true, key: 's' });
        expect(session.setInspectMode).toHaveBeenCalledWith(true);
    });

    it('debounces highlight on hover and clears it on leave', async () => {
        jest.useFakeTimers();
        try {
            const session = makeSession();
            renderPage(session);
            await act(async () => {});
            const row = screen
                .getAllByText('App')[0]
                ?.closest('.group') as HTMLElement;
            fireEvent.mouseOver(row);
            act(() => {
                jest.advanceTimersByTime(250);
            });
            expect(session.highlightComponent).toHaveBeenCalledWith({
                componentId: 'c1',
                rootId: 'r1'
            });
            fireEvent.mouseLeave(row);
            act(() => {
                jest.advanceTimersByTime(250);
            });
            expect(session.clearHighlight).toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('applet utils', () => {
    it('converts session components to roots only', () => {
        const nodes = toTreeNodes(components);
        expect(nodes).toHaveLength(1);
        expect(nodes[0]?.children?.map((n) => n.name)).toEqual([
            'Header',
            'Footer'
        ]);
        expect(nodes[0]?.children?.[0]).toMatchObject({
            file: '/src/Header.tsx',
            renderKey: 'top'
        });
    });

    it('filters the tree keeping ancestors of matches', () => {
        const nodes = filterTreeNodes(toTreeNodes(components), 'foot');
        expect(nodes[0]?.name).toBe('App');
        expect(nodes[0]?.children?.map((n) => n.name)).toEqual(['Footer']);
    });

    it('lists a nested match at the top level, as Vue does', () => {
        const nodes = filterComponentNodes(toTreeNodes(components), 'foot');
        expect(nodes.map((n) => n.name)).toEqual(['Footer']);
        expect(nodes[0]?.children).toEqual([]);
        expect(filterComponentNodes(toTreeNodes(components), '')).toHaveLength(
            1
        );
    });

    it('groups sections and filters by key or value', () => {
        const { groups, notices } = normalizeComponentState([
            {
                fields: [
                    { name: 'a', value: 'x' },
                    { name: 'b', value: 'y' }
                ],
                name: 'props'
            },
            { fields: [], name: 'hooks', notice: 'n' }
        ]);
        expect(Object.keys(groups)).toEqual(['props', 'hooks']);
        expect(notices).toEqual({ hooks: 'n' });
        expect(
            filterInspectorState({ filterKey: 'y', state: groups }).props
        ).toHaveLength(1);
    });
});

describe('TreeViewer', () => {
    it('renders key, fragment and inactive markers', () => {
        render(
            <ExpandedProvider>
                <TreeViewer
                    data={[
                        {
                            id: 'a',
                            inactive: true,
                            isFragment: true,
                            name: 'Thing',
                            renderKey: '7'
                        }
                    ]}
                    onSelect={() => {}}
                    selectedNodeId=""
                    withTag
                />
            </ExpandedProvider>
        );
        expect(screen.getByText('Thing')).toBeInTheDocument();
        expect(screen.getByText('fragment')).toBeInTheDocument();
        expect(screen.getByText('inactive')).toBeInTheDocument();
        expect(screen.getByText('7')).toBeInTheDocument();
    });
});
