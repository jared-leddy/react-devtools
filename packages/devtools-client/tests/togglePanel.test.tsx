import { fireEvent, render } from '@testing-library/react';
import {
    togglePanel,
    togglePanelMessage,
    useTogglePanelShortcut
} from '../src/composables/panel';

function Shortcut() {
    useTogglePanelShortcut();
    return null;
}

describe('toggling the overlay panel from the client', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'parent');
    afterEach(() => {
        if (original) Object.defineProperty(window, 'parent', original);
    });
    function insideOverlay() {
        const postMessage = jest.fn();
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: { postMessage }
        });
        return postMessage;
    }

    it('does nothing outside an iframe', () => {
        const post = jest.spyOn(window, 'postMessage');
        togglePanel(false);
        expect(post).not.toHaveBeenCalled();
    });

    it('asks the overlay to show, hide or flip the panel', () => {
        const postMessage = insideOverlay();
        togglePanel(false);
        togglePanel(true);
        togglePanel();
        expect(postMessage.mock.calls).toEqual([
            [{ type: togglePanelMessage, visible: false }, '*'],
            [{ type: togglePanelMessage, visible: true }, '*'],
            [{ type: togglePanelMessage, visible: undefined }, '*']
        ]);
    });

    it('forwards Alt+Shift+D while the panel has focus', () => {
        const postMessage = insideOverlay();
        const { unmount } = render(<Shortcut />);
        fireEvent.keyDown(window, { altKey: true, code: 'KeyD' });
        fireEvent.keyDown(window, { code: 'KeyD', shiftKey: true });
        expect(postMessage).not.toHaveBeenCalled();
        fireEvent.keyDown(window, {
            altKey: true,
            code: 'KeyD',
            shiftKey: true
        });
        expect(postMessage).toHaveBeenCalledTimes(1);
        unmount();
        fireEvent.keyDown(window, {
            altKey: true,
            code: 'KeyD',
            shiftKey: true
        });
        expect(postMessage).toHaveBeenCalledTimes(1);
    });
});
