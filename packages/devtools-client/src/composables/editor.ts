import { useCallback, useEffect, useRef, useState } from 'react';
import { showNotification } from '@devtools/ui/kit';

export interface CopyOptions {
    silent?: boolean;
    type?: string;
}

/** Port of `useCopy()` (client/src/composables/editor.ts). */
export function useCopy() {
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const copy = useCallback((text: string, options: CopyOptions = {}) => {
        const { silent = false } = options;
        navigator.clipboard
            .writeText(text)
            .then(() => {
                setCopied(true);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setCopied(false), 1500);
                if (!silent)
                    showNotification({
                        duration: 3000,
                        message: 'Copied to clipboard',
                        type: 'success'
                    });
            })
            .catch(() => {
                if (!silent)
                    showNotification({
                        duration: 3000,
                        message: 'Failed to copy to clipboard',
                        type: 'error'
                    });
            });
    }, []);
    return { copied, copy };
}
