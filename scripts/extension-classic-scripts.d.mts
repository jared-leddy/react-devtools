import type { Plugin } from 'vite';
export function extensionClassicScripts(
    entries: Record<string, string>,
    options?: { prepend?: Record<string, () => string> }
): Plugin;
