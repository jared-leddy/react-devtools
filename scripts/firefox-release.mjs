import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { hashTree } from './release-reproduce.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = 'packages/devtools-firefox-extension/public/manifest.json';

/** The ID the extension carries while it is built and tested locally. */
export const DEVELOPMENT_ID = 'react-devtools@local.dev';

/**
 * Warnings the linter raises that were read and accepted. Each one names the
 * built file it comes from, so a new warning anywhere else fails the gate.
 */
export const ACCEPTED_WARNINGS = [
    {
        code: 'KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION',
        file: 'manifest.json',
        reason: 'data_collection_permissions is ignored by older Firefox, as Mozilla documents'
    },
    {
        code: 'KEY_FIREFOX_UNSUPPORTED_BY_MIN_VERSION',
        file: 'manifest.json',
        reason: 'data_collection_permissions is ignored by older Firefox, as Mozilla documents'
    },
    {
        code: 'UNSAFE_VAR_ASSIGNMENT',
        file: 'devtoolsPanel.js',
        reason: 'react-dom handles dangerouslySetInnerHTML and react-router imports route modules; neither is called with page data'
    }
];

/**
 * Browser APIs that send data out. The manifest declares that the extension
 * collects none, and this is what keeps that true of the built files. The one
 * `fetch(` allowed is Vite's preload polyfill, which only reads same-origin
 * links of the extension's own pages.
 */
const NETWORK_APIS = [
    'XMLHttpRequest',
    'sendBeacon',
    'new WebSocket',
    'EventSource',
    'fetch('
];
const FETCH_ALLOWED = /^assets\/modulepreload-polyfill-[\w-]+\.js$/;

export function findNetworkAPIs(directory) {
    const hashes = hashTree(directory);

    return Object.keys(hashes)
        .filter((file) => file.endsWith('.js'))
        .flatMap((file) => {
            const text = readFileSync(join(directory, file), 'utf8');

            return NETWORK_APIS.filter(
                (api) =>
                    text.includes(api) &&
                    !(api === 'fetch(' && FETCH_ALLOWED.test(file))
            ).map((api) => `${file}: ${api}`);
        });
}

export function readGeckoID(manifest) {
    return manifest.browser_specific_settings?.gecko?.id ?? null;
}

/** Splits linter output into what blocks a release and what is not accepted. */
export function judgeLint(result) {
    const accepted = (message) =>
        ACCEPTED_WARNINGS.some(
            (warning) =>
                warning.code === message.code && warning.file === message.file
        );

    return {
        blocking: result.errors,
        unaccepted: result.warnings.filter((message) => !accepted(message))
    };
}

/** What the manifest has to say before an archive is sent for signing. */
export function checkSigningReadiness(manifest) {
    const problems = [];
    const gecko = manifest.browser_specific_settings?.gecko ?? {};

    if (!gecko.id) {
        problems.push('manifest has no browser_specific_settings.gecko.id');
    } else if (gecko.id === DEVELOPMENT_ID) {
        problems.push(
            `the add-on ID is still the development ID ${DEVELOPMENT_ID}; the owner chooses the durable ID`
        );
    }

    if (!gecko.strict_min_version) {
        problems.push('manifest has no gecko.strict_min_version');
    }

    if (!Array.isArray(gecko.data_collection_permissions?.required)) {
        problems.push('manifest has no data_collection_permissions.required');
    }

    return problems;
}

/**
 * The arguments for `web-ext sign`. The API key and secret are read by web-ext
 * from `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET`, so they never appear here.
 */
export function buildSignArguments({
    artifactsDir,
    channel,
    metadataFile,
    sourceArchive,
    sourceDir
}) {
    if (channel !== 'listed' && channel !== 'unlisted') {
        throw new Error('--channel must be listed or unlisted');
    }

    const args = [
        'sign',
        `--source-dir=${sourceDir}`,
        `--artifacts-dir=${artifactsDir}`,
        `--channel=${channel}`
    ];

    if (sourceArchive) {
        args.push(`--upload-source-code=${sourceArchive}`);
    }

    if (metadataFile) {
        args.push(`--amo-metadata=${metadataFile}`);
    }

    return args;
}

export function missingCredentials(env) {
    return ['WEB_EXT_API_KEY', 'WEB_EXT_API_SECRET'].filter(
        (name) => !env[name]
    );
}

function lint({ cwd }) {
    const directory = join(cwd, 'dist/extensions/firefox');
    let output;

    try {
        output = execFileSync(
            join(cwd, 'node_modules/.bin/addons-linter'),
            [directory, '--output=json'],
            { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
        );
    } catch (error) {
        output = error.stdout;
    }

    const networked = findNetworkAPIs(directory);
    if (networked.length > 0) {
        throw new Error(
            `the manifest declares no data collection, but the build uses network APIs:\n- ${networked.join('\n- ')}`
        );
    }

    const { blocking, unaccepted } = judgeLint(JSON.parse(output));

    for (const message of [...blocking, ...unaccepted]) {
        console.error(
            `${message.code} ${message.file ?? ''}:${message.line ?? ''} ${message.message}`
        );
    }

    if (blocking.length + unaccepted.length > 0) {
        throw new Error('Mozilla add-on linter found problems');
    }

    console.log('Mozilla add-on linter: no errors, only accepted warnings');
}

function sign({ cwd, options }) {
    const manifest = JSON.parse(readFileSync(join(cwd, MANIFEST), 'utf8'));
    const problems = [
        ...checkSigningReadiness(manifest),
        ...missingCredentials(process.env).map((name) => `${name} is not set`)
    ];

    if (problems.length > 0) {
        throw new Error(`not ready to sign:\n- ${problems.join('\n- ')}`);
    }

    execFileSync(
        join(cwd, 'node_modules/.bin/web-ext'),
        buildSignArguments({
            artifactsDir: join(cwd, 'dist/signed'),
            channel: options.channel,
            metadataFile: options.metadata,
            sourceArchive: options.sourceArchive,
            sourceDir: join(cwd, 'dist/extensions/firefox')
        }),
        { stdio: 'inherit' }
    );
}

export function parseCli(argv) {
    const [command = 'help', ...rest] = argv;
    const options = {
        channel: undefined,
        metadata: undefined,
        sourceArchive: undefined
    };

    for (const argument of rest) {
        const [name, value] = argument.split('=');
        if (name === '--channel') options.channel = value;
        else if (name === '--metadata') options.metadata = value;
        else if (name === '--source-archive') options.sourceArchive = value;
        else throw new Error(`unknown option ${argument}`);
    }

    return { command, options };
}

export function runCli(argv, cwd = repoRoot) {
    const { command, options } = parseCli(argv);
    const commands = { lint, sign };

    if (!commands[command]) {
        console.log(
            'usage: firefox-release.mjs lint | sign --channel=listed|unlisted [--source-archive=<zip>] [--metadata=<json>]'
        );
        return;
    }

    commands[command]({ cwd, options });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        runCli(process.argv.slice(2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
