import { act, screen } from '@testing-library/react';
import { mountDevToolsClient, type MountedDevToolsClient } from '../src';

describe('mountDevToolsClient', () => {
    it('mounts and unmounts the client app from an embedding container', async () => {
        const container = document.createElement('div');
        document.body.append(container);
        let mounted: MountedDevToolsClient;

        await act(async () => {
            mounted = mountDevToolsClient(container);
        });

        expect(mounted!.root).toBeDefined();
        expect(
            await screen.findByRole('img', { name: 'React logo' })
        ).toBeInTheDocument();

        act(() => {
            mounted!.unmount();
        });

        expect(
            screen.queryByRole('img', { name: 'React logo' })
        ).not.toBeInTheDocument();
        container.remove();
    });
});
