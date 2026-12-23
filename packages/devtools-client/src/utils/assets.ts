import type { AssetInfo } from '@devtools/core/browser';

export interface AssetTreeNode {
    asset?: AssetInfo;
    children: AssetTreeNode[];
    name: string;
}

/** The session reports no `relativePath`, so it is derived from `path`. */
export function relativeAssetPath(asset: AssetInfo): string {
    return asset.path.replace(/^\/+/, '');
}

export function assetExtension(asset: AssetInfo): string | undefined {
    const name = asset.path.split('/').pop() ?? '';
    return name.includes('.') ? name.split('.').pop() : undefined;
}

/** Subsequence match, standing in for Fuse.js (not bundled). */
export function matchesSearch(path: string, query: string): boolean {
    const text = path.toLowerCase();
    let index = 0;
    for (const char of query.toLowerCase()) {
        index = text.indexOf(char, index);
        if (index === -1) return false;
        index += 1;
    }
    return true;
}

export function groupByFolder(assets: AssetInfo[]): [string, AssetInfo[]][] {
    const result: Record<string, AssetInfo[]> = {};
    for (const asset of assets) {
        const folder = `${relativeAssetPath(asset).split('/').slice(0, -1).join('/')}/`;
        (result[folder] ??= []).push(asset);
    }
    return Object.entries(result).sort(([a], [b]) => a.localeCompare(b));
}

export function buildAssetTree(assets: AssetInfo[]): AssetTreeNode[] {
    const root: AssetTreeNode = { children: [], name: '' };
    for (const asset of assets) {
        const parts = relativeAssetPath(asset).split('/').filter(Boolean);
        let node = root;
        parts.forEach((part, index) => {
            const last = index === parts.length - 1;
            let child = node.children.find(
                (item) => item.name === part && !item.asset === !last
            );
            if (!child) {
                child = { children: [], name: part };
                if (last) child.asset = asset;
                node.children.push(child);
            }
            node = child;
        });
    }
    return root.children;
}

export function assetIcon(asset: AssetInfo): string {
    if (asset.type === 'image') return 'i-carbon-image';
    if (asset.type === 'media') return 'i-carbon-video';
    if (asset.type === 'font') return 'i-carbon-text-small-caps';
    if (asset.type === 'style') return 'i-carbon-document';
    return 'i-carbon-document-blank';
}

/** Port of the `fileSize` computed in AssetDetails.vue. */
export function formatFileSize(size: number): string {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
    return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

/** Port of the `aspectRatio` computed: shown only when the divisor exceeds 3. */
export function aspectRatio(width?: number, height?: number): string {
    if (!width || !height) return '';
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const ratio = gcd(width, height);
    return ratio > 3 ? `${width / ratio}:${height / ratio}` : '';
}

/** Stands in for vueuse's `useTimeAgo`. */
export function timeAgo(then: number, now: number = Date.now()): string {
    const seconds = Math.max(0, Math.round((now - then) / 1000));
    const units: [string, number][] = [
        ['year', 31_536_000],
        ['month', 2_592_000],
        ['day', 86_400],
        ['hour', 3_600],
        ['minute', 60]
    ];
    for (const [name, length] of units) {
        const amount = Math.floor(seconds / length);
        if (amount >= 1) return `${amount} ${name}${amount > 1 ? 's' : ''} ago`;
    }
    return seconds < 10 ? 'just now' : `${seconds} seconds ago`;
}
