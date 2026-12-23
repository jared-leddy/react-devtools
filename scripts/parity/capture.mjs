import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { pages, viewport } from './pages.mjs';
import { gotoPage, openClient, targets } from './targets.mjs';

/**
 * Usage: node scripts/parity/capture.mjs <vue|react> <fixture-url> <out-dir>
 * Writes <out-dir>/<page-id>.png (content area only) plus capture.json.
 */
const [targetName, url, out] = process.argv.slice(2);
if (!targets[targetName] || !url || !out) {
    throw new Error('Usage: capture.mjs <vue|react> <fixture-url> <out-dir>');
}
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
    colorScheme: 'dark',
    deviceScaleFactor: 1,
    viewport
});
const page = await context.newPage();
const report = { captured: [], missing: [], target: targetName, url };
try {
    await page.goto(url, { waitUntil: 'load' });
    const client = await openClient(context, page, targetName);
    for (const entry of pages) {
        const route = entry[targets[targetName].routeKey];
        if (!route) {
            report.missing.push({
                id: entry.id,
                reason: 'no page on this side'
            });
            continue;
        }
        try {
            await gotoPage(client, route);
            await client.screenshot({
                path: path.join(out, `${entry.id}.png`)
            });
            report.captured.push(entry.id);
        } catch (error) {
            report.missing.push({
                id: entry.id,
                reason: String(error.message).split('\n')[0]
            });
        }
    }
} finally {
    fs.writeFileSync(
        path.join(out, 'capture.json'),
        JSON.stringify(report, null, 2)
    );
    await browser.close();
}
console.log(JSON.stringify(report));
