import type { Plugin } from 'vite';
export function officialHookSource(browser: 'chrome' | 'firefox'): string;
export function officialHookNotices(): Plugin;
export function verifyPinnedHookAsset(
    source: string | Uint8Array,
    expectedSha256: string,
    message: string
): void;
