const MAX_COPY_DEPTH = 20;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * Turns a displayed state value into plain data: `_custom` wrappers become the
 * value they carry (or their display text), so what is copied is what the
 * page holds rather than the transport shape.
 */
function unwrap(value: unknown, depth: number): unknown {
    if (depth > MAX_COPY_DEPTH) return '[Max depth]';
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'symbol' || typeof value === 'function')
        return String(value);
    if (Array.isArray(value))
        return value.map((item) => unwrap(item, depth + 1));
    if (value && typeof value === 'object') {
        const custom = (
            value as { _custom?: { display?: string; value?: unknown } }
        )._custom;
        if (custom)
            return custom.value === undefined
                ? String(custom.display ?? '')
                : unwrap(custom.value, depth + 1);
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
                key,
                unwrap(item, depth + 1)
            ])
        );
    }
    return value;
}

/** Text for "Copy Value". Never throws, whatever the value holds. */
export function toCopyText(value: unknown): string {
    if (typeof value === 'string') return value;
    const plain = unwrap(value, 0);
    if (plain === undefined) return 'undefined';
    if (typeof plain === 'object' && plain !== null)
        return JSON.stringify(plain, null, 2);
    return String(plain);
}

/** Text for "Copy Path": `props.items[0].label`, bracket-quoting odd keys. */
export function toPathText(path: ReadonlyArray<string>): string {
    return path.reduce((text, segment, index) => {
        if (/^\d+$/.test(segment)) return `${text}[${segment}]`;
        if (IDENTIFIER.test(segment))
            return index === 0 ? segment : `${text}.${segment}`;
        return `${text}[${JSON.stringify(segment)}]`;
    }, '');
}
