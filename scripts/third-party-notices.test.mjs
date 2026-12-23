import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
    buildNotices,
    collectIconSets,
    collectRuntimePackages,
    createNotices,
    resolvePackageDirectory
} from './third-party-notices.mjs';

function install(root, name, manifest, license) {
    const directory = join(root, 'node_modules', name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
        join(directory, 'package.json'),
        JSON.stringify({ name, ...manifest })
    );
    if (license) writeFileSync(join(directory, 'LICENSE'), license);

    return directory;
}

test('the closure of production dependencies is listed, workspace packages are not', () => {
    const root = mkdtempSync(join(tmpdir(), 'notices-'));
    const app = install(root, '@devtools/app', {
        dependencies: { '@devtools/lib': '*', left: '1' },
        version: '1.0.0'
    });
    install(root, '@devtools/lib', {
        dependencies: { right: '1' },
        version: '1.0.0'
    });
    install(root, 'left', { license: 'MIT', version: '1.2.3' }, 'left text');
    install(root, 'right', {
        license: { type: 'ISC' },
        optionalDependencies: { absent: '1' },
        version: '2.0.0'
    });

    assert.deepEqual(collectRuntimePackages(app), [
        { license: 'MIT', name: 'left', text: 'left text', version: '1.2.3' },
        { license: 'ISC', name: 'right', text: null, version: '2.0.0' }
    ]);
    assert.equal(resolvePackageDirectory('absent', app), null);
});

test('a missing required dependency is an error, not a silent gap', () => {
    const root = mkdtempSync(join(tmpdir(), 'notices-'));
    const app = install(root, 'app', {
        dependencies: { absent: '1' },
        version: '1.0.0'
    });

    assert.throws(
        () => collectRuntimePackages(app),
        /absent .* is not installed/
    );
});

test('the notice file names the Vue DevTools origin, icon sets and every package', () => {
    const text = createNotices({
        apacheText: 'APACHE TEXT',
        hookNotices: 'HOOK',
        iconSets: [
            {
                author: 'IBM',
                license: 'Apache-2.0',
                name: 'carbon',
                url: 'https://x.test'
            },
            { author: 'Someone', license: 'MIT', name: 'bx' }
        ],
        packages: [
            {
                license: 'MIT',
                name: 'left',
                text: 'left text',
                version: '1.0.0'
            },
            { license: 'ISC', name: 'right', text: null, version: '2.0.0' }
        ],
        vueDevToolsLicense: 'VUE LICENSE'
    });

    for (const expected of [
        'HOOK',
        'VUE LICENSE',
        'https://github.com/vuejs/devtools',
        '- carbon: IBM, Apache-2.0 (https://x.test)',
        '- bx: Someone, MIT',
        '----- left 1.0.0 (MIT) -----',
        'left text',
        'ships no license file',
        'APACHE TEXT'
    ]) {
        assert.ok(text.includes(expected), expected);
    }
});

test('the repository icon table maps to sets that declare a license', () => {
    const sets = collectIconSets();

    assert.ok(sets.length > 0);
    assert.ok(
        sets.every((set) => set.license),
        'every set declares a license'
    );
    assert.ok(
        sets.some((set) => set.name === 'material-symbols-light'),
        'the longer set name is not folded into material-symbols'
    );
});

test('the real notice file carries what the shipped bundles need', () => {
    const text = buildNotices({
        hookNotices: 'HOOK',
        packageRoot: 'packages/devtools-firefox-extension'
    });

    for (const expected of [
        '----- react ',
        '----- react-dom ',
        '----- @fontsource/roboto-mono ',
        'SIL OPEN FONT LICENSE',
        'Copyright (c) 2023 webfansplz',
        'CC-BY-4.0',
        'Apache License'
    ]) {
        assert.ok(text.includes(expected), expected);
    }
});

test('the package manifests and the repository license agree', () => {
    const license = readFileSync('LICENSE', 'utf8');

    assert.match(license, /^MIT License/);

    for (const file of [
        'package.json',
        'packages/devtools-chrome-extension/package.json',
        'packages/devtools-firefox-extension/package.json'
    ]) {
        assert.equal(
            JSON.parse(readFileSync(file, 'utf8')).license,
            'MIT',
            file
        );
    }
});
