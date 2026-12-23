/** Command line shared by the two browsers: `[--suite=name] [outputDirectory]`. */
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { coexistenceSuite } from './coexistence.mjs';
import { runSuite } from './harness.mjs';
import { lifecycleSuite } from './lifecycle.mjs';
import { listingSuite } from './listing.mjs';
import { privacySuite } from './privacy.mjs';
import { overlaySuite } from './overlay.mjs';
import { panelSuite } from './scenarios.mjs';
import { visualSuite } from './visual.mjs';

const suites = {
    coexistence: coexistenceSuite,
    lifecycle: lifecycleSuite,
    listing: listingSuite,
    overlay: overlaySuite,
    panel: panelSuite,
    privacy: privacySuite,
    visual: visualSuite
};

/**
 * The build to load: a given directory, the staged store build, or (undefined)
 * the development build.
 */
export function extensionDirectory(browser) {
    if (process.env.REACT_DEVTOOLS_EXTENSION_DIR)
        return process.env.REACT_DEVTOOLS_EXTENSION_DIR;
    if (!process.env.REACT_DEVTOOLS_STORE_BUILD) return undefined;

    return fileURLToPath(
        new URL(`../../dist/extensions/${browser}`, import.meta.url)
    );
}

export async function main(driver) {
    const args = process.argv.slice(2);
    const flag = args.find((item) => item.startsWith('--suite='));
    const suite = suites[flag?.slice('--suite='.length) ?? 'panel'];
    if (!suite) throw new Error(`Unknown suite: ${flag}`);
    // The panel suite keeps the folder CI and the recorded runs already name.
    const folder = suite === panelSuite ? 'e2e' : suite.name;
    const output =
        args.find((item) => !item.startsWith('--')) ??
        fileURLToPath(
            new URL(
                `../../artifacts/extension-${folder}-${driver.family}`,
                import.meta.url
            )
        );
    process.exit(await runSuite(suite, driver, output));
}
