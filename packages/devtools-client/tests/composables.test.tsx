import {
    act,
    fireEvent,
    render,
    renderHook,
    screen
} from '@testing-library/react';
import { useRef, type ReactNode } from 'react';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import {
    CollapseProvider,
    SelectProvider,
    StateEditorProvider,
    clientStateKey,
    getCategorizedTabs,
    resetDevtoolsClientState,
    updateDevtoolsClientState,
    useActiveAppRecords,
    useAllTabs,
    useCollapse,
    useCopy,
    useCustomInspectorTabs,
    useDevToolsState,
    useDevtoolsClientState,
    useHostEnv,
    useHover,
    useOpenInEditor,
    useSelect,
    useStateEditor,
    useStateEditorDrafting
} from '../src/composables';
import { DevToolsSessionProvider } from '../src/session';
import { showNotification } from '@devtools/ui/kit';

jest.mock('@devtools/ui/kit', () => ({
    ...jest.requireActual('@devtools/ui/kit'),
    showNotification: jest.fn()
}));

function sessionWith(
    patch: Partial<ReturnType<typeof createInitialDevToolsCoreState>>,
    openSource = jest.fn()
) {
    const snapshot = {
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), ...patch },
        status: 'connected' as const
    };
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        openSource,
        subscribe: () => () => {}
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
        <DevToolsSessionProvider session={session}>
            {children}
        </DevToolsSessionProvider>
    );
    return { openSource, wrapper };
}

beforeEach(() => {
    localStorage.clear();
    resetDevtoolsClientState();
    jest.clearAllMocks();
});

describe('useHostEnv', () => {
    it('reports a separate window outside any frame', () => {
        expect(useHostEnv()).toBe('separate-window');
    });
    it('reports electron, chrome and iframe hosts', () => {
        const agent = jest
            .spyOn(navigator, 'userAgent', 'get')
            .mockReturnValue('Electron/30');
        expect(useHostEnv()).toBe('electron');
        agent.mockRestore();
        Object.assign(globalThis, {
            chrome: { devtools: { inspectedWindow: {} } }
        });
        expect(useHostEnv()).toBe('chrome');
        Reflect.deleteProperty(globalThis, 'chrome');
        const frame = document.createElement('iframe');
        document.body.append(frame);
        const frameWindow = frame.contentWindow as Window;
        expect(useHostEnv(frameWindow)).toBe('iframe');
        frame.remove();
    });
});

describe('useHover', () => {
    it('tracks mouse enter and leave', () => {
        const enter = jest.fn();
        const leave = jest.fn();
        function Probe() {
            const ref = useRef<HTMLDivElement>(null);
            const { isHovering } = useHover(ref, { enter, leave });
            return (
                <div data-testid="el" ref={ref}>
                    {String(isHovering)}
                </div>
            );
        }
        render(<Probe />);
        const el = screen.getByTestId('el');
        fireEvent.mouseEnter(el);
        expect(el.textContent).toBe('true');
        fireEvent.mouseLeave(el);
        expect(el.textContent).toBe('false');
        expect(enter).toHaveBeenCalledTimes(1);
        expect(leave).toHaveBeenCalledTimes(1);
    });
    it('does nothing without an element', () => {
        const { result } = renderHook(() =>
            useHover({ current: null }, { initial: true })
        );
        expect(result.current.isHovering).toBe(true);
    });
});

describe('collapse and select contexts', () => {
    it('toggles collapse per id and records linked ids', () => {
        const { result } = renderHook(() => useCollapse('g', 'a', ['b', 'c']), {
            wrapper: ({ children }) => (
                <CollapseProvider id="g">{children}</CollapseProvider>
            )
        });
        expect(result.current.isExpanded).toBe(false);
        act(() => result.current.toggleCollapse());
        expect(result.current.isExpanded).toBe(true);
    });
    it('throws without a provider', () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => renderHook(() => useCollapse('g', 'a'))).toThrow(
            'No CollapseProvider'
        );
        expect(() => renderHook(() => useSelect('g', 'a'))).toThrow(
            'No SelectProvider'
        );
    });
    it('selects one id per group and notifies', () => {
        const onSelect = jest.fn();
        const { result } = renderHook(() => useSelect('g', 'a', onSelect), {
            wrapper: ({ children }) => (
                <SelectProvider id="g">{children}</SelectProvider>
            )
        });
        expect(result.current.isSelected).toBe(false);
        act(() => result.current.toggleSelected('a'));
        expect(result.current.isSelected).toBe(true);
        expect(onSelect).toHaveBeenCalledWith('a');
    });
});

describe('state editor', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <StateEditorProvider
            value={{ disableEdit: false, inspectorId: 'i', nodeId: 'n1' }}
        >
            {children}
        </StateEditorProvider>
    );
    it('toggles editing and the edit type', () => {
        const { result } = renderHook(() => useStateEditor(), { wrapper });
        expect(result.current.nodeId).toBe('n1');
        act(() => result.current.toggleEditing('number'));
        expect(result.current.editing).toBe(true);
        expect(result.current.editingType).toBe('number');
        act(() => result.current.setEditingText('4'));
        act(() => result.current.setEditingType('null'));
        expect(result.current.editingText).toBe('4');
    });
    it('requires a provider', () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => renderHook(() => useStateEditor())).toThrow(
            'No StateEditorProvider'
        );
    });
    it('drafts the next free key for objects and arrays', () => {
        const { result } = renderHook(() => useStateEditorDrafting());
        act(() => result.current.addNewProp('object', { newProp1: 1 }));
        expect(result.current.draftingNewProp).toEqual({
            enable: true,
            key: 'newProp2',
            value: 'undefined'
        });
        act(() => result.current.addNewProp('array', [1, 2, 3]));
        expect(result.current.draftingNewProp.key).toBe('3');
        act(() => result.current.resetDrafting());
        expect(result.current.draftingNewProp.enable).toBe(false);
    });
});

describe('useCopy', () => {
    it('copies and notifies', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { clipboard: { writeText } });
        const { result } = renderHook(() => useCopy());
        await act(async () => result.current.copy('x'));
        expect(writeText).toHaveBeenCalledWith('x');
        expect(showNotification).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'success' })
        );
        expect(result.current.copied).toBe(true);
    });
    it('reports failures unless silent', async () => {
        Object.assign(navigator, {
            clipboard: { writeText: jest.fn().mockRejectedValue(new Error()) }
        });
        const { result } = renderHook(() => useCopy());
        await act(async () => result.current.copy('x'));
        expect(showNotification).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'error' })
        );
        jest.clearAllMocks();
        await act(async () => result.current.copy('x', { silent: true }));
        expect(showNotification).not.toHaveBeenCalled();
    });
    it('stays silent on success when asked', async () => {
        Object.assign(navigator, {
            clipboard: { writeText: jest.fn().mockResolvedValue(undefined) }
        });
        const { result } = renderHook(() => useCopy());
        await act(async () => result.current.copy('x', { silent: true }));
        expect(showNotification).not.toHaveBeenCalled();
    });
});

describe('client state', () => {
    it('persists, merges stored values over defaults and resets', async () => {
        localStorage.setItem(
            clientStateKey,
            JSON.stringify({ scale: 2, tabSettings: { pinnedTabs: ['x'] } })
        );
        await jest.isolateModulesAsync(async () => {
            const fresh = await import('../src/composables/state');
            expect(fresh.getDevtoolsClientState().scale).toBe(2);
            expect(fresh.getDevtoolsClientState().tabSettings).toEqual({
                hiddenTabCategories: [],
                hiddenTabs: [],
                pinnedTabs: ['x']
            });
        });
        const { result } = renderHook(() => useDevtoolsClientState());
        act(() => result.current[1]({ scale: 3 }));
        expect(result.current[0].scale).toBe(3);
        expect(
            JSON.parse(localStorage.getItem(clientStateKey) ?? '{}').scale
        ).toBe(3);
        act(() => resetDevtoolsClientState());
        expect(result.current[0].scale).toBe(1);
    });
    it('resets split-screen size when it is disabled', () => {
        updateDevtoolsClientState({
            splitScreen: { enabled: true, size: [30, 70], view: 'overview' }
        });
        updateDevtoolsClientState((state) => ({
            splitScreen: { ...state.splitScreen, enabled: false }
        }));
        const { result } = renderHook(() => useDevtoolsClientState());
        expect(result.current[0].splitScreen.size).toEqual([50, 50]);
    });
    it('ignores corrupt storage and mirrors reduced motion', async () => {
        localStorage.setItem(clientStateKey, '{nope');
        await jest.isolateModulesAsync(async () => {
            const fresh = await import('../src/composables/state');
            expect(fresh.getDevtoolsClientState().scale).toBe(1);
        });
        const listeners: (() => void)[] = [];
        const query = {
            addEventListener: (_: string, fn: () => void) => listeners.push(fn),
            matches: true,
            removeEventListener: jest.fn()
        };
        window.matchMedia = jest.fn().mockReturnValue(query);
        const { result } = renderHook(() => useDevtoolsClientState());
        expect(result.current[0].reduceMotion).toBe(true);
        query.matches = false;
        act(() => listeners.forEach((fn) => fn()));
        expect(result.current[0].reduceMotion).toBe(false);
    });
});

describe('session-backed adapters', () => {
    it('derives tab and detection state from the session', () => {
        const { wrapper } = sessionWith({
            customInspectors: [
                {
                    icon: 'i-x',
                    id: 'router-inspector:1',
                    label: 'Router',
                    pluginId: 'p'
                }
            ],
            customTabs: [{ category: 'app', name: 'extra', title: 'Extra' }]
        });
        const { result } = renderHook(
            () => ({
                inspectors: useCustomInspectorTabs(),
                state: useDevToolsState(),
                tabs: useAllTabs()
            }),
            { wrapper }
        );
        expect(result.current.state.connected).toBe(true);
        expect(result.current.state.vitePluginDetected).toBe(false);
        expect(result.current.inspectors[0].path).toBe(
            'custom-inspector-tab-view/router-inspector:1'
        );
        const names = result.current.tabs.flattenedTabs.map((tab) => tab.name);
        expect(names).toEqual(
            expect.arrayContaining([
                'overview',
                'components',
                'router',
                'extra'
            ])
        );
        expect(names).not.toContain('assets');
        expect(names).not.toContain('stores');
    });
    it('shows vite-only tabs once the plugin supplied data, and honours pins and hides', () => {
        const { wrapper } = sessionWith({
            assets: [{ id: 'a', path: '/a.png', type: 'image' }]
        });
        act(() =>
            updateDevtoolsClientState({
                tabSettings: {
                    hiddenTabCategories: ['advanced'],
                    hiddenTabs: ['pages'],
                    pinnedTabs: ['Timeline', 'assets']
                }
            })
        );
        const { result } = renderHook(() => useAllTabs(), { wrapper });
        const [pinned] = result.current.categorizedTabs[0];
        expect(pinned.name).toBe('pinned');
        expect(result.current.categorizedTabs[0][1].map((t) => t.name)).toEqual(
            ['Timeline', 'assets']
        );
        const enabled = result.current.enabledFlattenTabs.map((t) => t.name);
        expect(enabled).not.toContain('pages');
        expect(enabled).not.toContain('graph');
        const regrouped = getCategorizedTabs(
            result.current.flattenedTabs,
            result.current.enabledTabs,
            ['Timeline', 'assets']
        );
        expect(
            regrouped.find(([meta]) => meta.name === 'pinned')?.[1]
        ).toHaveLength(2);
    });
    it('hides the stores tab unless a stores inspector exists, and keeps duplicate custom tabs out', () => {
        const { wrapper } = sessionWith({
            customInspectors: [{ id: 'stores', label: 'Stores' }],
            customTabs: [{ category: 'app', name: 'overview', title: 'Dup' }]
        });
        const { result } = renderHook(() => useAllTabs(), { wrapper });
        const names = result.current.flattenedTabs.map((t) => t.name);
        expect(names.filter((n) => n === 'stores')).toHaveLength(1);
        expect(names.filter((n) => n === 'overview')).toHaveLength(1);
    });
    it('maps roots to app records', () => {
        const { wrapper } = sessionWith({
            roots: [{ id: 'r1', label: 'Main', rendererId: 1 }, { id: 'r2' }],
            selectedRootId: 'r2'
        });
        const { result } = renderHook(() => useActiveAppRecords(), { wrapper });
        expect(result.current.activeAppRecords.map((r) => r.name)).toEqual([
            'Main',
            'r2'
        ]);
        expect(result.current.activeAppRecordId).toBe('r2');
        expect(result.current.activeAppRecord?.id).toBe('r2');
    });
    it('falls back to the first root and to nothing without a session', () => {
        const { wrapper } = sessionWith({ roots: [{ id: 'r1' }] });
        expect(
            renderHook(() => useActiveAppRecords(), { wrapper }).result.current
                .activeAppRecordId
        ).toBe('r1');
        const empty = renderHook(() => useActiveAppRecords()).result.current;
        expect(empty.activeAppRecordId).toBeNull();
    });
    it('opens a source through the session', async () => {
        const { openSource, wrapper } = sessionWith({});
        const { result } = renderHook(() => useOpenInEditor(), { wrapper });
        await result.current({
            columnNumber: 1,
            fileName: 'a.tsx',
            lineNumber: 2
        });
        expect(openSource).toHaveBeenCalledWith({
            columnNumber: 1,
            fileName: 'a.tsx',
            lineNumber: 2
        });
        await renderHook(() => useOpenInEditor()).result.current({
            columnNumber: 1,
            fileName: 'a',
            lineNumber: 1
        });
    });
});
