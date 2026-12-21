import type * as Kit from '@devtools/kit';
import type { createPageActions as CreatePageActions } from '../src/pageActions.js';
import { createDevToolsCoreStateStore } from '../src/state.js';

function setup() {
    let loaded:
        | { actions: ReturnType<typeof CreatePageActions>; kit: typeof Kit }
        | undefined;

    jest.isolateModules(() => {
        const kit = jest.requireActual<typeof Kit>('@devtools/kit');

        kit.resetDevToolsPluginRegistry();
        loaded = {
            actions: jest
                .requireActual<{ createPageActions: typeof CreatePageActions }>(
                    '../src/pageActions.js'
                )
                .createPageActions(createDevToolsCoreStateStore()),
            kit
        };
    });

    return loaded!;
}

describe('page actions', () => {
    it('runs a registered command in the page and reports success', async () => {
        const { actions, kit } = setup();
        const action = jest.fn();

        kit.addCustomCommand({ action, id: 'refresh', label: 'Refresh' });

        await expect(actions.runCommand('refresh')).resolves.toEqual({
            ok: true
        });
        expect(action).toHaveBeenCalledTimes(1);
    });

    it('reports a failing command, an unknown id and a malformed id', async () => {
        const { actions, kit } = setup();

        kit.addCustomCommand({
            action: () => {
                throw new Error('boom');
            },
            id: 'bad',
            label: 'Bad'
        });

        await expect(actions.runCommand('bad')).resolves.toEqual({
            error: 'boom',
            ok: false
        });
        await expect(actions.runCommand('nope')).resolves.toMatchObject({
            error: 'Unknown command: nope',
            ok: false
        });
        for (const id of ['', 'x'.repeat(513), 5 as unknown as string])
            await expect(actions.runCommand(id)).resolves.toEqual({
                error: 'Invalid command id',
                ok: false
            });
    });

    it('navigates through an adapter and refuses off-app targets', async () => {
        const { actions, kit } = setup();
        const navigate = jest.fn();

        kit.registerDevToolsPluginContext({
            context: kit.createDevToolsContext(),
            hasRoot: true
        });
        kit.setupDevToolsPlugin({ id: 'r', label: 'R' }, (api) => {
            api.registerRouterAdapter({
                getRouteTree: () => [],
                id: 'a',
                kind: 'custom',
                label: 'A',
                navigate
            });
        });

        await expect(
            actions.navigateApp({ replace: true, to: '/next' })
        ).resolves.toEqual({ ok: true });
        expect(navigate).toHaveBeenCalledWith({ replace: true, to: '/next' });
        await expect(
            actions.navigateApp({ to: 'https://evil.test' })
        ).resolves.toMatchObject({ ok: false });
        await expect(
            actions.navigateApp(null as unknown as { to: string })
        ).resolves.toMatchObject({ ok: false });
        expect(navigate).toHaveBeenCalledTimes(1);
    });
});
