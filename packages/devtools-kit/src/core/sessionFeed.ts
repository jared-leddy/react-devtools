/**
 * Project data that comes from the dev server (assets, the module graph and
 * the project root) rather than from the React tree.
 *
 * The feed lives under a `Symbol.for` key on `globalThis`, so the script that
 * a build tool injects into the page and the page backend can each hold their
 * own copy of this module and still share one feed. The producer writes plain
 * data; this module re-checks it on every read, because the page can write to
 * the key too.
 */

export const SESSION_FEED_KEY = Symbol.for('react-devtools.session-feed.v1');

/**
 * Upper bounds on what one feed may carry. They keep the feed's worst case
 * within what is left of the receiver's node limit after a full component
 * tree (see `wireBudget.test.ts` in the core package).
 */
export const SESSION_FEED_LIMITS = {
    assets: 3_000,
    graph: 3_000,
    links: 25,
    /** Characters across the whole feed; the receiver allows 16 million per message. */
    totalText: 4_000_000,
    text: 2_048
} as const;

export interface SessionFeedAsset {
    id: string;
    image?: {
        height?: number;
        type: 'gif' | 'jpeg' | 'png' | 'svg' | 'unknown' | 'webp';
        width?: number;
    };
    importer?: string;
    mtime?: number;
    path: string;
    publicPath?: string;
    size?: number;
    type: 'font' | 'image' | 'media' | 'other' | 'style';
}

export interface SessionFeedModule {
    id: string;
    importers?: string[];
    imports?: string[];
    url?: string;
}

export interface SessionFeedSnapshot {
    assets: SessionFeedAsset[];
    graph: SessionFeedModule[];
    projectRoot: null | string;
}

interface SessionFeedStore extends SessionFeedSnapshot {
    listeners: Set<() => void>;
}

const assetTypes = new Set(['font', 'image', 'media', 'other', 'style']);
const imageTypes = new Set(['gif', 'jpeg', 'png', 'svg', 'unknown', 'webp']);

function getStore(): SessionFeedStore {
    const owner = globalThis as typeof globalThis & {
        [SESSION_FEED_KEY]?: SessionFeedStore;
    };

    return (owner[SESSION_FEED_KEY] ??= {
        assets: [],
        graph: [],
        listeners: new Set(),
        projectRoot: null
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
    return typeof value === 'string' &&
        value.length > 0 &&
        value.length <= SESSION_FEED_LIMITS.text
        ? value
        : undefined;
}

function count(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? value
        : undefined;
}

function textList(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) return undefined;

    return value
        .slice(0, SESSION_FEED_LIMITS.links)
        .flatMap((item) => text(item) ?? []);
}

function toAsset(value: unknown): SessionFeedAsset | undefined {
    if (!isRecord(value)) return undefined;
    const id = text(value.id);
    const path = text(value.path);
    if (!id || !path) return undefined;
    const type = assetTypes.has(value.type as string)
        ? (value.type as SessionFeedAsset['type'])
        : 'other';
    const asset: SessionFeedAsset = { id, path, type };
    const importer = text(value.importer);
    const publicPath = text(value.publicPath);
    const size = count(value.size);
    const mtime = count(value.mtime);
    if (importer) asset.importer = importer;
    if (publicPath) asset.publicPath = publicPath;
    if (size !== undefined) asset.size = size;
    if (mtime !== undefined) asset.mtime = mtime;
    if (isRecord(value.image)) {
        const width = count(value.image.width);
        const height = count(value.image.height);
        asset.image = {
            type: imageTypes.has(value.image.type as string)
                ? (value.image.type as NonNullable<
                      SessionFeedAsset['image']
                  >['type'])
                : 'unknown'
        };
        if (width !== undefined) asset.image.width = width;
        if (height !== undefined) asset.image.height = height;
    }

    return asset;
}

function toModule(value: unknown): SessionFeedModule | undefined {
    if (!isRecord(value)) return undefined;
    const id = text(value.id);
    if (!id) return undefined;
    const module: SessionFeedModule = { id };
    const importers = textList(value.importers);
    const imports = textList(value.imports);
    const url = text(value.url);
    if (importers) module.importers = importers;
    if (imports) module.imports = imports;
    if (url) module.url = url;

    return module;
}

/** Reads the feed, dropping anything that is not well-formed. */
export function getSessionFeed(): SessionFeedSnapshot {
    const store = getStore();
    const assets = Array.isArray(store.assets) ? store.assets : [];
    const graph = Array.isArray(store.graph) ? store.graph : [];

    const projectRoot = text(store.projectRoot) ?? null;
    let remaining = SESSION_FEED_LIMITS.totalText - (projectRoot?.length ?? 0);
    const keep = <T>(entry: T | undefined): T[] => {
        if (!entry || remaining <= 0) return [];
        remaining -= JSON.stringify(entry).length;

        return remaining >= 0 ? [entry] : [];
    };

    return {
        assets: assets
            .slice(0, SESSION_FEED_LIMITS.assets)
            .flatMap((item) => keep(toAsset(item))),
        graph: graph
            .slice(0, SESSION_FEED_LIMITS.graph)
            .flatMap((item) => keep(toModule(item))),
        projectRoot
    };
}

/** Replaces the parts of the feed that are given and tells the subscribers. */
export function setSessionFeed(update: Partial<SessionFeedSnapshot>): void {
    const store = getStore();
    if (update.assets) store.assets = update.assets;
    if (update.graph) store.graph = update.graph;
    if (update.projectRoot !== undefined)
        store.projectRoot = update.projectRoot;
    for (const listener of [...store.listeners]) listener();
}

/** @returns A function that stops the subscription. */
export function subscribeSessionFeed(listener: () => void): () => void {
    const store = getStore();
    if (!(store.listeners instanceof Set)) store.listeners = new Set();
    store.listeners.add(listener);

    return () => {
        store.listeners.delete(listener);
    };
}
