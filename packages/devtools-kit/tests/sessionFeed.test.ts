import {
    getSessionFeed,
    SESSION_FEED_KEY,
    SESSION_FEED_LIMITS,
    setSessionFeed,
    subscribeSessionFeed
} from '../src/core/sessionFeed.js';

const owner = globalThis as Record<symbol, unknown>;

describe('session feed', () => {
    beforeEach(() => {
        delete owner[SESSION_FEED_KEY];
    });

    it('starts empty', () => {
        expect(getSessionFeed()).toEqual({
            assets: [],
            graph: [],
            projectRoot: null
        });
    });

    it('keeps well-formed assets and modules and notifies subscribers', () => {
        const listener = jest.fn();
        const stop = subscribeSessionFeed(listener);
        setSessionFeed({
            assets: [
                {
                    id: 'a',
                    image: { height: 2, type: 'png', width: 3 },
                    importer: '/src/main.tsx',
                    mtime: 5,
                    path: '/logo.png',
                    publicPath: '/logo.png',
                    size: 10,
                    type: 'image'
                }
            ],
            graph: [{ id: '/p/src/a.ts', imports: ['/p/src/b.ts'], url: '/a' }],
            projectRoot: '/p'
        });
        expect(listener).toHaveBeenCalledTimes(1);
        expect(getSessionFeed()).toEqual({
            assets: [
                {
                    id: 'a',
                    image: { height: 2, type: 'png', width: 3 },
                    importer: '/src/main.tsx',
                    mtime: 5,
                    path: '/logo.png',
                    publicPath: '/logo.png',
                    size: 10,
                    type: 'image'
                }
            ],
            graph: [{ id: '/p/src/a.ts', imports: ['/p/src/b.ts'], url: '/a' }],
            projectRoot: '/p'
        });
        stop();
        setSessionFeed({ projectRoot: '/q' });
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('drops malformed entries and unknown types on read', () => {
        owner[SESSION_FEED_KEY] = {
            assets: [
                null,
                { id: 1, path: '/x' },
                { id: 'ok', path: '/ok', size: -1, type: 'weird' },
                {
                    id: 'img',
                    image: { type: 'bmp', width: Infinity },
                    path: '/i'
                }
            ],
            graph: [7, { id: '' }, { id: 'm', imports: ['a', 3, ''] }],
            listeners: new Set(),
            projectRoot: 42
        };
        expect(getSessionFeed()).toEqual({
            assets: [
                { id: 'ok', path: '/ok', type: 'other' },
                {
                    id: 'img',
                    image: { type: 'unknown' },
                    path: '/i',
                    type: 'other'
                }
            ],
            graph: [{ id: 'm', imports: ['a'] }],
            projectRoot: null
        });
    });

    it('bounds the number of entries and the length of text', () => {
        owner[SESSION_FEED_KEY] = {
            assets: Array.from(
                { length: SESSION_FEED_LIMITS.assets + 10 },
                (_, index) => ({ id: `${index}`, path: '/a', type: 'other' })
            ),
            graph: [
                {
                    id: 'm',
                    imports: Array.from(
                        { length: SESSION_FEED_LIMITS.links + 10 },
                        () => 'x'
                    )
                },
                { id: 'y'.repeat(SESSION_FEED_LIMITS.text + 1) }
            ],
            listeners: new Set(),
            projectRoot: 'r'.repeat(SESSION_FEED_LIMITS.text + 1)
        };
        const feed = getSessionFeed();
        expect(feed.assets).toHaveLength(SESSION_FEED_LIMITS.assets);
        expect(feed.graph).toHaveLength(1);
        expect(feed.graph[0]!.imports).toHaveLength(SESSION_FEED_LIMITS.links);
        expect(feed.projectRoot).toBeNull();
    });

    it('stops adding entries once the total text budget is spent', () => {
        const long = 'p'.repeat(SESSION_FEED_LIMITS.text);
        owner[SESSION_FEED_KEY] = {
            assets: Array.from({ length: 2_000 }, (_, index) => ({
                id: `${index}`,
                path: long,
                type: 'other'
            })),
            graph: [{ id: 'm' }],
            listeners: new Set(),
            projectRoot: null
        };
        const feed = getSessionFeed();
        const used = JSON.stringify(feed).length;
        expect(feed.assets.length).toBeGreaterThan(0);
        expect(feed.assets.length).toBeLessThan(2_000);
        expect(used).toBeLessThanOrEqual(SESSION_FEED_LIMITS.totalText + 5_000);
        expect(feed.graph).toEqual([]);
    });

    it('tolerates a feed whose fields were replaced with other values', () => {
        owner[SESSION_FEED_KEY] = {
            assets: 'x',
            graph: {},
            listeners: null,
            projectRoot: undefined
        };
        expect(getSessionFeed()).toEqual({
            assets: [],
            graph: [],
            projectRoot: null
        });
        const stop = subscribeSessionFeed(() => undefined);
        stop();
    });
});
