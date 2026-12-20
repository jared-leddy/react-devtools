import process from 'node:process';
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
            const toggle = page.locator(
                '[aria-label="Toggle React DevTools panel"]'
            );
            await toggle.waitFor({ state: 'attached', timeout: 30000 });
            const link = page.locator(
                '[aria-label="Open React DevTools in separate window"]'
            );
            if (!(await link.isVisible().catch(() => false))) {
                await toggle.click();
            }
            await link.waitFor({ state: 'attached', timeout: 30000 });
            const url = new URL(await link.getAttribute('href'), page.url());
            if (process.env.PARITY_SHELL)
                url.searchParams.set(
                    '__devtools_shell',
                    process.env.PARITY_SHELL
                );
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

export async function gotoPage(client, pagePath) {
    const link = client.locator(`a[href="${pagePath}"]`).first();
    await link.click({ timeout: 10000 });
    await client.waitForTimeout(600);
}
