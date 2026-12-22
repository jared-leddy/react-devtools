/**
 * A release candidate is one set of files built once from one commit, tested
 * as built, and described by `candidate.json`. This tool writes that
 * description, checks it again before anything is published, and words the
 * GitHub release so it cannot be mistaken for store distribution.
 *
 *   create --commit <sha> --files <dir> --evidence <dir> --out <dir>
 *   verify <dir>
 *   notes <dir>
 *   sheet <dir>
 */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    statSync,
    writeFileSync
} from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

export const STATUS =
    'candidate: built from the commit below and tested as built. Not signed by Mozilla, not reviewed or approved by any store.';

/** Firefox builds the candidate is tested on. */
export const FIREFOX_MAJORS = ['128', '140', '153', '162'];

/** Every (suite, browser) a candidate needs a passing result for. */
export function requiredEvidence() {
    const chrome = ['panel', 'lifecycle', 'coexistence', 'privacy', 'visual'];
    const firefox = ['panel', 'lifecycle', 'coexistence', 'privacy'];

    return [
        ...chrome.map((suite) => ({ browser: 'Chrome/', suite })),
        ...FIREFOX_MAJORS.flatMap((major) => [
            ...firefox.map((suite) => ({
                browser: `Firefox/${major}.`,
                suite
            })),
            // Release Firefox refuses an unsigned archive; ESR builds do not.
            ...(major === '162'
                ? []
                : [{ browser: `Firefox/${major}.`, suite: 'persistence' }])
        ])
    ];
}

export function sha256(file) {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function listFiles(directory) {
    return readdirSync(directory)
        .sort()
        .flatMap((name) => {
            const path = join(directory, name);

            return statSync(path).isDirectory() ? listFiles(path) : [path];
        });
}

/** Each `result.json` under `directory`, with where it was found. */
export function readEvidence(directory) {
    return listFiles(directory)
        .filter((file) => basename(file) === 'result.json')
        .map((file) => ({
            ...JSON.parse(readFileSync(file, 'utf8')),
            source: relative(directory, file).split(sep).join('/')
        }));
}

/** What is missing or failing among the results, as sentences. */
export function checkEvidence(results, required = requiredEvidence()) {
    return required.flatMap(({ browser, suite }) => {
        const found = results.filter(
            (item) => item.suite === suite && item.browser?.startsWith(browser)
        );

        if (found.length === 0) {
            return [`no ${suite} result for ${browser}`];
        }

        return found.flatMap((item) =>
            item.checks.length > 0 && item.checks.every((check) => check.ok)
                ? []
                : [
                      `${suite} on ${item.browser} has a failing or empty result (${item.source})`
                  ]
        );
    });
}

function role(name) {
    if (/^react-devtools-chrome-extension-v.*\.zip$/.test(name))
        return 'chrome-extension';
    if (/^react-devtools-firefox-extension-v.*\.zip$/.test(name))
        return 'firefox-extension';
    if (/^react-devtools-source-v.*\.zip$/.test(name)) return 'source';
    if (name.endsWith('.sha256')) return 'checksum';

    return 'evidence';
}

/** The manifest of a zip, read from its central directory. */
export function manifestOf(zipBuffer) {
    const end = zipBuffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let offset = zipBuffer.readUInt32LE(end + 16);

    for (let index = zipBuffer.readUInt16LE(end + 10); index > 0; index -= 1) {
        const nameLength = zipBuffer.readUInt16LE(offset + 28);
        const skip =
            46 +
            nameLength +
            zipBuffer.readUInt16LE(offset + 30) +
            zipBuffer.readUInt16LE(offset + 32);

        if (
            zipBuffer.toString(
                'utf8',
                offset + 46,
                offset + 46 + nameLength
            ) === 'manifest.json'
        ) {
            const local = zipBuffer.readUInt32LE(offset + 42);
            const start =
                local +
                30 +
                zipBuffer.readUInt16LE(local + 26) +
                zipBuffer.readUInt16LE(local + 28);
            const data = zipBuffer.subarray(
                start,
                start + zipBuffer.readUInt32LE(offset + 20)
            );

            return JSON.parse(
                (zipBuffer.readUInt16LE(offset + 10) === 0
                    ? data
                    : inflateRawSync(data)
                ).toString('utf8')
            );
        }
        offset += skip;
    }

    throw new Error('no manifest.json in the archive');
}

/**
 * Copies the release files into `out`, writes `candidate.json` and `SHA256SUMS`.
 * Refuses unless every required suite passed.
 */
export function createCandidate({ commit, evidence, files, out, toolchain }) {
    const problems = checkEvidence(readEvidence(evidence));

    if (problems.length > 0) {
        throw new Error(`not a candidate:\n- ${problems.join('\n- ')}`);
    }

    mkdirSync(out, { recursive: true });
    const listed = [];

    for (const file of listFiles(files)) {
        const name = relative(files, file).split(sep).join('/');
        mkdirSync(dirname(join(out, name)), { recursive: true });
        copyFileSync(file, join(out, name));
        listed.push({
            bytes: statSync(file).size,
            name,
            role: role(name),
            sha256: sha256(file)
        });
    }

    // The results travel with the files they describe.
    for (const item of readEvidence(evidence)) {
        const name = `evidence/${item.source}`;
        const result = { ...item };
        delete result.source;
        mkdirSync(dirname(join(out, name)), { recursive: true });
        writeFileSync(join(out, name), `${JSON.stringify(result, null, 4)}\n`);
        listed.push({
            bytes: statSync(join(out, name)).size,
            name,
            role: 'qa-result',
            sha256: sha256(join(out, name))
        });
    }

    const manifests = Object.fromEntries(
        listed
            .filter((item) => item.role.endsWith('-extension'))
            .map((item) => [
                item.role.replace('-extension', ''),
                manifestOf(readFileSync(join(out, item.name)))
            ])
    );

    if (
        !manifests.chrome ||
        !manifests.firefox ||
        !listed.some((item) => item.role === 'source')
    ) {
        throw new Error(
            'the files lack a Chrome archive, a Firefox archive or the source archive'
        );
    }

    const candidate = {
        commit,
        evidence: readEvidence(evidence).map((item) => ({
            browser: item.browser,
            checks: item.checks.length,
            suite: item.suite
        })),
        files: listed,
        schema: 1,
        status: STATUS,
        toolchain,
        versions: {
            chrome: manifests.chrome.version,
            firefox: manifests.firefox.version
        }
    };

    writeFileSync(
        join(out, 'candidate.json'),
        `${JSON.stringify(candidate, null, 4)}\n`
    );
    writeFileSync(
        join(out, 'SHA256SUMS'),
        listed.map((item) => `${item.sha256}  ${item.name}`).join('\n') + '\n'
    );

    return candidate;
}

/**
 * Checks `directory` still is what `candidate.json` says: no file changed,
 * none added or removed, and the archives' manifests have the stated versions,
 * no development key, and no permissions beyond what was tested.
 */
export function verifyCandidate(directory) {
    const candidate = JSON.parse(
        readFileSync(join(directory, 'candidate.json'), 'utf8')
    );
    const problems = [];
    const expected = new Map(candidate.files.map((item) => [item.name, item]));
    const present = listFiles(directory)
        .map((file) => relative(directory, file).split(sep).join('/'))
        .filter((name) => name !== 'candidate.json' && name !== 'SHA256SUMS');

    for (const [name, item] of expected) {
        if (!existsSync(join(directory, name)))
            problems.push(`${name} is missing`);
        else if (sha256(join(directory, name)) !== item.sha256)
            problems.push(`${name} changed`);
    }

    for (const name of present) {
        if (!expected.has(name))
            problems.push(`${name} is not in candidate.json`);
    }

    for (const item of candidate.files.filter((file) =>
        file.role.endsWith('-extension')
    )) {
        if (!existsSync(join(directory, item.name))) continue;
        const target = item.role.replace('-extension', '');
        const manifest = manifestOf(readFileSync(join(directory, item.name)));

        if (manifest.version !== candidate.versions[target]) {
            problems.push(
                `${item.name}: version ${manifest.version}, not ${candidate.versions[target]}`
            );
        }
        if (manifest.key)
            problems.push(`${item.name} carries a development key`);
        if (manifest.permissions || manifest.host_permissions) {
            problems.push(
                `${item.name} requests permissions that were not tested`
            );
        }
    }

    return problems;
}

/** The text of the GitHub release: it says what the files are not. */
export function releaseNotes(candidate) {
    const short = candidate.commit.slice(0, 7);

    return `**Release candidate, not a store release.**

${candidate.status}

| | |
| --- | --- |
| Commit | \`${candidate.commit}\` |
| Chrome extension | ${candidate.versions.chrome} |
| Firefox extension | ${candidate.versions.firefox} |

These archives are exactly the files that passed the suites listed in \`candidate.json\` (${candidate.evidence.length} results).
Check them with \`SHA256SUMS\`. Installing one by hand means loading it as an unpacked or temporary extension; Firefox
release builds refuse an unsigned archive. The signed and store-approved builds, if any, are published by the stores
and are not these files.

Source archive for reviewers: \`${candidate.files.find((file) => file.role === 'source')?.name}\` (build steps in \`BUILDING.md\`).
Candidate ${short}.
`;
}

/** What only the owner can do or decide; none of it is automated or filled in. */
export const OWNER_ROWS = [
    'Fresh Chrome profile: the packaged Chrome archive loaded unpacked; panel opens on the target app and on every fixture in the matrix',
    'Fresh Firefox profile: the packaged Firefox archive loaded as a temporary or signed add-on; same target app and fixtures',
    'The real official React DevTools extension from the store installed together with this one, in both orders, in each browser',
    "Real state, props and store editing on the owner's target app, not only the fixtures",
    'Light, dark and system themes; docked, undocked and narrow layouts',
    'Security failures: a page that blocks scripts, a frame that is cross-origin, a page with no React',
    'Visual review: every baseline image looked at and approved in `approval.json` by the owner',
    'Chrome install, update, restart and uninstall from the store listing (not automatable here)',
    'Store review and signing succeeded (Chrome Web Store, Mozilla add-ons)',
    'Real users installed the approved artifacts from the stores',
    'Support and rollback procedure carried out once, as written in `docs/store/ROLLBACK.md`'
];

/** The evidence sheet the owner signs: automated results prefilled, owner rows blank. */
export function evidenceSheet(candidate) {
    const results = candidate.evidence ?? [];
    const lines = requiredEvidence().map((need) => {
        const found = results.find(
            (item) =>
                item.suite === need.suite &&
                item.browser?.startsWith(need.browser)
        );

        return `| ${need.suite} | ${need.browser.replace(/\.$/, '')} | ${
            found
                ? `${found.browser}, ${found.checks ?? '?'} checks`
                : 'MISSING'
        } |`;
    });

    return `# Release candidate evidence sheet

Commit \`${candidate.commit}\`. Chrome ${candidate.versions.chrome}, Firefox ${candidate.versions.firefox}.

${candidate.status}

## Automated results

| Suite | Browser | Result recorded in candidate.json |
| --- | --- | --- |
${lines.join('\n')}

## Owner checks

Tick a row only after doing it. Nothing below is done by tooling.

${OWNER_ROWS.map((row) => `- [ ] ${row}`).join('\n')}

## Sign-off

- Owner name:
- Date:
- Decision (approve / reject):
- Signature:
`;
}

function parse(argv) {
    const [command, ...rest] = argv;
    const options = {};
    const positional = [];

    for (let index = 0; index < rest.length; index += 1) {
        if (rest[index].startsWith('--'))
            options[rest[index].slice(2)] = rest[++index];
        else positional.push(rest[index]);
    }

    return { command, options, positional };
}

export function runCli(argv, { stdout = console.log } = {}) {
    const { command, options, positional } = parse(argv);

    if (command === 'create') {
        const candidate = createCandidate({
            commit: options.commit,
            evidence: options.evidence,
            files: options.files,
            out: options.out,
            toolchain: { node: process.version, npm: options.npm ?? null }
        });
        stdout(
            `candidate for ${candidate.commit}: ${candidate.files.length} files`
        );
    } else if (command === 'verify') {
        const problems = verifyCandidate(positional[0]);
        if (problems.length > 0)
            throw new Error(
                `candidate does not verify:\n- ${problems.join('\n- ')}`
            );
        stdout('candidate verifies: every file is as recorded');
    } else if (command === 'notes') {
        stdout(
            releaseNotes(
                JSON.parse(
                    readFileSync(join(positional[0], 'candidate.json'), 'utf8')
                )
            )
        );
    } else if (command === 'sheet') {
        stdout(
            evidenceSheet(
                JSON.parse(
                    readFileSync(join(positional[0], 'candidate.json'), 'utf8')
                )
            )
        );
    } else {
        stdout(
            'usage: release-candidate.mjs create --commit <sha> --files <dir> --evidence <dir> --out <dir> | verify <dir> | notes <dir> | sheet <dir>'
        );
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        runCli(process.argv.slice(2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
