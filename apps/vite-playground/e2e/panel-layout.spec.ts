import { expect, test } from '@playwright/test';
import { field, open, openAsset, selectComponent } from './panel';

test('extension-sized panel keeps navigation, filters, tree, and details usable', async ({
    page: host
}, testInfo) => {
    await host.goto('/');
    await host.getByRole('button', { name: 'Toggle devtools panel' }).click();
    const [page] = await Promise.all([
        host.context().waitForEvent('page'),
        host
            .getByRole('link', {
                name: 'Open React DevTools in separate window'
            })
            .click()
    ]);
    /** The page never scrolls sideways, and the named parts stay inside it. */
    async function fits(label: string, ...parts: string[]) {
        const width = page.viewportSize()?.width ?? 0;
        await expect
            .poll(() =>
                page.evaluate(() => document.documentElement.scrollWidth)
            )
            .toBeLessThanOrEqual(width);
        for (const part of parts) {
            const box = await page.locator(part).first().boundingBox();
            expect(box, `${label}: ${part} is not shown`).not.toBeNull();
            expect(box?.x, part).toBeGreaterThanOrEqual(0);
            expect((box?.x ?? 0) + (box?.width ?? 0), part).toBeLessThanOrEqual(
                width + 1
            );
        }
        await testInfo.attach(`narrow-${label}`, {
            body: await page.screenshot({
                path: testInfo.outputPath(`narrow-${label}.png`)
            }),
            contentType: 'image/png'
        });
    }

    await open(page, 'Components');
    await selectComponent(page, 'StateCounterDemo');
    await expect(field(page, 'Hook 0 (state)')).toBeVisible();
    await fits(
        'components',
        'a[aria-label="Components"]',
        'input[placeholder="Find components..."]',
        '.group.active',
        'input[placeholder="Filter State..."]'
    );

    await openAsset(page, 'devtools-mark.svg');
    await fits(
        'assets',
        'a[aria-label="Assets"]',
        'input[placeholder="Search..."]'
    );

    await open(page, 'Graph');
    await page.getByPlaceholder('Search modules...').fill('VitePlaygroundApp');
    const node = page
        .locator('g[data-node-id]')
        .filter({ hasText: 'VitePlaygroundApp.tsx' });
    await expect(node).toBeAttached();
    // Fitted on open: the module lies inside the panel, with no panning.
    const width = page.viewportSize()?.width ?? 0;
    const height = page.viewportSize()?.height ?? 0;
    const circle = await node.locator('circle, polygon').first().boundingBox();
    expect(circle?.x).toBeGreaterThanOrEqual(0);
    expect((circle?.x ?? 0) + (circle?.width ?? 0)).toBeLessThanOrEqual(width);
    expect(circle?.y).toBeGreaterThanOrEqual(0);
    expect((circle?.y ?? 0) + (circle?.height ?? 0)).toBeLessThanOrEqual(
        height
    );
    await fits(
        'graph',
        'a[aria-label="Graph"]',
        'input[placeholder="Search modules..."]'
    );
    await node.click();
    await expect(page.getByTitle('Copy name')).toBeVisible();

    await open(page, 'Overview');
    await expect(page.getByText(/^\d+ components$/)).toBeVisible();
    await fits('overview', 'a[aria-label="Overview"]');
});
