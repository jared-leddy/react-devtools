import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { findExternalRequests } from './check-no-external-requests.mjs';

test('flags remote CSS imports, fonts and fetches', () => {
    assert.equal(
        findExternalRequests('a.css', '@import url("https://x.test/a.css");')
            .length > 0,
        true
    );
    assert.equal(
        findExternalRequests(
            'a.css',
            'src:url(https://fonts.gstatic.com/a.woff2)'
        ).length > 0,
        true
    );
    assert.equal(
        findExternalRequests(
            'a.js',
            'fetch("https://api.iconify.design/a.svg")'
        ).length > 0,
        true
    );
    assert.equal(
        findExternalRequests('a.html', '<link href="https://x.test/a.css">')
            .length,
        1
    );
});

test('allows namespaces, links and local assets', () => {
    assert.deepEqual(
        findExternalRequests(
            'a.js',
            'const ns="http://www.w3.org/2000/svg"; "https://react.dev/errors"'
        ),
        []
    );
    assert.deepEqual(
        findExternalRequests('a.css', 'src:url(./font.woff2)'),
        []
    );
    assert.deepEqual(
        findExternalRequests('a.html', '<script src="./a.js"></script>'),
        []
    );
});

test('the command line fails on a remote request and names it', (context) => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'external-'));
    context.after(() => rmSync(directory, { recursive: true }));
    mkdirSync(path.join(directory, 'assets'));
    const file = path.join(directory, 'assets', 'a.js');
    const run = (...args) =>
        spawnSync(
            process.execPath,
            ['scripts/check-no-external-requests.mjs', ...args],
            { encoding: 'utf8' }
        );

    writeFileSync(file, 'fetch("./local.json")');
    assert.equal(run(directory).status, 0);

    writeFileSync(file, 'fetch("https://x.test/a.json")');
    const failed = run(directory);
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /fetch of a remote URL/);

    assert.notEqual(run().status, 0);
});
