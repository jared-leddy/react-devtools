/**
 * What the extension does with data, measured in a real browser while the
 * panel is used for everything it offers. The privacy policy and the store
 * forms state these results, so they are checked here rather than assumed.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { panelDriver, startPicker } from './panel.mjs';

const local = /^(about:|blob:|chrome-extension:|data:|moz-extension:)/;

/** Where an application page keeps data: what a script on it could read. */
const pageStorage = `(async () => ({
    cookie: document.cookie,
    databases: (await indexedDB.databases()).map((item) => item.name),
    local: Object.keys(localStorage).sort(),
    session: Object.keys(sessionStorage).sort()
}))()`;

/** Where the panel, an extension page, keeps data. */
const panelStorage = `(async () => ({
    cookie: document.cookie,
    databases: (await indexedDB.databases()).map((item) => item.name),
    local: Object.keys(localStorage).sort(),
    session: Object.keys(sessionStorage).sort(),
    storageApi: typeof (globalThis.chrome ?? globalThis.browser)?.storage,
    permissions: typeof (globalThis.chrome ?? globalThis.browser)?.cookies
}))()`;

export const privacySuite = {
    name: 'privacy',
    servers: ['matrix'],
    async run({ check, driver, origin, output }) {
        const page = await driver.firstPage(`${origin}/panel`);
        const panel = await driver.openPanel(page);
        const ui = panelDriver(panel);
        const measured = {};
        const before = await page.evaluate(pageStorage);

        await check('using every part of the panel', async () => {
            await ui.click('a[aria-label="Components"]');
            await ui.select('HookCounter');
            await ui.expectFields('HookCounter', { 'Hook 0 (state)': '7' });
            await startPicker(ui, page);
            await page.click('#pick-target');
            for (const title of ['Overview', 'Timeline', 'Settings'])
                await ui.click(`a[aria-label="${title}"]`);
            await ui.click('a[aria-label="Components"]');
            await page.click('#increment');
            await page.reload();
            await ui.click('a[aria-label="Overview"]');

            return 'tree, values, picker, overview, timeline, settings, reload';
        });

        await check('the extension asks the network for nothing', async () => {
            const { extension, page: fromPages } = await driver.network();
            measured.extensionRequests = extension.filter(
                (url) => !local.test(url)
            );
            measured.pageRequests = fromPages.filter((url) => !local.test(url));
            assert.deepEqual(
                measured.extensionRequests,
                [],
                'requests made by the extension'
            );
            const foreign = measured.pageRequests.filter(
                (url) => !url.startsWith(`${origin}/`)
            );
            assert.deepEqual(foreign, [], 'requests to another host');

            return `${measured.pageRequests.length} requests, all to the inspected page's own server; none from the extension`;
        });

        await check(
            'the browser would block the panel if it tried',
            async () => {
                const outcome = await panel.evaluate(
                    `fetch(${JSON.stringify(`${origin}/panel`)}).then(() => 'sent', () => 'blocked')`
                );
                assert.equal(outcome, 'blocked');
                const { extension } = await driver.network();
                assert.deepEqual(
                    extension.filter((url) => !local.test(url)),
                    [],
                    'a blocked request still reached the network'
                );

                return "a fetch from the panel to the page's own server is refused by the panel's content security policy";
            }
        );

        await check(
            'the extension writes nothing to the inspected page',
            async () => {
                const after = await page.evaluate(pageStorage);
                assert.deepEqual(after, before);
                measured.page = after;

                return 'cookies, localStorage, sessionStorage and IndexedDB of the page are unchanged';
            }
        );

        await check(
            'the extension has no storage or cookie access',
            async () => {
                const stored = await panel.evaluate(panelStorage);
                measured.panel = stored;
                assert.equal(
                    stored.storageApi,
                    'undefined',
                    'storage API present'
                );
                assert.equal(
                    stored.permissions,
                    'undefined',
                    'cookies API present'
                );
                assert.equal(stored.cookie, '');
                assert.deepEqual(stored.databases, []);
                assert.deepEqual(stored.session, []);

                return `panel keeps only localStorage keys: ${stored.local.join(', ') || 'none'}`;
            }
        );

        writeFileSync(
            `${output}/measured.json`,
            `${JSON.stringify({ browser: driver.family, measured }, null, 4)}\n`
        );
    }
};
