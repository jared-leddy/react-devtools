import {
    clearTimelineEvents,
    navigateRegisteredRouter,
    runCustomCommand
} from '@devtools/kit';
import type { DevToolsCoreServerFunctions } from './rpc.js';
import type { DevToolsCoreStateStore } from './state.js';
import type { PageActionResponse } from './types.js';

const MAX_COMMAND_ID_LENGTH = 512;

type PageActions = Pick<
    DevToolsCoreServerFunctions,
    'clearTimeline' | 'navigateApp' | 'runCommand' | 'setTimelineRecording'
>;

/**
 * Lets the panel run things in the inspected app: a registered command by id,
 * or a navigation through a registered router adapter. Nothing else is
 * reachable, and each call answers with `{ ok }` or the reason it was refused.
 */
export function createPageActions(store: DevToolsCoreStateStore): PageActions {
    return {
        clearTimeline: () =>
            respond(() => {
                clearTimelineEvents();
                store.clearTimeline();
            }),
        setTimelineRecording: (enabled) =>
            respond(() => {
                if (typeof enabled !== 'boolean')
                    throw new Error('Invalid recording flag');
                store.setTimelineRecording(enabled);
            }),
        navigateApp: (request) =>
            respond(() =>
                navigateRegisteredRouter({
                    replace:
                        typeof request?.replace === 'boolean'
                            ? request.replace
                            : undefined,
                    to: request?.to
                })
            ),
        runCommand: (commandId) =>
            respond(() => {
                if (
                    typeof commandId !== 'string' ||
                    commandId.length === 0 ||
                    commandId.length > MAX_COMMAND_ID_LENGTH
                ) {
                    throw new Error('Invalid command id');
                }

                return runCustomCommand(commandId);
            })
    };
}

async function respond(
    action: () => Promise<void> | void
): Promise<PageActionResponse> {
    try {
        await action();

        return { ok: true };
    } catch (error) {
        return {
            error: error instanceof Error ? error.message : 'Action failed',
            ok: false
        };
    }
}
