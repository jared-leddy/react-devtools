import assert from 'node:assert/strict';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { tmpdir } from 'node:os';
import {
    addLicenses,
    createArtifactName,
    getExtensionTargets,
    listZipEntries,
    packageExtensions,
    parseCli,
    runCli,
    stageStoreBuild,
    updateExtensionVersions,
    validateVersion
} from './extension-release.mjs';

test('parses release helper commands and flags', () => {
    assert.deepEqual(
        parseCli([
            'prepare',
            '--version',
            '1.2.3',
            '--target=firefox',
            '--out-dir',
            'artifacts',
            '--dry-run'
        ]),
        {
            command: 'prepare',
            options: {
                dryRun: true,
                outDir: 'artifacts',
                skipBuild: false,
                target: 'firefox',
                version: '1.2.3'
            }
        }
    );
});

test('validates explicit extension targets and versions', () => {
    assert.deepEqual(getExtensionTargets('all'), ['chrome', 'firefox']);
    assert.deepEqual(getExtensionTargets('chrome'), ['chrome']);
    assert.doesNotThrow(() => validateVersion('1.2.3-beta.1'));
    assert.throws(() => getExtensionTargets('safari'), /unknown --target/);
    assert.throws(() => validateVersion('next'), /invalid --version/);
});

test('uses stable artifact names with target and version', () => {
    assert.equal(
        createArtifactName('firefox', '1.2.3'),
        'react-devtools-firefox-extension-v1.2.3.zip'
    );
});

test('dry-run version updates report changes without writing files', () => {
    const root = join(
        tmpdir(),
        `react-devtools-extension-release-${Date.now()}`
    );

    for (const target of ['chrome', 'firefox']) {
        const base = join(root, `packages/devtools-${target}-extension`);
        mkdirSync(join(base, 'public'), { recursive: true });
        writeFileSync(
            join(base, 'package.json'),
            JSON.stringify({ name: target, version: '0.0.1' }, null, 4) + '\n'
        );
        writeFileSync(
            join(base, 'public/manifest.json'),
            JSON.stringify({ version: '0.0.1' }, null, 4) + '\n'
        );
    }

    const messages = [];
    updateExtensionVersions({
        cwd: root,
        dryRun: true,
        stdout: (message) => messages.push(message),
        targets: ['chrome'],
        version: '0.0.2'
    });

    assert.equal(
        JSON.parse(
            readFileSync(
                join(root, 'packages/devtools-chrome-extension/package.json'),
                'utf8'
            )
        ).version,
        '0.0.1'
    );
    assert.equal(messages.length, 2);
    assert.match(messages[0], /would update/);
});

test('prepare dry-run package preview can use the requested release version', () => {
    const root = join(
        tmpdir(),
        `react-devtools-extension-package-${Date.now()}`
    );
    const base = join(root, 'packages/devtools-chrome-extension');
    mkdirSync(join(base, 'public'), { recursive: true });
    writeFileSync(
        join(base, 'package.json'),
        JSON.stringify({ name: '@devtools/chrome-extension', version: '0.0.1' })
    );
    writeFileSync(
        join(base, 'public/manifest.json'),
        JSON.stringify({ version: '0.0.1' })
    );

    const artifacts = packageExtensions({
        cwd: root,
        dryRun: true,
        stdout: () => undefined,
        targets: ['chrome'],
        versionOverride: '0.0.2'
    });

    assert.equal(artifacts[0].version, '0.0.2');
    assert.match(artifacts[0].path, /v0\.0\.2\.zip$/);
});

/** What each build emits: the files the extension loads, and the rest. */
const shipped = [
    'assets/client.js',
    'assets/style.css',
    'background.js',
    'detector.js',
    'devtools-panel.html',
    'devtools.html',
    'devtools.js',
    'devtoolsPanel.js',
    'icons/16.png',
    'manifest.json',
    'popups/enabled.html',
    'prepare.js',
    'proxy.js',
    'user-app.js'
];
const developmentOnly = [
    'assets/smoke-1a2b.css',
    'background.d.ts',
    'content/proxy.d.ts',
    'devtoolsPanel.js.map',
    'index.d.ts',
    'index.js',
    'smoke.html',
    'smoke.js'
];

test('refuses a store build that lacks a file it loads', () => {
    const root = join(tmpdir(), `release-missing-${Date.now()}`);
    const dist = join(root, 'dist');
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, 'manifest.json'), '{}');
    writeFileSync(
        join(dist, 'devtools-panel.html'),
        '<script src="/devtoolsPanel.js"></script>'
    );
    writeFileSync(join(dist, 'devtoolsPanel.js'), 'import"./index.js";');
    writeFileSync(join(dist, 'index.js'), '');

    assert.throws(
        () => stageStoreBuild(dist, join(root, 'staged')),
        /devtoolsPanel\.js -> index\.js/
    );
});

for (const target of ['chrome', 'firefox'])
    test(`packages only what ${target} loads, without the development key`, () => {
        const root = join(tmpdir(), `release-${target}-${Date.now()}`);
        const base = join(root, `packages/devtools-${target}-extension`);
        const dist = join(base, 'dist');
        const manifest = { key: 'development', name: 'x', version: '0.0.3' };
        mkdirSync(join(base, 'public'), { recursive: true });
        writeFileSync(
            join(base, 'package.json'),
            JSON.stringify({ name: target, version: '0.0.3' })
        );
        writeFileSync(
            join(base, 'public/manifest.json'),
            JSON.stringify(manifest)
        );
        for (const file of [...shipped, ...developmentOnly]) {
            mkdirSync(join(dist, file, '..'), { recursive: true });
            writeFileSync(
                join(dist, file),
                file === 'manifest.json'
                    ? JSON.stringify(manifest)
                    : `${file}\n`
            );
        }

        const [artifact] = packageExtensions({
            cwd: root,
            licenses: () => undefined,
            outDir: 'release-artifacts',
            skipBuild: true,
            stdout: () => undefined,
            targets: [target]
        });

        assert.equal(artifact.version, '0.0.3');
        assert.equal(existsSync(artifact.checksumPath), true);
        assert.deepEqual(
            listZipEntries(readFileSync(artifact.path)),
            shipped.slice().sort()
        );
        const staged = join(root, 'release-artifacts', target);
        assert.deepEqual(
            JSON.parse(readFileSync(join(staged, 'manifest.json'), 'utf8')),
            { name: 'x', version: '0.0.3' }
        );
        // The development build keeps its key.
        assert.equal(
            JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8')).key,
            'development'
        );
    });

test('fails chrome packaging when required build outputs are missing', () => {
    const root = join(
        tmpdir(),
        `react-devtools-extension-package-missing-${Date.now()}`
    );
    const base = join(root, 'packages/devtools-chrome-extension');

    mkdirSync(join(base, 'public'), { recursive: true });
    mkdirSync(join(base, 'dist'), { recursive: true });
    writeFileSync(
        join(base, 'package.json'),
        JSON.stringify({
            name: '@devtools/chrome-extension',
            version: '0.0.3'
        })
    );
    writeFileSync(
        join(base, 'public/manifest.json'),
        JSON.stringify({ version: '0.0.3' })
    );
    writeFileSync(join(base, 'dist/manifest.json'), '{}');

    assert.throws(
        () =>
            packageExtensions({
                cwd: root,
                skipBuild: true,
                stdout: () => undefined,
                targets: ['chrome']
            }),
        /missing required files: background\.js/
    );
});

test('fails firefox packaging when required build outputs are missing', () => {
    const root = join(
        tmpdir(),
        `react-devtools-extension-firefox-package-missing-${Date.now()}`
    );
    const base = join(root, 'packages/devtools-firefox-extension');

    mkdirSync(join(base, 'public'), { recursive: true });
    mkdirSync(join(base, 'dist'), { recursive: true });
    writeFileSync(
        join(base, 'package.json'),
        JSON.stringify({
            name: '@devtools/firefox-extension',
            version: '0.0.2'
        })
    );
    writeFileSync(
        join(base, 'public/manifest.json'),
        JSON.stringify({ version: '0.0.2' })
    );
    writeFileSync(join(base, 'dist/manifest.json'), '{}');

    assert.throws(
        () =>
            packageExtensions({
                cwd: root,
                skipBuild: true,
                stdout: () => undefined,
                targets: ['firefox']
            }),
        /missing required files: background\.js/
    );
});

test('each command runs from its command line', () => {
    const lines = [];
    const stdout = (line) => lines.push(line);

    runCli(['help'], { stdout });
    assert.match(lines.join('\n'), /Extension release helper/);

    for (const command of ['version', 'package', 'prepare']) {
        lines.length = 0;
        runCli(
            [
                command,
                '--version=9.9.9',
                '--target',
                'chrome',
                '--skip-build',
                '--dry-run'
            ],
            { stdout }
        );
        assert(lines.length > 0, `${command} reported nothing`);
    }

    assert.throws(() => runCli(['publish'], { stdout }), /unknown command/);
    assert.throws(() => runCli(['help', '--force']), /unknown argument/);
});

test('a store build carries the repository license and the full notices', () => {
    const staged = mkdtempSync(join(tmpdir(), 'staged-'));
    writeFileSync(join(staged, 'THIRD_PARTY_NOTICES.txt'), 'HOOK NOTICE\n');
    addLicenses({
        cwd: process.cwd(),
        packageRoot: 'packages/devtools-chrome-extension',
        staged
    });

    assert.equal(
        readFileSync(join(staged, 'LICENSE'), 'utf8'),
        readFileSync('LICENSE', 'utf8')
    );
    const notices = readFileSync(
        join(staged, 'THIRD_PARTY_NOTICES.txt'),
        'utf8'
    );
    assert.ok(notices.startsWith('HOOK NOTICE'));
    assert.ok(notices.includes('----- react-dom '));
});
