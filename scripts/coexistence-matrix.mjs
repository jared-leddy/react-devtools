import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const output = path.resolve(process.argv[2] ?? 'artifacts/r10-native');
fs.mkdirSync(output, { recursive: true });
const chrome = process.env.REACT_DEVTOOLS_OFFICIAL_CHROME;
const firefox = process.env.REACT_DEVTOOLS_OFFICIAL_FIREFOX;
const firefoxHook = process.env.REACT_DEVTOOLS_HOOK_SOURCE;
assert(
    chrome && firefox && firefoxHook,
    'Provide both pinned official extensions and the extracted Firefox installer; see docs/recovery/r10/README.md'
);
const fixture = spawn(
    process.execPath,
    ['docs/recovery/r10/serve-fixture.mjs'],
    {
        env: { ...process.env, REACT_DEVTOOLS_FIXTURE_PORT: '9060' },
        stdio: 'ignore'
    }
);
const results = fs.existsSync(path.join(output, 'summary.json'))
    ? JSON.parse(fs.readFileSync(path.join(output, 'summary.json')))
    : [];
const browsers = process.env.REACT_DEVTOOLS_MATRIX_BROWSER
    ? [process.env.REACT_DEVTOOLS_MATRIX_BROWSER]
    : ['chrome', 'firefox'];
assert(
    browsers.every((b) => ['chrome', 'firefox'].includes(b)),
    'Unknown matrix browser'
);
try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
        try {
            ready = (await fetch('http://127.0.0.1:9060/development')).ok;
        } catch {
            /* Server is compiling the real React fixtures. */
        }
        if (ready) break;
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert(ready, 'R10 fixture did not start');
    const run = async (browser, mode, owner, control) => {
        const name = `${browser}-${mode}-${owner ?? control}`;
        console.log(`Running native ${name}`);
        const directory = path.join(output, name);
        const env = {
            ...process.env,
            REACT_DEVTOOLS_OFFICIAL_CHROME:
                browser === 'chrome' &&
                !['ours-only', 'neither', 'unknown'].includes(control)
                    ? chrome
                    : '',
            REACT_DEVTOOLS_OFFICIAL_FIREFOX:
                browser === 'firefox' && control !== 'ours-only' ? firefox : '',
            REACT_DEVTOOLS_INSTALL_ORDER:
                owner === 'official-first' ? 'official-first' : 'ours-first',
            REACT_DEVTOOLS_HOOK_ORDER: owner ?? '',
            REACT_DEVTOOLS_HOOK_SOURCE: firefoxHook,
            REACT_DEVTOOLS_OURS_ABSENT: ['official-only', 'neither'].includes(
                control
            )
                ? '1'
                : ''
        };
        const log = fs.openSync(path.join(output, `${name}.log`), 'w');
        const child = spawn(
            process.execPath,
            [
                `scripts/native-session-${browser}.mjs`,
                `http://127.0.0.1:9060/${mode}`,
                directory,
                control === 'unknown' ? '--unknown-hook' : '--coexistence'
            ],
            { env, stdio: ['ignore', log, log] }
        );
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            child.kill('SIGTERM');
        }, 180000);
        const code = await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('exit', resolve);
        });
        clearTimeout(timer);
        fs.closeSync(log);
        assert(
            !timedOut && code === 0,
            `${name} failed; inspect ${path.join(output, `${name}.log`)}`
        );
        const receipt = JSON.parse(
            fs.readFileSync(path.join(directory, 'result.json'))
        );
        if (receipt.errors) {
            if (control === 'unknown')
                assert(
                    receipt.errors.every((message) =>
                        message.startsWith(
                            'The installed version of React DevTools is too old'
                        )
                    ),
                    `${name}: unexpected app console error`
                );
            else
                assert.deepEqual(
                    receipt.errors,
                    [],
                    `${name}: app console errors`
                );
        }
        if (receipt.app?.value.errors)
            assert.deepEqual(
                receipt.app.value.errors,
                [],
                `${name}: app errors`
            );
        const previous = results.findIndex((result) => result.name === name);
        if (previous >= 0) results.splice(previous, 1);
        results.push({
            name,
            artifact: receipt.artifact,
            owner:
                receipt.coexistenceProbe?.hook.bootstrap?.owner ??
                receipt.app?.value.bootstrap?.owner,
            result: `${name}/result.json`
        });
        fs.writeFileSync(
            path.join(output, 'summary.json'),
            JSON.stringify(results, null, 2) + '\n'
        );
        console.log(`Passed native ${name}`);
    };
    for (const browser of browsers)
        for (const mode of ['development', 'production'])
            for (const owner of ['ours-first', 'official-first'])
                await run(browser, mode, owner);
    if (browsers.includes('chrome'))
        for (const control of [
            'ours-only',
            'official-only',
            'neither',
            'unknown'
        ])
            await run('chrome', 'development', undefined, control);
    if (browsers.includes('firefox'))
        await run('firefox', 'development', undefined, 'ours-only');
} finally {
    fixture.kill('SIGTERM');
}
