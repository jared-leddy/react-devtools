/**
 * The suites in Chrome, end to end through the built Chrome extension: page, hook, main and isolated
 * worlds, service worker, and the panel DevTools creates. It needs a real,
 * headed Chrome (under xvfb on Linux) and fails if it cannot load the
 * extension or show the panel. It never skips.
 *
 * Needs `npx turbo build` first. Usage:
 *   node scripts/extension-e2e/chrome.mjs [--suite=panel|lifecycle|coexistence] [outputDirectory]
 *
 * REACT_DEVTOOLS_STORE_BUILD=1 loads the store build that
 * `npm run extensions:package` stages. REACT_DEVTOOLS_EXTENSION_DIR and CHROME_EXECUTABLE_PATH override what is
 * loaded and where it is loaded.
 */
import { writeFileSync } from 'node:fs';
import { extensionDirectory, main } from './cli.mjs';
import { launchWithExtension } from './devtools.mjs';

let session;
const pageErrors = [];
const pageRequests = [];
const panels = [];

function wrapPage(page) {
    page.on('pageerror', (error) => pageErrors.push(error.message));

    return {
        click: (selector) => page.click(selector),
        exists: async (selector) => (await page.locator(selector).count()) > 0,
        goto: (url) => page.goto(url),
        hover: (selector) => page.hover(selector),
        back: () => page.goBack(),
        clickInFrame: (frame, selector) =>
            page.frameLocator(frame).locator(selector).click(),
        close: () => page.close(),
        evaluate: (expression) => page.evaluate(expression),
        raw: page,
        reload: () => page.reload(),
        screenshot: () => page.screenshot(),
        textContent: (selector) => page.textContent(selector),
        url: () => page.url()
    };
}

async function openPanel() {
    const panel = await session.openPanel();
    panels.push(panel);

    return {
        ...panel,
        inspected: () =>
            panel.evaluate(`new Promise((resolve) => {
                chrome.devtools.inspectedWindow.eval('location.href', (url) =>
                    resolve({
                        panel: location.href,
                        tabId: chrome.devtools.inspectedWindow.tabId,
                        url
                    }));
            })`)
    };
}

const driver = {
    async close() {
        await session?.close();
        session = undefined;
        pageErrors.length = 0;
        pageRequests.length = 0;
        panels.length = 0;
    },
    errors: async (panels) => [
        ...pageErrors,
        ...panels.flatMap((panel) => panel.errors)
    ],
    /** A trace of the pages, what each window showed, and what was thrown. */
    async evidence(output) {
        if (!session) return;
        await session.context.tracing.stop({ path: `${output}/trace.zip` });
        for (const [index, page] of session.context.pages().entries())
            await page.screenshot({
                path: `${output}/failure-page-${index}.png`
            });
        const panel = panels.at(-1);
        if (panel)
            writeFileSync(
                `${output}/failure-devtools.png`,
                await panel.screenshot()
            );
        writeFileSync(
            `${output}/failure-errors.json`,
            JSON.stringify(await driver.errors(panels), null, 4)
        );
    },
    async firstPage(url) {
        const page = await session.context.newPage();
        for (const initial of session.context.pages())
            if (initial !== page) await initial.close();
        const wrapped = wrapPage(page);
        await page.goto(url);

        return wrapped;
    },
    async newPage(url) {
        const page = wrapPage(await session.context.newPage());
        await page.goto(url);

        return page;
    },
    openPanel,
    async reopenPanel(page) {
        await session.reopenDevTools(page.url());

        return openPanel();
    },
    extensionUrl: (file) => session.extensionUrl(file),
    family: 'chrome',
    /**
     * What the network was asked for: by the DevTools panels (the extension's
     * own documents) and by the inspected pages, content scripts included.
     */
    network: async () => ({
        extension: panels.flatMap((panel) => panel.requests),
        page: [...pageRequests]
    }),
    restartBackground: (page) => session.restartBackground(page.raw),
    restrictedUrl: 'chrome://version/',
    toolbar: (_page, tabId) => session.toolbar(tabId),
    async start(options) {
        session = await launchWithExtension(
            extensionDirectory('chrome'),
            options
        );
        session.context.on('request', (request) =>
            pageRequests.push(request.url())
        );
        await session.context.tracing.start({
            screenshots: true,
            snapshots: true
        });

        return { browser: session.browser.product };
    }
};

await main(driver);
