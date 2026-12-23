import { useCallback, useEffect, useState } from 'react';

export type ColorMode = 'auto' | 'dark' | 'light';

export const THEME_KEY = '__react-devtools-theme__';

function resolve(mode: ColorMode): 'dark' | 'light' {
    if (mode !== 'auto') return mode;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
}

function readStored(initialValue: ColorMode): ColorMode {
    try {
        const stored = localStorage.getItem(THEME_KEY);
        if (stored === 'auto' || stored === 'dark' || stored === 'light')
            return stored;
        // like VueUse, the first reader persists its initial value so later
        // readers (for example DarkToggle) share it
        localStorage.setItem(THEME_KEY, initialValue);
    } catch {
        // storage can be unavailable in sandboxed frames
    }
    return initialValue;
}

/**
 * Port of ui/src/composables/theme.ts (vueuse `useColorMode` with a fixed
 * storage key). Toggles the `dark` class on `<html>`.
 */
export function useDevToolsColorMode({
    initialValue = 'auto',
    onChanged
}: {
    initialValue?: ColorMode;
    onChanged?: (value: 'dark' | 'light') => void;
} = {}) {
    const [colorMode, setStoredMode] = useState<ColorMode>(() =>
        readStored(initialValue)
    );
    const [system, setSystem] = useState(() => resolve('auto'));
    const effective = colorMode === 'auto' ? system : colorMode;

    useEffect(() => {
        const query = window.matchMedia('(prefers-color-scheme: dark)');
        const listener = () => setSystem(query.matches ? 'dark' : 'light');
        query.addEventListener('change', listener);
        return () => query.removeEventListener('change', listener);
    }, []);

    useEffect(() => {
        document.documentElement.classList.toggle('dark', effective === 'dark');
        onChanged?.(effective);
    }, [effective, onChanged]);

    const setColorMode = useCallback((mode: ColorMode) => {
        setStoredMode(mode);
        try {
            localStorage.setItem(THEME_KEY, mode);
        } catch {
            // see readStored
        }
    }, []);

    return {
        colorMode,
        isDark: effective === 'dark',
        setColorMode
    };
}
