/**
 * Runs the real-app fixture matrix against the built extension page scripts.
 *
 * Each page gets the scripts the extension puts in the page's main world
 * (`prepare.js`, then `user-app.js`) before anything else runs, and the script
 * talks to that backend the way the extension's proxy does. It does not load
 * the extension or its panel; that is R29 and R30.
 *
 * Needs `npx turbo build` first. Usage:
 *   node scripts/fixtures/verify.mjs [results.json]
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = `${root}packages/devtools-chrome-extension/dist/`;
const reactPort = 9070;
const nextPort = 9071;
const react = `http://127.0.0.1:${reactPort}`;
const next = `http://127.0.0.1:${nextPort}`;
const results = [];
const servers = [];

function start(command, args, options) {
    const server = spawn(command, args, { stdio: 'ignore', ...options });
    servers.push(server);
}

async function ready(url) {
    for (let attempt = 0; attempt < 240; attempt++) {
        try {
            if ((await globalThis.fetch(url)).ok) return;
        } catch {
            /* still starting */
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`${url} did not start`);
}

/** Runs in the page: one request to the page backend over the proxy channel. */
function rpc([method, argument]) {
    const event = '__react-devtools-extension-rpc__';
    const view = globalThis;
    view.__matrixRequest = (view.__matrixRequest ?? 0) + 1;
    const id = `matrix:${view.__matrixRequest}`;

    return new Promise((resolve, reject) => {
        const finish = (settle, value) => {
            view.clearTimeout(timer);
            view.removeEventListener('message', listen);
            settle(value);
        };
        const listen = (message) => {
            const data = message.data;
            if (
                data?.source !== 'react-devtools:server-to-proxy' ||
                data.event !== event
            )
                return;
            const reply = data.payload?.json;
            if (reply?.t !== 's' || reply.i !== id) return;
            if (reply.e)
                finish(reject, new Error(reply.e.message ?? String(reply.e)));
            else finish(resolve, reply.r);
        };
        const timer = view.setTimeout(
            () => finish(reject, new Error(`${method} timed out`)),
            5000
        );
        view.addEventListener('message', listen);
        view.postMessage(
            {
                event,
                payload: {
                    json: { a: [argument], i: id, m: method, t: 'q' }
                },
                source: 'react-devtools:proxy-to-server'
            },
            '*'
        );
    });
}

const call = (page, method, argument) => page.evaluate(rpc, [method, argument]);

/** Connects until `accept` likes the tree, which arrives after the first commit. */
async function connect(page, accept) {
    let state;
    for (let attempt = 0; attempt < 40; attempt++) {
        state = (await call(page, 'handshake', { clientId: 'matrix' })).state;
        if (accept(state)) return state;
        await page.waitForTimeout(250);
    }
    assert.fail(
        `tree never settled: ${state.components.map((c) => c.displayName).join(', ')}`
    );
}

const names = (state) => state.components.map((node) => node.displayName);
const has =
    (...expected) =>
    (state) =>
        expected.every((name) => names(state).includes(name));

/** The serialized inspector values of one component, as text. */
async function valuesOf(page, state, name) {
    const node = state.components.find((item) => item.displayName === name);
    assert(node, `${name} is in the tree`);
    const response = await call(page, 'getComponentState', {
        componentId: node.id,
        rootId: node.rootId
    });

    return JSON.stringify(response?.sections ?? []);
}

async function expectValue(page, state, name, pattern) {
    let values = '';
    for (let attempt = 0; attempt < 20; attempt++) {
        values = await valuesOf(page, state, name);
        if (pattern.test(values)) return;
        await page.waitForTimeout(250);
    }
    assert.fail(`${name} values ${values} do not match ${pattern}`);
}

const shapes = [
    'MatrixApp',
    'HookCounter',
    'ClassCounter',
    'MemoBadge',
    'ForwardField',
    'LazyPanel',
    'PortalContent',
    'SecondRootWidget'
];

async function checkShapes(page) {
    const state = await connect(page, has(...shapes));
    assert.equal(state.roots.length, 2, 'two React roots');
    await expectValue(page, state, 'HookCounter', /"Hook count"/);
    await expectValue(page, state, 'HookCounter', /[:[]7[,}\]]/);
    await expectValue(page, state, 'HookCounter', /dark/);
    await expectValue(page, state, 'ClassCounter', /total.*11/);
    await expectValue(page, state, 'SecondRootWidget', /second root/);
    await page.click('#increment');
    await expectValue(page, state, 'HookCounter', /[:[]8[,}\]]/);

    return `${state.components.length} nodes, 2 roots`;
}

async function checkNext(page, component, initial) {
    const state = await connect(page, has(component));
    await expectValue(
        page,
        state,
        component,
        new RegExp(`[:[]${initial}[,}\\]]`)
    );
    await page.click('#increment');
    await expectValue(
        page,
        state,
        component,
        new RegExp(`[:[]${initial + 1}[,}\\]]`)
    );

    return `${component} read and followed ${initial} to ${initial + 1}`;
}

async function checkStores(page) {
    await connect(page, has('CartSummary'));
    const inspectorId = 'nekuta-stores';
    let tree;
    for (let attempt = 0; attempt < 20; attempt++) {
        tree = await call(page, 'sendInspectorTree', { inspectorId });
        if (tree.rootNodes.length) break;
        await page.waitForTimeout(250);
    }
    assert.deepEqual(
        tree.rootNodes.map((node) => node.id),
        ['cart']
    );
    const request = { inspectorId, nodeId: 'cart' };
    const read = await call(page, 'sendInspectorState', request);
    assert.match(JSON.stringify(read.state), /"items".*3/);
    const edit = await call(page, 'editInspectorState', {
        ...request,
        path: ['state', 0, 'value'],
        state: { value: 5 },
        type: 'State'
    });
    assert(edit.ok !== false, `edit failed: ${edit.error}`);
    await page.waitForFunction(
        () =>
            globalThis.document.querySelector('#items').textContent ===
            'Items: 5'
    );

    return 'cart store listed, read and edited from 3 to 5';
}

const fixtures = [
    {
        name: 'react-development',
        url: `${react}/react-development`,
        run: checkShapes
    },
    {
        name: 'react-production',
        url: `${react}/react-production`,
        run: checkShapes
    },
    {
        name: 'react-production-mangled',
        url: `${react}/react-production-mangled`,
        async run(page) {
            const state = await connect(
                page,
                (value) => value.components.length > 5
            );
            assert(
                !names(state).includes('HookCounter'),
                'minified builds lose names'
            );
            assert.equal(state.roots.length, 2);
            const counter = [];
            for (const node of state.components)
                counter.push(await valuesOf(page, state, node.displayName));
            assert(
                counter.some((values) => values.includes('Hook count')),
                'props are still readable'
            );

            return `${state.components.length} nodes, names mangled, values readable`;
        }
    },
    {
        name: 'csp',
        url: `${react}/csp`,
        async run(page) {
            const result = await checkShapes(page);
            assert.deepEqual(
                await page.evaluate(() => globalThis.__matrixViolations),
                []
            );

            return `${result}, no CSP violations`;
        }
    },
    {
        name: 'stores',
        url: `${react}/stores`,
        run: checkStores
    },
    {
        name: 'no-react',
        url: `${react}/no-react`,
        async run(page) {
            const state = await connect(page, () => true);
            assert.deepEqual([state.components, state.roots], [[], []]);

            return 'connected with no roots and no components';
        }
    },
    {
        name: 'empty-root',
        url: `${react}/empty-root`,
        async run(page) {
            await page.waitForTimeout(500);
            const state = await connect(page, () => true);
            assert.deepEqual(state.components, []);

            return `no components, ${state.roots.length} root(s)`;
        }
    },
    {
        name: 'incompatible-hook',
        url: `${react}/incompatible-hook`,
        // Another hook that got there first and cannot describe Fiber.
        before: () => {
            globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
                supportsFiber: false
            };
        },
        async run(page) {
            await assert.rejects(
                call(page, 'handshake', { clientId: 'matrix' }),
                /incompatible/i
            );
            await page.click('#increment');
            assert.match(await page.textContent('#root'), /Hook count: 8/);

            return 'handshake refused, app unaffected';
        }
    },
    {
        name: 'next-app-router',
        url: `${next}/`,
        run: (page) => checkNext(page, 'NextAppCounter', 21)
    },
    {
        name: 'next-pages-router',
        url: `${next}/pages-router`,
        run: (page) => checkNext(page, 'NextPagesCounter', 31)
    }
];

let browser;
try {
    start(
        process.execPath,
        [`${root}fixtures/matrix/serve.mjs`, `${reactPort}`],
        {
            cwd: root
        }
    );
    start(
        process.execPath,
        [
            `${root}node_modules/next/dist/bin/next`,
            'dev',
            '--port',
            `${nextPort}`
        ],
        { cwd: `${root}fixtures/matrix/next` }
    );
    await ready(`${react}/no-react`);
    await ready(`${next}/`);
    await ready(`${next}/pages-router`);
    browser = await chromium.launch();
    for (const fixture of fixtures) {
        const context = await browser.newContext();
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(() => {
            globalThis.__matrixViolations = [];
            globalThis.addEventListener('securitypolicyviolation', (event) =>
                globalThis.__matrixViolations.push(event.violatedDirective)
            );
        });
        if (fixture.before) await page.addInitScript(fixture.before);
        await page.addInitScript({ path: `${dist}prepare.js` });
        await page.addInitScript({ path: `${dist}user-app.js` });
        try {
            await page.goto(fixture.url, { waitUntil: 'load' });
            const detail = await fixture.run(page);
            assert.deepEqual(errors, [], 'no page errors');
            results.push({ fixture: fixture.name, ok: true, detail });
        } catch (error) {
            results.push({
                fixture: fixture.name,
                ok: false,
                detail: error.message
            });
        }
        await context.close();
        console.log(
            `${results.at(-1).ok ? 'ok  ' : 'FAIL'} ${fixture.name}: ${results.at(-1).detail}`
        );
    }
} finally {
    await browser?.close();
    for (const server of servers) server.kill();
}
if (process.argv[2])
    writeFileSync(
        process.argv[2],
        `${JSON.stringify({ browser: 'chromium', results }, null, 4)}\n`
    );
process.exit(results.every((result) => result.ok) ? 0 : 1);
