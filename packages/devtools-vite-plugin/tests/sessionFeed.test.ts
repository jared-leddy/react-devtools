import {
    createViteFeedModuleSource,
    injectViteFeedScript,
    installViteFeedRpc,
    startViteSessionFeed,
    VITE_FEED_MODULE_URL,
    VITE_FEED_ROOT_REQUEST,
    VITE_FEED_ROOT_RESPONSE,
    type ViteFeedHot
} from '../src/sessionFeed.js';
import reactDevtools from '../src/index.js';

const CHANNEL = 'react-devtools:vite-transport-message';
const KEY = Symbol.for('react-devtools.session-feed.v1');

interface Sent {
    requestId: string;
    type: string;
}

function createHot() {
    const sent: Sent[] = [];
    let handler: (payload: unknown) => void = () => undefined;
    const hot: ViteFeedHot = {
        on(event, next) {
            expect(event).toBe(CHANNEL);
            handler = next;
        },
        send(event, payload) {
            expect(event).toBe(CHANNEL);
            sent.push(JSON.parse(payload) as Sent);
        }
    };

    return {
        hot,
        receive: (message: unknown) => handler(JSON.stringify(message)),
        receiveRaw: (payload: unknown) => handler(payload),
        sent,
        last: (type: string) =>
            sent.filter((item) => item.type === type).at(-1)!
    };
}

type Feed = {
    assets: Array<Record<string, unknown>>;
    graph: Array<Record<string, unknown>>;
    listeners: Set<() => void>;
    projectRoot: null | string;
};

function feedOf(target: object) {
    return (target as Record<symbol, Feed>)[KEY]!;
}

describe('startViteSessionFeed', () => {
    it('does nothing without a hot channel', () => {
        const target = {};
        expect(startViteSessionFeed(undefined, target)()).toBeUndefined();
        expect(Object.getOwnPropertySymbols(target)).toEqual([]);
    });

    it('requests assets, the graph and the root on start', () => {
        const { hot, sent } = createHot();
        startViteSessionFeed(hot, {});

        expect(sent.map(({ type }) => type)).toEqual([
            'devtools:assets:list',
            'devtools:graph:get',
            VITE_FEED_ROOT_REQUEST
        ]);
    });

    it('converts answers to session shapes and notifies listeners', () => {
        const target = {};
        const harness = createHot();
        startViteSessionFeed(harness.hot, target);
        const listener = jest.fn();
        feedOf(target).listeners.add(listener);

        harness.receive({
            assets: [
                {
                    filePath: '/p/src/logo.png',
                    image: { height: 2, type: 'png', width: 3 },
                    kind: 'image',
                    mtime: 9,
                    publicPath: '/src/logo.png',
                    relativePath: 'src/logo.png',
                    size: 5
                },
                { kind: 'video', relativePath: 'public/a.mp4' },
                { kind: 'audio', relativePath: 'public/a.mp3' },
                { kind: 'font', relativePath: 'public/a.woff2' },
                { kind: 'text', relativePath: 'src/a.css' },
                { kind: 'text', relativePath: 'src/a.json' }
            ],
            requestId: harness.last('devtools:assets:list').requestId,
            type: 'devtools:assets:list:response'
        });
        harness.receive({
            graph: {
                edges: [],
                modules: [
                    {
                        filePath: '/p/src/logo.png',
                        id: '/p/src/logo.png',
                        importedIds: [],
                        importerIds: ['/p/src/main.tsx'],
                        url: '/src/logo.png'
                    },
                    {
                        id: '/p/src/main.tsx',
                        importedIds: ['/p/src/logo.png'],
                        importerIds: [],
                        url: '/src/main.tsx'
                    }
                ]
            },
            requestId: harness.last('devtools:graph:get').requestId,
            type: 'devtools:graph:get:response'
        });
        harness.receive({
            requestId: harness.last(VITE_FEED_ROOT_REQUEST).requestId,
            root: '/p',
            type: VITE_FEED_ROOT_RESPONSE
        });

        const feed = feedOf(target);
        expect(feed.projectRoot).toBe('/p');
        expect(feed.assets.map(({ type }) => type)).toEqual([
            'image',
            'media',
            'media',
            'font',
            'style',
            'other'
        ]);
        expect(feed.assets[0]).toEqual({
            id: 'src/logo.png',
            image: { height: 2, type: 'png', width: 3 },
            importer: '/p/src/main.tsx',
            mtime: 9,
            path: '/src/logo.png',
            publicPath: '/src/logo.png',
            size: 5,
            type: 'image'
        });
        expect(feed.graph).toEqual([
            {
                id: '/p/src/logo.png',
                importers: ['/p/src/main.tsx'],
                imports: [],
                url: '/src/logo.png'
            },
            {
                id: '/p/src/main.tsx',
                importers: [],
                imports: ['/p/src/logo.png'],
                url: '/src/main.tsx'
            }
        ]);
        expect(listener).toHaveBeenCalledTimes(3);
    });

    it('asks again when the server reports a change', () => {
        const harness = createHot();
        startViteSessionFeed(harness.hot, {});
        harness.sent.length = 0;
        harness.receive({ type: 'devtools:assets:update' });
        harness.receive({ type: 'devtools:graph:update' });

        expect(harness.sent.map(({ type }) => type)).toEqual([
            'devtools:assets:list',
            'devtools:graph:get'
        ]);
    });

    it('ignores answers to superseded requests, junk and answers after stop', () => {
        const target = {};
        const harness = createHot();
        const stop = startViteSessionFeed(harness.hot, target);
        const first = harness.last('devtools:assets:list').requestId;
        harness.receive({ type: 'devtools:assets:update' });
        harness.receive({
            assets: [{ kind: 'image', relativePath: 'old.png' }],
            requestId: first,
            type: 'devtools:assets:list:response'
        });
        harness.receiveRaw('{not json');
        harness.receiveRaw(42);
        harness.receive({
            requestId: 'unknown',
            root: '/x',
            type: VITE_FEED_ROOT_RESPONSE
        });

        expect(feedOf(target).assets).toEqual([]);
        expect(feedOf(target).projectRoot).toBeNull();

        stop();
        harness.receive({
            assets: [{ kind: 'image', relativePath: 'new.png' }],
            requestId: harness.last('devtools:assets:list').requestId,
            type: 'devtools:assets:list:response'
        });
        expect(feedOf(target).assets).toEqual([]);
    });

    it('treats malformed answers as empty', () => {
        const target = {};
        const harness = createHot();
        startViteSessionFeed(harness.hot, target);
        harness.receive({
            assets: 'x',
            requestId: harness.last('devtools:assets:list').requestId,
            type: 'devtools:assets:list:response'
        });
        harness.receive({
            graph: { modules: 5 },
            requestId: harness.last('devtools:graph:get').requestId,
            type: 'devtools:graph:get:response'
        });
        harness.receive({
            requestId: harness.last(VITE_FEED_ROOT_REQUEST).requestId,
            root: 7,
            type: VITE_FEED_ROOT_RESPONSE
        });

        expect(feedOf(target)).toMatchObject({
            assets: [],
            graph: [],
            projectRoot: null
        });
    });
});

describe('feed delivery', () => {
    it('serves a module that parses and starts the feed', () => {
        const source = createViteFeedModuleSource();

        expect(source).toContain('(import.meta.hot, globalThis)');
        expect(
            () => new Function(source.replace('import.meta.hot', 'undefined'))
        ).not.toThrow();
    });

    it('resolves and loads the virtual module', () => {
        const plugin = reactDevtools();
        const resolveId = plugin.resolveId as (id: string) => unknown;
        const load = plugin.load as (id: string) => unknown;

        expect(resolveId('virtual:react-devtools-feed')).toBe(
            '\0virtual:react-devtools-feed'
        );
        expect(resolveId('other')).toBeUndefined();
        expect(load('\0virtual:react-devtools-feed')).toBe(
            createViteFeedModuleSource()
        );
        expect(load('other')).toBeUndefined();
    });

    it('adds the script to the page once, after the overlay', () => {
        const html = '<html><head></head></html>';
        const once = injectViteFeedScript(html);

        expect(once).toContain(
            `<script type="module" src="${VITE_FEED_MODULE_URL}"></script>`
        );
        expect(injectViteFeedScript(once)).toBe(once);
        expect(injectViteFeedScript('<p></p>')).toMatch(/^<script/);
    });

    it('injects the feed into pages unless assets and the graph are both off', () => {
        const html = '<html><head></head><body></body></html>';
        const run = (options: Parameters<typeof reactDevtools>[0]) =>
            (
                reactDevtools(options).transformIndexHtml as unknown as (
                    html: string
                ) => string
            )(html);

        expect(run({})).toContain(VITE_FEED_MODULE_URL);
        expect(run({ graph: false })).toContain(VITE_FEED_MODULE_URL);
        expect(run({ assets: false, graph: false })).not.toContain(
            VITE_FEED_MODULE_URL
        );
    });

    it('answers a root request with the Vite project root', () => {
        const posted: unknown[] = [];
        let handler: (payload: unknown) => void = () => undefined;
        installViteFeedRpc({ config: { root: '/project' } } as never, {
            on: (next) => {
                handler = next;
            },
            post: (payload) => posted.push(payload)
        });

        handler(null);
        handler({ type: 'other' });
        handler({ requestId: 'r', type: VITE_FEED_ROOT_REQUEST });

        expect(posted).toEqual([
            {
                requestId: 'r',
                root: '/project',
                type: VITE_FEED_ROOT_RESPONSE
            }
        ]);
    });
});
