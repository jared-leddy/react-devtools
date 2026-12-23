/** What happens to the panel as the page, the tab and the extension come and go. */
import assert from 'node:assert/strict';
import { panelDriver, picking, startPicker } from './panel.mjs';
import { delay, until } from './wait.mjs';

const vite = 'http://127.0.0.1:9057';

async function inspectApp(ui, expected) {
    await ui.select('LifecycleApp');
    await ui.expectFields('LifecycleApp', expected);
}

export const lifecycleSuite = {
    name: 'lifecycle',
    servers: ['matrix', 'lifecycle'],
    async run({ capture, check, driver, origin }) {
        // Two roots and a portal, then an app that starts late.
        const page = await driver.firstPage(`${origin}/react-development`);
        const panel = await driver.openPanel(page);
        const ui = panelDriver(panel);
        const panels = [panel];
        await ui.click('a[aria-label="Components"]');

        await check('two roots and a portal share one tree', async () => {
            await until('both roots', async () => {
                const rows = await ui.rows();
                return ['MatrixApp', 'SecondRootWidget', 'Portal'].every(
                    (name) => rows.includes(name)
                );
            });

            return 'MatrixApp and SecondRootWidget, with the portal';
        });

        await check('the picker reaches into a portal', async () => {
            await startPicker(ui, page);
            await page.hover('body > p');
            await page.click('body > p');
            await until(
                'PortalContent selected',
                async () => (await ui.selected()) === 'PortalContent'
            );
            await until('picker gone', async () => !(await picking(page)));

            return 'PortalContent, rendered outside its root';
        });

        await check('an app that renders late appears', async () => {
            await page.goto(`${vite}/?name=A&defer=1`);
            await ui.expectRows('before the app starts', []);
            await page.click('#start-app');
            await inspectApp(ui, { marker: '"A"', 'Hook 0 (state)': '0' });

            return 'empty tree, then LifecycleApp';
        });

        await check('a child frame never takes over', async () => {
            await page.clickInFrame('#child', '#increment');
            await page.click('#increment');
            await ui.expectFields('top document', { 'Hook 0 (state)': '1' });
            await page.clickInFrame('#child', '#increment');
            await delay(500);
            await ui.expectFields('unchanged by the frame', {
                'Hook 0 (state)': '1',
                marker: '"A"'
            });
            const rows = await ui.rows();
            assert.equal(
                rows.filter((name) => name === 'LifecycleApp').length,
                1
            );

            return 'two clicks in the frame changed nothing in the panel';
        });

        await check('hot reload keeps the selection and state', async () => {
            const version = `v${Date.now()}`;
            const reply = await globalThis.fetch(
                `${vite}/__r08/update?version=${version}`
            );
            assert(reply.ok, 'fixture did not accept the edit');
            await until(
                'page hot reloaded',
                async () =>
                    (await page.textContent('#source-version')) === version
            );
            await ui.expectFields('hooks', {
                'Hook 0 (state)': '1',
                'Hook 1 (memo)': `"${version}"`
            });
            assert.equal(await ui.selected(), 'LifecycleApp');

            return `source edited to ${version}; count stayed 1`;
        });

        await check('unmounting and remounting the root', async () => {
            await page.click('#remove-app');
            await ui.expectRows('unmounted', []);
            assert.deepEqual(await ui.fields(), {});
            await page.click('#restore-app');
            await inspectApp(ui, { marker: '"A"', 'Hook 0 (state)': '0' });

            return 'tree and values emptied, then returned';
        });

        await check('the background restarting', async () => {
            await driver.restartBackground(page);
            await delay(1500);
            await inspectApp(ui, { 'Hook 0 (state)': '0' });
            await page.click('#increment');
            await ui.expectFields('live again', { 'Hook 0 (state)': '1' });

            return 'the same panel reconnected and follows the page';
        });

        await check('back and forward navigation', async () => {
            await page.goto(`${origin}/no-react`);
            await ui.expectRows('away', []);
            await page.back();
            if (!(await page.exists('#child'))) throw new Error('not back');
            if ((await ui.rows()).length === 0) await page.click('#start-app');
            await inspectApp(ui, { marker: '"A"' });

            return 'the app is inspected again after Back';
        });

        await check('a page that may not be inspected', async () => {
            await page.goto(driver.restrictedUrl);
            await until(
                'values cleared',
                async () => (await ui.rows()).length === 0
            );
            assert.deepEqual(await ui.fields(), {});
            await page.goto(`${vite}/?name=A`);
            await inspectApp(ui, { marker: '"A"', 'Hook 0 (state)': '0' });

            return `${driver.restrictedUrl} showed nothing from the app`;
        });

        await check('messages from an old document are ignored', async () => {
            // Keep what the old document sends, then send it again from the new.
            await page.evaluate(`(() => {
                sessionStorage.removeItem('replay');
                const kept = [];
                addEventListener('message', (event) => {
                    if (event.data?.source !== 'react-devtools:server-to-proxy') return;
                    kept.push(event.data);
                    sessionStorage.setItem('replay', JSON.stringify(kept.slice(-20)));
                });
            })()`);
            await page.click('#increment');
            await page.click('#increment');
            await ui.expectFields('old document', { 'Hook 0 (state)': '2' });
            await page.reload();
            await inspectApp(ui, { 'Hook 0 (state)': '0' });
            const replayed = await page.evaluate(`(() => {
                const kept = JSON.parse(sessionStorage.getItem('replay') ?? '[]');
                for (const message of kept) postMessage(message, '*');
                return kept.length;
            })()`);
            assert(replayed > 0, 'nothing was captured to replay');
            await delay(1000);
            await ui.expectFields('unchanged', { 'Hook 0 (state)': '0' });
            const rows = await ui.rows();
            assert.equal(
                rows.filter((name) => name === 'LifecycleApp').length,
                1
            );
            await page.click('#increment');
            await ui.expectFields('still live', { 'Hook 0 (state)': '1' });
            await capture(panel, page, 'lifecycle');

            return `${replayed} replayed messages changed nothing`;
        });

        await check('closing one inspected tab', async () => {
            const other = await driver.newPage(`${vite}/?name=B`);
            const second = await driver.openPanel(other);
            panels.push(second);
            const theirs = panelDriver(second);
            await theirs.click('a[aria-label="Components"]');
            await inspectApp(theirs, { marker: '"B"' });
            await inspectApp(ui, { marker: '"A"' });
            await page.close();
            await other.click('#increment');
            await theirs.expectFields('still live', {
                'Hook 0 (state)': '1',
                marker: '"B"'
            });

            return 'the other tab kept its own panel';
        });

        await check('no errors in the pages or the panels', async () => {
            // The browser itself reports refusing the restricted page above.
            const refusal = `is not allowed to access ${driver.restrictedUrl}`;
            const errors = await driver.errors(panels);
            assert.deepEqual(
                errors.filter((message) => !message.endsWith(refusal)),
                []
            );

            return `${panels.length} panel documents`;
        });
    }
};
