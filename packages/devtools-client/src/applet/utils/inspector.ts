import type { CustomInspectorRecord } from '@devtools/core/browser';
import type { CustomInspectorNode } from '@devtools/kit';
import type { ComponentTreeNode } from '../components/TreeViewer';
import type { InspectorStateField } from './state';

/** Converts custom inspector nodes into the tree node shape the TreeViewer reads. */
export function toInspectorTreeNodes(
    nodes: CustomInspectorNode[]
): ComponentTreeNode[] {
    return nodes.map((node) => ({
        children: node.children
            ? toInspectorTreeNodes(node.children)
            : undefined,
        file: node.file,
        id: node.id,
        name: node.name || node.label,
        tags: node.tags?.map((tag) => tag.label)
    }));
}

/** Port of `filterEmptyState`: groups without fields are dropped. */
export function toInspectorStateGroups(
    state: CustomInspectorRecord['state']
): Record<string, InspectorStateField[]> {
    const groups: Record<string, InspectorStateField[]> = {};
    for (const [key, entries] of Object.entries(state ?? {})) {
        if (!entries?.length) continue;
        groups[key] = entries.map((entry, index) => ({
            editable: entry.editable === true,
            editPath: [key, index, 'value'],
            key: entry.key,
            stateType: key,
            value: entry.value
        }));
    }
    return groups;
}

/** The inspector that backs the Stores tab (`stores`, or a plugin's `<name>-stores`). */
export function isStoresInspector(inspector: { id: string }): boolean {
    return inspector.id === 'stores' || inspector.id.endsWith('-stores');
}

/**
 * Timeline layers that belong to an inspector: the layer named like the
 * inspector or its plugin, or prefixed with either (`<id>-...`).
 */
export function inspectorLayerIds(
    inspector: { id: string; pluginId?: string },
    layers: { id: string }[]
): string[] {
    const prefixes = [inspector.id, inspector.pluginId].filter(
        (value): value is string => !!value
    );
    return layers
        .filter((layer) =>
            prefixes.some(
                (prefix) =>
                    layer.id === prefix || layer.id.startsWith(`${prefix}-`)
            )
        )
        .map((layer) => layer.id);
}
