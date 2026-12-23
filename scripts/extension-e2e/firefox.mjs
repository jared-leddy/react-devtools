/**
 * The same suites as Chrome, run against the built Firefox extension: a temporary
 * add-on in a real Firefox, its real toolbox, and the panel document Firefox
 * creates, driven over Marionette. It needs a headed Firefox that allows
 * unsigned temporary add-ons and fails if the add-on or panel is missing.
 *
 * Needs `npx turbo build` first. Usage:
 *   node scripts/extension-e2e/firefox.mjs [--suite=panel|lifecycle|coexistence] [outputDirectory]
 *
 * REACT_DEVTOOLS_STORE_BUILD=1 loads the store build that
 * `npm run extensions:package` stages. REACT_DEVTOOLS_EXTENSION_DIR and FIREFOX_EXECUTABLE_PATH override what is
 * loaded and where it is loaded.
 */
import { writeFileSync } from 'node:fs';
import { extensionDirectory, main } from './cli.mjs';
import { launchFirefox } from './marionette.mjs';

let firefox;

const driver = {
    async close() {
        await firefox?.close();
        firefox = undefined;
    },
    errors: (panels) => firefox.errors(panels),
    /** The whole window, toolbox included, and what was thrown. */
    async evidence(output) {
        if (!firefox) return;
        writeFileSync(
            `${output}/failure-window.png`,
            await firefox.screenshot()
        );
        writeFileSync(
            `${output}/failure-errors.json`,
            JSON.stringify(await firefox.errors([]), null, 4)
        );
    },
    firstPage: (url) => firefox.firstPage(url),
    newPage: (url) => firefox.newPage(url),
    openPanel: (page) => firefox.openPanel(page),
    reopenPanel: (page) => firefox.openPanel(page),
    family: 'firefox',
    network: () => firefox.network(),
    restartBackground: () => firefox.restartBackground(),
    restrictedUrl: 'about:robots',
    toolbar: (page) => firefox.toolbar(page),
    async start(options) {
        firefox = await launchFirefox(extensionDirectory('firefox'), options);

        return { browser: firefox.browser };
    }
};

await main(driver);
