/** What a person can do and read in the panel document. */
import assert from 'node:assert/strict';
import { until } from './wait.mjs';

const literal = (value) => JSON.stringify(value);

/** What a person can do and read in the panel document. */
export function panelDriver(panel) {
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
export async function identify(panel, page) {
    const identity = await panel.inspected();
    assert.match(identity.panel, /-extension:\/\/.*\/devtools-panel\.html/);
    assert.equal(identity.url, await page.url(), 'panel inspects another page');
    assert(Number.isInteger(identity.tabId), 'no native tab id');

    return identity;
}

export const picking = (page) => page.exists('[data-react-devtools-picker]');

export async function startPicker(ui, page) {
    await until('picker button', () =>
        ui.run(`const button = document.querySelector('input[placeholder="Find components..."]')
            ?.closest('.flex.py-2')?.querySelector('button');
            if (!button) return false;
            button.click();
            return true;`)
    );
    await until('picker on the page', () => picking(page));
}
