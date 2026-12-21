import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    chmodSync,
    existsSync,
    mkdtempSync,
    mkdirSync,
    readFileSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { listZipEntries } from './extension-release.mjs';
import {
    ACCEPTED_WARNINGS,
    buildSignArguments,
    checkSigningReadiness,
    createSourceArchive,
    DEVELOPMENT_ID,
    diffTrees,
    findNetworkAPIs,
    hashTree,
    judgeLint,
    listSourceFiles,
    missingCredentials,
    parseCli,
    readGeckoID,
    runCli
} from './firefox-release.mjs';

const ready = {
    browser_specific_settings: {
        gecko: {
            data_collection_permissions: { required: ['none'] },
            id: 'durable@example.test',
            strict_min_version: '128.0'
        }
    }
};

test('the manifest in the repository declares what the store asks for', () => {
    const manifest = JSON.parse(
        readFileSync(
            'packages/devtools-firefox-extension/public/manifest.json',
            'utf8'
        )
    );

    assert.equal(
        manifest.browser_specific_settings.gecko.strict_min_version,
        '128.0'
    );
    assert.deepEqual(
        manifest.browser_specific_settings.gecko.data_collection_permissions,
        { required: ['none'] }
    );
    assert.equal(readGeckoID(manifest), DEVELOPMENT_ID);
});

test('a manifest with the development ID is not ready to sign', () => {
    const [problem] = checkSigningReadiness({
        browser_specific_settings: {
            gecko: {
                ...ready.browser_specific_settings.gecko,
                id: DEVELOPMENT_ID
            }
        }
    });

    assert.match(problem, /development ID/);
    assert.deepEqual(checkSigningReadiness(ready), []);
});

test('a manifest missing its identity or declarations lists each gap', () => {
    assert.equal(checkSigningReadiness({}).length, 3);
    assert.equal(readGeckoID({}), null);
});

test('only warnings that were read and accepted pass the linter gate', () => {
    const accepted = ACCEPTED_WARNINGS[2];
    const verdict = judgeLint({
        errors: [{ code: 'MANIFEST_FIELD_INVALID' }],
        warnings: [
            { code: accepted.code, file: accepted.file },
            { code: accepted.code, file: 'other.js' },
            {
                code: 'MISSING_DATA_COLLECTION_PERMISSIONS',
                file: 'manifest.json'
            }
        ]
    });

    assert.equal(verdict.blocking.length, 1);
    assert.deepEqual(
        verdict.unaccepted.map((message) => message.file),
        ['other.js', 'manifest.json']
    );
});

test('signing arguments name the channel and carry no credentials', () => {
    assert.deepEqual(
        buildSignArguments({
            artifactsDir: 'out',
            channel: 'unlisted',
            metadataFile: 'meta.json',
            sourceArchive: 'source.zip',
            sourceDir: 'dist'
        }),
        [
            'sign',
            '--source-dir=dist',
            '--artifacts-dir=out',
            '--channel=unlisted',
            '--upload-source-code=source.zip',
            '--amo-metadata=meta.json'
        ]
    );
    assert.deepEqual(
        buildSignArguments({
            artifactsDir: 'a',
            channel: 'listed',
            sourceDir: 'b'
        }),
        ['sign', '--source-dir=b', '--artifacts-dir=a', '--channel=listed']
    );
    assert.throws(
        () =>
            buildSignArguments({
                artifactsDir: 'a',
                channel: 'beta',
                sourceDir: 'b'
            }),
        /listed or unlisted/
    );
});

test('credentials are reported by name when missing', () => {
    assert.deepEqual(missingCredentials({}), [
        'WEB_EXT_API_KEY',
        'WEB_EXT_API_SECRET'
    ]);
    assert.deepEqual(
        missingCredentials({ WEB_EXT_API_KEY: 'k', WEB_EXT_API_SECRET: 's' }),
        []
    );
});

test('the source archive holds tracked files and the lockfile, and needs the lockfile', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'source-'));
    mkdirSync(join(cwd, 'src'));
    writeFileSync(join(cwd, 'src/a.ts'), 'a');
    writeFileSync(join(cwd, 'package.json'), '{}');
    const run = () => 'src/a.ts\0package.json\0gone.ts\0';

    assert.throws(
        () => listSourceFiles(cwd, run),
        /package-lock\.json is missing/
    );
    writeFileSync(join(cwd, 'package-lock.json'), '{}');
    assert.deepEqual(listSourceFiles(cwd, run), [
        'package-lock.json',
        'package.json',
        'src/a.ts'
    ]);

    const outFile = join(cwd, 'out/source.zip');
    assert.equal(createSourceArchive({ cwd, outFile, run }), 3);
    assert.deepEqual(listZipEntries(readFileSync(outFile)), [
        'package-lock.json',
        'package.json',
        'src/a.ts'
    ]);
});

test('a rebuild is compared file by file', () => {
    const directory = mkdtempSync(join(tmpdir(), 'tree-'));
    mkdirSync(join(directory, 'assets'));
    writeFileSync(join(directory, 'a.js'), '1');
    writeFileSync(join(directory, 'assets/b.js'), '2');
    const hashes = hashTree(directory);

    assert.deepEqual(Object.keys(hashes), ['a.js', 'assets/b.js']);
    assert.deepEqual(diffTrees(hashes, hashes), []);
    assert.deepEqual(diffTrees(hashes, { 'a.js': 'x', 'c.js': 'y' }), [
        'a.js: contents differ',
        'assets/b.js: missing from the rebuild',
        'c.js: only in the rebuild'
    ]);
});

test('the command line parses options and rejects unknown ones', () => {
    assert.deepEqual(
        parseCli([
            'sign',
            '--channel=listed',
            '--metadata=m.json',
            '--source-archive=s.zip',
            '--verify'
        ]),
        {
            command: 'sign',
            options: {
                channel: 'listed',
                metadata: 'm.json',
                sourceArchive: 's.zip',
                verify: true
            }
        }
    );
    assert.throws(() => parseCli(['lint', '--bogus']), /unknown option/);
    assert.doesNotThrow(() => runCli(['help']));
});

test('signing refuses before it contacts anyone while the ID is a placeholder', () => {
    assert.throws(
        () => runCli(['sign', '--channel=unlisted']),
        /not ready to sign/
    );
});

test('the manifest keeps connections to the extension itself', () => {
    const manifest = JSON.parse(
        readFileSync(
            'packages/devtools-firefox-extension/public/manifest.json',
            'utf8'
        )
    );

    assert.match(manifest.content_security_policy, /connect-src 'self'/);
    assert.equal(manifest.permissions, undefined);
    assert.equal(manifest.host_permissions, undefined);
});

test('a build that can send data off the device is reported', () => {
    const directory = mkdtempSync(join(tmpdir(), 'build-'));
    mkdirSync(join(directory, 'assets'));
    writeFileSync(
        join(directory, 'a.js'),
        'new XMLHttpRequest(); navigator.sendBeacon(x)'
    );
    writeFileSync(
        join(directory, 'assets/modulepreload-polyfill-1.js'),
        'fetch(link.href)'
    );
    writeFileSync(join(directory, 'assets/other.js'), 'fetch(url)');

    assert.deepEqual(findNetworkAPIs(directory), [
        'a.js: XMLHttpRequest',
        'a.js: sendBeacon',
        'assets/other.js: fetch('
    ]);
});

/** A checkout with a fake linter and a fake web-ext that record their use. */
function fakeCheckout({ lintOutput, manifest }) {
    const cwd = mkdtempSync(join(tmpdir(), 'checkout-'));
    mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true });
    mkdirSync(join(cwd, 'dist/extensions/firefox'), { recursive: true });
    mkdirSync(join(cwd, 'packages/devtools-firefox-extension/public'), {
        recursive: true
    });
    writeFileSync(join(cwd, 'dist/extensions/firefox/a.js'), 'ok');
    writeFileSync(
        join(cwd, 'packages/devtools-firefox-extension/public/manifest.json'),
        JSON.stringify(manifest)
    );
    writeFileSync(
        join(cwd, 'packages/devtools-firefox-extension/package.json'),
        JSON.stringify({ version: '1.2.3' })
    );
    writeFileSync(join(cwd, 'package-lock.json'), '{}');
    writeFileSync(
        join(cwd, 'node_modules/.bin/addons-linter'),
        `#!/bin/sh\necho '${JSON.stringify(lintOutput)}'\n`
    );
    writeFileSync(
        join(cwd, 'node_modules/.bin/web-ext'),
        `#!/bin/sh\necho "$@" > "${join(cwd, 'web-ext.args')}"\n`
    );
    chmodSync(join(cwd, 'node_modules/.bin/addons-linter'), 0o755);
    chmodSync(join(cwd, 'node_modules/.bin/web-ext'), 0o755);

    return cwd;
}

test('the lint command passes clean output and fails on an error', () => {
    const clean = fakeCheckout({
        lintOutput: { errors: [], warnings: [] },
        manifest: ready
    });
    assert.doesNotThrow(() => runCli(['lint'], clean));

    const broken = fakeCheckout({
        lintOutput: {
            errors: [{ code: 'BAD', file: 'a.js', line: 1, message: 'bad' }],
            warnings: []
        },
        manifest: ready
    });
    assert.throws(() => runCli(['lint'], broken), /linter found problems/);
});

test('the lint command fails on a network API in the build', () => {
    const cwd = fakeCheckout({
        lintOutput: { errors: [], warnings: [] },
        manifest: ready
    });
    writeFileSync(join(cwd, 'dist/extensions/firefox/a.js'), 'sendBeacon(x)');

    assert.throws(() => runCli(['lint'], cwd), /no data collection/);
});

test('the sign command passes the arguments to web-ext once it is ready', () => {
    const cwd = fakeCheckout({
        lintOutput: { errors: [], warnings: [] },
        manifest: ready
    });
    const saved = { ...process.env };
    process.env.WEB_EXT_API_KEY = 'key';
    process.env.WEB_EXT_API_SECRET = 'secret';

    try {
        runCli(['sign', '--channel=unlisted', '--source-archive=s.zip'], cwd);
    } finally {
        process.env.WEB_EXT_API_KEY = saved.WEB_EXT_API_KEY;
        process.env.WEB_EXT_API_SECRET = saved.WEB_EXT_API_SECRET;
        if (saved.WEB_EXT_API_KEY === undefined) {
            delete process.env.WEB_EXT_API_KEY;
            delete process.env.WEB_EXT_API_SECRET;
        }
    }

    assert.match(
        readFileSync(join(cwd, 'web-ext.args'), 'utf8'),
        /sign --source-dir=.*dist\/extensions\/firefox --artifacts-dir=.*dist\/signed --channel=unlisted --upload-source-code=s\.zip/
    );
});

test('the source command writes the archive for the package version', () => {
    const cwd = fakeCheckout({
        lintOutput: { errors: [], warnings: [] },
        manifest: ready
    });
    execFileSync('git', ['init', '-q'], { cwd });
    execFileSync('git', ['add', 'package-lock.json', 'dist'], {
        cwd,
        env: { ...process.env, GIT_INDEX_FILE: join(cwd, '.git/index') }
    });
    runCli(['source'], cwd);

    assert.ok(
        existsSync(
            join(
                cwd,
                'dist/extensions/react-devtools-firefox-source-v1.2.3.zip'
            )
        )
    );
});
