export type HostEnv = 'chrome' | 'electron' | 'iframe' | 'separate-window';

interface ChromeGlobal {
    chrome?: { devtools?: { inspectedWindow?: unknown } };
}

export function isInChromePanel(): boolean {
    return Boolean(
        (globalThis as ChromeGlobal).chrome?.devtools?.inspectedWindow
    );
}

export function isInElectron(): boolean {
    return (
        typeof navigator !== 'undefined' &&
        /Electron/i.test(navigator.userAgent)
    );
}

export function isInIframe(
    win: Window | undefined = globalThis.window
): boolean {
    return win !== undefined && win.self !== win.top;
}

/** Port of client/src/composables/host.ts. */
export function useHostEnv(win?: Window): HostEnv {
    if (isInElectron()) return 'electron';
    if (isInChromePanel()) return 'chrome';
    if (isInIframe(win)) return 'iframe';
    return 'separate-window';
}

/** Port of `isMacOS()` from @vue/devtools-shared. */
export function isMacOS(): boolean {
    return (
        typeof navigator !== 'undefined' &&
        /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
    );
}
