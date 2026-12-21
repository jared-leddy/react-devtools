const SEARCH_MAX_DEPTH = 10;

type SeenMap = Map<unknown, boolean | null>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === 'object' &&
        value !== null &&
        Object.prototype.toString.call(value) === '[object Object]'
    );
}

/** Port of `specialTokenToString`: the text that stands in for non-JSON values. */
export function specialTokenToString(value: unknown): string | false {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (typeof value === 'number') {
        if (Number.isNaN(value)) return 'NaN';
        if (value === Infinity) return 'Infinity';
        if (value === -Infinity) return '-Infinity';
    }
    return false;
}

function compare(value: unknown, searchTerm: string): boolean {
    return `${value}`.toLowerCase().includes(searchTerm);
}

function searchArray(
    array: unknown[],
    searchTerm: string,
    seen: SeenMap,
    depth: number
): boolean {
    if (depth > SEARCH_MAX_DEPTH) return false;
    return array.some((value) =>
        searchCheck(searchTerm, null, value, seen, depth + 1)
    );
}

function searchObject(
    obj: Record<string, unknown>,
    searchTerm: string,
    seen: SeenMap,
    depth: number
): boolean {
    if (depth > SEARCH_MAX_DEPTH) return false;
    return Object.keys(obj).some((key) =>
        searchCheck(searchTerm, key, obj[key], seen, depth + 1)
    );
}

function searchCheck(
    searchTerm: string,
    key: string | null,
    rawValue: unknown,
    seen: SeenMap,
    depth: number
): boolean {
    let value = rawValue;
    let name = key;
    if (name === '_custom' && isPlainObject(value)) {
        name = String(value.display);
        value = value.value;
    }
    const token = specialTokenToString(value);
    if (token) value = token;
    if (name && compare(name, searchTerm)) {
        seen.set(value, true);
        return true;
    }
    if (seen.has(value)) return seen.get(value) === true;
    if (Array.isArray(value)) {
        seen.set(value, null);
        const match = searchArray(value, searchTerm, seen, depth);
        seen.set(value, match);
        return match;
    }
    if (isPlainObject(value)) {
        seen.set(value, null);
        const match = searchObject(value, searchTerm, seen, depth);
        seen.set(value, match);
        return match;
    }
    if (compare(value, searchTerm)) {
        seen.set(value, true);
        return true;
    }
    return false;
}

/** Port of `searchDeepInObject`: does any key or value (to depth 10) contain the term? */
export function searchDeepInObject(
    obj: Record<string, unknown>,
    searchTerm: string
): boolean {
    return searchObject(obj, searchTerm.toLowerCase(), new Map(), 0);
}
