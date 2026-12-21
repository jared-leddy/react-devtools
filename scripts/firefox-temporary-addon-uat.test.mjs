import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import {
    createFirefoxUatInstructions,
    launchFirefoxUat,
    parseCli,
    resolveFirefoxExecutablePath,
    runCli,
    verifyFirefoxDist
} from './firefox-temporary-addon-uat.mjs';

test('parses Firefox UAT helper flags', () => {
    assert.deepEqual(
        parseCli([
            '--no-launch',
            '--firefox=/Applications/Firefox.app/Contents/MacOS/firefox',
            '--manifest',
            'dist/manifest.json',
            '--playground-url=http://localhost:9020/app-demo'
        ]),
        {
            firefox: '/Applications/Firefox.app/Contents/MacOS/firefox',
            launch: false,
            manifest: 'dist/manifest.json',
            playgroundUrl: 'http://localhost:9020/app-demo'
        }
    );
    assert.throws(() => parseCli(['--wat']), /unknown argument/);
});

test('resolves explicit Firefox path before environment and defaults', () => {
    assert.equal(
        resolveFirefoxExecutablePath({
            env: {
                FIREFOX_UAT_BROWSER: '/env/firefox'
            },
            exists: (path) => path === '/explicit/firefox',
            explicitPath: '/explicit/firefox'
        }),
        '/explicit/firefox'
    );
});

test('verifies required Firefox extension dist files', () => {
    const root = join(tmpdir(), `react-devtools-firefox-uat-${Date.now()}`);
    const dist = join(root, 'packages/devtools-firefox-extension/dist');
    const files = [
        'manifest.json',
        'background.js',
        'detector.js',
        'devtools-panel.html',
        'devtools.html',
        'devtools.js',
        'devtoolsPanel.js',
        'popup.html',
        'popup.js',
        'prepare.js',
        'prepare-loader.js',
        'proxy.js',
        'smoke.html',
        'smoke.js',
        'user-app.js'
    ];

    mkdirSync(dist, { recursive: true });

    for (const file of files) {
        writeFileSync(join(dist, file), file);
    }

    assert.deepEqual(verifyFirefoxDist({ cwd: root }).missing, []);
    assert.equal(verifyFirefoxDist({ cwd: root }).ok, true);
});

test('prints the Firefox UAT evidence checklist', () => {
    const instructions = createFirefoxUatInstructions({
        firefoxVersion: 'Mozilla Firefox 157.0b4',
        manifestPath:
            '/repo/packages/devtools-firefox-extension/dist/manifest.json',
        playgroundUrl: 'http://localhost:3000/app-demo'
    });

    assert.match(instructions, /Mozilla Firefox 157\.0b4/);
    assert.match(instructions, /Load Temporary Add-on/);
    assert.match(instructions, /state viewer updates/);
    assert.match(instructions, /panel reconnects/);
});

test('accepts each flag in both of its forms', () => {
    assert.deepEqual(
        parseCli([
            '--firefox',
            '/a',
            '--manifest=b.json',
            '--playground-url',
            'http://c'
        ]),
        {
            firefox: '/a',
            launch: true,
            manifest: 'b.json',
            playgroundUrl: 'http://c'
        }
    );
});

test('launches Firefox detached on the debugging and playground pages', () => {
    const calls = [];
    let released = false;
    launchFirefoxUat({
        firefoxExecutablePath: '/firefox',
        playgroundUrl: 'http://play',
        spawnProcess: (...args) => {
            calls.push(args);

            return { unref: () => (released = true) };
        }
    });

    assert.equal(calls[0][0], '/firefox');
    assert.equal(calls[0][1].at(-1), 'http://play');
    assert.equal(released, true);
});

test('the command line checks the build and prints the steps', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'firefox-uat-'));
    context.after(() => rmSync(root, { recursive: true }));
    const browser = join(root, 'firefox');
    writeFileSync(browser, '#!/bin/sh\necho "Mozilla Firefox 1.0"\n');
    chmodSync(browser, 0o755);
    const args = [`--firefox=${browser}`, '--manifest=dist/manifest.json'];
    const lines = [];
    const options = { cwd: root, stdout: (line) => lines.push(line) };

    assert.throws(
        () => runCli([...args, '--no-launch'], options),
        /missing required files/
    );

    mkdirSync(join(root, 'dist'));
    for (const file of verifyFirefoxDist({
        cwd: root,
        manifest: 'dist/manifest.json'
    }).missing)
        writeFileSync(join(root, 'dist', file), file);

    runCli([...args, '--no-launch'], options);
    assert.match(lines.join('\n'), /Mozilla Firefox 1\.0/);
    runCli(args, options);
    assert.equal(lines.at(-1), 'Firefox UAT surfaces launched.');

    const bad = spawnSync(
        process.execPath,
        ['scripts/firefox-temporary-addon-uat.mjs', '--wat'],
        { encoding: 'utf8' }
    );
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown argument/);
});
