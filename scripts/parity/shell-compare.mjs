import { spawn } from 'node:child_process';
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { viewport } from './pages.mjs';
import { openClient } from './targets.mjs';

/**
 * Usage: node scripts/parity/shell-compare.mjs <out-dir> <vue-url> <react-url> [shell|components|overview|pages|timeline|stores]
 * Drives both shells through the same states (rail, docking panel, expanded
 * sidebar, command palette, split screen), then runs compare.mjs on them.
 * Both fixtures must already be running.
 */
const [out, vueUrl, reactUrl, set = 'shell'] = process.argv.slice(2);
if (!out || !vueUrl || !reactUrl) {
    throw new Error('Usage: shell-compare.mjs <out-dir> <vue-url> <react-url>');
}

const shellStates = [
    ['shell-rail', async () => {}],
    [
        'shell-docking',
        async (client) => {
            await client.locator('button').first().click();
            await client.waitForTimeout(500);
        }
    ],
    [
        'shell-expanded',
        async (client) => {
            await client.locator('button').first().click();
            await client.waitForTimeout(400);
            await client.getByText('Expand Sidebar').click();
            await client.mouse.click(1200, 600);
            await client.waitForTimeout(600);
        }
    ],
    [
        'shell-split',
        async (client) => {
            await client.locator('button').first().click();
            await client.waitForTimeout(400);
            await client.getByText('Split Screen', { exact: true }).click();
            await client.mouse.click(1200, 100);
            await client.waitForTimeout(600);
        }
    ],
    [
        'shell-palette',
        async (client) => {
            await client.keyboard.press('Alt+k');
            await client.waitForTimeout(600);
        }
    ]
];

const componentStates = [
    ['components-default', async () => {}],
    [
        'components-selected',
        async (client) => {
            const rows = client.locator('.group.cursor-pointer');
            await rows.nth(1).click();
            await client.waitForTimeout(500);
        }
    ],
    [
        'components-filter',
        async (client) => {
            await client.getByPlaceholder('Find components...').fill('a');
            await client.waitForTimeout(900);
        }
    ],
    [
        'components-narrow',
        async (client) => {
            await client.setViewportSize({ height: 828, width: 640 });
            await client.waitForTimeout(600);
        }
    ]
];
const overviewStates = [
    ['overview-default', async () => {}],
    [
        'overview-hover-card',
        async (client) => {
            await client.locator('a[href="/pages"]').last().hover();
            await client.waitForTimeout(500);
        }
    ],
    [
        'overview-narrow',
        async (client) => {
            await client.setViewportSize({ height: 828, width: 900 });
            await client.waitForTimeout(600);
        }
    ]
];
const pagesStates = [
    ['pages-default', async () => {}],
    [
        'pages-typed',
        async (client) => {
            await client.locator('input').first().fill('/hello');
            await client.waitForTimeout(900);
        }
    ]
];
const timelineStates = [
    ['timeline-default', async () => {}],
    [
        'timeline-narrow',
        async (client) => {
            await client.setViewportSize({ height: 828, width: 640 });
            await client.waitForTimeout(600);
        }
    ]
];
const storesStates = [
    ['stores-default', async () => {}],
    [
        'stores-selected',
        async (client) => {
            await client.locator('.group.cursor-pointer').nth(1).click();
            await client.waitForTimeout(500);
        }
    ],
    [
        'stores-timeline',
        async (client) => {
            await client.getByText('Timeline', { exact: true }).last().click();
            await client.waitForTimeout(500);
        }
    ]
];
const statesBySet = {
    stores: storesStates,
    timeline: timelineStates,
    pages: pagesStates,
    components: componentStates,
    overview: overviewStates,
    shell: shellStates
};
const states = statesBySet[set];
const startPaths = {
    overview: '/overview',
    pages: '/pages',
    stores: { react: '/stores', vue: '/pinia' },
    timeline: '/timeline'
};
const startPath = (target) => {
    const entry = startPaths[set] ?? '/components';
    return typeof entry === 'string' ? entry : entry[target];
};

async function capture(target, url, dir) {
    fs.mkdirSync(dir, { recursive: true });
    const browser = await chromium.launch();
    const context = await browser.newContext({
        colorScheme: 'dark',
        deviceScaleFactor: 1,
        viewport
    });
    const page = await context.newPage();
    try {
        await page.goto(url, { waitUntil: 'load' });
        for (const [id, act] of states) {
            const client = await openClient(context, page, target);
            try {
                await client
                    .locator(`a[href="${startPath(target)}"]`)
                    .first()
                    .click();
                await client.waitForTimeout(400);
                await client.mouse.move(1500, 700);
                await act(client);
                await client.screenshot({ path: path.join(dir, `${id}.png`) });
            } catch (error) {
                console.error(target, id, String(error.message).split('\n')[0]);
            }
            await client.close();
        }
    } finally {
        await browser.close();
    }
}

await capture('vue', vueUrl, path.join(out, 'vue'));
await capture('react', reactUrl, path.join(out, 'react'));
const ids = states.map(([id]) => id).join(',');
await new Promise((resolve, reject) => {
    const child = spawn(
        process.execPath,
        [
            path.join(import.meta.dirname, 'compare.mjs'),
            path.join(out, 'vue'),
            path.join(out, 'react'),
            path.join(out, 'diff'),
            ids
        ],
        { stdio: 'inherit' }
    );
    child.on('exit', (code) =>
        code === 0 ? resolve() : reject(new Error(`compare exited ${code}`))
    );
});
