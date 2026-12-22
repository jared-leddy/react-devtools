/**
 * Screenshot baselines of the real panel and popups, taken in a controlled
 * setting: the Chromium that Playwright pins, one device pixel per CSS pixel, a
 * fixed window, a forced colour scheme and the fixtures' own data. Chrome only.
 */
import assert from 'node:assert/strict';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { createBaselines } from './baseline.mjs';
import { panelDriver, startPicker } from './panel.mjs';
import { delay, until } from './wait.mjs';

const baselineDirectory = fileURLToPath(
    new URL('baselines/chromium-linux', import.meta.url)
);

/** Takes captures until two in a row are identical, so motion has finished. */
export async function settled(take) {
    let previous = await take();

    return until('a still picture', async () => {
        await delay(400);
        const next = await take();
        const same = next.equals(previous);
        previous = next;

        return same && next;
    });
}

/**
 * Clock times and durations change from run to run, version numbers from release
 * to release. A duration's value is the first number after its key.
 */
export const maskFor = ({ keepVersions = false } = {}) => `(() => {
    for (const animation of document.getAnimations()) {
        if (animation.effect.getComputedTiming().iterations === Infinity) {
            animation.pause();
            animation.currentTime = 0;
        } else animation.finish();
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let duration = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let text = node.textContent
            .replace(/\\d{1,2}:\\d{2}:\\d{2}([.:]\\d+)?/g, '00:00:00')
            ${keepVersions ? '' : ".replace(/\\bv?\\d+\\.\\d+\\.\\d+\\b/g, '0.0.0')"};
        if (/DurationMs\\b/.test(text)) duration = true;
        else if (duration && /^\\s*[\\d.]+\\s*$/.test(text)) {
            text = '0';
            duration = false;
        }
        if (text !== node.textContent) node.textContent = text;
    }
})()`;

export const mask = maskFor();

export const visualSuite = {
    name: 'visual',
    servers: ['matrix'],
    startsItself: true,
    async run({ check, driver, origin, output, start }) {
        assert.equal(driver.family, 'chrome', 'Baselines are taken in Chrome');
        assert.equal(
            process.platform,
            'linux',
            'Baselines are for Linux. Run scripts/extension-e2e/linux.sh test:extension-visual'
        );
        await start({
            args: ['--force-device-scale-factor=1'],
            executablePath: chromium.executablePath()
        });
        const baselines = createBaselines(baselineDirectory, {
            update: process.argv.includes('--update')
        });
        const names = [];
        const differing = [];

        async function panelFor(url) {
            const page = names.length
                ? await driver.newPage(url)
                : await driver.firstPage(url);
            const panel = await driver.openPanel(page);
            const ui = panelDriver(panel);
            const scheme = (value) =>
                panel.send('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-color-scheme', value }]
                });
            /** The panel's pixels, cut out of the DevTools window. */
            const take = async () => {
                const { height, width } = await panel.evaluate(
                    '({ height: innerHeight, width: innerWidth })'
                );
                const window = sharp(await panel.screenshot());
                const size = await window.metadata();

                return window
                    .extract({
                        height,
                        left: size.width - width,
                        top: size.height - height,
                        width
                    })
                    .png()
                    .toBuffer();
            };
            await scheme('dark');

            return { page, panel, scheme, take, ui };
        }

        /** Carries on past a difference, so one run shows every changed page. */
        async function compare(name, take) {
            names.push(name);
            try {
                await check(name, async () =>
                    baselines.compare(name, await settled(take), output)
                );
            } catch (error) {
                differing.push(error.message);
                console.error(`FAIL ${error.message}`);
            }
        }

        const app = await panelFor(`${origin}/panel`);
        const still = async () => {
            await app.panel.evaluate(mask);

            return app.take();
        };
        const open = (title) => app.ui.click(`a[aria-label="${title}"]`);

        await open('Components');
        await app.ui.select('HookCounter');
        await app.ui.expectFields('HookCounter', { 'Hook 0 (state)': '7' });
        await compare('components-dark', still);
        await app.scheme('light');
        await compare('components-light', still);
        await app.scheme('dark');

        await startPicker(app.ui, app.page);
        await compare('picker-panel', still);
        await compare('picker-page', () => app.page.screenshot());
        await app.page.click('#pick-target');

        await open('Overview');
        await compare('overview', still);
        await open('Settings');
        await compare('settings', still);

        await open('Timeline');
        await app.page.click('#increment');
        await app.ui.click('li, [role="tab"], .font-data-field');
        await compare('timeline', still);

        await open('Components');
        await app.ui.click('button[aria-label="DevTools panel options"]');
        await compare('shell-menu', still);

        const store = await panelFor(`${origin}/stores`);
        await store.ui.click('a[aria-label="Stores"]');
        await store.ui.expectFields('cart', { items: '3' });
        await compare('stores', async () => {
            await store.panel.evaluate(mask);

            return store.take();
        });

        for (const popup of ['enabled', 'disabled', 'not-found']) {
            const page = await driver.newPage(
                driver.extensionUrl(`popups/${popup}.html`)
            );
            await page.raw.emulateMedia({ colorScheme: 'light' });
            await page.raw.setViewportSize({ height: 420, width: 640 });
            await compare(`popup-${popup}`, () => page.screenshot());
        }

        const waiting = baselines.unapproved(names);
        if (waiting.length)
            console.log(
                `NOTE ${waiting.length} of ${names.length} baselines await review: ${waiting.join(', ')}`
            );
        await check('every page matches its baseline', () => {
            assert.equal(differing.length, 0, differing.join('\n'));

            return `${names.length} compared`;
        });
    }
};
