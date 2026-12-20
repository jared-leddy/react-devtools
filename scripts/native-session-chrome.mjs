import { verifyNativeCoexistence } from './native-coexistence.mjs';
import { verifyNativePicker } from './native-picker.mjs';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { verifyNativeIdentity } from './native-identity.mjs';
import { verifyNativeValues } from './native-values.mjs';
import { verifyChromeLifecycles } from './native-lifecycles.mjs';

const url = process.argv[2];
if (!url) throw new Error('Provide an inspected fixture URL');
const output = process.argv[3] ?? '/private/tmp/r03-chrome';
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(
    path.join(os.tmpdir(), 'react-devtools-chrome-profile-')
);
const context = await chromium.launchPersistentContext(profile, {
    executablePath:
        process.env.CHROME_EXECUTABLE_PATH ??
        (process.platform === 'darwin'
            ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
            : chromium.executablePath()),
    headless: false,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
        '--enable-unsafe-extension-debugging',
        '--auto-open-devtools-for-tabs',
        '--remote-debugging-port=0'
    ],
    viewport: { width: 1600, height: 1100 }
});
const sockets = [];
const updateMode = process.argv.includes('--updates');
const modelMode = process.argv.includes('--models');
const identityMode = process.argv.includes('--identity');
const valuesMode = process.argv.includes('--values');
const lifecycleMode = process.argv.includes('--lifecycles');
const emptyMode = process.argv.includes('--empty');
const nonReactMode = process.argv.includes('--non-react');
const nativeInspectors = [];
try {
    const cdp = await context.browser().newBrowserCDPSession();
    const browser = await cdp.send('Browser.getVersion');
    const officialPath = process.env.REACT_DEVTOOLS_OFFICIAL_CHROME;
    const installationOrder =
        process.env.REACT_DEVTOOLS_INSTALL_ORDER ?? 'ours-first';
    let officialExtension;
    if (officialPath && installationOrder === 'official-first')
        officialExtension = await cdp.send('Extensions.loadUnpacked', {
            path: officialPath
        });
    const oursAbsent = process.env.REACT_DEVTOOLS_OURS_ABSENT === '1';
    const extension = oursAbsent
        ? undefined
        : await cdp.send('Extensions.loadUnpacked', {
              path: new URL(
                  '../packages/devtools-chrome-extension/dist',
                  import.meta.url
              ).pathname
          });
    if (officialPath && !officialExtension)
        officialExtension = await cdp.send('Extensions.loadUnpacked', {
            path: officialPath
        });
    let officialRegistrations;
    if (officialExtension) {
        for (let attempt = 0; attempt < 100; attempt++) {
            const worker = context
                .serviceWorkers()
                .find((w) =>
                    w
                        .url()
                        .startsWith(
                            `chrome-extension://${officialExtension.id}/`
                        )
                );
            if (worker) {
                try {
                    officialRegistrations = await worker.evaluate(() =>
                        chrome.scripting.getRegisteredContentScripts()
                    );
                } catch {
                    /* Worker may restart during installation. */
                }
                if (
                    officialRegistrations?.some(
                        (s) => s.id === '@react-devtools/proxy'
                    ) &&
                    officialRegistrations.some(
                        (s) => s.id === '@react-devtools/hook-settings-injector'
                    )
                )
                    break;
            }
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        assert(
            officialRegistrations?.length >= 5,
            'Official document-start registrations did not become ready'
        );
    }
    const page = await context.newPage();
    for (const initial of context.pages())
        if (initial !== page && initial.url() === 'about:blank')
            await initial.close();
    const unknownHookMode = process.argv.includes('--unknown-hook');
    if (unknownHookMode)
        await page.addInitScript(() => {
            const hook = Object.freeze({
                supportsFiber: false,
                marker: 'R10 unknown hook'
            });
            if (
                !Object.prototype.hasOwnProperty.call(
                    window,
                    '__REACT_DEVTOOLS_GLOBAL_HOOK__'
                )
            )
                Object.defineProperty(
                    window,
                    '__REACT_DEVTOOLS_GLOBAL_HOOK__',
                    { value: hook }
                );
            window.__r10UnknownHook = hook;
        });
    let controlledHookOrder;
    const requestedHookOrder = process.env.REACT_DEVTOOLS_HOOK_ORDER;
    if (officialPath && requestedHookOrder) {
        const sourcePath =
            requestedHookOrder === 'ours-first'
                ? new URL(
                      '../packages/devtools-chrome-extension/dist/prepare.js',
                      import.meta.url
                  ).pathname
                : path.join(officialPath, 'build/installHook.js');
        await page.addInitScript({ path: sourcePath });
        controlledHookOrder = {
            requested: requestedHookOrder,
            mechanism:
                'document-start shipped script preload; actual owner verified separately'
        };
    }

    if (lifecycleMode)
        await page.addInitScript(() => {
            window.__r08Rpc = [];
            window.addEventListener('message', (event) => {
                if (event.data?.payload?.json) {
                    window.__r08Rpc.push(event.data.payload.json);
                    if (window.__r08Rpc.length > 100) window.__r08Rpc.shift();
                }
            });
        });
    if (updateMode)
        await page.addInitScript(() => {
            window.__r04Traffic = { updates: [], disconnects: 0 };
            window.addEventListener('message', (event) => {
                if (
                    event.data?.event ===
                    '__react-devtools-extension-disconnect__'
                )
                    window.__r04Traffic.disconnects++;
                const rpc = event.data?.payload?.json;
                if (
                    event.data?.source === 'react-devtools:server-to-proxy' &&
                    rpc?.m === 'notifySessionUpdated'
                ) {
                    const update = rpc.a?.[0];
                    window.__r04Traffic.updates.push({
                        sessionId: update?.sessionId,
                        streamId: update?.streamId,
                        revision: update?.revision,
                        baseRevision: update?.baseRevision,
                        fields: Object.keys(update?.patch ?? {})
                    });
                }
            });
        });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(url);
    await page.waitForTimeout(3000);
    let otherPage;
    if (lifecycleMode) {
        otherPage = await context.newPage();
        await otherPage.goto('http://127.0.0.1:9057/?name=B');
        await otherPage.waitForTimeout(3000);
    }
    const debugPort = Number(
        fs.readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split('\n')[0]
    );
    assert(
        Number.isSafeInteger(debugPort) && debugPort > 0,
        'Own browser debugging port unavailable'
    );
    const discovery = await fetch(
        `http://127.0.0.1:${debugPort}/json/list`
    ).then((r) => r.json());
    for (const target of discovery.filter((t) =>
        t.url.startsWith('devtools://')
    )) {
        const ws = new WebSocket(target.webSocketDebuggerUrl);
        sockets.push(ws);
        await new Promise((r) =>
            ws.addEventListener('open', r, { once: true })
        );
        let next = 0;
        const pending = new Map();
        ws.addEventListener('message', (event) => {
            const m = JSON.parse(event.data);
            if (m.id) {
                pending.get(m.id)?.(m);
                pending.delete(m.id);
            }
        });
        const send = (method, params = {}) =>
            new Promise((resolve, reject) => {
                const id = ++next;
                const timer = setTimeout(() => {
                    pending.delete(id);
                    reject(new Error(`Native CDP timeout: ${method}`));
                }, 15000);
                pending.set(id, (message) => {
                    clearTimeout(timer);
                    resolve(message);
                });
                ws.send(JSON.stringify({ id, method, params }));
            });
        const tabs = await send('Runtime.evaluate', {
            expression:
                '(() => {const roots=[document];const tabs=[];for(let i=0;i<roots.length;i++)for(const e of roots[i].querySelectorAll("*")){if(e.shadowRoot)roots.push(e.shadowRoot);if(e.getAttribute("role")==="tab")tabs.push({id:e.id,text:e.textContent});}return tabs;})()',
            returnByValue: true
        });
        console.log('Tabs', tabs.result?.result?.value);
        let inventory;
        for (let attempt = 0; attempt < 60; attempt++) {
            const ready = await send('Runtime.evaluate', {
                expression:
                    '(() => {const roots=[document];const tabs=[];for(let i=0;i<roots.length;i++)for(const e of roots[i].querySelectorAll("*")){if(e.shadowRoot)roots.push(e.shadowRoot);if(e.getAttribute("role")==="tab")tabs.push(e.textContent);}return tabs.length;})()',
                returnByValue: true
            });
            if (ready.result?.result?.value) {
                inventory = await send('Runtime.evaluate', {
                    expression:
                        '(async () => {const UI=await import("./ui/legacy/legacy.js");const pane=UI.InspectorView.InspectorView.instance().tabbedPane;return {ids:pane.tabIds(),keys:Object.keys(pane),tabs:pane.tabs?.map(t=>({id:t.id,title:t.title}))};})()',
                    awaitPromise: true,
                    returnByValue: true
                });
                if (
                    inventory.result?.result?.value?.tabs?.some(
                        (tab) =>
                            tab.title ===
                            (oursAbsent ? 'Components ⚛' : 'React')
                    )
                )
                    break;
            }
            await page.waitForTimeout(250);
        }
        inventory ??= {};
        console.log(
            'Registered native panels',
            inventory.result?.result?.value,
            inventory.result?.exceptionDetails
        );
        const react = inventory.result?.result?.value?.tabs?.find(
            (item) => item.title === 'React'
        );
        if (officialPath) {
            const officialTab = inventory.result?.result?.value?.tabs?.find(
                (item) => item.title.includes('Components')
            );
            if (officialTab)
                await send('Runtime.evaluate', {
                    expression: `(async()=>{const UI=await import("./ui/legacy/legacy.js");await UI.InspectorView.InspectorView.instance().showPanel(${JSON.stringify(officialTab.id)});return true;})()`,
                    awaitPromise: true,
                    returnByValue: true
                });
            await page.waitForTimeout(1000);
        }
        if (react)
            await send('Runtime.evaluate', {
                expression: `(async()=>{const UI=await import("./ui/legacy/legacy.js");await UI.InspectorView.InspectorView.instance().showPanel(${JSON.stringify(react.id)});return true;})()`,
                awaitPromise: true,
                returnByValue: true
            });
        nativeInspectors.push({ targetId: target.id, send });
        fs.writeFileSync(
            `${output}/tabs-${target.id}.json`,
            JSON.stringify({ tabs, inventory, selected: react?.id }, null, 4)
        );
        await page.waitForTimeout(6000);
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        if (shot.result?.data)
            fs.writeFileSync(
                `${output}/native-${target.id}.png`,
                Buffer.from(shot.result.data, 'base64')
            );
    }
    const targets = await cdp.send('Target.getTargets');
    const results = [];
    const officialPanels = [];
    let readPanel;
    let evaluatePanel;
    const panels = [];
    for (const target of targets.targetInfos.filter(
        (t) =>
            t.url.endsWith('/devtools.html') ||
            t.url.endsWith('/devtools-panel.html') ||
            (officialPath &&
                (t.url.endsWith('/panel.html') || t.url.endsWith('/main.html')))
    )) {
        const { sessionId } = await cdp.send('Target.attachToTarget', {
            targetId: target.targetId,
            flatten: false
        });
        let requestId = 0;
        const evaluate = (expression) =>
            new Promise((resolve, reject) => {
                const id = ++requestId;
                const cleanup = () => {
                    clearTimeout(timer);
                    cdp.off('Target.receivedMessageFromTarget', listener);
                };
                const listener = (event) => {
                    if (event.sessionId === sessionId) {
                        const reply = JSON.parse(event.message);
                        if (reply.id === id) {
                            cleanup();
                            resolve(reply);
                        }
                    }
                };
                const timer = setTimeout(() => {
                    cleanup();
                    reject(new Error('Native panel evaluation timed out'));
                }, 15000);
                cdp.on('Target.receivedMessageFromTarget', listener);
                cdp.send('Target.sendMessageToTarget', {
                    sessionId,
                    message: JSON.stringify({
                        id,
                        method: 'Runtime.evaluate',
                        params: {
                            expression,
                            awaitPromise: true,
                            returnByValue: true
                        }
                    })
                }).catch((error) => {
                    cleanup();
                    reject(error);
                });
            });
        const inspectedExpression = `({url:location.href,detected:Boolean(window.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.size),backendScript:document.getElementById('__react-devtools-user-app__')?.src,frames:document.querySelectorAll('iframe').length,hookKeys:Object.keys(window.__REACT_DEVTOOLS_GLOBAL_HOOK__??{})})`;
        const result = await evaluate(
            `new Promise(resolve => { const identity={url:location.href,body:document.body.innerText,tabId:chrome.devtools.inspectedWindow.tabId}; chrome.devtools.inspectedWindow.eval(${JSON.stringify(inspectedExpression)},(result,exception)=>resolve({...identity,inspected:result,exception})); })`
        );
        if (
            (updateMode ||
                modelMode ||
                identityMode ||
                valuesMode ||
                lifecycleMode ||
                process.argv.includes('--picker') ||
                officialPath ||
                process.argv.includes('--coexistence') ||
                unknownHookMode) &&
            target.url.endsWith('/devtools-panel.html') &&
            result.result?.result?.value?.inspected?.url === url
        ) {
            evaluatePanel = evaluate;
            readPanel = async () => {
                const reply = await evaluate(
                    `({url:location.href,body:document.body.innerText,tabId:chrome.devtools.inspectedWindow.tabId,roots:Array.from(document.querySelectorAll('[data-dt-root-id]'),node=>({id:node.dataset.dtRootId,rendererId:node.dataset.dtRendererId,commitCount:Number(node.dataset.dtCommitCount)}))})`
                );
                return reply.result?.result?.value;
            };
        }
        if (target.url.endsWith('/devtools-panel.html'))
            panels.push({
                url: result.result?.result?.value?.inspected?.url,
                evaluate
            });
        if (
            officialPath &&
            target.url.startsWith(
                `chrome-extension://${officialExtension.id}/`
            ) &&
            target.url.endsWith('/panel.html') &&
            result.result?.result?.value?.inspected?.url === url
        )
            officialPanels.push({ evaluate, target });
        results.push({ target, result });
        console.log('Native panel/host', JSON.stringify(result));
    }
    let coexistenceProbe;
    if (officialPath) {
        const read = async (evaluate) =>
            (
                await evaluate(
                    `({body:document.body.innerText,inputs:[...document.querySelectorAll('input')].map(n=>({placeholder:n.placeholder,aria:n.getAttribute('aria-label')})),testNames:[...new Set([...document.querySelectorAll('[data-testname]')].map(n=>n.getAttribute('data-testname')))]})`
                )
            ).result?.result?.value;
        coexistenceProbe = {
            ours: evaluatePanel ? await read(evaluatePanel) : null,
            official: await Promise.all(
                officialPanels.map((p) => read(p.evaluate))
            ),
            hook: await page.evaluate(() => {
                const h = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
                return {
                    bootstrap:
                        window[
                            Symbol.for('react-devtools.browser-bootstrap.v1')
                        ],
                    settings: h?.settings,
                    backends: h?.backends ? [...h.backends.keys()] : [],
                    agent: !!h?.reactDevtoolsAgent,
                    manager:
                        !!window.__REACT_DEVTOOLS_BACKEND_MANAGER_INJECTED__,
                    keys: Object.keys(h ?? {}),
                    renderers: h ? [...h.renderers.keys()] : [],
                    interfaces: h?.rendererInterfaces
                        ? [...h.rendererInterfaces].map(([id, i]) => ({
                              id,
                              keys: Object.keys(i)
                          }))
                        : []
                };
            })
        };
    }
    let coexistenceChecks;
    if (process.argv.includes('--coexistence')) {
        assert(
            (oursAbsent || evaluatePanel) &&
                (!officialPath || officialPanels.length === 1),
            'Both native panels required'
        );
        coexistenceChecks = await verifyNativeCoexistence({
            page,
            ours: evaluatePanel,
            official: officialPanels[0]?.evaluate,
            activate: async (title) => {
                for (const inspector of nativeInspectors)
                    await inspector.send('Runtime.evaluate', {
                        expression: `(async()=>{const UI=await import("./ui/legacy/legacy.js");const t=UI.InspectorView.InspectorView.instance().tabbedPane.tabs.find(t=>t.title.includes(${JSON.stringify(title)}));if(t)await UI.InspectorView.InspectorView.instance().showPanel(t.id);return true;})()`,
                        awaitPromise: true,
                        returnByValue: true
                    });
            },
            capture: async (stage) => {
                for (const title of officialPath
                    ? oursAbsent
                        ? ['Components']
                        : ['Components', 'React']
                    : oursAbsent
                      ? []
                      : ['React'])
                    for (const inspector of nativeInspectors) {
                        await inspector.send('Runtime.evaluate', {
                            expression: `(async()=>{const UI=await import("./ui/legacy/legacy.js");const t=UI.InspectorView.InspectorView.instance().tabbedPane.tabs.find(t=>t.title.includes(${JSON.stringify(title)}));if(t)await UI.InspectorView.InspectorView.instance().showPanel(t.id);return true;})()`,
                            awaitPromise: true,
                            returnByValue: true
                        });
                        if (title === 'React' && evaluatePanel)
                            await evaluatePanel(
                                `document.querySelector('.dt-state-viewer')?.scrollIntoView({block:'end'});true`
                            );
                        const shot = await inspector.send(
                            'Page.captureScreenshot',
                            { format: 'png' }
                        );
                        if (shot.result?.data)
                            fs.writeFileSync(
                                `${output}/${stage}-${title}-${inspector.targetId}.png`,
                                Buffer.from(shot.result.data, 'base64')
                            );
                    }
            }
        });
        const owner = coexistenceProbe?.hook.bootstrap?.owner;
        if (requestedHookOrder)
            assert.equal(
                owner,
                requestedHookOrder === 'ours-first'
                    ? 'our-bootstrap'
                    : 'existing-hook',
                'Requested hook order was not achieved'
            );
    }
    let unknownHookChecks;
    if (unknownHookMode) {
        assert(evaluatePanel, 'Native panel missing');
        const hook = await page.evaluate(() => ({
            same:
                window.__REACT_DEVTOOLS_GLOBAL_HOOK__ ===
                window.__r10UnknownHook,
            keys: Object.keys(window.__REACT_DEVTOOLS_GLOBAL_HOOK__),
            marker: window.__REACT_DEVTOOLS_GLOBAL_HOOK__.marker
        }));
        assert.equal(
            hook.same,
            true,
            'Unknown hook was not present first or was replaced'
        );
        let panel;
        for (let attempt = 0; attempt < 40; attempt++) {
            panel = await readPanel();
            if (panel?.body.includes('incompatible')) break;
            await page.waitForTimeout(250);
        }
        assert(
            panel.body.includes('incompatible'),
            'Explicit incompatible-hook failure missing'
        );
        assert(
            !panel.body.includes('CoexistCounter'),
            'Unknown hook fabricated a tree'
        );
        await page.locator('#increment').click();
        assert.equal(
            await page.locator('#increment').textContent(),
            'R10 observed prop: 8'
        );
        unknownHookChecks = {
            hook,
            panel,
            appRendered: true,
            appUpdated: true
        };
    }
    let updateChecks;
    let modelChecks;
    let identityChecks;
    let pickerChecks;
    if (process.argv.includes('--picker')) {
        assert(evaluatePanel, 'Actual native extension panel missing');
        pickerChecks = await verifyNativePicker(
            page,
            evaluatePanel,
            async (stage) => {
                for (const inspector of nativeInspectors) {
                    const shot = await inspector.send(
                        'Page.captureScreenshot',
                        { format: 'png' }
                    );
                    if (shot.result?.data)
                        fs.writeFileSync(
                            `${output}/${stage}-${inspector.targetId}.png`,
                            Buffer.from(shot.result.data, 'base64')
                        );
                }
            },
            async () => {
                for (const inspector of nativeInspectors)
                    await cdp.send('Target.closeTarget', {
                        targetId: inspector.targetId
                    });
            }
        );
    }
    let valueChecks;
    let lifecycleChecks;
    if (lifecycleMode)
        lifecycleChecks = await verifyChromeLifecycles({
            page,
            otherPage,
            context,
            cdp,
            panels,
            extension,
            capture: async (stage) => {
                for (const inspector of nativeInspectors) {
                    const shot = await inspector.send(
                        'Page.captureScreenshot',
                        { format: 'png' }
                    );
                    if (shot.result?.data)
                        fs.writeFileSync(
                            `${output}/${stage}-${inspector.targetId}.png`,
                            Buffer.from(shot.result.data, 'base64')
                        );
                }
            }
        });
    if (valuesMode) {
        assert(evaluatePanel, 'Actual native panel missing');
        valueChecks = await verifyNativeValues(
            page,
            evaluatePanel,
            async (stage) => {
                await evaluatePanel(
                    `document.querySelector('.dt-state-viewer')?.scrollIntoView({block:'end'});true`
                );
                await page.waitForTimeout(300);
                for (const inspector of nativeInspectors) {
                    const shot = await inspector.send(
                        'Page.captureScreenshot',
                        { format: 'png' }
                    );
                    if (shot.result?.data)
                        fs.writeFileSync(
                            `${output}/${stage}-${inspector.targetId}.png`,
                            Buffer.from(shot.result.data, 'base64')
                        );
                }
            }
        );
    }
    if (identityMode) {
        assert(evaluatePanel, 'Actual native extension panel not found');
        identityChecks = await verifyNativeIdentity(
            page,
            evaluatePanel,
            async () => {
                await evaluatePanel(
                    `document.querySelector('.dt-components-detail')?.scrollIntoView({block:'end'});true`
                );
                for (const inspector of nativeInspectors) {
                    const shot = await inspector.send(
                        'Page.captureScreenshot',
                        { format: 'png' }
                    );
                    if (shot.result?.data)
                        fs.writeFileSync(
                            `${output}/identity-${inspector.targetId}.png`,
                            Buffer.from(shot.result.data, 'base64')
                        );
                }
            }
        );
    }
    if (modelMode && nonReactMode) {
        const inspected = results
            .map((item) => item.result.result?.result?.value)
            .find((value) => value?.inspected?.url === url);
        assert(
            inspected && !inspected.inspected.detected,
            'Non-React page reported a React renderer'
        );
    }
    if (modelMode) {
        assert(evaluatePanel, 'Actual native extension panel not found');
        const inspect = async () => {
            const reply = await evaluatePanel(
                `(async()=>{const link=[...document.querySelectorAll('a')].find(node=>node.textContent==='Components');if(link)link.click();await new Promise(resolve=>setTimeout(resolve,300));const button=document.querySelector('.dt-components-tree__node');if(button)button.click();await new Promise(resolve=>setTimeout(resolve,500));return {url:location.href,tabId:chrome.devtools.inspectedWindow.tabId,body:document.body.innerText,nodes:[...document.querySelectorAll('[data-node-id]')].map(node=>({id:node.dataset.nodeId,label:node.querySelector('.dt-components-tree__label')?.textContent})),values:[...document.querySelectorAll('.dt-state-viewer__value')].map(node=>node.textContent)};})()`
            );
            return reply.result?.result?.value;
        };
        const before = await inspect();
        if (emptyMode || nonReactMode) {
            assert.equal(before.nodes.length, 0);
            assert(
                before.body.includes(
                    nonReactMode ? 'No React detected' : 'Empty React root'
                )
            );
            assert.equal(before.values.length, 0);
            modelChecks = {
                before,
                emptyRoot: emptyMode,
                nonReact: nonReactMode
            };
        } else {
            assert(before.nodes.length > 0, 'No real component tree');
            assert(
                before.body.includes('R05 observed prop'),
                'Observed app prop missing'
            );
            assert(
                !/ComponentGroup|ComponentLeaf/.test(before.body),
                'Demo tree shown'
            );
            await page.locator('#increment').click();
            await page.waitForTimeout(500);
            const after = await inspect();
            assert(after.values.includes('1'), 'Live hook state missing');
            modelChecks = {
                before,
                after,
                annotations: await page
                    .locator(
                        '[data-react-devtools-source], [data-react-devtools-component-id]'
                    )
                    .count()
            };
            assert.equal(modelChecks.annotations, 0);
        }
        for (const inspector of nativeInspectors) {
            const shot = await inspector.send('Page.captureScreenshot', {
                format: 'png'
            });
            if (shot.result?.data)
                fs.writeFileSync(
                    `${output}/models-${inspector.targetId}.png`,
                    Buffer.from(shot.result.data, 'base64')
                );
        }
        await evaluatePanel(
            `document.querySelector('.dt-components-detail')?.scrollIntoView({block:'end'});true`
        );
        for (const inspector of nativeInspectors) {
            const shot = await inspector.send('Page.captureScreenshot', {
                format: 'png'
            });
            if (shot.result?.data)
                fs.writeFileSync(
                    `${output}/values-${inspector.targetId}.png`,
                    Buffer.from(shot.result.data, 'base64')
                );
        }
    }
    if (updateMode) {
        assert(readPanel, 'Actual inspected native panel not found');
        const snapshots = [];
        const waitForPanel = async (stage, predicate) => {
            const deadline = Date.now() + 5000;
            while (Date.now() < deadline) {
                const panel = await readPanel();
                if (panel?.body.includes('\nConnected\n') && predicate(panel)) {
                    snapshots.push({ stage, panel });
                    return panel;
                }
                await page.waitForTimeout(50);
            }
            throw new Error(`Native panel failed to update: ${stage}`);
        };
        const initial = await waitForPanel(
            'initial',
            (panel) => panel.roots.length === 1
        );
        const commits = initial.roots[0].commitCount;
        await page.locator('#increment').click();
        await waitForPanel(
            'increment',
            (panel) => panel.roots[0]?.commitCount === commits + 1
        );
        const trafficBeforeBurst = await page.evaluate(
            () => window.__r04Traffic.updates.length
        );
        await page.locator('#burst').click();
        await waitForPanel(
            'burst',
            (panel) => panel.roots[0]?.commitCount === commits + 26
        );
        const trafficAfterBurst = await page.evaluate(
            () => window.__r04Traffic.updates.length
        );
        assert(
            trafficAfterBurst - trafficBeforeBurst < 25,
            'Commit burst was not coalesced'
        );
        await page.locator('#toggle-child').click();
        await waitForPanel(
            'child-unmount',
            (panel) =>
                panel.roots.length === 1 &&
                panel.roots[0].commitCount > commits + 26
        );
        await page.locator('#mount-secondary').click();
        const mounted = await waitForPanel(
            'secondary-mounted',
            (panel) =>
                panel.roots.length === 2 &&
                panel.roots.every((root) => root.rendererId === '1')
        );
        await page.locator('#unmount-secondary').click();
        await waitForPanel(
            'secondary-unmounted',
            (panel) => panel.roots.length === 1
        );
        await page.locator('#mount-secondary').click();
        await waitForPanel(
            'secondary-remounted',
            (panel) =>
                panel.roots.length === 2 &&
                panel.roots[1].id !== mounted.roots[1].id
        );
        for (const inspector of nativeInspectors) {
            const shot = await inspector.send('Page.captureScreenshot', {
                format: 'png'
            });
            if (shot.result?.data)
                fs.writeFileSync(
                    `${output}/updated-${inspector.targetId}.png`,
                    Buffer.from(shot.result.data, 'base64')
                );
        }
        for (const inspector of nativeInspectors)
            await cdp.send('Target.closeTarget', {
                targetId: inspector.targetId
            });
        await page.waitForTimeout(300);
        assert(!page.isClosed(), 'Closing DevTools also closed the fixture');
        const beforeClosedCommit = await page.evaluate(
            () => window.__r04Traffic.updates.length
        );
        await page.locator('#burst').click();
        await page.waitForTimeout(300);
        const traffic = await page.evaluate(() => window.__r04Traffic);
        assert(traffic.disconnects > 0, 'Native disconnect signal missing');
        assert.equal(
            traffic.updates.length,
            beforeClosedCommit,
            'Disconnected backend still published'
        );
        updateChecks = {
            snapshots,
            trafficBeforeBurst,
            trafficAfterBurst,
            beforeClosedCommit,
            traffic,
            inspectedCounter: await page.locator('#counter').innerText(),
            closedNativeInspectors: nativeInspectors.map(
                (inspector) => inspector.targetId
            )
        };
        console.log('Native update checks', JSON.stringify(updateChecks));
    }
    fs.writeFileSync(
        `${output}/result.json`,
        JSON.stringify(
            {
                browser,
                artifact: {
                    version: JSON.parse(
                        fs.readFileSync(
                            new URL(
                                '../packages/devtools-chrome-extension/dist/manifest.json',
                                import.meta.url
                            )
                        )
                    ).version,
                    prepareSha256: createHash('sha256')
                        .update(
                            fs.readFileSync(
                                new URL(
                                    '../packages/devtools-chrome-extension/dist/prepare.js',
                                    import.meta.url
                                )
                            )
                        )
                        .digest('hex')
                },
                extension,
                officialExtension,
                officialRegistrations,
                installationOrder,
                controlledHookOrder,
                coexistenceProbe,
                coexistenceChecks,
                unknownHookChecks,
                url,
                targets,
                results,
                errors,
                updateChecks,
                modelChecks,
                identityChecks,
                pickerChecks,
                valueChecks,
                lifecycleChecks
            },
            null,
            4
        )
    );
} finally {
    sockets.forEach((ws) => ws.close());
    await context.close();
}
