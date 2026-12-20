import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

/**
 * Screenshots the Vue DevTools UI kit and our React port in identical
 * galleries and writes side-by-side/diff images.
 * Usage: node scripts/parity/kit-compare.mjs <out-dir>
 *
 * The Vue gallery is copied into the vendored playground for the duration of
 * the run and removed afterwards; devtools/ stays pristine.
 */
const root = new URL('../..', import.meta.url).pathname;
const out = process.argv[2];
if (!out) throw new Error('Usage: kit-compare.mjs <out-dir>');
const vueApp = path.join(root, 'devtools/packages/playground/ui');
const reactApp = path.join(root, 'packages/devtools-ui');
const galleryDir = path.join(root, 'scripts/parity/kit-gallery/vue');
const copied = [
    [path.join(galleryDir, 'gallery.html'), path.join(vueApp, 'gallery.html')],
    [
        path.join(galleryDir, 'Gallery.vue'),
        path.join(vueApp, 'src/__gallery__/Gallery.vue')
    ],
    [
        path.join(galleryDir, 'main.ts'),
        path.join(vueApp, 'src/__gallery__/main.ts')
    ]
];
const states = ['static', 'dialog', 'drawer', 'dropdown', 'tooltip'];
const themes = ['dark', 'light'];
const children = [];

function start(command, args, cwd) {
    const child = spawn(command, args, { cwd, stdio: 'ignore' });
    children.push(child);
    return child;
}

async function waitFor(url) {
    for (let attempt = 0; attempt < 100; attempt++) {
        try {
            if ((await globalThis.fetch(url)).ok) return;
        } catch {
            // server not up yet
        }
        await sleep(300);
    }
    throw new Error(`Timed out waiting for ${url}`);
}

function cleanup() {
    for (const child of children) child.kill();
    fs.rmSync(path.join(vueApp, 'src/__gallery__'), {
        force: true,
        recursive: true
    });
    fs.rmSync(path.join(vueApp, 'gallery.html'), { force: true });
}

async function capture(browser, name, base, file, dir) {
    fs.mkdirSync(dir, { recursive: true });
    for (const theme of themes) {
        for (const state of states) {
            const context = await browser.newContext({
                colorScheme: theme,
                deviceScaleFactor: 1,
                viewport: { height: 900, width: 1000 }
            });
            const page = await context.newPage();
            await page.goto(`${base}/${file}?state=${state}&theme=${theme}`, {
                waitUntil: 'load'
            });
            await sleep(800);
            if (state === 'dropdown')
                await page.getByText('Menu', { exact: true }).click();
            if (state === 'tooltip')
                await page.getByText('Hover target').hover();
            await sleep(900);
            await page.screenshot({
                fullPage: state === 'static',
                path: path.join(dir, `${state}-${theme}.png`)
            });
            await context.close();
        }
    }
    console.log(`captured ${name}`);
}

try {
    fs.mkdirSync(path.join(vueApp, 'src/__gallery__'), { recursive: true });
    for (const [from, to] of copied) fs.copyFileSync(from, to);
    start(
        'corepack',
        ['pnpm@10.18.3', 'exec', 'vite', '--port', '3100', '--strictPort'],
        vueApp
    );
    start('npx', ['vite', '--port', '3101', '--strictPort'], reactApp);
    await waitFor('http://localhost:3100/gallery.html');
    await waitFor('http://localhost:3101/kit-gallery.html');
    const browser = await chromium.launch();
    await capture(
        browser,
        'vue',
        'http://localhost:3100',
        'gallery.html',
        path.join(out, 'vue')
    );
    await capture(
        browser,
        'react',
        'http://localhost:3101',
        'kit-gallery.html',
        path.join(out, 'react')
    );
    await browser.close();
} finally {
    cleanup();
}

const ids = themes.flatMap((theme) =>
    states.map((state) => `${state}-${theme}`)
);
spawnSync(
    process.execPath,
    [
        path.join(root, 'scripts/parity/compare.mjs'),
        path.join(out, 'vue'),
        path.join(out, 'react'),
        path.join(out, 'diff'),
        ids.join(',')
    ],
    { stdio: 'inherit' }
);
