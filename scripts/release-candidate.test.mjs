import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createZipFromFiles } from './extension-release.mjs';
import {
    checkEvidence,
    createCandidate,
    evidenceSheet,
    manifestOf,
    OWNER_ROWS,
    readEvidence,
    releaseNotes,
    requiredEvidence,
    runCli,
    sha256,
    STATUS,
    verifyCandidate
} from './release-candidate.mjs';

function zip(directory, name, manifest) {
    const staging = mkdtempSync(join(tmpdir(), 'zip-'));
    writeFileSync(join(staging, 'manifest.json'), JSON.stringify(manifest));
    writeFileSync(
        join(directory, name),
        createZipFromFiles(staging, ['manifest.json'])
    );
}

function passing(required = requiredEvidence()) {
    const evidence = mkdtempSync(join(tmpdir(), 'evidence-'));

    for (const [index, { browser, suite }] of required.entries()) {
        mkdirSync(join(evidence, `run-${index}`));
        writeFileSync(
            join(evidence, `run-${index}/result.json`),
            JSON.stringify({
                browser: `${browser}1.2.3`,
                checks: [{ check: 'a', ok: true }],
                suite
            })
        );
    }

    return evidence;
}

function files({ chromeManifest = { version: '0.0.24' } } = {}) {
    const directory = mkdtempSync(join(tmpdir(), 'files-'));
    zip(
        directory,
        'react-devtools-chrome-extension-v0.0.24.zip',
        chromeManifest
    );
    zip(directory, 'react-devtools-firefox-extension-v0.0.15.zip', {
        version: '0.0.15'
    });
    writeFileSync(
        join(directory, 'react-devtools-source-v0.1.16.zip'),
        'source'
    );
    writeFileSync(join(directory, 'bundle-report.json'), '{}');

    return directory;
}

const sha = 'a'.repeat(40);
const toolchain = { node: 'v24', npm: '11' };

test('a candidate needs a passing result for every suite and browser', () => {
    assert.deepEqual(checkEvidence(readEvidence(passing())), []);

    const required = requiredEvidence();
    assert.ok(
        required.some(
            (item) => item.suite === 'visual' && item.browser === 'Chrome/'
        )
    );
    assert.ok(
        !required.some(
            (item) =>
                item.suite === 'persistence' && item.browser === 'Firefox/162.'
        ),
        'release Firefox refuses an unsigned archive'
    );
    assert.equal(
        required.filter((item) => item.suite === 'persistence').length,
        3
    );
});

test('missing, empty and failing results are named', () => {
    const results = [
        {
            browser: 'Chrome/1',
            checks: [{ ok: true }],
            suite: 'panel',
            source: 'a'
        },
        { browser: 'Chrome/1', checks: [], suite: 'lifecycle', source: 'b' },
        {
            browser: 'Chrome/1',
            checks: [{ ok: false }],
            suite: 'privacy',
            source: 'c'
        }
    ];
    const problems = checkEvidence(results, [
        { browser: 'Chrome/', suite: 'panel' },
        { browser: 'Chrome/', suite: 'lifecycle' },
        { browser: 'Chrome/', suite: 'privacy' },
        { browser: 'Firefox/128.', suite: 'panel' }
    ]);

    assert.deepEqual(problems, [
        'lifecycle on Chrome/1 has a failing or empty result (b)',
        'privacy on Chrome/1 has a failing or empty result (c)',
        'no panel result for Firefox/128.'
    ]);
});

test('create refuses without full evidence, and records what it copied', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');

    assert.throws(
        () =>
            createCandidate({
                commit: sha,
                evidence: passing([{ browser: 'Chrome/', suite: 'panel' }]),
                files: files(),
                out,
                toolchain
            }),
        /not a candidate/
    );

    const candidate = createCandidate({
        commit: sha,
        evidence: passing(),
        files: files(),
        out,
        toolchain
    });

    assert.equal(candidate.status, STATUS);
    assert.deepEqual(candidate.versions, {
        chrome: '0.0.24',
        firefox: '0.0.15'
    });
    assert.deepEqual(
        candidate.files.map((item) => item.role),
        [
            'evidence',
            'chrome-extension',
            'firefox-extension',
            'source',
            ...Array(requiredEvidence().length).fill('qa-result')
        ]
    );
    assert.match(
        readFileSync(join(out, 'SHA256SUMS'), 'utf8'),
        /^[0-9a-f]{64} {2}bundle-report\.json/
    );
    assert.deepEqual(verifyCandidate(out), []);
});

test('a changed, removed or added file no longer verifies', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');
    createCandidate({
        commit: sha,
        evidence: passing(),
        files: files(),
        out,
        toolchain
    });

    writeFileSync(join(out, 'react-devtools-source-v0.1.16.zip'), 'tampered');
    writeFileSync(join(out, 'extra.txt'), 'x');
    writeFileSync(join(out, 'bundle-report.json'), '{}');
    const problems = verifyCandidate(out);

    assert.deepEqual(problems, [
        'react-devtools-source-v0.1.16.zip changed',
        'extra.txt is not in candidate.json'
    ]);
});

test('an archive with a development key or permissions is refused', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');
    createCandidate({
        commit: sha,
        evidence: passing(),
        files: files({
            chromeManifest: {
                key: 'k',
                permissions: ['tabs'],
                version: '0.0.24'
            }
        }),
        out,
        toolchain
    });

    assert.deepEqual(verifyCandidate(out), [
        'react-devtools-chrome-extension-v0.0.24.zip carries a development key',
        'react-devtools-chrome-extension-v0.0.24.zip requests permissions that were not tested'
    ]);
});

test('the release text says what the files are not', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');
    const candidate = createCandidate({
        commit: sha,
        evidence: passing(),
        files: files(),
        out,
        toolchain
    });
    const notes = releaseNotes(candidate);

    assert.match(notes, /not a store release/);
    assert.match(notes, /Not signed by Mozilla/);
    assert.ok(notes.includes(sha));
    assert.ok(notes.includes('react-devtools-source-v0.1.16.zip'));
});

test('the evidence sheet lists every result and leaves the owner rows and sign-off blank', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');
    const candidate = createCandidate({
        commit: sha,
        evidence: passing(),
        files: files(),
        out,
        toolchain
    });
    const sheet = evidenceSheet(candidate);

    assert.ok(!sheet.includes('MISSING'));
    for (const need of requiredEvidence())
        assert.ok(
            sheet.includes(
                `| ${need.suite} | ${need.browser.replace(/\.$/, '')} |`
            ),
            `${need.suite} ${need.browser}`
        );
    for (const row of OWNER_ROWS) assert.ok(sheet.includes(`- [ ] ${row}`));
    assert.ok(!sheet.includes('- [x]'));
    assert.match(sheet, /- Owner name:\n/);
    assert.match(sheet, /- Signature:\n$/);

    const missing = evidenceSheet({ ...candidate, evidence: [] });
    assert.match(missing, /MISSING/);
});

test('the command line creates, verifies and prints notes', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'out-')), 'candidate');
    const lines = [];
    const stdout = (line) => lines.push(line);

    runCli(
        [
            'create',
            '--commit',
            sha,
            '--files',
            files(),
            '--evidence',
            passing(),
            '--out',
            out
        ],
        { stdout }
    );
    runCli(['verify', out], { stdout });
    runCli(['notes', out], { stdout });
    runCli(['help'], { stdout });

    assert.match(lines[0], /candidate for a+: \d+ files/);
    assert.match(lines[1], /verifies/);
    assert.match(lines[2], /Release candidate/);
    assert.match(lines[3], /usage/);

    writeFileSync(join(out, 'bundle-report.json'), 'changed');
    assert.throws(() => runCli(['verify', out], { stdout }), /does not verify/);
});

test('hashes and manifests are read from the files themselves', () => {
    const directory = files();
    const file = join(
        directory,
        'react-devtools-firefox-extension-v0.0.15.zip'
    );

    assert.match(sha256(file), /^[0-9a-f]{64}$/);
    assert.equal(manifestOf(readFileSync(file)).version, '0.0.15');
    assert.throws(() =>
        manifestOf(readFileSync(join(directory, 'bundle-report.json')))
    );
});
