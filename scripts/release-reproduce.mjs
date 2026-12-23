import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    statSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createZipFromFiles } from './extension-release.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'dist/extensions';
const TARGETS = [
    {
        name: 'Chrome',
        package: 'packages/devtools-chrome-extension/package.json'
    },
    {
        name: 'Firefox',
        package: 'packages/devtools-firefox-extension/package.json'
    }
];

function readJson(file) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

function sha256(file) {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Tracked files, plus the lockfile that a reviewer needs to rebuild. */
export function listSourceFiles(cwd, run = execFileSync) {
    const tracked = run('git', ['ls-files', '-z'], { cwd, encoding: 'utf8' })
        .split('\0')
        .filter(Boolean)
        .filter((file) => existsSync(join(cwd, file)));

    if (!tracked.includes('package-lock.json')) {
        throw new Error(
            'package-lock.json is not tracked: a reviewer cannot rebuild the same dependencies without it'
        );
    }

    return tracked.sort();
}

export function createSourceArchive({ cwd, outFile, run }) {
    const files = listSourceFiles(cwd, run);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, createZipFromFiles(cwd, files));

    return files.length;
}

export function hashTree(directory) {
    const hashes = {};
    const walk = (current) => {
        for (const entry of readdirSync(current).sort()) {
            const path = join(current, entry);

            if (statSync(path).isDirectory()) {
                walk(path);
            } else {
                hashes[relative(directory, path).split(sep).join('/')] =
                    createHash('sha256')
                        .update(readFileSync(path))
                        .digest('hex');
            }
        }
    };
    walk(directory);

    return hashes;
}

export function diffTrees(expected, actual) {
    const names = new Set([...Object.keys(expected), ...Object.keys(actual)]);

    return [...names]
        .filter((name) => expected[name] !== actual[name])
        .map((name) =>
            !(name in actual)
                ? `${name}: missing from the rebuild`
                : !(name in expected)
                  ? `${name}: only in the rebuild`
                  : `${name}: contents differ`
        )
        .sort();
}

/**
 * The changelog's newest section has to say which extension versions it
 * covers, so a release cannot go out with notes that name another one.
 */
export function checkChangelog(changelog, versions) {
    const sections = changelog.split(/^## /m);
    const newest = sections[1] ?? '';

    return Object.entries(versions)
        .filter(([name, version]) => !newest.includes(`${name} ${version}`))
        .map(
            ([name, version]) =>
                `CHANGELOG.md's newest section does not mention ${name} ${version}`
        );
}

/** The `<hash>  <file>` lines of a `.sha256` file, as a name-to-hash map. */
export function parseChecksums(text) {
    return Object.fromEntries(
        text
            .split('\n')
            .filter(Boolean)
            .map((line) => {
                const [hash, name] = line.split(/\s+/);

                return [name, hash];
            })
    );
}

function versionsIn(cwd) {
    return Object.fromEntries(
        TARGETS.map((target) => [
            target.name,
            readJson(join(cwd, target.package)).version
        ])
    );
}

export function problemsBefore(cwd, run = execFileSync) {
    const changed = run(
        'git',
        ['status', '--porcelain', '--untracked-files=no'],
        { cwd, encoding: 'utf8' }
    ).trim();
    const problems = checkChangelog(
        readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8'),
        versionsIn(cwd)
    );

    return changed
        ? [`uncommitted changes to tracked files:\n${changed}`, ...problems]
        : problems;
}

/**
 * Builds the release artifacts, writes the source archive, then does what a
 * reviewer does: unpacks the archive on its own, installs from its lockfile,
 * builds, packages, and compares the archives it gets with the ones on disk.
 */
export function reproduce({ cwd = repoRoot } = {}) {
    const problems = problemsBefore(cwd);

    if (problems.length > 0) {
        throw new Error(`not ready to release:\n- ${problems.join('\n- ')}`);
    }

    const run = (command, args, directory = cwd) =>
        execFileSync(command, args, { cwd: directory, stdio: 'inherit' });
    run('npm', ['run', 'build']);
    run('npm', ['run', 'extensions:package', '--', '--skip-build']);

    const version = readJson(join(cwd, 'package.json')).version;
    const sourceFile = join(cwd, OUT, `react-devtools-source-v${version}.zip`);
    const count = createSourceArchive({ cwd, outFile: sourceFile });
    writeFileSync(
        `${sourceFile}.sha256`,
        `${sha256(sourceFile)}  ${sourceFile.split(sep).pop()}\n`
    );
    console.log(`source archive: ${count} files`);

    const work = mkdtempSync(join(tmpdir(), 'react-devtools-release-'));

    try {
        execFileSync('unzip', ['-q', sourceFile, '-d', work]);
        run('npm', ['ci', '--no-audit', '--no-fund'], work);
        run('npm', ['run', 'build'], work);
        run('npm', ['run', 'extensions:package', '--', '--skip-build'], work);

        const archives = readdirSync(join(cwd, OUT)).filter((name) =>
            /^react-devtools-(chrome|firefox)-extension-v.*\.zip$/.test(name)
        );
        const differences = diffTrees(
            Object.fromEntries(
                archives.map((name) => [name, sha256(join(cwd, OUT, name))])
            ),
            Object.fromEntries(
                readdirSync(join(work, OUT))
                    .filter((name) => name.endsWith('.zip'))
                    .map((name) => [name, sha256(join(work, OUT, name))])
            )
        );

        if (differences.length > 0 || archives.length !== TARGETS.length) {
            throw new Error(
                `the rebuild does not match:\n- ${differences.join('\n- ')}`
            );
        }

        console.log(
            `rebuilt from the source archive, identical:\n${archives
                .map((name) => `  ${sha256(join(cwd, OUT, name))}  ${name}`)
                .join('\n')}`
        );
    } finally {
        rmSync(work, { force: true, recursive: true });
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        reproduce();
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
