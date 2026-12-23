import { act, screen } from '@testing-library/react';
import {
    mountDevToolsClient,
    useDevToolsSessionSnapshot,
    getSessionRuntimeSnapshot
} from '../src';
import type {
    DevToolsSession,
    DevToolsSessionSnapshot
} from '@devtools/core/browser';

describe('host session provider', () => {
    it.each(['error', 'waiting', 'connecting', 'disconnected'] as const)(
        'does not show Connected or renderer facts for a %s host session',
        async (status) => {
            const snapshot = {
                sessionId: 'panel',
                status,
                ...(status === 'error' ? { error: 'Protocol mismatch' } : {})
            };
            const session: DevToolsSession = {
                getSnapshot: () => snapshot,
                subscribe: () => () => {},
                connect: async () => {},
                dispose: () => {}
            };
            const container = document.createElement('div');
            document.body.append(container);
            let mounted: ReturnType<typeof mountDevToolsClient>;
            await act(async () => {
                mounted = mountDevToolsClient(container, { session });
            });
            expect(screen.queryByText('Connected')).not.toBeInTheDocument();
            expect(screen.queryByText('18.3.1')).not.toBeInTheDocument();
            expect(
                screen.getByRole('img', { name: 'React logo' })
            ).toBeInTheDocument();
            if (status === 'error')
                expect(container.textContent).toContain('Protocol mismatch');
            act(() => {
                mounted.unmount();
            });
            container.remove();
        }
    );
    it('keeps one effective StrictMode subscription and disposes the host session on unmount', async () => {
        let snapshot: DevToolsSessionSnapshot = {
            sessionId: 'native-panel',
            status: 'connecting'
        };
        const listeners = new Set<() => void>();
        const session: DevToolsSession = {
            getSnapshot: () => snapshot,
            subscribe(listener) {
                listeners.add(listener);
                return () => {
                    listeners.delete(listener);
                };
            },
            connect: jest.fn(async () => {}),
            dispose: jest.fn()
        };
        function Consumer() {
            return <output>{useDevToolsSessionSnapshot()?.status}</output>;
        }
        const container = document.createElement('div');
        document.body.append(container);
        let mounted: ReturnType<typeof mountDevToolsClient>;
        await act(async () => {
            mounted = mountDevToolsClient(container, {
                session,
                children: <Consumer />
            });
        });
        expect(listeners.size).toBe(1);
        expect(session.connect).toHaveBeenCalledTimes(1);
        act(() => {
            snapshot = { ...snapshot, status: 'error', error: 'Rejected' };
            listeners.forEach((listener) => listener());
        });
        expect(screen.getByText('error')).toBeInTheDocument();
        act(() => {
            mounted.unmount();
        });
        expect(listeners.size).toBe(0);
        expect(session.dispose).toHaveBeenCalledTimes(1);
        container.remove();
    });
    it.each([
        'waiting',
        'connecting',
        'connected',
        'error',
        'disconnected'
    ] as const)(
        'maps %s honestly without inventing renderers or roots',
        (status) => {
            expect(
                getSessionRuntimeSnapshot({ sessionId: 'test', status })
            ).toMatchObject({
                reactStatus: 'not-detected',
                rootStatus: 'empty',
                selectionStatus: 'none',
                connectionStatus:
                    status === 'connected'
                        ? 'connected'
                        : status === 'waiting' || status === 'connecting'
                          ? 'waiting'
                          : 'disconnected'
            });
        }
    );
});
