/**
 * Runs one suite in one browser. A suite is `{ name, servers, run }`; a browser
 * brings a driver:
 *
 *   start(options)       -> { browser }    load the extension; `before` and
 *                                          `after` are extra extensions
 *   firstPage(url)       -> page
 *   newPage(url)         -> page           another tab
 *   openPanel(page)      -> panel          the document DevTools created
 *   reopenPanel(page)    -> panel          after panel.closeDevTools()
 *   restartBackground(page)                stop the extension's background
 *   errors(panels)       -> string[]       uncaught errors, pages and panels
 *   restrictedUrl                          a page extensions may not inspect
 *   close()
 *
 * page:  goto, back, reload, url, click, clickInFrame, hover, textContent,
 *        exists, evaluate, screenshot, close
 * panel: evaluate, inspected, closeDevTools, screenshot
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { until } from './wait.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const matrixPort = 9072;
const servers = {
    // Vite, for hot reload. Its own port is fixed.
    lifecycle: {
        args: ['docs/recovery/r08/serve-fixture.mjs'],
        url: 'http://127.0.0.1:9057/'
    },
    // The Vite playground, the page that carries the floating panel.
    playground: {
        args: [
            '../../node_modules/vite/bin/vite.js',
            '--host',
            '127.0.0.1',
            '--port',
            '9020'
        ],
        cwd: 'apps/vite-playground',
        url: 'http://127.0.0.1:9020/'
    },
    matrix: {
        args: ['fixtures/matrix/serve.mjs', `${matrixPort}`],
        url: `http://127.0.0.1:${matrixPort}/no-react`
    }
};

export const origin = `http://127.0.0.1:${matrixPort}`;

async function serve(name) {
    const { args, cwd = '.', url } = servers[name];
    const inUse = await globalThis.fetch(url).then(
        () => true,
        () => false
    );
    if (inUse) throw new Error(`Something is already serving ${url}`);
    const server = spawn(process.execPath, args, {
        cwd: `${root}${cwd}`,
        stdio: 'ignore'
    });
    await until(
        `${name} fixture server`,
        async () => (await globalThis.fetch(url)).ok,
        { timeout: 60000 }
    );

    return server;
}

/** Runs every check of a suite and returns the process exit code. */
export async function runSuite(suite, driver, output) {
    const checks = [];
    const running = [];
    let browser;
    let current;
    let failure;

    const context = {
        async capture(panel, page, name) {
            writeFileSync(
                `${output}/${name}-devtools.png`,
                await panel.screenshot()
            );
            writeFileSync(
                `${output}/${name}-page.png`,
                await page.screenshot()
            );
        },
        async check(name, run) {
            current = name;
            const detail = await run();
            checks.push({ check: name, detail, ok: true });
            console.log(`ok   ${name}: ${detail}`);
        },
        driver,
        origin,
        output,
        async start(options) {
            ({ browser } = await driver.start(options));
        }
    };

    try {
        mkdirSync(output, { recursive: true });
        for (const name of suite.servers) running.push(await serve(name));
        if (!suite.startsItself) await context.start();
        await suite.run(context);
    } catch (error) {
        failure = error;
        checks.push({
            check: current ?? 'setup',
            detail: error.message,
            ok: false
        });
        console.error(`FAIL ${current ?? 'setup'}: ${error.stack}`);
        // Keep what the browser showed; failing to must not hide the failure.
        await driver
            .evidence(output)
            .catch((problem) =>
                console.error(`No evidence kept: ${problem.message}`)
            );
    } finally {
        await driver.close();
        for (const server of running) server.kill();
    }
    writeFileSync(
        `${output}/result.json`,
        `${JSON.stringify({ browser, checks, suite: suite.name }, null, 4)}\n`
    );

    return failure ? 1 : 0;
}
