import { verifyNativeCoexistence } from './native-coexistence.mjs';
import { verifyFirefoxPicker } from './firefox-picker.mjs';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { verifyFirefoxValues } from './firefox-values.mjs';
import { verifyFirefoxLifecycles } from './firefox-lifecycles.mjs';

const url = process.argv[2];
if (!url) throw new Error('Provide a fixture URL');
const output = process.argv[3] ?? '/private/tmp/r03-firefox';
const updateMode = process.argv.includes('--updates');
const modelMode = process.argv.includes('--models');
const identityMode = process.argv.includes('--identity');
const valuesMode = process.argv.includes('--values');
const lifecycleMode = process.argv.includes('--lifecycles');
const emptyMode = process.argv.includes('--empty');
const nonReactMode = process.argv.includes('--non-react');
const port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
        const address = probe.address();
        probe.close(() => resolve(address.port));
    });
});
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync('/private/tmp/r03-firefox-profile-');
fs.writeFileSync(
    `${profile}/user.js`,
    `user_pref("marionette.port",${port});\nuser_pref("devtools.chrome.enabled",true);\nuser_pref("devtools.debugger.remote-enabled",true);\nuser_pref("devtools.toolbox.footer.height",800);\n`
);
const child = spawn(
    '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox',
    ['--no-remote', '--profile', profile, '--marionette', 'about:blank'],
    { env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } }
);
child.stderr.on('data', () => {});
let socket;
try {
    for (let i = 0; i < 60; i++) {
        try {
            socket = await new Promise((resolve, reject) => {
                const s = net.connect(port, '127.0.0.1');
                s.once('connect', () => resolve(s));
                s.once('error', reject);
            });
            break;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
    }
    if (!socket) throw new Error('Marionette did not start');
    let buffer = Buffer.alloc(0),
        id = 0;
    const pending = new Map();
    socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (true) {
            const colon = buffer.indexOf(':');
            if (colon < 0) return;
            const length = Number(buffer.subarray(0, colon).toString());
            if (buffer.length < colon + 1 + length) return;
            const message = JSON.parse(
                buffer.subarray(colon + 1, colon + 1 + length)
            );
            buffer = buffer.subarray(colon + 1 + length);
            if (Array.isArray(message)) {
                const callback = pending.get(message[1]);
                pending.delete(message[1]);
                if (message[2])
                    callback?.reject(new Error(JSON.stringify(message[2])));
                else callback?.resolve(message[3]);
            }
        }
    });
    const command = (name, params = {}) =>
        new Promise((resolve, reject) => {
            const next = ++id;
            pending.set(next, { resolve, reject });
            const payload = JSON.stringify([0, next, name, params]);
            socket.write(`${Buffer.byteLength(payload)}:${payload}`);
            setTimeout(() => {
                if (pending.delete(next)) reject(new Error(`Timeout ${name}`));
            }, 30000).unref();
        });
    const session = await command('WebDriver:NewSession', {});
    assert.equal(
        session.capabilities['moz:profile'],
        profile,
        'Marionette attached to a different browser profile'
    );
    const officialPath = process.env.REACT_DEVTOOLS_OFFICIAL_FIREFOX;
    const installationOrder =
        process.env.REACT_DEVTOOLS_INSTALL_ORDER ?? 'ours-first';
    let officialExtension;
    if (officialPath && installationOrder === 'official-first')
        officialExtension = await command('Addon:Install', {
            path: officialPath,
            temporary: true
        });
    await command('Addon:Install', {
        path: new URL(
            '../packages/devtools-firefox-extension/dist',
            import.meta.url
        ).pathname,
        temporary: true
    });
    if (officialPath && !officialExtension)
        officialExtension = await command('Addon:Install', {
            path: officialPath,
            temporary: true
        });
    if (officialPath) await new Promise((r) => setTimeout(r, 3000));
    await command('WebDriver:SetWindowRect', { width: 1500, height: 1500 });
    const requestedHookOrder = process.env.REACT_DEVTOOLS_HOOK_ORDER;
    if (requestedHookOrder) {
        const sourcePath =
            requestedHookOrder === 'ours-first'
                ? new URL(
                      '../packages/devtools-firefox-extension/dist/prepare.js',
                      import.meta.url
                  ).pathname
                : process.env.REACT_DEVTOOLS_HOOK_SOURCE;
        assert(
            sourcePath,
            'Provide the pinned official Firefox hook source for official-first verification'
        );
        const source = fs.readFileSync(sourcePath, 'utf8');
        const preload = `addEventListener('DOMWindowCreated',event=>{const win=event.target.defaultView;if(win && win.top===win)win.wrappedJSObject.eval(${JSON.stringify(source)});},true);`;
        await command('Marionette:SetContext', { value: 'chrome' });
        await command('WebDriver:ExecuteScript', {
            script: `Services.mm.loadFrameScript(${JSON.stringify('data:application/javascript,' + encodeURIComponent(preload))},true);return true;`,
            args: [],
            newSandbox: true
        });
        await command('Marionette:SetContext', { value: 'content' });
    }
    console.log('Navigating native Firefox fixture');
    await command('WebDriver:Navigate', { url });
    console.log('Native Firefox fixture loaded');
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const execute = (script) =>
        command('WebDriver:ExecuteScript', {
            script,
            args: [],
            newSandbox: true
        });
    const app = await execute(
        'const hook=window.__REACT_DEVTOOLS_GLOBAL_HOOK__;return {url:location.href,errors:window.__r10Errors??[],hook:!!hook,bootstrap:window[Symbol.for("react-devtools.browser-bootstrap.v1")],interfaces:hook?[...hook.rendererInterfaces].map(([id,value])=>({id,methods:Object.keys(value)})):[],renderers:hook?[...hook.renderers].map(([id,r])=>({id,version:r.version,roots:hook.getFiberRoots(id).size})):[]};'
    );
    if (updateMode)
        await execute(
            `window.__r04Traffic={updates:[],disconnects:0};window.addEventListener('message',event=>{if(event.data?.event==='__react-devtools-extension-disconnect__')window.__r04Traffic.disconnects++;const rpc=event.data?.payload?.json;if(event.data?.source==='react-devtools:server-to-proxy'&&rpc?.m==='notifySessionUpdated'){const update=rpc.a?.[0];window.__r04Traffic.updates.push({sessionId:update?.sessionId,streamId:update?.streamId,baseRevision:update?.baseRevision,revision:update?.revision,fields:Object.keys(update?.patch??{}),roots:update?.patch?.roots});}});return true;`
        );
    await command('Marionette:SetContext', { value: 'chrome' });
    const showToolbox = () =>
        command('WebDriver:ExecuteAsyncScript', {
            script: 'const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule("resource://devtools/shared/loader/Loader.sys.mjs");const {gDevTools}=require("devtools/client/framework/devtools");(async()=>{const t=await gDevTools.showToolboxForTab(gBrowser.selectedTab);await new Promise(r=>setTimeout(r,4000));const tools=t.getVisibleAdditionalTools().map(p=>({id:p.id,label:p.label}));const react=tools.find(p=>p.label==="React");if(!react)throw Error("Native React panel missing");const official=tools.find(p=>p.label.includes("Components"));if(official){await t.selectTool(official.id);await new Promise(r=>setTimeout(r,3000));}await t.selectTool(react.id);await new Promise(r=>setTimeout(r,7000));const frame=t.doc.querySelector("iframe[aria-label=React]");const browser=frame?.contentDocument?.querySelector("browser");done({url:gBrowser.selectedBrowser.currentURI.spec,browsingContextId:gBrowser.selectedBrowser.browsingContext.id,tools,panelUrl:browser?.getAttribute("src"),panelBody:browser?.contentDocument?.body?.innerText,panelBrowsingContextId:browser?.browsingContext?.id});})().catch(e=>done({error:String(e)}));',
            args: [],
            newSandbox: true
        });
    const toolbox = await showToolbox();
    console.log('Native Firefox', JSON.stringify({ app, toolbox }));
    let coexistenceChecks;
    const consoleChecks = [];
    if (process.argv.includes('--coexistence')) {
        const tool = async (label) => {
            await command('Marionette:SetContext', { value: 'chrome' });
            const response = await command('WebDriver:ExecuteAsyncScript', {
                script: `const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');const {gDevTools}=require('devtools/client/framework/devtools');(async()=>{const t=await gDevTools.showToolboxForTab(gBrowser.selectedTab);const item=t.getVisibleAdditionalTools().find(p=>p.label.includes(${JSON.stringify(label)}));if(!item)throw Error('Native panel missing');await t.selectTool(item.id);await new Promise(r=>setTimeout(r,500));const frame=[...t.doc.querySelectorAll('iframe[aria-label]')].find(n=>n.getAttribute('aria-label')===item.label);const browser=frame?.contentDocument?.querySelector('browser');done({id:browser?.browsingContext.id,label:item.label});})().catch(e=>done({error:String(e)}));`,
                args: [],
                newSandbox: true
            });
            assert(response.value.id, JSON.stringify(response));
            return response.value.id;
        };
        const oursId = await tool('React');
        const officialId = officialPath ? await tool('Components') : undefined;
        const evaluate = (id) => async (expression) => {
            await command('Marionette:SetContext', { value: 'chrome' });
            const response = await command('WebDriver:ExecuteAsyncScript', {
                script: `const done=arguments[arguments.length-1];BrowsingContext.get(${id}).currentWindowGlobal.getActor('MarionetteCommands').executeScript(${JSON.stringify('return JSON.stringify(' + expression + ');')},[],{sandboxName:'r10',newSandbox:true}).then(done,e=>done({error:String(e)}));`,
                args: [],
                newSandbox: true
            });
            const value =
                typeof response.value === 'string'
                    ? JSON.parse(response.value)
                    : response.value;
            if (value?.error) throw Error(value.error);
            return { result: { result: { value } } };
        };
        // The shared UI verifier only needs these real page operations.
        const page = {
            waitForTimeout: (ms) => new Promise((r) => setTimeout(r, ms)),
            locator: (selector) => ({
                textContent: async () => {
                    await command('Marionette:SetContext', {
                        value: 'content'
                    });
                    return (
                        await execute(
                            `return document.querySelector(${JSON.stringify(selector)}).textContent;`
                        )
                    ).value;
                },
                click: async () => {
                    await command('Marionette:SetContext', {
                        value: 'content'
                    });
                    await execute(
                        `document.querySelector(${JSON.stringify(selector)}).click();return true;`
                    );
                }
            }),
            reload: async () => {
                await command('Marionette:SetContext', { value: 'content' });
                await command('WebDriver:Navigate', { url });
            }
        };
        coexistenceChecks = await verifyNativeCoexistence({
            page,
            ours: evaluate(oursId),
            official: officialId ? evaluate(officialId) : undefined,
            activate: tool,
            capture: async (stage) => {
                for (const label of officialPath
                    ? ['Components', 'React']
                    : ['React']) {
                    await tool(label);
                    const shot = await command('WebDriver:TakeScreenshot', {
                        full: true
                    });
                    fs.writeFileSync(
                        `${output}/${stage}-${label}.png`,
                        Buffer.from(shot.value, 'base64')
                    );
                }
                await command('Marionette:SetContext', { value: 'chrome' });
                const consoleRead = await command(
                    'WebDriver:ExecuteAsyncScript',
                    {
                        script: `const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');const {gDevTools}=require('devtools/client/framework/devtools');(async()=>{const t=await gDevTools.showToolboxForTab(gBrowser.selectedTab);const p=await t.selectTool('webconsole');await new Promise(r=>setTimeout(r,300));done({messages:[...p.hud.ui.outputNode.querySelectorAll('.message')].map(n=>({level:n.getAttribute('data-level'),text:n.innerText}))});})().catch(e=>done({error:String(e)}));`,
                        args: [],
                        newSandbox: true
                    }
                );
                assert(!consoleRead.value.error, JSON.stringify(consoleRead));
                assert(
                    !consoleRead.value.messages.some(
                        (m) => m.level === 'error'
                    ),
                    JSON.stringify(consoleRead.value.messages)
                );
                consoleChecks.push({ stage, ...consoleRead.value });
                const consoleShot = await command('WebDriver:TakeScreenshot', {
                    full: true
                });
                fs.writeFileSync(
                    `${output}/${stage}-Console.png`,
                    Buffer.from(consoleShot.value, 'base64')
                );
            }
        });
    }
    if (requestedHookOrder)
        assert.equal(
            app.value.bootstrap?.owner,
            requestedHookOrder === 'ours-first'
                ? 'our-bootstrap'
                : 'existing-hook',
            'Requested hook order not achieved'
        );
    let pickerChecks;
    if (process.argv.includes('--picker'))
        pickerChecks = await verifyFirefoxPicker({ command, execute, output });
    let identityChecks;
    let lifecycleChecks;
    if (lifecycleMode)
        lifecycleChecks = await verifyFirefoxLifecycles({
            command,
            execute,
            showToolbox,
            toolbox,
            output
        });
    let valueChecks;
    if (valuesMode)
        valueChecks = await verifyFirefoxValues(command, execute, output);
    if (identityMode) {
        await command('Marionette:SetContext', { value: 'content' });
        await execute(
            `window.__r06Inspections=[];const pending=new Set();window.addEventListener('message',event=>{const rpc=event.data?.payload?.json;if(rpc?.m==='getComponentState')pending.add(rpc.i);if(rpc?.t==='s'&&pending.has(rpc.i)){window.__r06Inspections.push(rpc.r);pending.delete(rpc.i);}});return true;`
        );
        await command('Marionette:SetContext', { value: 'chrome' });
        await command('WebDriver:ExecuteAsyncScript', {
            script: `const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');const {gDevTools}=require('devtools/client/framework/devtools');gDevTools.showToolboxForTab(gBrowser.selectedTab).then(t=>{t.doc.querySelector('iframe[aria-label=React]').contentDocument.querySelector('browser').focus();done(true);});`,
            args: [],
            newSandbox: true
        });
        const keys = async (values) =>
            command('WebDriver:PerformActions', {
                actions: [
                    {
                        type: 'key',
                        id: 'identity-keys',
                        actions: values.flatMap((value) => [
                            { type: 'keyDown', value },
                            { type: 'keyUp', value }
                        ])
                    }
                ]
            });
        await keys(['\uE004', '\uE004', '\uE004', '\uE004', '\uE007']);
        await new Promise((resolve) => setTimeout(resolve, 500));
        await keys([
            '\uE004',
            '\uE004',
            '\uE004',
            '\uE004',
            '\uE004',
            ...'Row',
            '\uE004',
            '\uE004',
            '\uE011'
        ]);
        let selected;
        for (let i = 0; i < 30; i++) {
            await command('Marionette:SetContext', { value: 'chrome' });
            await keys(['\uE015']);
            await new Promise((resolve) => setTimeout(resolve, 150));
            await command('Marionette:SetContext', { value: 'content' });
            selected = (await execute('return window.__r06Inspections.at(-1);'))
                .value;
            if (
                selected?.sections?.some((section) =>
                    section.fields.some(
                        (field) => field.name === 'rowId' && field.value === 'b'
                    )
                )
            )
                break;
        }
        assert(
            selected?.sections?.some((section) =>
                section.fields.some(
                    (field) => field.name === 'rowId' && field.value === 'b'
                )
            ),
            'Native keyboard did not select row b'
        );
        const snapshots = [{ stage: 'selected', inspection: selected }];
        for (const [stage, selector] of [
            ['increment', '#increment-b'],
            ['reorder', '#reorder'],
            ['rename', '#rename']
        ]) {
            await execute(
                `document.querySelector(${JSON.stringify(selector)}).click();return true;`
            );
            await new Promise((resolve) => setTimeout(resolve, 500));
            const observed = (
                await execute(
                    'const rect=document.querySelector("[data-row=b]").getBoundingClientRect();return {inspection:window.__r06Inspections.at(-1),rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}};'
                )
            ).value;
            assert.equal(observed.inspection.componentId, selected.componentId);
            assert.deepEqual(observed.inspection.domRect, observed.rect);
            assert(
                observed.inspection.sections.some((section) =>
                    section.fields.some(
                        (field) =>
                            field.name.startsWith('Hook 0 (') &&
                            field.value === 1
                    )
                )
            );
            snapshots.push({ stage, ...observed });
        }
        identityChecks = { snapshots };
        await command('Marionette:SetContext', { value: 'chrome' });
        const shot = await command('WebDriver:TakeScreenshot', { full: true });
        fs.writeFileSync(
            `${output}/identity.png`,
            Buffer.from(shot.value, 'base64')
        );
    }
    let modelChecks;
    if (modelMode && nonReactMode) {
        assert.equal(app.value.renderers.length, 0);
    }
    if (modelMode) {
        await command('Marionette:SetContext', { value: 'content' });
        await execute(
            `window.__r05Traffic={inspections:[]};const pending=new Set();window.addEventListener('message',event=>{const rpc=event.data?.payload?.json;if(rpc?.m==='getComponentState')pending.add(rpc.i);if(rpc?.t==='s'&&pending.has(rpc.i)){window.__r05Traffic.inspections.push(rpc.r);pending.delete(rpc.i);}});return true;`
        );
        await command('Marionette:SetContext', { value: 'chrome' });
        await command('WebDriver:ExecuteAsyncScript', {
            script: `const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');const {gDevTools}=require('devtools/client/framework/devtools');gDevTools.showToolboxForTab(gBrowser.selectedTab).then(toolbox=>{const frame=toolbox.doc.querySelector('iframe[aria-label=React]');const browser=frame?.contentDocument?.querySelector('browser');browser.focus();done({focused:!!browser});});`,
            args: [],
            newSandbox: true
        });
        const keys = Array.from({ length: 4 }, () => [
            { type: 'keyDown', value: '\uE004' },
            { type: 'keyUp', value: '\uE004' }
        ]).flat();
        keys.push(
            { type: 'keyDown', value: '\uE007' },
            { type: 'keyUp', value: '\uE007' }
        );
        await command('WebDriver:PerformActions', {
            actions: [{ type: 'key', id: 'native-panel-keys', actions: keys }]
        });
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const modelShot = await command('WebDriver:TakeScreenshot', {
            full: true
        });
        fs.writeFileSync(
            `${output}/models-before.png`,
            Buffer.from(modelShot.value, 'base64')
        );
        await command('Marionette:SetContext', { value: 'content' });
        const before = await execute('return window.__r05Traffic;');
        if (!emptyMode && !nonReactMode)
            await execute(
                "document.getElementById('increment').click();return true;"
            );
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const after = await execute(
            'return {traffic:window.__r05Traffic,annotations:document.querySelectorAll("[data-react-devtools-source], [data-react-devtools-component-id]").length};'
        );
        modelChecks = { before, after };
        fs.writeFileSync(
            `${output}/model-observations.json`,
            JSON.stringify(modelChecks, null, 4)
        );
        const initial = before.value.inspections.at(-1);
        const latest = after.value.traffic.inspections.at(-1);
        if (emptyMode || nonReactMode) {
            assert.equal(before.value.inspections.length, 0);
            assert.equal(after.value.traffic.inspections.length, 0);
        } else {
            assert(
                initial?.sections
                    .find((section) => section.name === 'props')
                    ?.fields.some(
                        (field) =>
                            field.name === 'message' &&
                            field.value === 'R05 observed prop'
                    ),
                'Actual inspected prop missing'
            );
            assert.equal(
                initial.sections.find((section) => section.name === 'hooks')
                    ?.fields[0]?.value,
                0
            );
            assert.equal(
                latest?.sections.find((section) => section.name === 'hooks')
                    ?.fields[0]?.value,
                1
            );
            assert.equal(after.value.annotations, 0);
        }
        await command('Marionette:SetContext', { value: 'chrome' });
        const afterShot = await command('WebDriver:TakeScreenshot', {
            full: true
        });
        fs.writeFileSync(
            `${output}/models-after.png`,
            Buffer.from(afterShot.value, 'base64')
        );
    }
    const screenshot = await command('WebDriver:TakeScreenshot', {
        full: true
    });
    fs.writeFileSync(
        `${output}/native.png`,
        Buffer.from(screenshot.value, 'base64')
    );
    let updateChecks;
    if (updateMode) {
        assert(
            toolbox.value.panelBrowsingContextId,
            'Actual native extension context not found'
        );
        const stages = [];
        for (const [index, id] of [
            'increment',
            'burst',
            'toggle-child',
            'mount-secondary',
            'unmount-secondary',
            'mount-secondary'
        ].entries()) {
            await command('Marionette:SetContext', { value: 'content' });
            await execute(
                `const button=document.getElementById(${JSON.stringify(id)});if(!button||button.disabled)throw Error('Fixture action unavailable');button.click();return true;`
            );
            await new Promise((resolve) => setTimeout(resolve, 500));
            const observed = await execute(
                `return {url:location.href,counter:document.getElementById('counter').textContent,traffic:window.__r04Traffic};`
            );
            stages.push({ index, id, observed });
            const roots = [...observed.value.traffic.updates]
                .reverse()
                .find((event) => event.roots)?.roots;
            assert(roots, `No actual backend root update for ${id}`);
            assert(
                roots.every((root) => root.rendererId === 1),
                'Root renderer association lost'
            );
            if (index === 0) assert.equal(roots[0].commitCount, 1);
            if (index === 1) {
                assert.equal(roots[0].commitCount, 26);
                assert(
                    observed.value.traffic.updates.length -
                        stages[0].observed.value.traffic.updates.length <
                        25,
                    'Burst not coalesced'
                );
            }
            assert.equal(roots.length, index === 3 || index === 5 ? 2 : 1);
            if (index === 5) {
                const previous = [...stages[3].observed.value.traffic.updates]
                    .reverse()
                    .find((event) => event.roots).roots;
                assert.notEqual(
                    roots[1].id,
                    previous[1].id,
                    'Removed root identity reused'
                );
            }
            await command('Marionette:SetContext', { value: 'chrome' });
            const shot = await command('WebDriver:TakeScreenshot', {
                full: true
            });
            fs.writeFileSync(
                `${output}/updated-${index}-${id}.png`,
                Buffer.from(shot.value, 'base64')
            );
        }
        const closed = await command('WebDriver:ExecuteAsyncScript', {
            script: `const done=arguments[arguments.length-1];const {require}=ChromeUtils.importESModule('resource://devtools/shared/loader/Loader.sys.mjs');const {gDevTools}=require('devtools/client/framework/devtools');(async()=>{const t=await gDevTools.showToolboxForTab(gBrowser.selectedTab);await t.destroy();done({url:gBrowser.selectedBrowser.currentURI.spec});})().catch(error=>done({error:String(error)}));`,
            args: [],
            newSandbox: true
        });
        assert.equal(closed.value.url, url);
        await command('Marionette:SetContext', { value: 'content' });
        await new Promise((resolve) => setTimeout(resolve, 300));
        const beforeClosedCommit = await execute(
            'return window.__r04Traffic.updates.length;'
        );
        await execute("document.getElementById('burst').click();return true;");
        await new Promise((resolve) => setTimeout(resolve, 500));
        const paused = await execute(
            "return {counter:document.getElementById('counter').textContent,traffic:window.__r04Traffic};"
        );
        assert(
            paused.value.traffic.disconnects > 0,
            'Native disconnect signal missing'
        );
        assert.equal(
            paused.value.traffic.updates.length,
            beforeClosedCommit.value,
            'Disconnected producer still published'
        );
        await command('Marionette:SetContext', { value: 'chrome' });
        const reopened = await showToolbox();
        assert(
            reopened.value.panelBrowsingContextId,
            'Reopened native panel missing'
        );
        assert.notEqual(
            reopened.value.panelBrowsingContextId,
            toolbox.value.panelBrowsingContextId
        );
        await command('Marionette:SetContext', { value: 'content' });
        await execute(
            "document.getElementById('increment').click();return true;"
        );
        await new Promise((resolve) => setTimeout(resolve, 500));
        const resumed = await execute(
            "return {counter:document.getElementById('counter').textContent,traffic:window.__r04Traffic};"
        );
        assert.notEqual(
            resumed.value.traffic.updates.at(-1).streamId,
            stages[0].observed.value.traffic.updates[0].streamId
        );
        await command('Marionette:SetContext', { value: 'chrome' });
        const shot = await command('WebDriver:TakeScreenshot', { full: true });
        fs.writeFileSync(
            `${output}/reopened.png`,
            Buffer.from(shot.value, 'base64')
        );
        updateChecks = {
            stages,
            closed,
            beforeClosedCommit,
            paused,
            reopened,
            resumed
        };
        console.log(
            'Native Firefox update checks passed',
            JSON.stringify({
                stages: stages.length,
                beforeClosedCommit: beforeClosedCommit.value,
                pausedCounter: paused.value.counter,
                resumedCounter: resumed.value.counter
            })
        );
    }
    fs.writeFileSync(
        `${output}/result.json`,
        JSON.stringify(
            {
                session,
                artifact: {
                    version: JSON.parse(
                        fs.readFileSync(
                            new URL(
                                '../packages/devtools-firefox-extension/dist/manifest.json',
                                import.meta.url
                            )
                        )
                    ).version,
                    prepareSha256: createHash('sha256')
                        .update(
                            fs.readFileSync(
                                new URL(
                                    '../packages/devtools-firefox-extension/dist/prepare.js',
                                    import.meta.url
                                )
                            )
                        )
                        .digest('hex')
                },
                app,
                officialExtension,
                installationOrder,
                requestedHookOrder,
                coexistenceChecks,
                consoleChecks,
                toolbox,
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
    socket?.destroy();
    if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise((resolve) => child.once('exit', resolve));
        child.kill('SIGTERM');
        const forcedExit = setTimeout(() => child.kill('SIGKILL'), 5000);
        await exited;
        clearTimeout(forcedExit);
    }
}
