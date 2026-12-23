import type { ComponentNode } from '@devtools/core/browser';
import { componentTreeTags } from '../components/NodeTag';
import type { ComponentTreeNode } from '../components/TreeViewer';

/**
 * Converts session components into the Vue `ComponentTreeNode` shape (roots
 * only at the top). The session sends one flat entry per component whose
 * `children` are references, so each child is looked up by id; a child that
 * carries its own subtree and has no flat entry is used as it is.
 */
export function toTreeNodes(components: ComponentNode[]): ComponentTreeNode[] {
    const byId = new Map(components.map((node) => [node.id, node]));
    const childIds = new Set(
        components.flatMap((node) => (node.children ?? []).map((c) => c.id))
    );
    const convert = (node: ComponentNode): ComponentTreeNode => ({
        children: node.children?.map((child) =>
            convert(byId.get(child.id) ?? child)
        ),
        file: node.source?.fileName,
        id: node.id,
        name: node.displayName,
        renderKey: node.key,
        tags: componentTreeTags(node.tags)
    });
    return components.filter((node) => !childIds.has(node.id)).map(convert);
}

/** Keeps nodes whose name matches, or that have a matching descendant (the `filter` of getInspectorTree). */
export function filterTreeNodes(
    nodes: ComponentTreeNode[],
    filter: string
): ComponentTreeNode[] {
    const query = filter.trim().toLowerCase();
    if (!query) return nodes;
    return nodes.flatMap((node) => {
        if (node.name.toLowerCase().includes(query)) return [node];
        const children = filterTreeNodes(node.children ?? [], query);
        return children.length ? [{ ...node, children }] : [];
    });
}

/**
 * Lists the matching nodes the way Vue's `findQualifiedChildren` does: a node
 * that does not match is dropped and its matching descendants take its place,
 * so a nested match is on screen without opening anything. A matching node
 * keeps its own matching descendants.
 */
export function filterComponentNodes(
    nodes: ComponentTreeNode[],
    filter: string
): ComponentTreeNode[] {
    const query = filter.trim().toLowerCase();
    if (!query) return nodes;
    return nodes.flatMap((node) => {
        const children = filterComponentNodes(node.children ?? [], query);
        if (!node.name.toLowerCase().includes(query)) return children;
        return [
            children.length ? { ...node, children } : { ...node, children: [] }
        ];
    });
}

const ROUTE_STATE_TAGS = ['active', 'alias', 'exact', 'matches'];

function routeMatches(node: ComponentTreeNode, query: string): boolean {
    const path = node.name.toLowerCase();
    if (!query.startsWith('/') && path.includes(query)) return true;
    if (path.startsWith(query)) return true;
    return (node.tags ?? []).some(
        (tag) =>
            !ROUTE_STATE_TAGS.includes(tag) &&
            !tag.startsWith('redirect') &&
            tag.toLowerCase().includes(query)
    );
}

function hasRouteMatch(node: ComponentTreeNode, query: string): boolean {
    return (
        routeMatches(node, query) ||
        (node.children ?? []).some((child) => hasRouteMatch(child, query))
    );
}

function markRouteMatches(
    node: ComponentTreeNode,
    query: string
): ComponentTreeNode {
    const tags = node.tags ?? [];
    return {
        ...node,
        children: node.children?.map((child) => markRouteMatches(child, query)),
        tags: routeMatches(node, query) ? [...tags, 'matches'] : tags
    };
}

/**
 * Filters routes the way vue-router's own inspector does: a top-level route
 * stays when it or any route below it matches, it keeps its whole subtree, and
 * every route that matches itself gets a `matches` tag.
 */
export function filterRouteNodes(
    nodes: ComponentTreeNode[],
    filter: string
): ComponentTreeNode[] {
    const query = filter.trim().toLowerCase();
    if (!query) return nodes;
    return nodes
        .filter((node) => hasRouteMatch(node, query))
        .map((node) => markRouteMatches(node, query));
}

export function flattenTreeNodes(
    nodes: ComponentTreeNode[]
): ComponentTreeNode[] {
    const flat: ComponentTreeNode[] = [];
    const visit = (list: ComponentTreeNode[]) => {
        for (const node of list) {
            flat.push(node);
            if (node.children) visit(node.children);
        }
    };
    visit(nodes);
    return flat;
}

/** Ids from the root down to `target`, excluding `target`. */
export function getAncestorIds(
    nodes: ComponentTreeNode[],
    target: string,
    path: string[] = []
): string[] | undefined {
    for (const node of nodes) {
        if (node.id === target) return path;
        const found = getAncestorIds(node.children ?? [], target, [
            ...path,
            node.id
        ]);
        if (found) return found;
    }
    return undefined;
}

/** Nodes in on-screen order, descending only into expanded nodes. */
export function getVisibleIds(
    nodes: ComponentTreeNode[],
    expanded: string[]
): string[] {
    const open = new Set(expanded);
    const ids: string[] = [];
    const visit = (list: ComponentTreeNode[]) => {
        for (const node of list) {
            ids.push(node.id);
            if (node.children && open.has(node.id)) visit(node.children);
        }
    };
    visit(nodes);
    return ids;
}
