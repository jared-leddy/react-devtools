import {
    clientStateFactory,
    clientStateMessage,
    notifyParentOfClientState,
    updateDevtoolsClientState
} from '../src/composables/state';

describe('client state message to the overlay', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'parent');
    afterEach(() => {
        if (original) Object.defineProperty(window, 'parent', original);
    });

    it('does nothing outside an iframe', () => {
        const post = jest.spyOn(window, 'postMessage');
        notifyParentOfClientState(clientStateFactory());
        expect(post).not.toHaveBeenCalled();
    });

    it('posts the panel settings to the parent when the state changes', () => {
        const postMessage = jest.fn();
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: { postMessage }
        });
        updateDevtoolsClientState({ reduceMotion: true, showPanel: false });
        expect(postMessage).toHaveBeenCalledWith(
            {
                state: {
                    interactionCloseOnOutsideClick: false,
                    minimizePanelInteractive: 5000,
                    reduceMotion: true,
                    showPanel: false
                },
                type: clientStateMessage
            },
            '*'
        );
    });
});
