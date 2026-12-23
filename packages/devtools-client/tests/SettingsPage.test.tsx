import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import {
    getDevtoolsClientState,
    resetDevtoolsClientState,
    updateDevtoolsClientState
} from '../src/composables';
import { SettingsPage } from '../src/pages/settings';
import { DevToolsSessionProvider } from '../src/session';

function renderPage() {
    const snapshot = {
        sessionId: 's',
        state: createInitialDevToolsCoreState(),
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
                <SettingsPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('SettingsPage', () => {
    beforeEach(() => resetDevtoolsClientState());

    it('lists the tab categories and toggles a tab', () => {
        renderPage();
        expect(screen.getByText('DevTools Settings')).toBeTruthy();
        const row = screen
            .getByText('Components')
            .closest('[role="checkbox"]')!;
        fireEvent.click(row);
        expect(getDevtoolsClientState().tabSettings.hiddenTabs).toContain(
            'components'
        );
        fireEvent.click(row);
        expect(getDevtoolsClientState().tabSettings.hiddenTabs).not.toContain(
            'components'
        );
    });

    it('toggles a category', () => {
        renderPage();
        fireEvent.click(screen.getByText('app').closest('[role="checkbox"]')!);
        expect(
            getDevtoolsClientState().tabSettings.hiddenTabCategories
        ).toContain('app');
    });

    it('pins, reorders and unpins tabs', () => {
        renderPage();
        const pins = () => screen.getAllByTitle('Pin tab');
        fireEvent.click(pins()[0]!);
        fireEvent.click(pins()[1]!);
        const pinned = getDevtoolsClientState().tabSettings.pinnedTabs;
        expect(pinned).toHaveLength(2);
        expect(
            (screen.getAllByTitle('Move up')[0] as HTMLButtonElement).disabled
        ).toBe(true);
        fireEvent.click(screen.getAllByTitle('Move down')[0]!);
        expect(getDevtoolsClientState().tabSettings.pinnedTabs).toEqual([
            pinned[1],
            pinned[0]
        ]);
        fireEvent.click(screen.getAllByTitle('Move up')[1]!);
        expect(getDevtoolsClientState().tabSettings.pinnedTabs).toEqual(pinned);
        fireEvent.click(screen.getAllByTitle('Pin tab')[0]!);
        expect(getDevtoolsClientState().tabSettings.pinnedTabs).toHaveLength(1);
    });

    it('changes the sidebar checkboxes and the scale', () => {
        const { container } = renderPage();
        fireEvent.click(
            screen.getByText('Expand Sidebar').previousElementSibling!
        );
        expect(getDevtoolsClientState().expandSidebar).toBe(true);
        fireEvent.click(
            screen.getByText('Scrollable Sidebar').previousElementSibling!
        );
        expect(getDevtoolsClientState().scrollableSidebar).toBe(false);
        expect(container.textContent).toContain('Normal');
    });

    it('shows the feature settings outside the Chrome panel', () => {
        renderPage();
        expect(screen.getByText('Features')).toBeTruthy();
        fireEvent.click(
            screen.getByText('Always show the floating panel')
                .previousElementSibling!
        );
        expect(getDevtoolsClientState().showPanel).toBe(false);
    });

    it('asks before resetting local state', () => {
        updateDevtoolsClientState({ scale: 2 });
        renderPage();
        fireEvent.click(screen.getByText('Reset Local Settings & State'));
        expect(screen.getByText('Clear Local Settings & State')).toBeTruthy();
    });
});
