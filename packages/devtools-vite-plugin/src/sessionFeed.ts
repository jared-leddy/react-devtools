import type { ViteDevServer } from 'vite';
import type {
    ViteTransportChannel,
    ViteTransportPayload
} from './viteTransport.js';

/** Id that pages import to start the feed; Vite serves it as a virtual module. */
export const VITE_FEED_MODULE_ID = 'virtual:react-devtools-feed';
export const VITE_FEED_ROOT_REQUEST = 'devtools:feed:root';
export const VITE_FEED_ROOT_RESPONSE = 'devtools:feed:root:response';

/** URL under which the dev server serves the virtual module to the page. */
export const VITE_FEED_MODULE_URL = '/@id/__x00__virtual:react-devtools-feed';

/** The subset of `import.meta.hot` the feed uses. */
export interface ViteFeedHot {
    on(event: string, handler: (payload: unknown) => void): void;
    send(event: string, payload: string): void;
}

/**
 * Runs in the page, inside the dev server's websocket connection. It asks the
 * Vite plugin for assets, the module graph and the project root, converts them
 * to the shapes the DevTools session uses and stores them under the kit's feed
 * key (`Symbol.for('react-devtools.session-feed.v1')`), then asks again
 * whenever the server reports a change.
 *
 * It is written without imports or outside names because the dev server sends
 * its source text (`Function.prototype.toString`) to the page.
 *
 * @returns A function that stops the feed.
 */
export function startViteSessionFeed(
    hot: ViteFeedHot | undefined,
    target: object
): () => void {
    if (!hot) return () => undefined;
    const channel = 'react-devtools:vite-transport-message';
    const store = target as Record<symbol, unknown>;
    const key = Symbol.for('react-devtools.session-feed.v1');
    const feed = (store[key] ??= {
        assets: [],
        graph: [],
        listeners: new Set(),
        projectRoot: null
    }) as {
        assets: unknown[];
        graph: unknown[];
        listeners: Set<() => void>;
        projectRoot: null | string;
    };
    const latest: Record<string, string> = {};
    let sequence = 0;
    let stopped = false;
    let modules: Array<Record<string, unknown>> = [];
    let records: Array<Record<string, unknown>> = [];
    const notify = () => {
        for (const listener of [...feed.listeners]) listener();
    };
    const kinds: Record<string, string> = {
        audio: 'media',
        font: 'font',
        image: 'image',
        video: 'media'
    };
    const link = (modulePath: unknown) =>
        typeof modulePath === 'string' ? modulePath : undefined;
    const publish = () => {
        const importers = new Map<string, string>();
        for (const record of modules) {
            const file = link(record.filePath);
            const importer = Array.isArray(record.importerIds)
                ? link(record.importerIds[0])
                : undefined;
            if (file && importer) importers.set(file, importer);
        }
        feed.assets = records.map((record) => {
            const relativePath = String(record.relativePath ?? '');
            const kind = String(record.kind ?? 'other');
            const importer = importers.get(String(record.filePath ?? ''));
            const asset: Record<string, unknown> = {
                id: relativePath,
                mtime: record.mtime,
                path: `/${relativePath}`,
                publicPath: record.publicPath,
                size: record.size,
                type:
                    kinds[kind] ??
                    (relativePath.endsWith('.css') ? 'style' : 'other')
            };
            if (record.image) asset.image = record.image;
            if (importer) asset.importer = importer;

            return asset;
        });
        feed.graph = modules.map((record) => ({
            id: record.id,
            importers: record.importerIds,
            imports: record.importedIds,
            url: record.url
        }));
        notify();
    };
    const send = (type: string, extra: Record<string, unknown> = {}) => {
        const requestId = `feed:${++sequence}`;
        latest[type] = requestId;
        hot.send(channel, JSON.stringify({ ...extra, requestId, type }));
    };
    const requestAll = () => {
        send('devtools:assets:list');
        send('devtools:graph:get');
        send(VITE_FEED_ROOT_REQUEST);
    };
    const onMessage = (raw: unknown) => {
        if (stopped || typeof raw !== 'string') return;
        let message: Record<string, unknown>;
        try {
            message = JSON.parse(raw) as Record<string, unknown>;
        } catch {
            return;
        }
        const type = message.type;
        if (type === 'devtools:assets:update')
            return send('devtools:assets:list');
        if (type === 'devtools:graph:update') return send('devtools:graph:get');
        const request = String(type).replace(/:response$/, '');
        if (latest[request] !== message.requestId) return;
        if (type === 'devtools:assets:list:response') {
            records = Array.isArray(message.assets)
                ? (message.assets as Array<Record<string, unknown>>)
                : [];
            publish();
        } else if (type === 'devtools:graph:get:response') {
            const graph = message.graph as { modules?: unknown } | undefined;
            modules = Array.isArray(graph?.modules)
                ? (graph.modules as Array<Record<string, unknown>>)
                : [];
            publish();
        } else if (type === VITE_FEED_ROOT_RESPONSE) {
            feed.projectRoot =
                typeof message.root === 'string' ? message.root : null;
            notify();
        }
    };

    hot.on(channel, onMessage);
    requestAll();

    return () => {
        stopped = true;
    };
}

/** Source text of the virtual module that starts the feed in the page. */
export function createViteFeedModuleSource(): string {
    return [
        `const VITE_FEED_ROOT_REQUEST = ${JSON.stringify(VITE_FEED_ROOT_REQUEST)};`,
        `const VITE_FEED_ROOT_RESPONSE = ${JSON.stringify(VITE_FEED_ROOT_RESPONSE)};`,
        `(${startViteSessionFeed.toString()})(import.meta.hot, globalThis);`
    ].join('\n');
}

/** Adds the feed script to an HTML page, once. */
export function injectViteFeedScript(html: string): string {
    const tag = `<script type="module" src="${VITE_FEED_MODULE_URL}"></script>`;

    if (html.includes(tag)) return html;
    if (html.includes('<head>'))
        return html.replace('<head>', `<head>\n        ${tag}`);

    return `${tag}\n${html}`;
}

/** Answers the feed's request for the project directory. */
export function installViteFeedRpc(
    server: Pick<ViteDevServer, 'config'>,
    channel: ViteTransportChannel
): void {
    channel.on((payload: ViteTransportPayload) => {
        if (
            typeof payload !== 'object' ||
            payload === null ||
            (payload as { type?: unknown }).type !== VITE_FEED_ROOT_REQUEST
        )
            return;
        channel.post({
            requestId: (payload as { requestId?: unknown }).requestId,
            root: server.config.root,
            type: VITE_FEED_ROOT_RESPONSE
        });
    });
}
