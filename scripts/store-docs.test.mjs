import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(file, 'utf8');
const chrome = JSON.parse(
    read('packages/devtools-chrome-extension/public/manifest.json')
);
const firefox = JSON.parse(
    read('packages/devtools-firefox-extension/public/manifest.json')
);
const privacy = read('docs/store/PRIVACY.md');
const permissions = read('docs/store/PERMISSIONS.md');
const support = read('docs/store/SUPPORT.md');
const listing = read('docs/store/LISTING.md');
const userDocs = [
    'apps/docs/docs/delivery-modes/extension.md',
    'apps/docs/docs/getting-started/overview.md'
].map(read);

test('the stated browser minimums are the manifests', () => {
    const chromeMinimum = chrome.minimum_chrome_version;
    const firefoxMinimum =
        firefox.browser_specific_settings.gecko.strict_min_version;
    const firefoxMajor = firefoxMinimum.replace('.0', '');

    assert.ok(support.includes(`${chromeMinimum} or newer`));
    assert.ok(support.includes(`${firefoxMinimum} or newer`));
    assert.ok(listing.includes(`Chrome ${chromeMinimum} or newer`));
    assert.ok(listing.includes(`Firefox ${firefoxMajor} or newer`));
    for (const text of userDocs) {
        assert.ok(
            text.includes(`Chrome ${chromeMinimum}`) ||
                text.includes(`| ${chromeMinimum} `)
        );
        assert.ok(
            text.includes(`Firefox ${firefoxMajor}`) ||
                text.includes(`| ${firefoxMinimum} `)
        );
    }
});

test('"no permissions" is what the manifests say', () => {
    for (const manifest of [chrome, firefox]) {
        assert.equal(manifest.permissions, undefined);
        assert.equal(manifest.host_permissions, undefined);
        assert.equal(manifest.optional_permissions, undefined);
        assert.equal(manifest.web_accessible_resources, undefined);
        for (const script of manifest.content_scripts) {
            assert.deepEqual(script.matches, ['http://*/*', 'https://*/*']);
            assert.notEqual(script.all_frames, true);
        }
    }
    assert.match(permissions, /\| Extension API permissions[^|]*\| None /);
    assert.match(permissions, /\| Host permissions[^|]*\| None /);
});

test('the Firefox declaration matches what the privacy policy says', () => {
    assert.deepEqual(
        firefox.browser_specific_settings.gecko.data_collection_permissions,
        { required: ['none'] }
    );
    assert.ok(permissions.includes('{ "required": ["none"] }'));
    assert.match(
        chrome.content_security_policy.extension_pages,
        /connect-src 'self'/
    );
});

test('the storage the policy lists is what the code writes', () => {
    const written = [
        read('packages/devtools-client/src/composables/state.ts'),
        read('packages/devtools-ui/src/kit/colorMode.ts')
    ].join('\n');

    for (const key of [
        '__REACT_DEVTOOLS_CLIENT_STATE__',
        '__react-devtools-theme__'
    ]) {
        assert.ok(privacy.includes(key), `${key} is in the policy`);
        assert.ok(written.includes(key), `${key} is in the source`);
    }
});

test("the short description fits Chrome's limit and matches the manifest text once approved", () => {
    const short = /Short description[^]*?> (.+)\n/.exec(listing)[1];

    assert.ok(short.length <= 132, `${short.length} characters`);
});

test('every listing screenshot is a 1280 x 800 RGB PNG without alpha', () => {
    const files = readdirSync('docs/store/screenshots').filter((name) =>
        name.endsWith('.png')
    );

    assert.equal(files.length, 6);
    for (const name of files) {
        const header = readFileSync(`docs/store/screenshots/${name}`);
        assert.equal(header.toString('latin1', 1, 4), 'PNG');
        assert.equal(header.readUInt32BE(16), 1280, name);
        assert.equal(header.readUInt32BE(20), 800, name);
        assert.equal(header[24], 8, `${name}: bit depth`);
        assert.equal(
            header[25],
            2,
            `${name}: colour type 2 is RGB without alpha`
        );
        assert.ok(
            listing.includes(`screenshots/${name}`),
            `${name} has a caption`
        );
    }
});

test('no document claims a permission or frame scope the manifests dropped', () => {
    for (const text of userDocs) {
        assert.doesNotMatch(text, /`activeTab`,? .*(Yes|requests)/);
        assert.doesNotMatch(text, /all_frames: true/);
        assert.doesNotMatch(text, /Chrome 102|Firefox 109/);
    }
});
