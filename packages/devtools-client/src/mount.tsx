import { StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App } from './App';
import { ShellApp } from './ShellApp';
import type { DevToolsSession } from '@devtools/core/browser';
import { DevToolsSessionProvider } from './session';

export interface MountDevToolsClientOptions {
    children?: ReactNode;
    strictMode?: boolean;
    session?: DevToolsSession;
    /** Mount the ported Vue shell instead of the legacy app (until every page is ported). */
    shell?: 'legacy' | 'vue';
}

export interface MountedDevToolsClient {
    root: Root;
    unmount: () => void;
}

export function mountDevToolsClient(
    container: Element | DocumentFragment,
    options: MountDevToolsClientOptions = {}
): MountedDevToolsClient {
    const root = createRoot(container);
    const children =
        options.children ?? (options.shell === 'vue' ? <ShellApp /> : <App />);
    const shouldUseStrictMode = options.strictMode ?? true;
    const content = (
        <DevToolsSessionProvider session={options.session}>
            {children}
        </DevToolsSessionProvider>
    );
    void options.session?.connect();

    root.render(
        shouldUseStrictMode ? <StrictMode>{content}</StrictMode> : content
    );

    return {
        root,
        unmount: () => {
            root.unmount();
            options.session?.dispose();
        }
    };
}
