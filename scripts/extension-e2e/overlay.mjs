/**
 * The floating panel a page shows without any extension: opened on the Vite
 * playground, it must reach the page and list its components. Firefox once
 * answered "DevTools handshake timed out" here because the panel's ready signal
 * arrived before the page listened for it.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { until } from './wait.mjs';

/** Finds a node through shadow roots, which hold the overlay's button. */
const deep = `const all = (root) => [...root.querySelectorAll('*')]
    .flatMap((node) => [node, ...(node.shadowRoot ? all(node.shadowRoot) : [])]);`;

export const overlaySuite = {
    name: 'overlay',
    servers: ['playground'],
    async run({ check, driver, output }) {
        const page = await driver.firstPage('http://127.0.0.1:9020/');

        await check(
            'the floating panel lists the page components',
            async () => {
                await until('the toggle button', () =>
                    page.evaluate(`(() => { ${deep}
                    const button = all(document).find((node) =>
                        node.getAttribute?.('aria-label') === 'Toggle devtools panel');
                    if (!button) return false;
                    button.click();
                    return true; })()`)
                );
                const panelText = `(() => { ${deep}
                const frame = all(document).find((node) =>
                    node.tagName === 'IFRAME' && node.title === 'React DevTools');
                return frame?.contentDocument?.body?.innerText ?? ''; })()`;
                await until(
                    'the panel to show a component',
                    async () =>
                        (await page.evaluate(panelText)).includes('<main>'),
                    { timeout: 15000 }
                );
                const text = await page.evaluate(panelText);
                writeFileSync(
                    `${output}/overlay-page.png`,
                    await page.screenshot()
                );
                assert.ok(
                    !text.includes('handshake timed out'),
                    'the panel gave up connecting'
                );

                return 'the panel connected and listed <main>';
            }
        );
    }
};
