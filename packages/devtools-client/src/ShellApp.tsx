import { useEffect, useMemo } from 'react';
import './shell.css';
import {
    MemoryRouter,
    Navigate,
    Route,
    Routes,
    useLocation,
    useNavigate,
    type MemoryRouterProps
} from 'react-router';
import { useDevToolsColorMode } from '@devtools/ui/kit';
import { AppConnecting } from './components/AppConnecting';
import { CommandPalette } from './components/CommandPalette';
import { Pane, Splitpanes } from './components/common/Splitpanes';
import { SideNav } from './components/common/SideNav';
import { SplitScreen } from './components/common/SplitScreen';
import {
    CommandRegistryProvider,
    togglePanel,
    updateDevtoolsClientState,
    useCopy,
    useDevToolsState,
    useDevtoolsClientState,
    useRegisterCommands,
    useTogglePanelShortcut,
    type CommandItem
} from './composables';
import { CUSTOM_INSPECTOR_TAB_VIEW, CUSTOM_TAB_VIEW } from './constants/tab';
import { getPageComponent } from './pages/registry';
import { useDevToolsSessionSnapshot } from './session';
import { cx } from './utils/cx';

interface EyeDropperResult {
    sRGBHex: string;
}
type EyeDropperConstructor = new () => {
    open: () => Promise<EyeDropperResult>;
};

function useEyeDropperCommands(): CommandItem[] {
    const { copy } = useCopy();
    return useMemo(() => {
        const EyeDropper = (
            globalThis as { EyeDropper?: EyeDropperConstructor }
        ).EyeDropper;
        if (!EyeDropper) return [];
        return [
            {
                action: async () => {
                    togglePanel(false);
                    const { sRGBHex } = (await new EyeDropper().open()) ?? {};
                    if (sRGBHex) copy(sRGBHex);
                },
                icon: 'i-carbon-eyedropper',
                id: 'action:eye-dropper',
                title: 'Color Picker'
            }
        ];
    }, [copy]);
}

function Page({ path }: { path: string }) {
    const PageComponent = getPageComponent(path);
    return <PageComponent />;
}

function Shell() {
    useDevToolsColorMode();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const snapshot = useDevToolsSessionSnapshot();
    const { connected } = useDevToolsState();
    const [
        { expandSidebar, isFirstVisit, route, scale, splitScreen, reduceMotion }
    ] = useDevtoolsClientState();
    const isUtilityView = pathname.startsWith('/__') || pathname === '/';

    useRegisterCommands(useEyeDropperCommands());
    useTogglePanelShortcut();

    useEffect(() => {
        document.documentElement.style.fontSize = `${scale * 15}px`;
    }, [scale]);
    useEffect(() => {
        document.documentElement.classList.toggle(
            'reduce-motion',
            reduceMotion
        );
    }, [reduceMotion]);
    useEffect(() => {
        if (connected && !routeFromLocation())
            void navigate(isFirstVisit ? '/components' : route, {
                replace: true
            });
        // restore the last route once, when the connection comes up
    }, [connected]);
    useEffect(() => {
        if (
            connected &&
            pathname !== '/' &&
            !pathname.includes('__') &&
            pathname !== route
        )
            updateDevtoolsClientState({ isFirstVisit: false, route: pathname });
    }, [connected, pathname, route]);

    return (
        <main className="ui-bg-base fixed inset-0 h-screen w-screen">
            {!connected ? (
                <AppConnecting>
                    {snapshot?.status === 'error' && snapshot.error ? (
                        <p className="text-base-color pt-5 text-center">
                            {snapshot.error}
                        </p>
                    ) : null}
                </AppConnecting>
            ) : (
                <div
                    className={cx(
                        'transition-base bg-base h-screen overflow-hidden font-sans',
                        isUtilityView
                            ? 'flex'
                            : expandSidebar
                              ? 'grid grid-cols-[250px_1fr]'
                              : 'grid grid-cols-[50px_1fr]'
                    )}
                >
                    {!isUtilityView ? <SideNav /> : null}
                    <Splitpanes
                        className="h-full overflow-hidden"
                        onResize={(size) =>
                            updateDevtoolsClientState((state) => ({
                                splitScreen: {
                                    ...state.splitScreen,
                                    size: size as [number, number]
                                }
                            }))
                        }
                    >
                        <Pane
                            className="overflow-auto!"
                            minSize={10}
                            size={splitScreen.size[0]}
                        >
                            <Routes>
                                <Route
                                    element={
                                        <Navigate replace to="/components" />
                                    }
                                    path="/"
                                />
                                {[
                                    'overview',
                                    'components',
                                    'pages',
                                    'timeline',
                                    'assets',
                                    'graph',
                                    'router',
                                    'stores',
                                    'settings'
                                ].map((path) => (
                                    <Route
                                        element={<Page path={path} />}
                                        key={path}
                                        path={`/${path}`}
                                    />
                                ))}
                                <Route
                                    element={<Page path={CUSTOM_TAB_VIEW} />}
                                    path={`/${CUSTOM_TAB_VIEW}/:name`}
                                />
                                <Route
                                    element={
                                        <Page
                                            path={CUSTOM_INSPECTOR_TAB_VIEW}
                                        />
                                    }
                                    path={`/${CUSTOM_INSPECTOR_TAB_VIEW}/:name`}
                                />
                            </Routes>
                        </Pane>
                        {!isUtilityView && splitScreen.enabled ? (
                            <Pane
                                className="relative overflow-auto!"
                                size={splitScreen.size[1]}
                            >
                                <SplitScreen />
                            </Pane>
                        ) : null}
                    </Splitpanes>
                </div>
            )}
            <CommandPalette />
        </main>
    );
}

/**
 * Opening the client at `?route=/assets` starts on that page. Tabs the session
 * has no data for are absent from the rail, so this is the only way to reach
 * them directly (used by the parity harness).
 */
function routeFromLocation(): string[] | undefined {
    const route = new URLSearchParams(window.location.search).get('route');
    return route && /^\/(?!\/)/.test(route) ? [route] : undefined;
}

export interface ShellAppProps {
    initialEntries?: MemoryRouterProps['initialEntries'];
}

/**
 * Port of App.vue. Mounted instead of the legacy `App` while pages are ported;
 * see docs/port/MANIFEST.md.
 */
export function ShellApp({ initialEntries }: ShellAppProps) {
    return (
        <MemoryRouter initialEntries={initialEntries ?? routeFromLocation()}>
            <CommandRegistryProvider>
                <Shell />
            </CommandRegistryProvider>
        </MemoryRouter>
    );
}
