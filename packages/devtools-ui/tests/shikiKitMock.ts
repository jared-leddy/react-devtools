/** Stand-in for shiki/core, engines, languages and themes used by kit/shiki.ts. */
export function createJavaScriptRegexEngine() {
    return {};
}

const loadedLanguages = ['json', 'typescript'];

export async function createHighlighterCore() {
    return {
        codeToHtml: (code: string, options: { lang: string }) =>
            `<pre class="shiki" data-lang="${options.lang}"><code><span class="line">${code}</span></code></pre>`,
        getLoadedLanguages: () => loadedLanguages
    };
}

export default {};
