/**
 * Plumbing for driving the built Chrome extension in a real browser: an
 * unpacked load, a real DevTools window per tab, and the `devtools-panel.html`
 * document DevTools itself creates. Nothing here stands in for
 * `chrome.devtools`: if the browser cannot load the extension or show the
 * panel, these functions throw.
 */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { until } from './wait.mjs';

const macChrome =
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function launchWithExtension(
    extensionDir,
    { after = [], args = [], before = [], executablePath: pinned } = {}
) {
    const directory =
        extensionDir ??
        fileURLToPath(
            new URL(
                '../../packages/devtools-chrome-extension/dist',
                import.meta.url
            )
        );
    assert(
        existsSync(path.join(directory, 'manifest.json')),
        `No built extension at ${directory}. Run npx turbo build first.`
    );
    const executablePath =
        pinned ??
        process.env.CHROME_EXECUTABLE_PATH ??
        (process.platform === 'darwin' && existsSync(macChrome)
            ? macChrome
            : chromium.executablePath());
    assert(existsSync(executablePath), `No Chrome at ${executablePath}`);

    const profile = mkdtempSync(path.join(os.tmpdir(), 'react-devtools-e2e-'));
    const context = await chromium.launchPersistentContext(profile, {
        args: [
            '--auto-open-devtools-for-tabs',
            '--enable-unsafe-extension-debugging',
            '--remote-debugging-port=0',
            '--window-size=1500,1100',
            ...args
        ],
        executablePath,
        headless: false,
        ignoreDefaultArgs: ['--disable-extensions'],
        viewport: null
    });
    const cdp = await context.browser().newBrowserCDPSession();
    const sockets = new Set();
    const claimed = new Set();
    let messageId = 0;

    const close = async () => {
        for (const socket of sockets) socket.close();
        await context.close();
        rmSync(profile, { force: true, recursive: true });
    };

    try {
        const load = (unpacked) =>
            cdp.send('Extensions.loadUnpacked', { path: unpacked });
        for (const unpacked of before) await load(unpacked);
        const extension = await load(directory);
        for (const unpacked of after) await load(unpacked);
        const browser = await cdp.send('Browser.getVersion');
        const debugPort = await until('debugging port', () =>
            Number(
                readFileSync(
                    path.join(profile, 'DevToolsActivePort'),
                    'utf8'
                ).split('\n')[0]
            )
        );
        const listTargets = async () =>
            (await cdp.send('Target.getTargets')).targetInfos;

        /** The DevTools front end window, over its own debugging socket. */
        const connectInspector = async (targetId) => {
            const listed = await until('DevTools target', async () => {
                const response = await globalThis.fetch(
                    `http://127.0.0.1:${debugPort}/json/list`
                );
                return (await response.json()).find(
                    (item) => item.id === targetId
                );
            });
            const socket = new globalThis.WebSocket(
                listed.webSocketDebuggerUrl
            );
            sockets.add(socket);
            await new Promise((resolve, reject) => {
                socket.addEventListener('open', resolve, { once: true });
                socket.addEventListener('error', reject, { once: true });
            });
            const pending = new Map();
            socket.addEventListener('message', (event) => {
                const reply = JSON.parse(event.data);
                pending.get(reply.id)?.(reply);
                pending.delete(reply.id);
            });
            const send = (method, params = {}) =>
                new Promise((resolve, reject) => {
                    const id = ++messageId;
                    const timer = setTimeout(
                        () => reject(new Error(`CDP timeout: ${method}`)),
                        15000
                    );
                    pending.set(id, (reply) => {
                        clearTimeout(timer);
                        resolve(reply);
                    });
                    socket.send(JSON.stringify({ id, method, params }));
                });

            return { send, socket };
        };

        /** Runs an expression inside the extension's own panel document. */
        const attachPanel = async (targetId) => {
            const { sessionId } = await cdp.send('Target.attachToTarget', {
                flatten: false,
                targetId
            });
            const pending = new Map();
            const errors = [];
            /** Every URL the panel document asked the network for. */
            const requests = [];
            cdp.on('Target.receivedMessageFromTarget', (event) => {
                if (event.sessionId !== sessionId) return;
                const reply = JSON.parse(event.message);
                if (reply.method === 'Network.requestWillBeSent')
                    requests.push(reply.params.request.url);
                if (reply.method === 'Runtime.exceptionThrown')
                    errors.push(
                        reply.params.exceptionDetails.exception?.description ??
                            reply.params.exceptionDetails.text
                    );
                if (
                    reply.method === 'Runtime.consoleAPICalled' &&
                    reply.params.type === 'error'
                )
                    errors.push(
                        reply.params.args
                            .map((arg) => arg.value ?? arg.description)
                            .join(' ')
                    );
                pending.get(reply.id)?.(reply);
                pending.delete(reply.id);
            });
            const send = (method, params) =>
                new Promise((resolve, reject) => {
                    const id = ++messageId;
                    const timer = setTimeout(
                        () => reject(new Error(`Panel timeout: ${method}`)),
                        15000
                    );
                    pending.set(id, (reply) => {
                        clearTimeout(timer);
                        resolve(reply);
                    });
                    cdp.send('Target.sendMessageToTarget', {
                        message: JSON.stringify({ id, method, params }),
                        sessionId
                    }).catch(reject);
                });
            await send('Runtime.enable', {});
            await send('Network.enable', {});
            const evaluate = async (expression) => {
                const reply = await send('Runtime.evaluate', {
                    awaitPromise: true,
                    expression,
                    returnByValue: true
                });
                const failure = reply.result?.exceptionDetails;
                if (failure || reply.error)
                    throw new Error(
                        failure?.exception?.description ??
                            failure?.text ??
                            reply.error.message
                    );
                return reply.result.result.value;
            };

            return { errors, evaluate, requests, send };
        };

        /**
         * Shows the React panel in the DevTools window that appeared since the
         * last call, and returns the panel document it created.
         */
        const openPanel = async () => {
            const front = await until('new DevTools window', async () =>
                (await listTargets()).find(
                    (item) =>
                        item.url.startsWith('devtools://') &&
                        !claimed.has(item.targetId)
                )
            );
            claimed.add(front.targetId);
            const inspector = await connectInspector(front.targetId);
            const show = async (title) => {
                const reply = await inspector.send('Runtime.evaluate', {
                    awaitPromise: true,
                    expression: `(async () => {
                        const UI = await import('./ui/legacy/legacy.js');
                        const view = UI.InspectorView.InspectorView.instance();
                        const tab = view.tabbedPane.tabs.find((item) => item.title === ${JSON.stringify(title)});
                        if (!tab) return false;
                        await view.showPanel(tab.id);
                        return true;
                    })()`,
                    returnByValue: true
                });
                return reply.result?.result?.value;
            };
            let attempts = 0;
            const panelTarget = await until(
                'React panel document',
                async () => {
                    // A window still restoring its last panel can ignore the first
                    // request, so switch away and ask again now and then.
                    if (++attempts % 20 === 0) await show('Console');
                    if (!(await show('React'))) return false;
                    return (await listTargets()).find(
                        (item) =>
                            item.url ===
                                `chrome-extension://${extension.id}/devtools-panel.html` &&
                            !claimed.has(item.targetId)
                    );
                }
            );
            claimed.add(panelTarget.targetId);
            const panel = await attachPanel(panelTarget.targetId);

            return {
                ...panel,
                /**
                 * Moves DevTools into a window of its own, `width` by `height`,
                 * so the panel has room that the docked layout does not give it.
                 */
                async undock(width, height) {
                    await inspector.send('Runtime.evaluate', {
                        awaitPromise: true,
                        expression: `(async () => {
                            const UI = await import('./ui/legacy/legacy.js');
                            UI.DockController.DockController.instance().setDockSide('undocked');
                        })()`,
                        returnByValue: true
                    });
                    const { windowId } = await cdp.send(
                        'Browser.getWindowForTarget',
                        { targetId: front.targetId }
                    );
                    await cdp.send('Browser.setWindowBounds', {
                        bounds: { height, width, windowState: 'normal' },
                        windowId
                    });
                },
                async closeDevTools() {
                    inspector.socket.close();
                    sockets.delete(inspector.socket);
                    await cdp.send('Target.closeTarget', {
                        targetId: front.targetId
                    });
                    await until('DevTools window closed', async () =>
                        (await listTargets()).every(
                            (item) => item.targetId !== panelTarget.targetId
                        )
                    );
                },
                async screenshot() {
                    const reply = await inspector.send(
                        'Page.captureScreenshot',
                        { format: 'png' }
                    );
                    assert(reply.result?.data, 'DevTools screenshot failed');
                    return Buffer.from(reply.result.data, 'base64');
                }
            };
        };

        /** Opens DevTools again for a page whose window was closed. */
        const reopenDevTools = async (url) => {
            const tab = (
                await cdp.send('Target.getTargets', { filter: [{}] })
            ).targetInfos.find(
                (item) => item.type === 'tab' && item.url === url
            );
            assert(tab, `No browser tab at ${url}`);
            await cdp.send('Target.openDevTools', { targetId: tab.targetId });
        };

        /** Stops the service worker, as the browser does when it is idle. */
        const restartBackground = async (page) => {
            const worker = await context.newCDPSession(page);
            const versions = new Map();
            worker.on('ServiceWorker.workerVersionUpdated', (event) => {
                for (const version of event.versions)
                    versions.set(version.versionId, version);
            });
            await worker.send('ServiceWorker.enable');
            const running = () =>
                [...versions.values()].find(
                    (version) =>
                        version.scriptURL ===
                            `chrome-extension://${extension.id}/background.js` &&
                        version.runningStatus === 'running'
                );
            const { versionId } = await until('running worker', running);
            await worker.send('ServiceWorker.stopWorker', { versionId });
            await until(
                'worker stopped',
                () => versions.get(versionId).runningStatus !== 'running'
            );
            await worker.detach();
        };

        /** The extension's own page, outside DevTools. */
        const extensionUrl = (file) =>
            `chrome-extension://${extension.id}/${file}`;

        /** What the toolbar button says for a tab, asked of the extension. */
        const toolbar = async (tabId) => {
            const worker =
                context
                    .serviceWorkers()
                    .find((item) => item.url().includes(extension.id)) ??
                (await context.waitForEvent('serviceworker'));

            return worker.evaluate(
                async (id) => ({
                    popup: await globalThis.chrome.action.getPopup({
                        tabId: id
                    }),
                    title: await globalThis.chrome.action.getTitle({
                        tabId: id
                    })
                }),
                tabId
            );
        };

        return {
            toolbar,
            extensionUrl,
            browser,
            close,
            context,
            extension,
            openPanel,
            reopenDevTools,
            restartBackground
        };
    } catch (error) {
        await close();
        throw error;
    }
}
