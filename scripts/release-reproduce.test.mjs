import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { listZipEntries } from './extension-release.mjs';
import {
    checkChangelog,
    createSourceArchive,
    diffTrees,
    hashTree,
    listSourceFiles,
    parseChecksums,
    problemsBefore,
    reproduce
} from './release-reproduce.mjs';

test('the source archive holds the tracked files and requires the lockfile among them', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'source-'));
    mkdirSync(join(cwd, 'src'));
    writeFileSync(join(cwd, 'src/a.ts'), 'a');
    writeFileSync(join(cwd, 'package.json'), '{}');
    writeFileSync(join(cwd, 'package-lock.json'), '{}');

    assert.throws(
        () => listSourceFiles(cwd, () => 'src/a.ts\0package.json\0'),
        /package-lock\.json is not tracked/
    );

    const run = () => 'src/a.ts\0package.json\0package-lock.json\0gone.ts\0';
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

test('the newest changelog section has to name each extension version', () => {
    const changelog =
        '# Changelog\n\n## 0.2.0\n\n- Chrome 0.1.0 and Firefox 0.0.9.\n\n## 0.1.0\n\n- Firefox 0.0.8\n';

    assert.deepEqual(
        checkChangelog(changelog, { Chrome: '0.1.0', Firefox: '0.0.9' }),
        []
    );
    assert.deepEqual(
        checkChangelog(changelog, { Chrome: '0.1.1', Firefox: '0.0.8' }),
        [
            "CHANGELOG.md's newest section does not mention Chrome 0.1.1",
            "CHANGELOG.md's newest section does not mention Firefox 0.0.8"
        ]
    );
    assert.equal(checkChangelog('', { Chrome: '1' }).length, 1);
});

test('checksum files are read as name to hash', () => {
    assert.deepEqual(parseChecksums('abc  a.zip\ndef  b.zip\n'), {
        'a.zip': 'abc',
        'b.zip': 'def'
    });
});

test('a release is refused while tracked files have uncommitted changes or stale notes', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'release-'));
    for (const target of ['chrome', 'firefox']) {
        mkdirSync(join(cwd, `packages/devtools-${target}-extension`), {
            recursive: true
        });
        writeFileSync(
            join(cwd, `packages/devtools-${target}-extension/package.json`),
            JSON.stringify({ version: '9.9.9' })
        );
    }
    writeFileSync(
        join(cwd, 'CHANGELOG.md'),
        '# Changelog\n\n## 1\n\n- Chrome 9.9.9 and Firefox 9.9.9\n'
    );
    const git = (...args) =>
        execFileSync(
            'git',
            ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args],
            { cwd }
        );
    git('init', '-q');
    git('add', '.');
    git('commit', '-q', '-m', 'release');

    assert.deepEqual(problemsBefore(cwd), []);

    writeFileSync(
        join(cwd, 'packages/devtools-chrome-extension/package.json'),
        JSON.stringify({ version: '9.9.10' })
    );
    const problems = problemsBefore(cwd);

    assert.match(problems[0], /uncommitted changes/);
    assert.match(problems[1], /does not mention Chrome 9\.9\.10/);
    assert.throws(() => reproduce({ cwd }), /not ready to release/);
});
