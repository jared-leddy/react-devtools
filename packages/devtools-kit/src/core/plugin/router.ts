import type {
    CustomInspectorNode,
    InspectorState,
    RouterCurrentRoute,
    RouterRouteNode
} from '../../types/index.js';

/** Converts a route tree into inspector nodes, tagging the segment kind and the active route. */
export function toRouteInspectorNodes(
    nodes: RouterRouteNode[],
    currentRoute: RouterCurrentRoute | null | undefined
): CustomInspectorNode[] {
    const matched = new Set(currentRoute?.matchedNodeIds ?? []);

    return nodes.map((node) => {
        const tags = [
            ...(node.segmentType && node.segmentType !== 'static'
                ? [{ label: node.segmentType }]
                : []),
            ...(node.isActive || matched.has(node.id)
                ? [{ label: 'active' }]
                : [])
        ];

        return {
            children: node.children
                ? toRouteInspectorNodes(node.children, currentRoute)
                : undefined,
            file: node.source?.file,
            id: node.id,
            label: node.label,
            name: node.name,
            tags: tags.length > 0 ? tags : undefined
        };
    });
}

export function findRouteNode(
    nodes: RouterRouteNode[],
    id: string
): RouterRouteNode | undefined {
    for (const node of nodes) {
        if (node.id === id) {
            return node;
        }

        const child = findRouteNode(node.children ?? [], id);

        if (child) {
            return child;
        }
    }

    return undefined;
}

/** The read-only state shown for one route: its path, parameters, metadata and source. */
export function toRouteInspectorState(
    node: RouterRouteNode | undefined,
    currentRoute: RouterCurrentRoute | null | undefined
): InspectorState {
    const state: InspectorState = {};

    if (node) {
        state.route = [
            { key: 'path', value: node.path ?? '' },
            { key: 'fullPath', value: node.fullPath ?? node.path ?? '' },
            ...(node.segmentType
                ? [{ key: 'segmentType', value: node.segmentType }]
                : []),
            {
                key: 'active',
                value: Boolean(
                    node.isActive ||
                    currentRoute?.matchedNodeIds?.includes(node.id)
                )
            }
        ];

        if (node.params && Object.keys(node.params).length > 0) {
            state.params = toEntries(node.params);
        }

        if (node.metadata && Object.keys(node.metadata).length > 0) {
            state.metadata = toEntries(node.metadata);
        }

        if (node.source) {
            state.source = [
                { key: 'file', value: node.source.file },
                ...(node.source.line === undefined
                    ? []
                    : [{ key: 'line', value: node.source.line }])
            ];
        }
    }

    if (currentRoute) {
        state.current = [
            { key: 'fullPath', value: currentRoute.fullPath },
            ...(currentRoute.params && Object.keys(currentRoute.params).length
                ? [{ key: 'params', value: currentRoute.params }]
                : []),
            ...(currentRoute.query && Object.keys(currentRoute.query).length
                ? [{ key: 'query', value: currentRoute.query }]
                : [])
        ];
    }

    return state;
}

function toEntries(record: Record<string, unknown>) {
    return Object.entries(record).map(([key, value]) => ({ key, value }));
}

/** True for an in-app path: starts with one slash, not a protocol-relative or absolute URL. */
export function isSafeAppPath(path: unknown): path is string {
    return (
        typeof path === 'string' &&
        path.length > 0 &&
        path.length <= 2048 &&
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\') &&
        !/[\u0000-\u001f]/u.test(path)
    );
}
