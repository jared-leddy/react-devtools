import type { ModuleGraphNode } from '@devtools/core/browser';

/** Port of the `fileTypes` colour table in composables/graph.ts. */
export const fileTypes: Record<string, { color: string }> = {
    css: { color: '#e6659a' },
    html: { color: '#e34c26' },
    js: { color: '#d6cb2d' },
    json: { color: '#cf8f30' },
    jsx: { color: '#54B9D1' },
    other: { color: '#B86542' },
    ts: { color: '#3B86CB' },
    tsx: { color: '#4FC7FF' }
};

export const capitalizeFileTypes = ['other'];

export interface GraphSettingsValue {
    lib: boolean;
    node_modules: boolean;
    virtual: boolean;
}

export interface GraphModule {
    deps: string[];
    displayName: string;
    displayPath: string;
    id: string;
    isNodeModule: boolean;
    refs: string[];
    virtual: boolean;
}

export interface GraphModel {
    modules: Map<string, GraphModule>;
    root: string;
}

export interface GraphNodeShape {
    color: string;
    id: string;
    label: string;
    shape: 'diamond' | 'dot' | 'hexagon';
    size: number;
}

export interface GraphEdgeShape {
    from: string;
    to: string;
}

export interface DrawerData {
    deps: { displayPath: string; path: string }[];
    displayPath: string;
    name: string;
    path: string;
    refs: { displayPath: string; path: string }[];
}

/** Port of `removeVerbosePath`: drops query, hash and duplicate slashes. */
export function removeVerbosePath(path: string): string {
    return path
        .replace(/\?.*$/, '')
        .replace(/#.*$/, '')
        .replace(/\/{2,}/g, '/');
}

function isVirtual(id: string): boolean {
    return id.startsWith('\0') || /^virtual:/.test(id) || !id.includes('/');
}

/**
 * Used when the session reports no project root. It is the most common path before
 * `/src/` (a Vite project layout), else the longest shared directory of the
 * modules that are neither virtual nor inside node_modules.
 */
export function inferRoot(ids: string[]): string {
    const own = ids.filter(
        (id) => !isVirtual(id) && !id.includes('node_modules')
    );
    if (!own.length) return '';
    const counts = new Map<string, number>();
    for (const id of own) {
        const at = id.indexOf('/src/');
        if (at > 0) {
            const root = id.slice(0, at);
            counts.set(root, (counts.get(root) ?? 0) + 1);
        }
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) return best[0];
    let prefix = own[0]!.split('/').slice(0, -1);
    for (const id of own) {
        const parts = id.split('/').slice(0, -1);
        let index = 0;
        while (
            index < prefix.length &&
            index < parts.length &&
            prefix[index] === parts[index]
        )
            index += 1;
        prefix = prefix.slice(0, index);
    }
    return prefix.join('/');
}

function determineNodeSize(depsLength: number): number {
    return 15 + Math.min(depsLength / 2, 8);
}

/** Port of `parseGraphRawData`. */
/**
 * The project root comes from the dev server when it reported one, and is
 * inferred from the module paths otherwise.
 */
export function parseGraph(
    nodes: ModuleGraphNode[],
    projectRoot?: null | string
): GraphModel {
    const root =
        projectRoot?.replace(/\/+$/, '') ||
        inferRoot(nodes.map((node) => removeVerbosePath(node.id)));
    const modules = new Map<string, GraphModule>();
    for (const node of nodes) {
        const id = removeVerbosePath(node.id);
        const existing = modules.get(id);
        const deps = [
            ...new Set((node.imports ?? []).map(removeVerbosePath))
        ].filter((dep) => dep !== id);
        if (existing) {
            for (const dep of deps)
                if (!existing.deps.includes(dep)) existing.deps.push(dep);
            continue;
        }
        modules.set(id, {
            deps,
            displayName: id.split('/').at(-1) ?? '',
            displayPath: root ? id.replace(root, '') : id,
            id,
            isNodeModule: id.includes('node_modules'),
            refs: [],
            virtual: isVirtual(id)
        });
    }
    for (const module of modules.values())
        for (const dep of module.deps) {
            const target = modules.get(dep);
            if (target && !target.refs.includes(module.id))
                target.refs.push(module.id);
        }
    return { modules, root };
}

/** Port of `checkIsValidModule`. */
export function isValidModule(
    model: GraphModel,
    module: GraphModule,
    settings: GraphSettingsValue
): boolean {
    if (!settings.node_modules && module.isNodeModule) return false;
    if (!settings.virtual && module.virtual && !module.isNodeModule)
        return false;
    if (
        !settings.lib &&
        !module.virtual &&
        !(model.root && module.id.includes(model.root))
    )
        return false;
    return true;
}

/** Valid, and referenced by at least one valid module (or by none). */
function isVisible(
    model: GraphModel,
    module: GraphModule,
    settings: GraphSettingsValue
): boolean {
    if (!isValidModule(model, module, settings)) return false;
    if (!module.refs.length) return true;
    return module.refs.some((ref) => {
        const refModule = model.modules.get(ref);
        return refModule ? isValidModule(model, refModule, settings) : false;
    });
}

/** Port of `getGraphFilterDataset`: the module and its dependencies, depth 20. */
export function collectDependencies(
    model: GraphModel,
    id: string
): Set<string> {
    const seen = new Set<string>();
    function visit(current: string, depth: number) {
        const module = model.modules.get(current);
        if (!module || seen.has(current) || depth > 20) return;
        seen.add(current);
        for (const dep of module.deps) visit(dep, depth + 1);
    }
    visit(id, 1);
    return seen;
}

const LAST_THREE_SEGMENTS = /(?:.*\/){3}([^/]+$)/;

export interface VisibleGraph {
    edges: GraphEdgeShape[];
    highlighted: Set<string>;
    nodes: GraphNodeShape[];
}

/** Port of `updateGraph` (settings, filter-to-node and search). */
export function buildVisibleGraph(
    model: GraphModel,
    options: {
        filterId?: string;
        search?: string;
        settings: GraphSettingsValue;
    }
): VisibleGraph {
    const { filterId, search = '', settings } = options;
    const scope = filterId ? collectDependencies(model, filterId) : undefined;
    const candidates = [...model.modules.values()].filter(
        (module) =>
            (!scope || scope.has(module.id)) &&
            isVisible(model, module, settings)
    );
    let selected = new Set(candidates.map((module) => module.id));
    const highlighted = new Set<string>();
    if (search.trim().length) {
        const hits = candidates.filter((module) =>
            (module.id.match(LAST_THREE_SEGMENTS)?.[0] ?? module.id).includes(
                search
            )
        );
        selected = new Set<string>();
        for (const hit of hits) {
            selected.add(hit.id);
            highlighted.add(hit.id);
            for (const dep of hit.deps) {
                const target = model.modules.get(dep);
                if (target && isValidModule(model, target, settings))
                    selected.add(dep);
            }
        }
    }
    const nodes: GraphNodeShape[] = [];
    const edges: GraphEdgeShape[] = [];
    for (const id of selected) {
        const module = model.modules.get(id);
        if (!module) continue;
        const extension = /\.(\w+)$/.exec(module.id)?.[1] ?? '';
        nodes.push({
            color: (fileTypes[extension] ?? fileTypes.other)!.color,
            id,
            label: module.displayName,
            shape: module.isNodeModule
                ? 'hexagon'
                : module.virtual
                  ? 'diamond'
                  : 'dot',
            size: determineNodeSize(module.deps.length)
        });
        for (const dep of module.deps)
            if (selected.has(dep)) edges.push({ from: id, to: dep });
    }
    return { edges, highlighted, nodes };
}

/** Port of `updateGraphDrawerData`. */
export function getDrawerData(
    model: GraphModel,
    id: string,
    settings: GraphSettingsValue
): DrawerData | undefined {
    const module = model.modules.get(id);
    if (!module) return;
    const toItem = (path: string) => {
        const target = model.modules.get(path);
        return target && isValidModule(model, target, settings)
            ? { displayPath: target.displayPath, path }
            : undefined;
    };
    return {
        deps: module.deps.flatMap((dep) => toItem(dep) ?? []),
        displayPath: module.displayPath,
        name: module.displayName,
        path: module.id,
        refs: module.refs.flatMap((ref) => toItem(ref) ?? [])
    };
}
