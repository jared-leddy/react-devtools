/**
 * Another extension installing React's official hook, before ours and after.
 * The stand-in runs the hook installer the official React Developer Tools
 * ships, unmodified, which is the part that shares the page with us.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { identify, panelDriver, picking, startPicker } from './panel.mjs';
import { until } from './wait.mjs';

const hook = (browser) =>
    readFileSync(
        new URL(
            `../../vendor/react-devtools-hook/8.0.1/${browser}.js`,
            import.meta.url
        ),
        'utf8'
    );

/**
 * A browser does not promise to run two extensions in the order they were
 * installed, so the stand-in's timing sets the order instead: at document
 * start to go first, at document end to be certainly second.
 */
function createRival(browser, runAt) {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'react-rival-hook-'));
    const content = {
        js: ['hook.js'],
        matches: ['http://*/*'],
        run_at: runAt,
        world: 'MAIN'
    };
    const manifest = {
        content_scripts: [content],
        manifest_version: browser === 'chrome' ? 3 : 2,
        name: 'Rival hook installer',
        version: '1.0.0',
        ...(browser === 'chrome'
            ? {}
            : {
                  browser_specific_settings: {
                      gecko: { id: 'rival-hook@local.test' }
                  }
              })
    };
    writeFileSync(
        path.join(directory, 'manifest.json'),
        JSON.stringify(manifest)
    );
    writeFileSync(
        path.join(directory, 'hook.js'),
        `window.__rivalSawHook = '__REACT_DEVTOOLS_GLOBAL_HOOK__' in window;\n${hook(browser)}`
    );

    return directory;
}

const orders = [
    {
        name: 'ours first',
        owner: 'our-bootstrap',
        runAt: 'document_end',
        saw: true
    },
    {
        name: 'theirs first',
        owner: 'existing-hook',
        runAt: 'document_start',
        saw: false
    }
];

export const coexistenceSuite = {
    name: 'coexistence',
    servers: ['matrix'],
    startsItself: true,
    async run({ capture, check, driver, origin, start }) {
        for (const order of orders) {
            // Which of two extensions runs first at document start depends on
            // things the browser does not let us set, the unpacked path among
            // them. So each attempt installs a fresh stand-in, until the order
            // under test is the one that happened.
            const rivals = [];
            try {
                // An attempt also fails if the browser drops the page while
                // starting, or navigates before a new extension registered.
                let page;
                let seen;
                for (let attempt = 1; ; attempt++) {
                    rivals.push(createRival(driver.family, order.runAt));
                    try {
                        await start({ before: [rivals.at(-1)] });
                        page = await driver.firstPage(`${origin}/panel`);
                        seen = await page.evaluate(`({
                            owner: window[Symbol.for('react-devtools.browser-bootstrap.v1')]?.owner,
                            saw: window.__rivalSawHook
                        })`);
                        if (
                            seen.owner === order.owner &&
                            seen.saw === order.saw
                        )
                            break;
                        if (attempt === 10) break;
                    } catch (error) {
                        if (attempt === 10) throw error;
                    }
                    await driver.close();
                }
                const panel = await driver.openPanel(page);
                const ui = panelDriver(panel);

                await check(
                    `${order.name}: who installed the hook`,
                    async () => {
                        // If the browser ran them the other way round, this is
                        // not the order under test.
                        assert.deepEqual(seen, {
                            owner: order.owner,
                            saw: order.saw
                        });

                        return order.owner;
                    }
                );

                await check(`${order.name}: the panel works`, async () => {
                    await identify(panel, page);
                    await ui.click('a[aria-label="Components"]');
                    await until('component names', async () => {
                        const rows = await ui.rows();
                        return ['HookCounter', 'ClassCounter'].every((name) =>
                            rows.includes(name)
                        );
                    });
                    await ui.select('HookCounter');
                    await ui.expectFields('before', { 'Hook 0 (state)': '7' });
                    await page.click('#increment');
                    await ui.expectFields('after', { 'Hook 0 (state)': '8' });
                    await startPicker(ui, page);
                    await page.click('#pick-target');
                    await until(
                        'PickTarget selected',
                        async () => (await ui.selected()) === 'PickTarget'
                    );
                    await until(
                        'picker gone',
                        async () => !(await picking(page))
                    );
                    await capture(panel, page, order.owner);
                    assert.deepEqual(await driver.errors([panel]), []);

                    return 'tree, live values and picker, with no errors';
                });
                await driver.close();
            } finally {
                for (const rival of rivals)
                    rmSync(rival, { force: true, recursive: true });
            }
        }
    }
};
