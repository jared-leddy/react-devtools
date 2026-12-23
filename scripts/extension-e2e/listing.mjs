/**
 * Store listing screenshots of the real panel, at the 1280 x 800 both stores
 * accept. Each is the final UI of the store build, not a mock-up, showing the
 * fixture application's own components. Chrome only; pass `--update` to write
 * them to docs/store/screenshots, otherwise they go to the output directory.
 */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { panelDriver, startPicker } from './panel.mjs';
import { until } from './wait.mjs';
import { maskFor, settled } from './visual.mjs';

const listingDirectory = fileURLToPath(
    new URL('../../docs/store/screenshots', import.meta.url)
);
const size = { height: 800, width: 1280 };
/** The enabled popup shows this picture, in both extensions, as a 140 px circle at 2x. */
const popupDirectories = ['chrome', 'firefox'].map((family) =>
    fileURLToPath(
        new URL(
            `../../packages/devtools-${family}-extension/public/popups`,
            import.meta.url
        )
    )
);
const popupCrop = { height: 340, left: 0, top: 0, width: 340 };

export const listingSuite = {
    name: 'listing',
    servers: ['matrix'],
    startsItself: true,
    async run({ check, driver, origin, output, start }) {
        assert.equal(
            driver.family,
            'chrome',
            'Listing pictures are from Chrome'
        );
        await start({
            args: ['--force-device-scale-factor=1', '--window-size=1900,1300'],
            executablePath: chromium.executablePath()
        });
        const directory = process.argv.includes('--update')
            ? listingDirectory
            : output;
        mkdirSync(directory, { recursive: true });

        const page = await driver.firstPage(`${origin}/panel`);
        const panel = await driver.openPanel(page);
        const ui = panelDriver(panel);
        await panel.undock(1280, 900);
        await panel.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-color-scheme', value: 'dark' }]
        });
        const take = async () => {
            await panel.evaluate(maskFor({ keepVersions: true }));
            const { height, width } = await panel.evaluate(
                '({ height: innerHeight, width: innerWidth })'
            );
            assert(
                width >= size.width && height >= size.height,
                `the panel is ${width}x${height}, smaller than the listing size`
            );
            const window = sharp(await panel.screenshot());
            const full = await window.metadata();

            // The stores want 24-bit PNG without an alpha channel.
            return window
                .extract({
                    height: size.height,
                    left: full.width - width,
                    top: full.height - height,
                    width: size.width
                })
                .flatten({ background: '#121212' })
                .removeAlpha()
                .png()
                .toBuffer();
        };
        const shoot = (name) =>
            check(name, async () => {
                const picture = await settled(take);
                const { height, width } = await sharp(picture).metadata();
                assert.deepEqual({ height, width }, size);
                writeFileSync(`${directory}/${name}.png`, picture);
                if (name === '3-components-light') {
                    const popup = await sharp(picture)
                        .extract(popupCrop)
                        .resize(280, 280)
                        .removeAlpha()
                        .png()
                        .toBuffer();
                    writeFileSync(`${directory}/popup-screenshot.png`, popup);
                    if (directory === listingDirectory)
                        for (const popups of popupDirectories)
                            writeFileSync(
                                `${popups}/devtools-screenshot.png`,
                                popup
                            );
                }

                return `${width}x${height}`;
            });
        const open = (title) => ui.click(`a[aria-label="${title}"]`);

        await open('Components');
        await ui.select('HookCounter');
        await ui.expectFields('HookCounter', { 'Hook 0 (state)': '7' });
        await shoot('1-components');

        await startPicker(ui, page);
        await shoot('2-picker');
        await page.click('#pick-target');

        const scheme = (value) =>
            panel.send('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-color-scheme', value }]
            });
        // The pick lands after the click; wait for it, then choose again.
        await until(
            'the picked component',
            async () => (await ui.selected()) === 'PickTarget'
        );
        await ui.select('HookCounter');
        await ui.expectFields('HookCounter', { 'Hook 0 (state)': '7' });
        await scheme('light');
        await shoot('3-components-light');
        await scheme('dark');

        await open('Timeline');
        await page.click('#increment');
        await ui.click('li, [role="tab"], .font-data-field');
        await shoot('4-timeline');

        await open('Settings');
        await shoot('5-settings');

        await open('Overview');
        await until('the component count', async () =>
            /\d+ components/.test(await ui.text())
        );
        await shoot('6-overview');
    }
};
