/**
 * Measures the page backend and the panel separately against the playground's
 * `?perf=N` fixture, using Chrome DevTools Protocol task and heap metrics for
 * each page. Usage: node scripts/perf/measure.mjs [--sizes 1000,10000]
 * [--url http://localhost:9020/] [--out results.json]
 */
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { chromium } from '../../node_modules/playwright/index.mjs';
import { targets } from '../parity/targets.mjs';
import { viewport } from '../parity/pages.mjs';

const args = Object.fromEntries(
    process.argv.slice(2).reduce((pairs, value, index, all) => {
        if (value.startsWith('--'))
            pairs.push([value.slice(2), all[index + 1]]);
        return pairs;
    }, [])
);
const sizes = (args.sizes ?? '1000,10000').split(',').map(Number);
const base = args.url ?? 'http://localhost:9020/';
const RUNS = { open: 3, search: 5, select: 5, burst: 3 };
const BURST_COMMITS = 200;
const BURST_INTERVAL_MS = 16;

export function percentile(values, p) {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return null;
    const rank = Math.min(
        sorted.length - 1,
        Math.ceil((p / 100) * sorted.length) - 1
    );
    return sorted[Math.max(0, rank)];
}

async function metrics(cdp) {
    const { metrics: list } = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

async function heapAfterGc(cdp) {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await metrics(cdp)).JSHeapUsedSize;
}

const ms = (seconds) => Math.round(seconds * 1000 * 10) / 10;
const mb = (bytes) => Math.round((bytes / 1048576) * 100) / 100;

async function waitRows(client, predicate, timeout = 60000) {
    await client.waitForFunction(predicate, null, { timeout, polling: 'raf' });
}

async function session(browser, size) {
    const context = await browser.newContext({
        viewport: { width: 1920, height: 828 }
    });
    const page = await context.newPage();
    await page.goto(`${base}?perf=${size}`, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid="perf-count"]');
    await page.waitForTimeout(1500);
    const pageCdp = await context.newCDPSession(page);
    await pageCdp.send('Performance.enable');
    await pageCdp.send('HeapProfiler.enable');
    return { context, page, pageCdp };
}

async function openPanel(context, page, pageCdp) {
    const before = await metrics(pageCdp);
    const url = new URL(await targets.react.clientUrl(page));
    url.searchParams.set('route', '/components');
    const client = await context.newPage();
    await client.setViewportSize(viewport);
    const cdp = await context.newCDPSession(client);
    await cdp.send('Performance.enable');
    const started = Date.now();
    await client.goto(url.href, { waitUntil: 'load' });
    await client.waitForFunction(
        () => /PerfNode|PerfBurst|PerfFixture/.test(document.body.innerText),
        null,
        { timeout: 120000, polling: 'raf' }
    );
    const opened = Date.now() - started;
    const after = await metrics(pageCdp);
    const clientMetrics = await metrics(cdp);
    return {
        client,
        cdp,
        opened,
        pageTaskMs: ms(after.TaskDuration - before.TaskDuration),
        panelTaskMs: ms(clientMetrics.TaskDuration)
    };
}

async function run(size, browser) {
    const result = {
        size,
        open: [],
        search: [],
        select: [],
        burst: [],
        control: []
    };
    for (let i = 0; i < RUNS.open; i++) {
        const { context, page, pageCdp } = await session(browser, size);
        if (i === RUNS.open - 1) {
            // Control: the same burst before any panel connects, so the page
            // runs only the app. The difference is what DevTools adds.
            for (let b = 0; b < RUNS.burst; b++) {
                await page.waitForTimeout(500);
                const p0 = await metrics(pageCdp);
                await page.evaluate(
                    ([n, i]) => globalThis.__perfBurst(n, i),
                    [BURST_COMMITS, BURST_INTERVAL_MS]
                );
                await page.waitForTimeout(500);
                const p1 = await metrics(pageCdp);
                result.control.push({
                    pageTaskMs: ms(p1.TaskDuration - p0.TaskDuration)
                });
            }
        }
        const panel = await openPanel(context, page, pageCdp);
        result.open.push({
            panelReadyMs: panel.opened,
            pageTaskMs: panel.pageTaskMs,
            panelTaskMs: panel.panelTaskMs
        });
        if (i === RUNS.open - 1) {
            const { client, cdp } = panel;
            const input = client.locator(
                'input[placeholder="Find components..."]'
            );
            for (let s = 0; s < RUNS.search; s++) {
                await input.fill('');
                await client.waitForTimeout(400);
                const m0 = await metrics(cdp);
                const t0 = Date.now();
                await input.fill('PerfBurst');
                await waitRows(client, () => {
                    const text = document.body.innerText;
                    return (
                        text.includes('PerfBurst') &&
                        !text.includes('<PerfNode')
                    );
                });
                const m1 = await metrics(cdp);
                result.search.push({
                    ms: Date.now() - t0,
                    panelTaskMs: ms(m1.TaskDuration - m0.TaskDuration)
                });
            }
            for (let s = 0; s < RUNS.select; s++) {
                await input.fill('');
                await client.waitForTimeout(500);
                await input.fill('PerfBurst');
                await client.waitForTimeout(500);
                const row = client
                    .getByText('PerfBurst', { exact: false })
                    .first();
                const m0 = await metrics(cdp);
                const p0 = await metrics(pageCdp);
                const t0 = Date.now();
                await row.click();
                await client.waitForFunction(
                    () =>
                        document.body.innerText.includes('PerfBurst') &&
                        document.querySelectorAll('[class*="bg-primary"]')
                            .length > 0,
                    null,
                    { polling: 'raf', timeout: 60000 }
                );
                const m1 = await metrics(cdp);
                const p1 = await metrics(pageCdp);
                result.select.push({
                    ms: Date.now() - t0,
                    panelTaskMs: ms(m1.TaskDuration - m0.TaskDuration),
                    pageTaskMs: ms(p1.TaskDuration - p0.TaskDuration)
                });
                await client
                    .locator('input[placeholder="Find components..."]')
                    .fill('');
                await client.waitForTimeout(300);
            }
            for (let b = 0; b < RUNS.burst; b++) {
                await page.waitForTimeout(800);
                const heap0 = await heapAfterGc(pageCdp);
                const p0 = await metrics(pageCdp);
                const c0 = await metrics(cdp);
                const t0 = Date.now();
                await page.evaluate(
                    ([n, i]) => globalThis.__perfBurst(n, i),
                    [BURST_COMMITS, BURST_INTERVAL_MS]
                );
                await page.waitForTimeout(1200);
                const elapsed = Date.now() - t0;
                const p1 = await metrics(pageCdp);
                const c1 = await metrics(cdp);
                const heap1 = await heapAfterGc(pageCdp);
                result.burst.push({
                    commits: BURST_COMMITS,
                    elapsedMs: elapsed,
                    pageTaskMs: ms(p1.TaskDuration - p0.TaskDuration),
                    panelTaskMs: ms(c1.TaskDuration - c0.TaskDuration),
                    pageHeapGrowthMb: mb(heap1 - heap0)
                });
            }
        }
        await context.close();
    }
    return result;
}

const summarise = (rows, key) => {
    const values = rows.map((row) => row[key]);
    return {
        p50: percentile(values, 50),
        p95: percentile(values, 95),
        runs: values.length
    };
};

const browser = await chromium.launch();
const out = {
    machine: {
        chromium: browser.version(),
        cpu: os.cpus()[0]?.model,
        cores: os.cpus().length,
        memoryGb: Math.round(os.totalmem() / 1073741824),
        node: process.version,
        os: `${os.type()} ${os.release()}`
    },
    when: new Date().toISOString(),
    results: {}
};
for (const size of sizes) {
    const raw = await run(size, browser);
    out.results[size] = {
        open: {
            panelReadyMs: summarise(raw.open, 'panelReadyMs'),
            pageTaskMs: summarise(raw.open, 'pageTaskMs'),
            panelTaskMs: summarise(raw.open, 'panelTaskMs')
        },
        search: {
            ms: summarise(raw.search, 'ms'),
            panelTaskMs: summarise(raw.search, 'panelTaskMs')
        },
        select: {
            ms: summarise(raw.select, 'ms'),
            panelTaskMs: summarise(raw.select, 'panelTaskMs'),
            pageTaskMs: summarise(raw.select, 'pageTaskMs')
        },
        burstWithoutDevTools: {
            pageTaskMs: summarise(raw.control, 'pageTaskMs')
        },
        burst: {
            pageTaskMs: summarise(raw.burst, 'pageTaskMs'),
            panelTaskMs: summarise(raw.burst, 'panelTaskMs'),
            pageHeapGrowthMb: summarise(raw.burst, 'pageHeapGrowthMb')
        }
    };
    console.error(`size ${size} done`);
}
await browser.close();
console.log(JSON.stringify(out, null, 2));
if (args.out) writeFileSync(args.out, JSON.stringify(out, null, 2) + '\n');
