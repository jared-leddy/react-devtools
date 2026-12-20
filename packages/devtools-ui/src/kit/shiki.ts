import type { BuiltinLanguage, HighlighterCore } from 'shiki';
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { useSyncExternalStore } from 'react';

let highlighter: HighlighterCore | undefined;
let promise: Promise<void> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/**
 * Port of ui/src/composables/shiki.ts. The Vue build loads vue/vue-html
 * grammars; the React build loads jsx/tsx instead. Loaded lazily.
 */
export function renderCodeHighlight(
    code: string,
    lang: BuiltinLanguage | 'text' = 'text'
) {
    if (!promise && !highlighter) {
        promise = createHighlighterCore({
            engine: createJavaScriptRegexEngine(),
            langs: [
                import('shiki/langs/json.mjs'),
                import('shiki/langs/yaml.mjs'),
                import('shiki/langs/css.mjs'),
                import('shiki/langs/javascript.mjs'),
                import('shiki/langs/typescript.mjs'),
                import('shiki/langs/jsx.mjs'),
                import('shiki/langs/tsx.mjs'),
                import('shiki/langs/html.mjs'),
                import('shiki/langs/diff.mjs'),
                import('shiki/langs/shellscript.mjs')
            ],
            themes: [
                import('shiki/themes/vitesse-dark.mjs'),
                import('shiki/themes/vitesse-light.mjs')
            ]
        }).then((loaded) => {
            highlighter = loaded;
            listeners.forEach((listener) => listener());
        });
    }
    const supported = highlighter?.getLoadedLanguages().includes(lang);
    if (!highlighter || !supported) return { code, supported: false };
    return {
        code: highlighter.codeToHtml(code, {
            lang,
            themes: { dark: 'vitesse-dark', light: 'vitesse-light' }
        }),
        supported: true
    };
}

/** Re-renders when the lazily loaded highlighter becomes available. */
export function useShikiReady() {
    return useSyncExternalStore(
        subscribe,
        () => highlighter,
        () => undefined
    );
}
