import { viewport } from './pages.mjs';

/**
 * Both products can open their client in a separate window that stays
 * connected to the fixture page. That gives an exact content-area viewport
 * without fighting the docked overlay's transforms.
 */
export const targets = {
    react: {
        routeKey: 'react',
        async clientUrl(page) {
            const toggle = page.locator('[aria-label="Toggle devtools panel"]');
            await toggle.waitFor({ state: 'attached', timeout: 30000 });
            const link = page.locator(
                '[aria-label="Open React DevTools in separate window"]'
            );
            // After a few idle seconds the dock minimizes and the first click
            // only restores it, so click again until the panel is open.
            for (let attempt = 0; attempt < 4; attempt++) {
                if (await link.isVisible().catch(() => false)) break;
                if ((await link.count()) > 0) break;
                await toggle.click();
                await page.waitForTimeout(800);
            }
            await link.waitFor({ state: 'attached', timeout: 30000 });
            const url = new URL(await link.getAttribute('href'), page.url());
            return url.href;
        }
    },
    vue: {
        routeKey: 'vue',
        async clientUrl(page) {
            return new URL('__devtools__/', page.url()).href;
        }
    }
};

/** Opens the client in a second page sized to the reference content area. */
export async function openClient(context, fixturePage, targetName) {
    const url = await targets[targetName].clientUrl(fixturePage);
    const client = await context.newPage();
    await client.setViewportSize(viewport);
    await client.goto(url, { waitUntil: 'load' });
    await client.waitForTimeout(1500);
    return client;
}

/**
 * Opens an in-panel route. Tabs the session has no data for (Assets, Graph,
 * Stores, Router on a fixture without them) are absent from the rail, so those
 * fall back to reopening the client at `?route=` and render their empty state.
 */
export async function gotoPage(client, pagePath) {
    const link = client.locator(`a[href="${pagePath}"]`).first();
    if (await link.isVisible().catch(() => false)) {
        await link.click({ timeout: 10000 });
    } else {
        const url = new URL(client.url());
        url.searchParams.set('route', pagePath);
        await client.goto(url.href, { waitUntil: 'load' });
        await client.waitForTimeout(1500);
    }
    await client.waitForTimeout(600);
}
