import {
    getSessionFeed,
    isBoundedRpcPayload,
    isPlainJsonData,
    RPC_PAYLOAD_LIMITS,
    SESSION_FEED_KEY,
    SESSION_FEED_LIMITS
} from '@devtools/kit';
import { projectComponents } from '../src/pageBackend.js';
import { capComponents, COMPONENT_LIMIT } from '../src/state.js';
import type { ComponentContextRecord, ComponentNode } from '../src/types.js';

/** A node with every optional field filled in, as heavy as a real one gets. */
function heavyNode(index: number, total: number): ComponentNode {
    const context: ComponentContextRecord = {
        displayName: 'ThemeContext',
        id: 'context:theme',
        kind: 'consumer',
        observedBits: 3,
        value: { shouldNotTravel: true }
    };

    return {
        children:
            index + 1 < total
                ? [
                      {
                          displayName: `Component${index + 1}`,
                          id: `c:session:${index + 1}`,
                          rootId: 'react-root:1'
                      }
                  ]
                : [],
        contexts: [context],
        diagnostics: [],
        displayName: `Component${index}`,
        id: `c:session:${index}`,
        key: `key-${index}`,
        rootId: 'react-root:1',
        source: {
            columnNumber: 12,
            fileName: '/src/components/Some/Deep/Path/Component.tsx',
            lineNumber: index
        },
        tags: ['FunctionComponent', 'component', 'function'],
        type: 'function'
    };
}

describe('component snapshot size', () => {
    const nodes = Array.from({ length: COMPONENT_LIMIT }, (_, index) =>
        heavyNode(index, COMPONENT_LIMIT)
    );
    const message = {
        i: '1',
        r: { components: projectComponents(nodes) },
        t: 's'
    };

    it('fits the receiver limit at the component cap, with room to spare', () => {
        expect(isBoundedRpcPayload({ json: message })).toBe(true);
        let values = 0;
        const stack: unknown[] = [message];
        while (stack.length) {
            const value = stack.pop();
            values += 1;
            if (value && typeof value === 'object')
                stack.push(...Object.values(value));
        }
        // Keep at least 40% of the node budget for the rest of the state.
        expect(values).toBeLessThan(RPC_PAYLOAD_LIMITS.maxNodes * 0.6);
    });

    it('takes the plain-data fast path, so no annotation pass is needed', () => {
        expect(isPlainJsonData(message)).toBe(true);
    });

    it('carries no nested copies of subtrees and no context values', () => {
        const projected = projectComponents(nodes);
        for (const node of projected) {
            for (const child of node.children ?? [])
                expect(child).not.toHaveProperty('children');
            for (const context of node.contexts ?? [])
                expect(context).not.toHaveProperty('value');
            expect(node).not.toHaveProperty('diagnostics');
        }
    });
});

describe('component cap', () => {
    it('leaves a tree within the cap alone', () => {
        const nodes = [heavyNode(0, 2), heavyNode(1, 2)];
        expect(capComponents(nodes)).toEqual({ components: nodes });
    });

    it('cuts a bigger tree, drops children that were cut, and says so', () => {
        const total = COMPONENT_LIMIT + 5;
        const nodes = Array.from({ length: total }, (_, index) =>
            heavyNode(index, total)
        );
        const { components, diagnostic } = capComponents(nodes);
        expect(components).toHaveLength(COMPONENT_LIMIT);
        expect(components.at(-1)?.children).toEqual([]);
        expect(components[0]?.children).toHaveLength(1);
        expect(diagnostic).toMatchObject({
            code: 'tree-node-limit-truncated',
            message: `Showing the first ${COMPONENT_LIMIT} of ${total} components.`,
            severity: 'warning'
        });
    });
});

describe('project data feed size', () => {
    it('fits with a full component tree inside the receiver limits', () => {
        const nodes = Array.from({ length: COMPONENT_LIMIT }, (_, index) =>
            heavyNode(index, COMPONENT_LIMIT)
        );
        const link = 'l'.repeat(40);
        const owner = globalThis as Record<symbol, unknown>;
        owner[SESSION_FEED_KEY] = {
            assets: Array.from(
                { length: SESSION_FEED_LIMITS.assets },
                (_, i) => ({
                    id: `asset:${i}`,
                    image: { height: 10, type: 'png', width: 10 },
                    importer: '/src/main.tsx',
                    mtime: 1,
                    path: `/src/assets/${i}.png`,
                    publicPath: `/src/assets/${i}.png`,
                    size: 100,
                    type: 'image'
                })
            ),
            graph: Array.from(
                { length: SESSION_FEED_LIMITS.graph },
                (_, i) => ({
                    id: `/project/src/${i}.ts`,
                    importers: Array.from(
                        { length: SESSION_FEED_LIMITS.links },
                        () => link
                    ),
                    imports: Array.from(
                        { length: SESSION_FEED_LIMITS.links },
                        () => link
                    ),
                    url: `/src/${i}.ts`
                })
            ),
            listeners: new Set(),
            projectRoot: '/project'
        };
        const feed = getSessionFeed();
        delete owner[SESSION_FEED_KEY];
        const message = {
            i: '1',
            r: { components: projectComponents(nodes), ...feed },
            t: 's'
        };

        // The text budget cuts the worst-case graph before the count limit does.
        expect(feed.assets).toHaveLength(SESSION_FEED_LIMITS.assets);
        expect(feed.graph.length).toBeGreaterThan(1_000);
        expect(feed.graph.length).toBeLessThanOrEqual(
            SESSION_FEED_LIMITS.graph
        );
        expect(isBoundedRpcPayload({ json: message })).toBe(true);
        expect(isPlainJsonData(message)).toBe(true);
    });
});
