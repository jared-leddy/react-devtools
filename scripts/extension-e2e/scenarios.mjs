/**
 * What a browser's real DevTools panel has to do, written once. Each browser
 * brings a driver:
 *
 *   start()            -> { browser }        load the extension
 *   firstPage(url)     -> page
 *   newPage(url)       -> page               another tab
 *   openPanel(page)    -> panel              the document DevTools created
 *   reopenPanel(page)  -> panel              after panel.closeDevTools()
 *   errors(panels)     -> string[]           uncaught errors, pages and panels
 *   close()
 *
 * page:  goto, reload, url, click, hover, textContent, exists, screenshot
 * panel: evaluate, inspected, closeDevTools, screenshot
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { delay, until } from './wait.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const port = 9072;
const origin = `http://127.0.0.1:${port}`;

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

const literal = (value) => JSON.stringify(value);

/** What a person can do and read in the panel document. */
function panelDriver(panel) {
    const run = (body) => panel.evaluate(`(() => { ${body} })()`);
    const click = (selector) =>
        until(`click ${selector}`, () =>
            run(`const node = document.querySelector(${literal(selector)});
                if (!node) return false;
                node.click();
                return true;`)
        );
    const rows = () =>
        run(`return [...document.querySelectorAll('.group.cursor-pointer .font-data-field')]
            .map((node) => node.textContent.replace(/^<|>$/g, ''));`);
    const selected = () =>
        run(
            `return document.querySelector('.group.active .font-data-field')?.textContent.replace(/^<|>$/g, '') ?? '';`
        );
    /** The `key: value` rows of the open state viewer. */
    const fields = () =>
        run(`return Object.fromEntries(
            [...document.querySelectorAll('div.font-data-field')]
                .map((row) => [
                    row.querySelector(':scope > span.whitespace-nowrap')?.textContent,
                    row.querySelector(':scope > span.mx-1')?.nextElementSibling?.textContent
                ])
                .filter(([key]) => key));`);

    return {
        click,
        fields,
        rows,
        run,
        selected,
        text: () => run('return document.body.innerText;'),
        async expectFields(label, expected) {
            await until(`${label} ${literal(expected)}`, async () => {
                const actual = await fields();
                return Object.entries(expected).every(
                    ([key, value]) => actual[key] === value
                );
            });
        },
        async expectRows(label, expected) {
            let actual;
            try {
                await until(label, async () => {
                    actual = await rows();
                    return literal(actual) === literal(expected);
                });
            } catch {
                assert.deepEqual(actual, expected, `${label}: tree rows`);
            }
        },
        async select(name) {
            await until(`select ${name}`, () =>
                run(`const row = [...document.querySelectorAll('.group.cursor-pointer')]
                    .find((item) => item.querySelector('.font-data-field')?.textContent.replace(/^<|>$/g, '') === ${literal(name)});
                    if (!row) return false;
                    row.click();
                    return true;`)
            );
        },
        /** Types into a field the way React notices. */
        async type(selector, value) {
            await until(`type into ${selector}`, () =>
                run(`const input = document.querySelector(${literal(selector)});
                    if (!input) return false;
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
                        .set.call(input, ${literal(value)});
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    return true;`)
            );
        }
    };
}

/** The DevTools panel says which tab it inspects; the browser has to agree. */
async function identify(panel, page) {
    const identity = await panel.inspected();
    assert.match(identity.panel, /-extension:\/\/.*\/devtools-panel\.html/);
    assert.equal(identity.url, await page.url(), 'panel inspects another page');
    assert(Number.isInteger(identity.tabId), 'no native tab id');

    return identity;
}

const picking = (page) => page.exists('[data-react-devtools-picker]');

async function startPicker(ui, page) {
    await until('picker button', () =>
        ui.run(`const button = document.querySelector('input[placeholder="Find components..."]')
            ?.closest('.flex.py-2')?.querySelector('button');
            if (!button) return false;
            button.click();
            return true;`)
    );
    await until('picker on the page', () => picking(page));
}

/** Runs every check and returns the process exit code. */
export async function runScenarios(driver, output) {
    const server = spawn(
        process.execPath,
        [`${root}fixtures/matrix/serve.mjs`, `${port}`],
        { cwd: root, stdio: 'ignore' }
    );
    const checks = [];
    let browser;
    let current;
    let failure;

    async function check(name, run) {
        current = name;
        const detail = await run();
        checks.push({ check: name, detail, ok: true });
        console.log(`ok   ${name}: ${detail}`);
    }

    async function capture(panel, page, name) {
        writeFileSync(
            `${output}/${name}-devtools.png`,
            await panel.screenshot()
        );
        writeFileSync(`${output}/${name}-page.png`, await page.screenshot());
    }

    try {
        mkdirSync(output, { recursive: true });
        await until(
            'fixture server',
            async () => (await globalThis.fetch(`${origin}/no-react`)).ok
        );
        ({ browser } = await driver.start());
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

        await check('no errors in the page or the panels', async () => {
            assert.deepEqual(await driver.errors(panels), []);

            return `${panels.length} panel documents`;
        });
    } catch (error) {
        failure = error;
        checks.push({
            check: current ?? 'setup',
            detail: error.message,
            ok: false
        });
        console.error(`FAIL ${current ?? 'setup'}: ${error.stack}`);
    } finally {
        await driver.close();
        server.kill();
    }
    writeFileSync(
        `${output}/result.json`,
        `${JSON.stringify({ browser, checks }, null, 4)}\n`
    );

    return failure ? 1 : 0;
}
