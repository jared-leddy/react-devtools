import {
    mountDevToolsClient,
    setClientRouteEnvironment
} from '@devtools/client';
import '@devtools/client/style.css';
import '@devtools/ui/fonts.css';
import { createDevToolsSession } from '@devtools/core/browser';

interface ChromeDevToolsPanelLike {
    devtools?: {
        panels?: {
            openResource?: (
                url: string,
                line: number,
                callback?: () => void
            ) => void | Promise<void>;
        };
    };
}

interface DevToolsPanelBootstrapResult {
    didMountClient: boolean;
    didOpenRpcClient: boolean;
}

const bootstrapResult = bootstrapDevToolsPanel();
globalThis.dispatchEvent(
    new CustomEvent('__react_devtools_panel_ready__', {
        detail: {
            ...bootstrapResult,
            source: 'react-devtools-extension'
        }
    })
);

/**
 * The page side needs nothing from the panel: the manifest's content scripts
 * already run in every page, so no script is injected from here.
 */
export function bootstrapDevToolsPanel(): DevToolsPanelBootstrapResult {
    return {
        didMountClient: mountPanelClient(),
        didOpenRpcClient: true
    };
}

function mountPanelClient(): boolean {
    const root = document.getElementById('root');

    if (!root) {
        return false;
    }

    setClientRouteEnvironment({ transport: 'extension' });
    const mounted = mountDevToolsClient(root, {
        session: createDevToolsSession({
            preset: 'extension',
            ...(getChromeApi()?.devtools?.panels?.openResource
                ? {
                      openSource: async (source) => {
                          if (
                              !source.fileName ||
                              !Number.isFinite(source.lineNumber) ||
                              source.lineNumber < 1
                          )
                              throw new Error('Source location unavailable');
                          await getChromeApi()!.devtools!.panels!.openResource!(
                              source.fileName,
                              source.lineNumber - 1
                          );
                      }
                  }
                : {})
        })
    });
    globalThis.addEventListener('unload', () => mounted.unmount(), {
        once: true
    });

    return true;
}

function getChromeApi() {
    return (
        globalThis as typeof globalThis & { chrome?: ChromeDevToolsPanelLike }
    ).chrome;
}

export {};
