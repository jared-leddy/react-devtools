import { useEffect, useState } from 'react';

/** The client stores its theme under this key (see devtools-ui colorMode). */
const THEME_KEY = '__react-devtools-theme__';

function resolve(): 'dark' | 'light' {
    let stored: string | null = null;
    try {
        stored = localStorage.getItem(THEME_KEY);
    } catch {
        // storage can be unavailable in sandboxed frames
    }
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
}

/** Follows the theme chosen in the client, else the system theme. */
export function useColorMode(): 'dark' | 'light' {
    const [mode, setMode] = useState(resolve);
    useEffect(() => {
        const sync = () => setMode(resolve());
        const query = window.matchMedia?.('(prefers-color-scheme: dark)');
        query?.addEventListener?.('change', sync);
        window.addEventListener('storage', sync);
        window.addEventListener('focus', sync);
        return () => {
            query?.removeEventListener?.('change', sync);
            window.removeEventListener('storage', sync);
            window.removeEventListener('focus', sync);
        };
    }, []);
    return mode;
}
