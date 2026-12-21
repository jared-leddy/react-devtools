import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { AssetInfo, DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { AssetsPage } from '../src/pages/assets';
import { DevToolsSessionProvider } from '../src/session';
import {
    aspectRatio,
    buildAssetTree,
    formatFileSize,
    groupByFolder,
    matchesSearch,
    timeAgo
} from '../src/utils/assets';

const assets: AssetInfo[] = [
    {
        id: '1',
        path: '/img/logo.png',
        publicPath: '/img/logo.png',
        type: 'image'
    },
    {
        id: '2',
        path: '/img/hero.png',
        publicPath: '/img/hero.png',
        type: 'image'
    },
    {
        id: '3',
        importer: '/src/main.tsx',
        path: '/fonts/inter.woff2',
        publicPath: '/fonts/inter.woff2',
        type: 'font'
    },
    { id: '4', path: '/robots.txt', publicPath: '/robots.txt', type: 'other' }
];

function renderPage(list: AssetInfo[] = assets) {
    const snapshot = {
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), assets: list },
        status: 'connected' as const
    };
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        subscribe: () => () => {}
    };
    return render(
        <MemoryRouter>
            <DevToolsSessionProvider session={session}>
                <AssetsPage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('asset utils', () => {
    it('matches subsequences case-insensitively', () => {
        expect(matchesSearch('/img/Logo.png', 'lgo')).toBe(true);
        expect(matchesSearch('/img/logo.png', 'zz')).toBe(false);
    });

    it('formats file sizes, aspect ratios and ages', () => {
        expect(formatFileSize(12)).toBe('12 B');
        expect(formatFileSize(2048)).toBe('2.00 KB');
        expect(formatFileSize(3 * 1024 * 1024)).toBe('3.00 MB');
        expect(aspectRatio(1920, 1080)).toBe('16:9');
        expect(aspectRatio(10, 7)).toBe('');
        expect(aspectRatio(undefined, 7)).toBe('');
        const now = 1_000_000_000_000;
        expect(timeAgo(now - 2_000, now)).toBe('just now');
        expect(timeAgo(now - 30_000, now)).toBe('30 seconds ago');
        expect(timeAgo(now - 60_000, now)).toBe('1 minute ago');
        expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 hours ago');
        expect(timeAgo(now - 2 * 86_400_000, now)).toBe('2 days ago');
        expect(timeAgo(now + 5_000, now)).toBe('just now');
    });

    it('groups by folder and builds a tree', () => {
        expect(groupByFolder(assets).map(([folder]) => folder)).toEqual([
            '/',
            'fonts/',
            'img/'
        ]);
        const tree = buildAssetTree(assets);
        expect(tree.map((node) => node.name)).toEqual([
            'img',
            'fonts',
            'robots.txt'
        ]);
        expect(tree[0]?.children.map((node) => node.name)).toEqual([
            'logo.png',
            'hero.png'
        ]);
    });
});

describe('AssetsPage', () => {
    it('shows the total and grouped folders', () => {
        renderPage();
        expect(screen.getByText('4 assets in total')).toBeTruthy();
        expect(screen.getByText('img/')).toBeTruthy();
        expect(screen.getByText('2 items')).toBeTruthy();
    });

    it('filters by search and shows the matched count', () => {
        renderPage();
        fireEvent.change(screen.getByPlaceholderText('Search...'), {
            target: { value: 'inter' }
        });
        expect(screen.getByText(/1 matched/)).toBeTruthy();
    });

    it('opens the details drawer for a clicked asset', async () => {
        renderPage();
        fireEvent.click(screen.getByText('inter.woff2'));
        expect(await screen.findByText('Details')).toBeTruthy();
        expect(screen.getByText('/src/main.tsx')).toBeTruthy();
    });

    it('shows size, modified time and image size when the dev server reported them', async () => {
        renderPage([
            {
                id: 'big',
                image: { height: 1080, type: 'png', width: 1920 },
                mtime: Date.now() - 3 * 3_600_000,
                path: '/img/big.png',
                publicPath: '/img/big.png',
                size: 2048,
                type: 'image'
            },
            { id: 'plain', path: '/img/plain.png', type: 'image' }
        ]);
        fireEvent.click(screen.getByTitle('Toggle view'));
        fireEvent.click(screen.getByText('big.png'));
        expect(await screen.findByText('1920 x 1080')).toBeTruthy();
        expect(screen.getByText('16:9')).toBeTruthy();
        expect(screen.getByText('2.00 KB')).toBeTruthy();
        expect(screen.getByText(/3 hours ago/)).toBeTruthy();
        fireEvent.click(screen.getByText('plain.png'));
        expect(screen.queryByText('File size')).toBeNull();
        expect(screen.queryByText('Image Size')).toBeNull();
        expect(screen.queryByText('Last modified')).toBeNull();
    });

    it('toggles to the list view', () => {
        renderPage();
        fireEvent.click(screen.getByTitle('Toggle view'));
        expect(screen.getByText('robots.txt')).toBeTruthy();
        expect(screen.queryByText('2 items')).toBeNull();
    });

    it('collapses folders and selects assets in the list view', async () => {
        renderPage();
        fireEvent.click(screen.getByTitle('Toggle view'));
        fireEvent.click(screen.getByText('img'));
        expect(screen.queryByText('logo.png')).toBeNull();
        fireEvent.click(screen.getByText('img'));
        fireEvent.click(screen.getByText('logo.png'));
        expect(await screen.findByText('Public Path')).toBeTruthy();
    });

    it('previews every asset type and handles missing public paths', async () => {
        renderPage([
            { id: 'v', path: '/a.mp4', publicPath: '/a.mp4', type: 'media' },
            { id: 's', path: '/a.css', type: 'style' },
            { id: 'o', path: '/LICENSE', type: 'other' },
            { id: 'f', path: '/a.woff', publicPath: '/a.woff', type: 'font' }
        ]);
        fireEvent.click(screen.getByText('LICENSE'));
        expect(await screen.findByText('None')).toBeTruthy();
        expect(screen.queryByText('Actions')).toBeNull();
        fireEvent.click(screen.getByText('a.mp4'));
        expect(await screen.findByText('Actions')).toBeTruthy();
        fireEvent.click(screen.getByText('a.woff'));
        expect(await screen.findByText('Preview')).toBeTruthy();
        fireEvent.click(screen.getByText('a.css'));
        expect(await screen.findByText('style')).toBeTruthy();
    });

    it('shows an image snippet for images', async () => {
        renderPage();
        fireEvent.click(screen.getByText('logo.png'));
        expect(await screen.findByText('Preview')).toBeTruthy();
    });
});
