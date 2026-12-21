/**
 * The Chrome checks, run against the built Firefox extension: a temporary
 * add-on in a real Firefox, its real toolbox, and the panel document Firefox
 * creates, driven over Marionette. It needs a headed Firefox that allows
 * unsigned temporary add-ons and fails if the add-on or panel is missing.
 *
 * Needs `npx turbo build` first. Usage:
 *   node scripts/extension-e2e/firefox.mjs [outputDirectory]
 *
 * REACT_DEVTOOLS_EXTENSION_DIR and FIREFOX_EXECUTABLE_PATH override what is
 * loaded and where it is loaded.
 */
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { launchFirefox } from './marionette.mjs';
import { runScenarios } from './scenarios.mjs';

const output =
    process.argv[2] ??
    fileURLToPath(
        new URL('../../artifacts/extension-e2e-firefox', import.meta.url)
    );

let firefox;

const driver = {
    close: async () => firefox?.close(),
    errors: (panels) => firefox.errors(panels),
    firstPage: (url) => firefox.firstPage(url),
    newPage: (url) => firefox.newPage(url),
    openPanel: (page) => firefox.openPanel(page),
    reopenPanel: (page) => firefox.openPanel(page),
    async start() {
        firefox = await launchFirefox(process.env.REACT_DEVTOOLS_EXTENSION_DIR);

        return { browser: firefox.browser };
    }
};

process.exit(await runScenarios(driver, output));
