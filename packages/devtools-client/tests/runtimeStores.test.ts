import {
    getClientRouteEnvironment,
    setClientRouteEnvironment
} from '../src/environment';
import {
    getClientRuntimeSnapshot,
    resetClientRuntimeForTests,
    setClientRuntimeState,
    subscribeToClientRuntime
} from '../src/runtime';

describe('client environment', () => {
    it('defaults to standalone and merges updates', () => {
        expect(getClientRouteEnvironment().transport).toBe('standalone');
        setClientRouteEnvironment({ transport: 'extension' });
        expect(getClientRouteEnvironment().transport).toBe('extension');
    });
});

describe('client runtime state', () => {
    it('notifies subscribers and resets', () => {
        const listener = jest.fn();
        const unsubscribe = subscribeToClientRuntime(listener);
        setClientRuntimeState({ connectionStatus: 'connected' });
        expect(listener).toHaveBeenCalledTimes(1);
        expect(getClientRuntimeSnapshot().connectionStatus).toBe('connected');
        unsubscribe();
        setClientRuntimeState({ connectionStatus: 'disconnected' });
        expect(listener).toHaveBeenCalledTimes(1);
        resetClientRuntimeForTests();
        expect(getClientRuntimeSnapshot().connectionStatus).toBe('waiting');
    });
});
