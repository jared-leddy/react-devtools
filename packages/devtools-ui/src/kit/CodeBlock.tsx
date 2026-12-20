import type { BuiltinLanguage } from 'shiki';
import { useEffect, useMemo } from 'react';
import { cx } from './cx';
import { renderCodeHighlight, useShikiReady } from './shiki';

export interface CodeBlockProps {
    code: string;
    lang?: BuiltinLanguage | 'text';
    lines?: boolean;
    onLoaded?: () => void;
    transformRendered?: (code: string) => string;
}

/** Port of ui/src/components/CodeBlock.vue */
export function CodeBlock({
    code,
    lang,
    lines = true,
    onLoaded,
    transformRendered
}: CodeBlockProps) {
    const ready = useShikiReady();
    const rendered = useMemo(() => {
        void ready;
        const result =
            lang === 'text'
                ? { code, supported: false }
                : renderCodeHighlight(code, lang);
        if (result.supported && transformRendered)
            result.code = transformRendered(result.code);
        return result;
    }, [code, lang, ready, transformRendered]);

    useEffect(() => {
        if (rendered.supported) onLoaded?.();
    }, [onLoaded, rendered]);

    const className = cx('code-block', lines && 'code-block-lines');
    if (lang && rendered.supported) {
        return (
            <pre
                className={className}
                dangerouslySetInnerHTML={{ __html: rendered.code }}
            />
        );
    }
    return (
        <pre className={className}>
            <pre className="shiki">
                <code>
                    {code.split('\n').map((line, index) => (
                        <span key={index}>
                            <span className="line">{line}</span>
                            <br />
                        </span>
                    ))}
                </code>
            </pre>
        </pre>
    );
}
