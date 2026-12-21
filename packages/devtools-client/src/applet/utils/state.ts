import type { ComponentStateSection } from '@devtools/core/browser';

/** Vue-shaped state field (`CustomInspectorState`). */
export interface InspectorStateField {
    editable?: boolean;
    /** Where the page's plugin finds this field when it is edited. */
    editPath?: Array<number | string>;
    key: string;
    path?: string[];
    stateType: string;
    value: unknown;
}

export interface StateGroups {
    groups: Record<string, InspectorStateField[]>;
    notices: Record<string, string>;
}

/** Port of `normalizeComponentState`: groups the session sections by name. */
export function normalizeComponentState(
    sections: ComponentStateSection[] | undefined
): StateGroups {
    const groups: Record<string, InspectorStateField[]> = {};
    const notices: Record<string, string> = {};
    for (const section of sections ?? []) {
        if (!section.fields.length && !section.notice) continue;
        groups[section.name] = section.fields.map((field) => ({
            editable: field.editable,
            key: field.name,
            stateType: section.name,
            value: field.value
        }));
        if (section.notice) notices[section.name] = section.notice;
    }
    return { groups, notices };
}

function matches(field: InspectorStateField, query: string): boolean {
    if (field.key.toLowerCase().includes(query)) return true;
    try {
        return JSON.stringify(field.value).toLowerCase().includes(query);
    } catch {
        return false;
    }
}

/** Port of `filterInspectorState`: keeps fields whose key or value matches. */
export function filterInspectorState({
    filterKey,
    state
}: {
    filterKey: string;
    state: Record<string, InspectorStateField[]>;
}): Record<string, InspectorStateField[]> {
    const query = filterKey.trim().toLowerCase();
    if (!query) return state;
    const result: Record<string, InspectorStateField[]> = {};
    for (const [group, fields] of Object.entries(state)) {
        const kept = fields.filter((field) => matches(field, query));
        if (kept.length) result[group] = kept;
    }
    return result;
}
