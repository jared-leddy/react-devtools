/**
 * Drives a real Firefox over Marionette: a temporary add-on, a tab per page,
 * and the toolbox's own React panel. Page input is WebDriver pointer actions;
 * the panel is evaluated inside its `devtools-panel.html` document.
 */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { until } from './wait.mjs';

const macFirefox =
    '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox';
const elementKey = 'element-6066-11e4-a52e-4f735466cecf';

/** Chrome-context preamble: the toolbox API, and the tab for a window handle. */
const toolboxFor = `
    const { require } = ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');
    const { gDevTools } = require('devtools/client/framework/devtools');
    const tab = gBrowser.tabs.find((item) => item.linkedBrowser.browserId === arguments[0]);
`;

export async function freePort() {
    const server = net.createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    await new Promise((resolve) => server.close(resolve));

    return port;
}

/** The Marionette wire format: `length:[type, id, name or error, payload]`. */
export function protocol(socket) {
    const pending = new Map();
    let buffer = Buffer.alloc(0);
    let messageId = 0;
    socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        for (;;) {
            const colon = buffer.indexOf(':');
            if (colon < 0) return;
            const end = colon + 1 + Number(buffer.subarray(0, colon));
            if (buffer.length < end) return;
            const message = JSON.parse(buffer.subarray(colon + 1, end));
            buffer = buffer.subarray(end);
            if (!Array.isArray(message)) continue;
            const [, id, error, result] = message;
            pending.get(id)?.(error, result);
            pending.delete(id);
        }
    });

    return (name, params = {}) =>
        new Promise((resolve, reject) => {
            const id = ++messageId;
            const timer = setTimeout(
                () => reject(new Error(`Marionette timeout: ${name}`)),
                30000
            );
            pending.set(id, (error, result) => {
                clearTimeout(timer);
                if (error) reject(new Error(`${name}: ${error.message}`));
                else resolve(result);
            });
            const payload = JSON.stringify([0, id, name, params]);
            socket.write(`${Buffer.byteLength(payload)}:${payload}`);
        });
}

export async function launchFirefox(
    extensionDir,
    { after = [], before = [] } = {}
) {
    const directory =
        extensionDir ??
        fileURLToPath(
            new URL(
                '../../packages/devtools-firefox-extension/dist',
                import.meta.url
            )
        );
    assert(
        existsSync(path.join(directory, 'manifest.json')),
        `No built extension at ${directory}. Run npx turbo build first.`
    );
    // The add-on ID is the manifest's, so a new ID is changed in one place.
    const geckoID = JSON.parse(
        readFileSync(path.join(directory, 'manifest.json'), 'utf8')
    ).browser_specific_settings.gecko.id;
    const executable =
        process.env.FIREFOX_EXECUTABLE_PATH ??
        (process.platform === 'darwin' ? macFirefox : '/usr/bin/firefox');
    assert(existsSync(executable), `No Firefox at ${executable}`);

    const port = await freePort();
    const profile = mkdtempSync(path.join(os.tmpdir(), 'react-devtools-ff-'));
    writeFileSync(
        path.join(profile, 'user.js'),
        [
            `user_pref("marionette.port", ${port});`,
            'user_pref("devtools.chrome.enabled", true);',
            // console calls from pages and extension documents go to stdout
            'user_pref("devtools.console.stdout.content", true);',
            'user_pref("devtools.debugger.remote-enabled", true);',
            'user_pref("devtools.toolbox.footer.height", 500);'
        ].join('\n')
    );
    const child = spawn(
        executable,
        ['--no-remote', '--profile', profile, '--marionette', 'about:blank'],
        {
            env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
            stdio: ['ignore', 'pipe', 'pipe']
        }
    );
    // The panel runs in the extension process, whose console the privileged
    // side cannot read, so console errors are taken from the echo.
    const logged = [];
    for (const stream of [child.stdout, child.stderr])
        createInterface({ input: stream }).on('line', (line) => {
            if (line.startsWith('console.error:')) logged.push(line);
        });
    const exited = new Promise((resolve) => child.once('exit', resolve));
    let socket;
    const close = async () => {
        socket?.destroy();
        if (child.exitCode === null && child.signalCode === null) {
            child.kill('SIGTERM');
            const forced = setTimeout(() => child.kill('SIGKILL'), 5000);
            await exited;
            clearTimeout(forced);
        }
        rmSync(profile, { force: true, maxRetries: 5, recursive: true });
    };

    try {
        socket = await until(
            'Marionette',
            () =>
                new Promise((resolve) => {
                    const attempt = net.connect(port, '127.0.0.1');
                    attempt.once('connect', () => resolve(attempt));
                    attempt.once('error', () => resolve(false));
                }),
            { timeout: 30000 }
        );
        const command = protocol(socket);
        const { capabilities } = await command('WebDriver:NewSession');
        assert.equal(
            capabilities['moz:profile'],
            profile,
            'Marionette attached to a different browser profile'
        );
        const install = (unpacked) =>
            command('Addon:Install', { path: unpacked, temporary: true });
        for (const unpacked of before) await install(unpacked);
        await install(directory);
        for (const unpacked of after) await install(unpacked);
        await command('WebDriver:SetWindowRect', {
            height: 1100,
            width: 1500
        });
        const script = async (context, body, args = []) => {
            await command('Marionette:SetContext', { value: context });
            const reply = await command('WebDriver:ExecuteScript', {
                args,
                script: body
            });

            return reply.value;
        };
        /** Privileged browser code; `body` may await and must return. */
        const chrome = async (body, args = []) => {
            await command('Marionette:SetContext', { value: 'chrome' });
            const reply = await command('WebDriver:ExecuteAsyncScript', {
                args,
                script: `const done = arguments[arguments.length - 1];
                    (async () => { ${body} })().then(
                        (value) => done({ value }),
                        (error) => done({ error: String(error) }));`
            });
            if (reply.value.error) throw new Error(reply.value.error);

            return reply.value.value;
        };
        const screenshot = async (context) => {
            await command('Marionette:SetContext', { value: context });
            const reply = await command('WebDriver:TakeScreenshot', {
                full: false
            });

            return Buffer.from(reply.value, 'base64');
        };
        const errorsFor = async () => [
            ...logged,
            ...(await chrome(`
                const ours = WebExtensionPolicy.getByID('${geckoID}').mozExtensionHostname;
                const from = (source) => source?.includes(ours) || source?.startsWith('http://127.0.0.1:');
                const script = Services.console.getMessageArray()
                    .filter((item) => item instanceof Ci.nsIScriptError && !(item.flags & Ci.nsIScriptError.warningFlag) && from(item.sourceName))
                    .map((item) => item.errorMessage);
                return script;`))
        ];

        function pageFor(handle) {
            const content = async (body, args) => {
                await command('WebDriver:SwitchToWindow', {
                    focus: true,
                    handle
                });

                return script('content', body, args);
            };
            /** A real pointer: move to the middle of the element, then maybe click. */
            const point = async (selector, press) => {
                await content('return true;');
                const found = await command('WebDriver:FindElement', {
                    using: 'css selector',
                    value: selector
                });
                await command('WebDriver:PerformActions', {
                    actions: [
                        {
                            actions: [
                                {
                                    origin: {
                                        [elementKey]: found.value[elementKey]
                                    },
                                    type: 'pointerMove',
                                    x: 0,
                                    y: 0
                                },
                                ...(press
                                    ? [
                                          { button: 0, type: 'pointerDown' },
                                          { button: 0, type: 'pointerUp' }
                                      ]
                                    : [])
                            ],
                            id: 'mouse',
                            type: 'pointer'
                        }
                    ]
                });
            };

            return {
                async back() {
                    await content('return true;');
                    await command('WebDriver:Back');
                },
                click: (selector) => point(selector, true),
                async clickInFrame(frame, selector) {
                    await content('return true;');
                    const found = await command('WebDriver:FindElement', {
                        using: 'css selector',
                        value: frame
                    });
                    await command('WebDriver:SwitchToFrame', {
                        element: found.value[elementKey]
                    });
                    const target = await command('WebDriver:FindElement', {
                        using: 'css selector',
                        value: selector
                    });
                    await command('WebDriver:ElementClick', {
                        id: target.value[elementKey]
                    });
                    await command('WebDriver:SwitchToParentFrame');
                },
                async close() {
                    await content('return true;');
                    await command('WebDriver:CloseWindow');
                },
                // In the page's own realm, not a sandbox beside it.
                async evaluate(expression) {
                    await content('return true;');
                    const reply = await command('WebDriver:ExecuteScript', {
                        args: [],
                        newSandbox: false,
                        sandbox: null,
                        script: `return ${expression};`
                    });

                    return reply.value;
                },
                exists: (selector) =>
                    content(
                        'return Boolean(document.querySelector(arguments[0]));',
                        [selector]
                    ),
                async goto(url) {
                    await content('return true;');
                    await command('WebDriver:Navigate', { url });
                },
                handle,
                hover: (selector) => point(selector, false),
                async reload() {
                    await content('return true;');
                    await command('WebDriver:Refresh');
                },
                async screenshot() {
                    await content('return true;');

                    return screenshot('content');
                },
                textContent: (selector) =>
                    content(
                        'return document.querySelector(arguments[0]).textContent;',
                        [selector]
                    ),
                url: () => content('return location.href;')
            };
        }

        /** A page for the tab that has just been given focus. */
        async function focusedPage(handle, url) {
            await command('Marionette:SetContext', { value: 'content' });
            await command('WebDriver:SwitchToWindow', { focus: true, handle });
            const page = pageFor(handle);
            page.tabId = await chrome(
                'return gBrowser.selectedBrowser.browserId;'
            );
            await page.goto(url);

            return page;
        }

        async function openPanel(page) {
            await command('Marionette:SetContext', { value: 'content' });
            await command('WebDriver:SwitchToWindow', {
                focus: true,
                handle: page.handle
            });
            await until('React tool in the toolbox', () =>
                chrome(
                    `${toolboxFor}
                    const toolbox = await gDevTools.showToolboxForTab(tab);
                    const tool = toolbox.getVisibleAdditionalTools().find((item) => item.label === 'React');
                    if (!tool) return false;
                    await toolbox.selectTool(tool.id);
                    return true;`,
                    [page.tabId]
                )
            );
            const id = await until('React panel document', () =>
                chrome(
                    `${toolboxFor}
                    const toolbox = await gDevTools.showToolboxForTab(tab);
                    const frame = toolbox.doc.querySelector('iframe[aria-label=React]');
                    const context = frame?.contentDocument?.querySelector('browser')?.browsingContext;
                    const uri = context?.currentWindowGlobal?.documentURI?.spec;
                    return uri?.endsWith('/devtools-panel.html') ? context.id : false;`,
                    [page.tabId]
                )
            );
            /** Runs in the panel's own global, as its scripts would. */
            const run = (body) =>
                chrome(
                    `const actor = BrowsingContext.get(arguments[0]).currentWindowGlobal.getActor('MarionetteCommands');
                    return actor.executeScript(arguments[1], [], { newSandbox: false, sandboxName: null, timeout: 10000 });`,
                    [id, body]
                );
            const evaluate = (expression) => run(`return ${expression};`);

            return {
                async closeDevTools() {
                    await chrome(
                        `${toolboxFor}
                        const toolbox = await gDevTools.showToolboxForTab(tab);
                        await toolbox.destroy();`,
                        [page.tabId]
                    );
                },
                evaluate,
                inspected: () =>
                    evaluate(`new Promise((resolve) => {
                        chrome.devtools.inspectedWindow.eval('location.href', (url) =>
                            resolve({
                                panel: location.href,
                                tabId: chrome.devtools.inspectedWindow.tabId,
                                url
                            }));
                    })`),
                // The whole window: the toolbox is part of it.
                async screenshot() {
                    await chrome(
                        'gBrowser.selectedTab = gBrowser.tabs.find((item) => item.linkedBrowser.browserId === arguments[0]);',
                        [page.tabId]
                    );

                    return screenshot('chrome');
                }
            };
        }

        /** Ends the event page, as Firefox does when it is idle. */
        const restartBackground = () =>
            chrome(`
                const policy = WebExtensionPolicy.getByID('${geckoID}');
                await policy.extension.terminateBackground({ ignoreDevToolsAttached: true });
                if (policy.extension.backgroundState === 'running')
                    throw new Error('background still running');`);

        /** What the toolbar button says for a page's tab. */
        const toolbar = (page) =>
            chrome(
                `const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');
                const policy = WebExtensionPolicy.getByID('${geckoID}');
                const { action } = ExtensionParent.apiManager.global.browserActionFor(policy.extension);
                const tab = gBrowser.tabs.find((item) => item.linkedBrowser.browserId === arguments[0]);
                return {
                    popup: action.getProperty(tab, 'popup'),
                    title: action.getProperty(tab, 'title')
                };`,
                [page.tabId]
            );

        // Every HTTP request Firefox makes, told apart by who asked: the
        // extension's own documents and content scripts, or a page.
        await chrome(`
            window.__reactDevtoolsRequests = [];
            Services.obs.addObserver({
                observe(subject) {
                    const channel = subject.QueryInterface(Ci.nsIHttpChannel);
                    const principal = channel.loadInfo?.triggeringPrincipal;
                    window.__reactDevtoolsRequests.push({
                        browser: Boolean(principal?.isSystemPrincipal),
                        extension: Boolean(principal?.isAddonOrExpandedAddonPrincipal),
                        url: channel.URI.spec
                    });
                }
            }, 'http-on-modify-request');`);
        const network = async () => {
            const seen = await chrome('return window.__reactDevtoolsRequests;');

            return {
                extension: seen
                    .filter((item) => item.extension)
                    .map((item) => item.url),
                // Firefox's own updates and block lists are not the page's.
                page: seen
                    .filter((item) => !item.extension && !item.browser)
                    .map((item) => item.url)
            };
        };

        return {
            toolbar,
            restartBackground,
            network,
            /** The whole window. */
            screenshot: () => screenshot('chrome'),
            browser: `Firefox/${capabilities.browserVersion}`,
            close,
            errors: errorsFor,
            async firstPage(url) {
                await command('Marionette:SetContext', { value: 'content' });
                const { value } = await command('WebDriver:GetWindowHandle');

                return focusedPage(value, url);
            },
            async newPage(url) {
                await command('Marionette:SetContext', { value: 'content' });
                const { handle } = await command('WebDriver:NewWindow', {
                    focus: true,
                    type: 'tab'
                });

                return focusedPage(handle, url);
            },
            openPanel
        };
    } catch (error) {
        await close();
        throw error;
    }
}
