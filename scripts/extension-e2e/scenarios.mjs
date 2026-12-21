/** The panel's acceptance checks, run by both browsers. */
import assert from 'node:assert/strict';
import { identify, panelDriver, picking, startPicker } from './panel.mjs';
import { delay, until } from './wait.mjs';

/** Every row the Components tree shows for /panel, and nothing else. */
const panelRows = [
    'PanelApp',
    'Context.Provider',
    'button',
    'button',
    'HookCounter',
    'ClassCounter',
    'PickTarget'
];

export const panelSuite = {
    name: 'panel',
    servers: ['matrix'],
    async run({ capture, check, driver, origin }) {
        const page = await driver.firstPage(`${origin}/panel`);
        let panel = await driver.openPanel(page);
        let ui = panelDriver(panel);
        const panels = [panel];
        let first;

        await check('panel host identity', async () => {
            first = await identify(panel, page);

            return `devtools-panel.html inspecting tab ${first.tabId}`;
        });

        await check('real component names', async () => {
            await ui.click('a[aria-label="Components"]');
            await ui.expectRows('components', panelRows);

            return panelRows.join(', ');
        });

        await check('props, hooks and context follow the page', async () => {
            await ui.select('HookCounter');
            await ui.expectFields('before', {
                'Context 0': '"light"',
                'Hook 0 (state)': '7',
                label: '"first label"'
            });
            await page.click('#increment');
            await page.click('#rename');
            await page.click('#retheme');
            await ui.expectFields('after', {
                'Context 0': '"dark"',
                'Hook 0 (state)': '8',
                label: '"second label"'
            });
            await capture(panel, page, 'values');

            return 'label, count and theme updated in the open inspector';
        });

        await check('class state follows the page', async () => {
            await ui.select('ClassCounter');
            await ui.expectFields('collapsed', { 'Class state': 'Object' });
            await until('open class state', async () => {
                if ((await ui.fields()).total) return true;
                await ui.run(`[...document.querySelectorAll('div.font-data-field')]
                .find((row) => row.textContent.startsWith('Class state'))?.click();`);
                return false;
            });
            await ui.expectFields('before', { total: '11' });
            await page.click('#class-increment');
            await ui.expectFields('after', { total: '12' });

            return 'total 11 to 12';
        });

        await check('picker selects and swallows the click', async () => {
            await startPicker(ui, page);
            await until('picker prompt in the panel', async () =>
                (await ui.text()).includes('Click on a component on the page')
            );
            await page.hover('#pick-target');
            // the prompt fades in
            await delay(600);
            await capture(panel, page, 'picking');
            await page.click('#pick-target');
            await until(
                'PickTarget selected',
                async () => (await ui.selected()) === 'PickTarget'
            );
            await until('picker gone', async () => !(await picking(page)));
            assert.equal(await page.textContent('#pick-target'), 'Clicked 0');
            await capture(panel, page, 'picked');

            return 'PickTarget selected, application did not receive the click';
        });

        await check('picker cancel', async () => {
            await startPicker(ui, page);
            await until('cancel button', () =>
                ui.run(`const button = [...document.querySelectorAll('button')]
                .find((item) => item.textContent.trim() === 'Cancel');
                if (!button) return false;
                button.click();
                return true;`)
            );
            await until('picker gone', async () => !(await picking(page)));
            await page.click('#pick-target');
            assert.equal(await page.textContent('#pick-target'), 'Clicked 1');

            return 'cancelled from the panel, page clicks reach the app again';
        });

        await check('reload reconnects with fresh state', async () => {
            await page.reload();
            await ui.expectRows('after reload', panelRows);
            await ui.select('HookCounter');
            await ui.expectFields('fresh', {
                'Context 0': '"light"',
                'Hook 0 (state)': '7',
                label: '"first label"'
            });
            await page.click('#increment');
            await ui.expectFields('live', { 'Hook 0 (state)': '8' });
            await identify(panel, page);

            return 'same panel, new document, values live again';
        });

        await check('a page without React leaves nothing behind', async () => {
            await page.goto(`${origin}/no-react`);
            await ui.expectRows('no React', []);
            const text = await ui.text();
            assert(!/HookCounter|PickTarget|first label/.test(text), text);
            await capture(panel, page, 'no-react');
            await page.goto(`${origin}/panel`);
            await ui.expectRows('back', panelRows);

            return 'tree emptied, then repopulated from the new document';
        });

        await check('closing DevTools releases the page', async () => {
            await ui.select('HookCounter');
            await page.click('#increment');
            await ui.expectFields('before close', { 'Hook 0 (state)': '8' });
            await startPicker(ui, page);
            await panel.closeDevTools();
            await until('picker removed', async () => !(await picking(page)));
            await page.click('#pick-target');
            assert.equal(await page.textContent('#pick-target'), 'Clicked 1');
            await page.click('#increment');

            return 'picker overlay removed with the panel';
        });

        await check('reopened panel reads current state', async () => {
            panel = await driver.reopenPanel(page);
            panels.push(panel);
            ui = panelDriver(panel);
            assert.equal((await identify(panel, page)).tabId, first.tabId);
            await ui.click('a[aria-label="Components"]');
            await ui.expectRows('reopened', panelRows);
            await ui.select('HookCounter');
            // Changed while DevTools was closed.
            await ui.expectFields('reopened', { 'Hook 0 (state)': '9' });

            return 'count 9, including the change made while closed';
        });

        const storePage = await driver.newPage(`${origin}/stores`);
        const storePanel = await driver.openPanel(storePage);
        panels.push(storePanel);
        const stores = panelDriver(storePanel);

        await check('each tab has its own panel', async () => {
            const second = await identify(storePanel, storePage);
            assert.notEqual(second.tabId, first.tabId);
            await stores.click('a[aria-label="Components"]');
            await until('store tab rows', async () =>
                (await stores.rows()).includes('CartSummary')
            );
            const theirs = await stores.text();
            assert(!/PanelApp|HookCounter|PickTarget/.test(theirs), theirs);
            await ui.expectRows('first tab', panelRows);
            const ours = await ui.text();
            assert(!/CartSummary/.test(ours), ours);

            return `tabs ${first.tabId} and ${second.tabId} show only their own components`;
        });

        await check('store edits go both ways', async () => {
            await stores.click('a[aria-label="Stores"]');
            await stores.expectFields('initial', { items: '3' });
            await storePage.click('#add-item');
            await stores.expectFields('page to panel', { items: '4' });
            await stores.click('button[aria-label="More actions"]');
            await until('Edit Value', () =>
                stores.run(`const item = [...document.querySelectorAll('button, div')]
                .findLast((node) => node.textContent.trim() === 'Edit Value');
                if (!item) return false;
                item.click();
                return true;`)
            );
            await stores.type('div.font-data-field input', '9');
            await stores.run(`document.querySelector('div.font-data-field input')
            .dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));`);
            await until(
                'panel to page',
                async () =>
                    (await storePage.textContent('#items')) === 'Items: 9'
            );
            await stores.expectFields('after edit', { items: '9' });
            await capture(storePanel, storePage, 'stores');

            return 'page 3 to 4 shown in the panel, panel 9 shown by the page';
        });

        await check(
            'a page with a strict Content Security Policy',
            async () => {
                // default-src 'none', no inline script or style, no eval
                await page.goto(`${origin}/csp`);
                await page.evaluate(
                    `(window.violations = [],
                document.addEventListener('securitypolicyviolation', (event) =>
                    window.violations.push(event.violatedDirective)))`
                );
                await until('components under CSP', async () => {
                    const names = await ui.rows();
                    return names.includes('MatrixApp');
                });
                await ui.select('MatrixApp');
                await startPicker(ui, page);
                await page.hover('#root p');
                await until('highlight', () =>
                    page.exists('[data-react-devtools-highlighter]')
                );
                assert.equal(
                    await page.evaluate(
                        `getComputedStyle(document.querySelector('[data-react-devtools-highlighter]')).borderTopWidth`
                    ),
                    '2px',
                    'the highlight is not styled'
                );
                await page.click('#root p');
                await until('picker gone', async () => !(await picking(page)));
                assert.deepEqual(await page.evaluate('window.violations'), []);

                return 'tree, picker and highlight work with no policy violation';
            }
        );

        await check('the toolbar button knows the page', async () => {
            await until('React detected', async () =>
                (await driver.toolbar(page, first.tabId)).title.endsWith(
                    'React detected'
                )
            );
            const { popup } = await driver.toolbar(page, first.tabId);
            assert(popup.endsWith('/popups/enabled.html'), popup);
            await page.goto(`${origin}/no-react`);
            await until('not detected', async () =>
                (await driver.toolbar(page, first.tabId)).popup.endsWith(
                    '/popups/not-found.html'
                )
            );

            return 'enabled popup for React, not-found popup without it';
        });

        await check('no errors in the page or the panels', async () => {
            assert.deepEqual(await driver.errors(panels), []);

            return `${panels.length} panel documents`;
        });
    }
};
