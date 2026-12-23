/**
 * What ships must show the inspected application and nothing else: no fixture
 * from the test suites and no invented runtime fact. Needs `npx turbo build`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const shipped = [
    'packages/devtools-client/dist/library',
    'packages/devtools-client/dist/standalone',
    'packages/devtools-overlay/dist',
    'packages/devtools-chrome-extension/dist',
    'packages/devtools-firefox-extension/dist'
];

const sources = [
    'packages/devtools-client/src',
    'packages/devtools-core/src',
    'packages/devtools-kit/src',
    'packages/devtools-overlay/src',
    'packages/devtools-chrome-extension/src',
    'packages/devtools-firefox-extension/src'
];

/** Names that only the test applications declare. */
const fixtureNames = ['ClassCounter', 'HookCounter', 'PanelApp', 'PickTarget'];
/** Data the pre-port panel made up. */
const inventions =
    /ComponentGroup|ComponentLeaf|synthetic-root|12\.4 ms|18\.3\.1['"]|root:app/;
/** Ways of guessing at a component tree instead of asking the session. */
const guesses =
    /window\.parent\.document|generateSyntheticComponentTree|useLiveParentComponentTree/;

function files(directory) {
    return fs
        .readdirSync(directory, { withFileTypes: true })
        .flatMap((entry) => {
            const file = path.join(directory, entry.name);

            return entry.isDirectory()
                ? files(file)
                : /\.(css|html|js|json|jsx|mjs|ts|tsx)$/.test(entry.name)
                  ? [file]
                  : [];
        });
}

/** Every file under a directory that matches any of the patterns. */
function matching(directory, ...patterns) {
    const found = files(directory);
    assert(found.length > 0, `Nothing to check in ${directory}`);

    return found.filter((file) => {
        const text = fs.readFileSync(file, 'utf8');

        return patterns.some((pattern) => pattern.test(text));
    });
}

const fixture = new RegExp(`\\b(${fixtureNames.join('|')})\\b`);

test('shipped builds hold no test fixture and no invented data', () => {
    for (const directory of shipped)
        assert.deepEqual(matching(directory, fixture, inventions), []);
});

test('product source neither invents data nor guesses at the tree', () => {
    for (const directory of sources)
        assert.deepEqual(matching(directory, inventions, guesses), []);
});

test('the extension panels ship their own fonts', () => {
    for (const browser of ['chrome', 'firefox']) {
        const assets = `packages/devtools-${browser}-extension/dist/assets`;
        const names = fs.readdirSync(assets);
        for (const font of ['dm-mono', 'dm-sans', 'roboto-mono'])
            assert(
                names.some((name) => name.startsWith(`${font}-`)),
                `${browser}: ${font} is not in the build`
            );
        assert.notDeepEqual(matching(assets, /@font-face/), []);
    }
});

test('the listed fixture names are still the fixtures', () => {
    const text = files('fixtures/matrix')
        .map((file) => fs.readFileSync(file, 'utf8'))
        .join('\n');
    for (const name of fixtureNames)
        assert.match(text, new RegExp(`(function|class) ${name}\\b`));
});

test('a planted leak is found', (context) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'model-guards-'));
    context.after(() => fs.rmSync(directory, { recursive: true }));
    fs.mkdirSync(path.join(directory, 'assets'));
    const planted = path.join(directory, 'assets', 'panel.js');
    fs.writeFileSync(planted, 'render("HookCounter")');

    assert.deepEqual(matching(directory, fixture, inventions), [planted]);
});
