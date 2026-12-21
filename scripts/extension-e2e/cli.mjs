/** Command line shared by the two browsers: `[--suite=name] [outputDirectory]`. */
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { coexistenceSuite } from './coexistence.mjs';
import { runSuite } from './harness.mjs';
import { lifecycleSuite } from './lifecycle.mjs';
import { panelSuite } from './scenarios.mjs';
import { visualSuite } from './visual.mjs';

const suites = {
    coexistence: coexistenceSuite,
    lifecycle: lifecycleSuite,
    panel: panelSuite,
    visual: visualSuite
};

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
