const KEY = '__REACT_DEVTOOLS_CLIENT_STATE__';

function load(stored: unknown) {
    localStorage.clear();
    if (stored !== undefined)
        localStorage.setItem(
            KEY,
            typeof stored === 'string' ? stored : JSON.stringify(stored)
        );
    let state!: ReturnType<
        typeof import('../src/composables/state').getDevtoolsClientState
    >;
    jest.isolateModules(() => {
        const module = jest.requireActual<
            typeof import('../src/composables/state')
        >('../src/composables/state');
        state = module.getDevtoolsClientState();
    });
    return state;
}

describe('stored client settings', () => {
    it('keeps valid stored values', () => {
        const state = load({
            componentsSplit: 35,
            expandSidebar: true,
            scale: 14 / 15,
            tabSettings: { hiddenTabs: ['assets'] }
        });

        expect(state.componentsSplit).toBe(35);
        expect(state.expandSidebar).toBe(true);
        expect(state.scale).toBeCloseTo(14 / 15);
        expect(state.tabSettings.hiddenTabs).toEqual(['assets']);
        expect(state.tabSettings.pinnedTabs).toEqual([]);
    });

    it('falls back to defaults for unreadable storage', () => {
        expect(load('{not json').scale).toBe(1);
        expect(load('[1,2]').scale).toBe(1);
        expect(load('"text"').expandSidebar).toBe(false);
    });

    it('ignores values of the wrong type instead of crashing on them', () => {
        const state = load({
            expandSidebar: 'yes',
            scale: 'huge',
            tabSettings: { hiddenTabs: 5, pinnedTabs: [1, 2] },
            splitScreen: { enabled: 1, size: 'wide', view: 7 }
        });

        expect(state.expandSidebar).toBe(false);
        expect(state.scale).toBe(1);
        expect(state.tabSettings.hiddenTabs).toEqual([]);
        expect(state.tabSettings.pinnedTabs).toEqual([]);
        expect(state.splitScreen).toEqual({
            enabled: false,
            size: [50, 50],
            view: 'overview'
        });
    });

    it('bounds numbers, routes, sizes and oversized entries', () => {
        const state = load({
            componentsSplit: 0,
            minimizePanelInteractive: 12345,
            route: 'javascript:alert(1)',
            scale: 9999,
            splitScreen: { enabled: true, size: [1, 99], view: 'timeline' },
            tabSettings: { hiddenTabs: Array(500).fill('x') }
        });

        expect(state.componentsSplit).toBe(10);
        expect(state.minimizePanelInteractive).toBe(5000);
        expect(state.route).toBe('/');
        expect(state.scale).toBe(2);
        expect(state.splitScreen.size).toEqual([10, 90]);
        expect(state.tabSettings.hiddenTabs).toEqual([]);
        expect(load({ route: 'x'.repeat(1000) }).route).toBe('/');
    });

    it('drops unknown keys', () => {
        expect(load({ injected: { deep: true } })).not.toHaveProperty(
            'injected'
        );
    });
});
