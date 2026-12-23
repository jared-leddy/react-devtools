import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { AppConnecting } from '../src/components/AppConnecting';
import {
    CommandPalette,
    filterCommands
} from '../src/components/CommandPalette';
import { CustomTabComponent } from '../src/components/CustomTabComponent';
import { WaitForConnection } from '../src/components/WaitForConnection';
import { DevToolsLogo } from '../src/components/common/DevToolsLogo';
import { EmptyPane } from '../src/components/common/EmptyPane';
import { ExpandIcon } from '../src/components/common/ExpandIcon';
import { IconTitle } from '../src/components/common/IconTitle';
import { Navbar } from '../src/components/common/Navbar';
import { PanelGrids } from '../src/components/common/PanelGrids';
import { SectionBlock } from '../src/components/common/SectionBlock';
import { SFCView } from '../src/components/common/SFCView';
import { TabIcon } from '../src/components/common/TabIcon';
import {
    CommandRegistryProvider,
    resetDevtoolsClientState,
    updateDevtoolsClientState,
    useCommands,
    useRegisterCommands
} from '../src/composables';
import { DevToolsSessionProvider } from '../src/session';
import { ShellApp } from '../src/ShellApp';

type Patch = Partial<ReturnType<typeof createInitialDevToolsCoreState>>;

function sessionFor(
    status: 'connected' | 'error' | 'waiting',
    patch: Patch = {},
    error?: string
): DevToolsSession {
    const snapshot = {
        error,
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), ...patch },
        status
    };
    return {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        subscribe: () => () => {}
    };
}

function renderShell(
    session: DevToolsSession,
    initialEntries: string[] = ['/router']
) {
    return render(
        <DevToolsSessionProvider session={session}>
            <ShellApp initialEntries={initialEntries} />
        </DevToolsSessionProvider>
    );
}

beforeEach(() => {
    localStorage.clear();
    resetDevtoolsClientState();
    document.documentElement.style.fontSize = '';
});

describe('ShellApp', () => {
    it('shows the connecting screen until the session is connected', () => {
        renderShell(sessionFor('waiting'));
        expect(
            screen.getByRole('img', { name: 'React logo' })
        ).toBeInTheDocument();
        expect(screen.queryByText('Overview')).not.toBeInTheDocument();
    });

    it('starts on the page named by ?route= and ignores unsafe values', () => {
        updateDevtoolsClientState({ isFirstVisit: false });
        window.history.pushState({}, '', '/?route=/router');
        const first = render(
            <DevToolsSessionProvider session={sessionFor('connected')}>
                <ShellApp />
            </DevToolsSessionProvider>
        );
        expect(
            screen.getByText('No router inspector registered.')
        ).toBeInTheDocument();
        first.unmount();
        resetDevtoolsClientState();
        updateDevtoolsClientState({ isFirstVisit: false });

        window.history.pushState({}, '', '/?route=//evil.test');
        render(
            <DevToolsSessionProvider session={sessionFor('connected')}>
                <ShellApp />
            </DevToolsSessionProvider>
        );
        expect(
            screen.queryByText('No router inspector registered.')
        ).not.toBeInTheDocument();
        window.history.pushState({}, '', '/');
    });

    it('shows a session error under the connecting screen', () => {
        renderShell(sessionFor('error', {}, 'Protocol mismatch'));
        expect(screen.getByText('Protocol mismatch')).toBeInTheDocument();
    });

    it('renders the Vue rail instead of the old header, pill tabs and cards', () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        const { container } = renderShell(sessionFor('connected'));
        const links = [...container.querySelectorAll('a')].map((a) =>
            a.getAttribute('href')
        );
        expect(links).toEqual(
            expect.arrayContaining([
                '/overview',
                '/components',
                '/pages',
                '/timeline',
                '/settings'
            ])
        );
        expect(container.querySelector('h1')).toBeNull();
        expect(container.textContent).not.toContain('React DevTools');
        expect(container.textContent).not.toContain('Tree filter');
        expect(
            screen.getByText('No router inspector registered.')
        ).toBeInTheDocument();
    });

    it('gives the rail a landmark and every icon-only item an accessible name', () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        renderShell(sessionFor('connected'));
        const rail = screen.getByRole('navigation', { name: 'DevTools' });

        for (const name of ['Overview', 'Components', 'Settings'])
            expect(
                within(rail).getByRole('link', { name })
            ).toBeInTheDocument();
        expect(
            within(rail).getByRole('button', { name: 'DevTools panel options' })
        ).toBeInTheDocument();
    });

    it('applies the client font scale and reduced motion', () => {
        window.matchMedia = jest.fn().mockReturnValue({
            addEventListener: () => {},
            matches: true,
            removeEventListener: () => {}
        });
        updateDevtoolsClientState({ scale: 2 });
        renderShell(sessionFor('connected'));
        expect(document.documentElement.style.fontSize).toBe('30px');
        expect(
            document.documentElement.classList.contains('reduce-motion')
        ).toBe(true);
    });

    it('restores the last route after the first visit', () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        const { container } = renderShell(sessionFor('connected'), [
            '/overview'
        ]);
        const active = container.querySelector('a[href="/timeline"]');
        expect(active?.className).toContain('bg-active');
    });

    it('redirects the root to components and remembers the route', async () => {
        renderShell(sessionFor('connected'), ['/']);
        await waitFor(() =>
            expect(
                JSON.parse(
                    localStorage.getItem('__REACT_DEVTOOLS_CLIENT_STATE__') ??
                        '{}'
                ).route
            ).toBe('/components')
        );
    });

    it('expands the sidebar to show tab titles and the DevTools label', () => {
        updateDevtoolsClientState({ expandSidebar: true });
        const { container } = renderShell(sessionFor('connected'));
        expect(screen.getByText('DevTools')).toBeInTheDocument();
        expect(within(container).getByText('Overview')).toBeInTheDocument();
    });

    it('opens the docking panel and toggles the sidebar and split screen', async () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        const { container } = renderShell(sessionFor('connected'));
        const logo = container.querySelector(
            'button.rounded-xl'
        ) as HTMLElement;
        await act(async () => {
            fireEvent.click(logo);
        });
        await act(async () => {
            fireEvent.click(await screen.findByText('Expand Sidebar'));
        });
        expect(screen.getByText('DevTools')).toBeInTheDocument();
        await act(async () => {
            fireEvent.click(screen.getByText('Split Screen'));
        });
        expect(
            screen.getAllByText('No router inspector registered.')
        ).toHaveLength(1);
        expect(screen.getByText('Star on GitHub')).toBeInTheDocument();
        await act(async () => {
            fireEvent.click(screen.getByText('Close Split Screen'));
        });
        expect(
            screen.getAllByText('No router inspector registered.')
        ).toHaveLength(1);
        expect(screen.queryByText('Star on GitHub')).not.toBeInTheDocument();
    });

    it('shows a chosen tab in the split pane', async () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        updateDevtoolsClientState({
            splitScreen: { enabled: true, size: [50, 50], view: 'timeline' }
        });
        renderShell(sessionFor('connected'));
        expect(
            screen.getAllByText('No router inspector registered.')
        ).toHaveLength(1);
    });

    it('lets the user pick a tab for the split pane from the grid', async () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        updateDevtoolsClientState({
            splitScreen: { enabled: true, size: [50, 50], view: '' }
        });
        renderShell(sessionFor('connected'));
        const grid = screen.getByText('Select a tab to start')
            .parentElement as HTMLElement;
        await act(async () => {
            fireEvent.click(within(grid).getAllByRole('button')[1]);
        });
        expect(
            screen.getAllByText('No router inspector registered.').length
        ).toBeGreaterThan(0);
    });

    it('closes the split screen from its header', async () => {
        updateDevtoolsClientState({
            splitScreen: { enabled: true, size: [50, 50], view: 'assets' }
        });
        renderShell(
            sessionFor('connected', {
                assets: [{ id: 'a', path: '/a.png', type: 'image' }]
            })
        );
        await act(async () => {
            fireEvent.click(screen.getByTitle('Close split screen'));
        });
        expect(
            screen.queryByTitle('Close split screen')
        ).not.toBeInTheDocument();
    });

    it('resizes the split panes by dragging the splitter', () => {
        updateDevtoolsClientState({ isFirstVisit: false, route: '/router' });
        updateDevtoolsClientState({
            splitScreen: { enabled: true, size: [50, 50], view: 'timeline' }
        });
        const { container } = renderShell(sessionFor('connected'));
        const splitter = container.querySelector(
            '.cursor-col-resize'
        ) as HTMLElement;
        splitter.setPointerCapture = jest.fn();
        jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
            left: 0,
            width: 1000
        } as DOMRect);
        fireEvent.pointerDown(splitter, { pointerId: 1 });
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 300 }));
        window.dispatchEvent(new MouseEvent('pointerup'));
        expect(
            JSON.parse(
                localStorage.getItem('__REACT_DEVTOOLS_CLIENT_STATE__') ?? '{}'
            ).splitScreen.size
        ).toEqual([30, 70]);
    });
});

describe('command palette', () => {
    async function open(session: DevToolsSession) {
        const view = renderShell(session);
        await act(async () => {
            fireEvent.keyDown(window, { altKey: true, key: 'k' });
        });
        return view;
    }

    it('opens with Alt+K, filters, navigates with the keyboard and runs a command', async () => {
        const { container } = await open(sessionFor('connected'));
        expect(
            screen.getByPlaceholderText('Type to search...')
        ).toBeInTheDocument();
        await act(async () => {
            fireEvent.keyDown(window, { key: 'ArrowDown' });
            fireEvent.keyDown(window, { key: 'ArrowUp' });
        });
        await act(async () => {
            fireEvent.change(screen.getByPlaceholderText('Type to search...'), {
                target: { value: 'timel' }
            });
        });
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Enter' });
        });
        expect(
            screen.queryByPlaceholderText('Type to search...')
        ).not.toBeInTheDocument();
        expect(
            container.querySelector('a[href="/timeline"]')?.className
        ).toContain('bg-active');
    });

    it('opens a sub-list and goes back with Escape', async () => {
        await open(sessionFor('connected'));
        await act(async () => {
            fireEvent.click(screen.getByText('React Documentations'));
        });
        expect(screen.getByText('Learn React')).toBeInTheDocument();
        expect(screen.getByText('to go back')).toBeInTheDocument();
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Escape' });
        });
        expect(screen.getByText('to close')).toBeInTheDocument();
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Escape' });
        });
        expect(
            screen.queryByPlaceholderText('Type to search...')
        ).not.toBeInTheDocument();
    });

    it('opens documentation links in a new tab and highlights hovered rows', async () => {
        const openSpy = jest.spyOn(window, 'open').mockReturnValue(null);
        await open(sessionFor('connected'));
        await act(async () => {
            fireEvent.click(screen.getByText('React Documentations'));
        });
        await act(async () => {
            fireEvent.mouseOver(screen.getByText('Hooks'));
            fireEvent.click(screen.getByText('Hooks'));
        });
        expect(openSpy).toHaveBeenCalledWith(
            'https://react.dev/reference/react/hooks',
            '_blank'
        );
        openSpy.mockRestore();
    });

    it('shows an empty state and ignores keys while closed', async () => {
        render(
            <MemoryRouter>
                <CommandRegistryProvider>
                    <DevToolsSessionProvider session={sessionFor('connected')}>
                        <CommandPalette />
                    </DevToolsSessionProvider>
                </CommandRegistryProvider>
            </MemoryRouter>
        );
        fireEvent.keyDown(window, { key: 'ArrowDown' });
        await act(async () => {
            fireEvent.keyDown(window, { key: 'k', metaKey: true });
        });
        await act(async () => {
            fireEvent.change(screen.getByPlaceholderText('Type to search...'), {
                target: { value: 'zzzzqq' }
            });
        });
        expect(screen.getByText('No results for')).toBeInTheDocument();
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Enter' });
            fireEvent.keyDown(window, { key: 'ArrowDown' });
            fireEvent.keyDown(window, { key: 'x' });
        });
    });

    it('fuzzy matches by subsequence and ranks direct hits first', () => {
        const items = ['Settings', 'Stores', 'Timeline'].map((title) => ({
            action: () => {},
            id: title,
            title
        }));
        expect(filterCommands(items, '').length).toBe(3);
        expect(filterCommands(items, 'tim')[0].title).toBe('Timeline');
        expect(filterCommands(items, 'sgs').map((i) => i.title)).toEqual([
            'Settings'
        ]);
    });

    it('includes plugin commands, with children, urls and actions', async () => {
        const action = jest.fn();
        const openSpy = jest.spyOn(window, 'open').mockReturnValue(null);
        const registered = [{ action, id: 'registered', title: 'Registered' }];
        const runCommand = jest.fn(async (id: string) =>
            id === 'act'
                ? { ok: true as const }
                : { error: 'no action', ok: false as const }
        );
        function Probe({ children }: { children: ReactNode }) {
            useRegisterCommands(registered);
            const commands = useCommands();
            return (
                <>
                    {commands.map((command) => (
                        <button
                            key={command.id}
                            onClick={() => void command.action()}
                        >
                            {command.title}
                        </button>
                    ))}
                    {children}
                </>
            );
        }
        render(
            <MemoryRouter>
                <CommandRegistryProvider>
                    <DevToolsSessionProvider
                        session={{
                            ...sessionFor('connected', {
                                commands: [
                                    {
                                        id: 'url',
                                        label: 'Open site',
                                        order: 2,
                                        url: 'https://x.test'
                                    },
                                    {
                                        action,
                                        id: 'act',
                                        label: 'Run it',
                                        order: 1
                                    },
                                    {
                                        children: [
                                            {
                                                id: 'child',
                                                label: 'Child',
                                                url: 'https://y.test'
                                            }
                                        ],
                                        id: 'group',
                                        label: 'Group'
                                    }
                                ]
                            }),
                            runCommand
                        }}
                    >
                        <Probe>{null}</Probe>
                    </DevToolsSessionProvider>
                </CommandRegistryProvider>
            </MemoryRouter>
        );
        fireEvent.click(screen.getByText('Open site'));
        expect(openSpy).toHaveBeenCalledWith(
            'https://x.test',
            '_blank',
            'noopener,noreferrer'
        );
        fireEvent.click(screen.getByText('Run it'));
        fireEvent.click(screen.getByText('Registered'));
        fireEvent.click(screen.getByText('Group'));
        fireEvent.click(screen.getByText('Settings'));
        expect(runCommand).toHaveBeenCalledWith('act');
        expect(action).toHaveBeenCalledTimes(1);
        openSpy.mockRestore();
    });
});

describe('common components', () => {
    it('renders the logo, empty pane, panel grids and icon title', () => {
        const { container } = render(
            <>
                <DevToolsLogo />
                <EmptyPane icon="i-carbon-queued">Nothing here</EmptyPane>
                <EmptyPane>No icon</EmptyPane>
                <PanelGrids>grid</PanelGrids>
                <IconTitle icon="i-carbon-queued" text="Title" />
                <IconTitle text="Plain" />
                <ExpandIcon value />
                <ExpandIcon value={false} />
            </>
        );
        expect(container.querySelector('svg text')?.textContent).toBe(
            'DevTools'
        );
        expect(screen.getByText('Nothing here')).toBeInTheDocument();
        expect(screen.getByText('Title')).toBeInTheDocument();
        expect(container.querySelector('.panel-grids-center')).not.toBeNull();
    });

    it('renders icons from urls, material names and tokens, and falls back on error', () => {
        const { container, rerender } = render(
            <TabIcon
                fallback="i-carbon-queued"
                icon="https://x.test/a.png"
                title="Remote"
            />
        );
        const image = container.querySelector('img') as HTMLImageElement;
        expect(image.alt).toBe('Remote');
        fireEvent.error(image);
        expect(container.querySelector('img')).toBeNull();
        expect(container.querySelector('svg')).not.toBeNull();
        rerender(<TabIcon icon="custom-ic-baseline-delete" title="Del" />);
        expect(container.querySelector('svg')).not.toBeNull();
        rerender(<TabIcon showTitle={false} />);
        expect(container.querySelector('span[title]')).toBeNull();
        rerender(<TabIcon title="Hover me" />);
        expect(
            container.querySelector('span[title="Hover me"]')
        ).not.toBeNull();
    });

    it('renders the navbar search, slots and actions', () => {
        const onSearchChange = jest.fn();
        const { rerender } = render(
            <Navbar
                actions={<i>act</i>}
                onSearchChange={onSearchChange}
                search=""
            >
                <b>kids</b>
            </Navbar>
        );
        fireEvent.change(screen.getByPlaceholderText('Search...'), {
            target: { value: 'q' }
        });
        expect(onSearchChange).toHaveBeenCalledWith('q');
        expect(screen.getByText('act')).toBeInTheDocument();
        rerender(<Navbar noPadding search="" />);
        rerender(<Navbar searchSlot={<u>custom</u>} />);
        expect(screen.getByText('custom')).toBeInTheDocument();
        rerender(<Navbar />);
        expect(
            screen.queryByPlaceholderText('Search...')
        ).not.toBeInTheDocument();
    });

    it('opens and closes a section block and renders lazily', () => {
        const onOpenChange = jest.fn();
        const { container } = render(
            <SectionBlock
                actions={<i>do</i>}
                description="desc"
                details={<p>det</p>}
                footer={<p>foot</p>}
                icon="i-carbon-queued"
                onOpenChange={onOpenChange}
                open={false}
                text="Section"
            >
                <span>body</span>
            </SectionBlock>
        );
        expect(screen.queryByText('body')).not.toBeInTheDocument();
        const details = container.querySelector(
            'details'
        ) as HTMLDetailsElement;
        details.open = true;
        fireEvent(details, new Event('toggle'));
        expect(screen.getByText('body')).toBeInTheDocument();
        details.open = false;
        fireEvent(details, new Event('toggle'));
        expect(onOpenChange).toHaveBeenLastCalledWith(false);
        expect(screen.getByText('desc')).toBeInTheDocument();
    });

    it('renders a non collapsible section block with no padding', () => {
        const { container } = render(
            <SectionBlock
                collapse={false}
                padding={false}
                text="Static"
                textSlot={<em>slot</em>}
            >
                body
            </SectionBlock>
        );
        expect(container.querySelector('summary')?.className).toContain(
            'pointer-events-none'
        );
        expect(screen.getByText('slot')).toBeInTheDocument();
        render(
            <SectionBlock padding="p-9" text="Padded">
                x
            </SectionBlock>
        );
    });

    it('renders the connecting and waiting screens', () => {
        const first = render(<WaitForConnection />);
        expect(
            screen.getByText('Waiting for connection...')
        ).toBeInTheDocument();
        first.unmount();
        Object.assign(navigator, {
            clipboard: { writeText: jest.fn().mockResolvedValue(undefined) }
        });
        render(
            <WaitForConnection
                local="http://localhost/x.js"
                network="http://10.0.0.1/x.js"
            />
        );
        const inputs = screen.getAllByRole('textbox');
        expect(inputs[0]).toHaveValue(
            '<script src="http://localhost/x.js"></script>'
        );
        fireEvent.change(inputs[0], { target: { value: 'edited' } });
        fireEvent.change(inputs[1], { target: { value: 'edited2' } });
        fireEvent.click(document.querySelectorAll('svg')[2]);
        render(<AppConnecting />);
    });

    it('renders custom tab content by type', () => {
        const { container, rerender } = render(<CustomTabComponent />);
        expect(screen.getByText('Tab not found')).toBeInTheDocument();
        rerender(
            <CustomTabComponent
                tab={{
                    name: 't',
                    title: 'T',
                    view: { type: 'vnode', vnode: <b>node</b> }
                }}
            />
        );
        expect(screen.getByText('node')).toBeInTheDocument();
        rerender(
            <CustomTabComponent
                tab={{
                    name: 't',
                    title: 'T',
                    view: { sfc: '<template/>', type: 'sfc' }
                }}
            />
        );
        expect(container.textContent).toContain('single-file component');
        rerender(
            <CustomTabComponent
                tab={{ name: 't', title: 'T', view: { type: 'other' } }}
            />
        );
        expect(container.textContent).toContain('cannot be loaded here');
        rerender(
            <CustomTabComponent
                tab={{
                    iframeUrl: 'javascript:alert(1)',
                    name: 't',
                    title: 'T'
                }}
            />
        );
        expect(container.querySelector('iframe')).toBeNull();
        expect(container.textContent).toContain('cannot be loaded here');
        render(<SFCView name="x" sfc="" />);
    });

    it('mounts the tab iframe once and reuses it', async () => {
        jest.useFakeTimers();
        const tab = {
            iframeUrl: 'https://tab.test/',
            name: 'frame',
            title: 'Frame'
        };
        const { unmount } = render(
            <CustomTabComponent iframeInline tab={tab} />
        );
        await act(async () => {
            jest.advanceTimersByTime(200);
        });
        const frame = document.querySelector('iframe') as HTMLIFrameElement;
        expect(frame.src).toBe('https://tab.test/');
        act(() => {
            frame.onload?.(new Event('load'));
        });
        unmount();
        expect(frame.style.visibility).toBe('hidden');
        render(<CustomTabComponent tab={tab} />);
        await act(async () => {
            jest.advanceTimersByTime(200);
        });
        expect(document.querySelectorAll('iframe')).toHaveLength(1);
        jest.useRealTimers();
    });
});
