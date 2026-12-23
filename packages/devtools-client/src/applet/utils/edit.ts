export type ParsedEdit = { ok: false } | { ok: true; value: unknown };

/** Value kinds the inline editor can change. */
export type EditableKind = 'boolean' | 'null' | 'number' | 'string';

/** The kind of a state value when it can be edited inline, otherwise `undefined`. */
export function getEditableKind(value: unknown): EditableKind | undefined {
    if (value === null) return 'null';
    if (typeof value === 'string') return 'string';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    return undefined;
}

/** The text the editor starts with. */
export function toEditText(value: unknown): string {
    return value === null ? 'null' : String(value);
}

/**
 * Port of `toSubmit` for the value kinds the editor supports: the text is read
 * as the kind the field already has, so a number stays a number. A `null` field
 * accepts any JSON value because it has no kind to keep.
 */
export function parseEditedValue(kind: EditableKind, text: string): ParsedEdit {
    switch (kind) {
        case 'string':
            return { ok: true, value: text };
        case 'number': {
            const value = Number(text);
            return text.trim() !== '' && Number.isFinite(value)
                ? { ok: true, value }
                : { ok: false };
        }
        case 'boolean':
            return text === 'true' || text === 'false'
                ? { ok: true, value: text === 'true' }
                : { ok: false };
        case 'null':
            try {
                return { ok: true, value: JSON.parse(text) as unknown };
            } catch {
                return { ok: false };
            }
    }
}
