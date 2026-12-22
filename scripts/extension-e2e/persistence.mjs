/**
 * Installs the packaged Firefox archive as a regular add-on (not a temporary
 * one), quits the browser, starts it again on the same profile and checks the
 * add-on is still installed and running.
 *
 * Release Firefox refuses an unsigned archive; Firefox ESR, Developer Edition
 * and Nightly accept one when `xpinstall.signatures.required` is off, which is
 * what this does. A signed archive from AMO is installed by the same call with
 * `--require-signed`, in a build that enforces signing.
 *
 *   node scripts/extension-e2e/persistence.mjs [archive.zip] [--require-signed]
 */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { createZipFromFiles } from '../extension-release.mjs';
import { freePort, protocol } from './marionette.mjs';
import { until } from './wait.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const macFirefox =
    '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox';

function archiveArgument(args) {
    const given = args.find((item) => !item.startsWith('--'));
    if (given) return path.resolve(given);

    const directory = path.join(root, 'dist/extensions');
    const name = readdirSync(directory).find((file) =>
        /^react-devtools-firefox-extension-v[\d.]+\.zip$/.test(file)
    );
    assert(name, `No Firefox archive in ${directory}. Run extensions:package.`);

    return path.join(directory, name);
}

/** Every file of a zip or XPI, read through its central directory. */
function archiveEntries(archive) {
    const zip = readFileSync(archive);
    const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    assert(end >= 0, `${archive} is not a zip`);
    const entries = new Map();
    let offset = zip.readUInt32LE(end + 16);
    for (let index = zip.readUInt16LE(end + 10); index > 0; index -= 1) {
        const nameLength = zip.readUInt16LE(offset + 28);
        const name = zip.toString(
            'utf8',
            offset + 46,
            offset + 46 + nameLength
        );
        const local = zip.readUInt32LE(offset + 42);
        const start =
            local +
            30 +
            zip.readUInt16LE(local + 26) +
            zip.readUInt16LE(local + 28);
        const data = zip.subarray(start, start + zip.readUInt32LE(offset + 20));
        entries.set(
            name,
            zip.readUInt16LE(offset + 10) === 0 ? data : inflateRawSync(data)
        );
        offset +=
            46 +
            nameLength +
            zip.readUInt16LE(offset + 30) +
            zip.readUInt16LE(offset + 32);
    }

    return entries;
}

function readArchiveFile(archive, name) {
    const data = archiveEntries(archive).get(name);
    assert(data, `${name} is not in ${archive}`);

    return data.toString('utf8');
}

/** The version before `version`: the last number lowered by one. */
export function previousVersion(version) {
    const parts = version.split('.').map(Number);
    assert(parts.at(-1) > 0, `no earlier version than ${version}`);
    parts[parts.length - 1] -= 1;

    return parts.join('.');
}

/**
 * The same archive with the version before it, as the add-on a user would
 * update from.
 */
function olderArchive(archive, directory) {
    const staging = path.join(directory, 'older');
    const entries = archiveEntries(archive);
    for (const [name, data] of entries) {
        if (name.endsWith('/')) continue;
        mkdirSync(path.dirname(path.join(staging, name)), { recursive: true });
        writeFileSync(path.join(staging, name), data);
    }
    const manifestFile = path.join(staging, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    manifest.version = previousVersion(manifest.version);
    writeFileSync(manifestFile, JSON.stringify(manifest));
    const out = path.join(directory, 'older.zip');
    writeFileSync(
        out,
        createZipFromFiles(
            staging,
            [...entries.keys()].filter((name) => !name.endsWith('/'))
        )
    );

    return { file: out, version: manifest.version };
}

async function session(executable, profile, signed) {
    const port = await freePort();
    writeFileSync(
        path.join(profile, 'user.js'),
        [
            `user_pref("marionette.port", ${port});`,
            `user_pref("xpinstall.signatures.required", ${signed});`,
            'user_pref("extensions.autoDisableScopes", 0);',
            'user_pref("extensions.enabledScopes", 15);'
        ].join('\n')
    );
    const child = spawn(
        executable,
        ['--no-remote', '--profile', profile, '--marionette', 'about:blank'],
        {
            env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
            stdio: 'ignore'
        }
    );
    const exited = new Promise((resolve) => child.once('exit', resolve));
    const socket = await until(
        'Marionette',
        () =>
            new Promise((resolve) => {
                const attempt = net.connect(port, '127.0.0.1');
                attempt.once('connect', () => resolve(attempt));
                attempt.once('error', () => resolve(false));
            }),
        { timeout: 30000 }
    );
    const command = protocol(socket);
    const { capabilities } = await command('WebDriver:NewSession');
    await command('Marionette:SetContext', { value: 'chrome' });

    return {
        browser: `Firefox/${capabilities.browserVersion}`,
        command,
        /** For a failed run: leaves nothing running. */
        kill: () => child.kill('SIGKILL'),
        /** Quits the way a user does, so the profile is written out. */
        async quit() {
            await command('Marionette:Quit', {
                flags: ['eForceQuit']
            }).catch(() => undefined);
            socket.destroy();
            const forced = setTimeout(() => child.kill('SIGKILL'), 15000);
            await exited;
            clearTimeout(forced);
        },
        async state(id) {
            const reply = await command('WebDriver:ExecuteAsyncScript', {
                args: [id],
                script: `const done = arguments[arguments.length - 1];
                    (async () => {
                        const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
                        const addon = await AddonManager.getAddonByID(arguments[0]);
                        const policy = WebExtensionPolicy.getByID(arguments[0]);
                        return addon && {
                            active: addon.isActive,
                            backgroundState: policy?.extension?.backgroundState ?? null,
                            installed: addon.installDate > 0,
                            signedState: addon.signedState,
                            temporary: addon.temporarilyInstalled,
                            version: addon.version
                        };
                    })().then(done, (error) => done({ error: String(error) }));`
            });

            return reply.value;
        }
    };
}

async function main() {
    const args = process.argv.slice(2);
    const archive = archiveArgument(args);
    const requireSigned = args.includes('--require-signed');
    const executable =
        process.env.FIREFOX_EXECUTABLE_PATH ??
        (process.platform === 'darwin' ? macFirefox : '/usr/bin/firefox');
    assert(existsSync(executable), `No Firefox at ${executable}`);
    const manifest = JSON.parse(readArchiveFile(archive, 'manifest.json'));
    const { id } = manifest.browser_specific_settings.gecko;
    const profile = mkdtempSync(path.join(os.tmpdir(), 'react-devtools-ff-'));

    const sessions = [];
    const checks = [];
    let browser;
    const open = async () => {
        const next = await session(executable, profile, requireSigned);
        sessions.push(next);
        browser = next.browser;

        return next;
    };
    const install = async (running, file) => {
        await running.command('Addon:Install', {
            path: file,
            temporary: false
        });
    };
    const settled = (running, label, version) =>
        until(label, () =>
            running
                .state(id)
                .then(
                    (state) =>
                        state?.active && state.version === version && state
                )
        );
    const record = (check, detail) => {
        checks.push({ check, detail, ok: true });
        console.log(`ok: ${check}: ${detail}`);
    };

    try {
        // A user on the version before this one.
        const older = olderArchive(archive, profile);
        const first = await open();
        await install(first, older.file);
        const old = await settled(
            first,
            'the older version to install',
            older.version
        );
        assert.equal(old.temporary, false, 'installed as temporary');
        await first.quit();

        // Restart: still there, then update in place to the archive under test.
        const second = await open();
        await settled(
            second,
            'the older version after a restart',
            older.version
        );
        await install(second, archive);
        const updated = await settled(second, 'the update', manifest.version);
        assert.equal(updated.temporary, false);
        record(
            'updated in place from the previous version',
            `${id} ${older.version} to ${updated.version}, same add-on, still a regular install`
        );
        await second.quit();

        // Restart: the new version is what runs; then remove it.
        const third = await open();
        const restarted = await settled(
            third,
            'the new version after a restart',
            manifest.version
        );
        record(
            'installed as a regular add-on and kept across a restart',
            `${id} ${restarted.version} stayed installed and active after a restart (signedState ${restarted.signedState})`
        );
        await third.command('WebDriver:ExecuteAsyncScript', {
            args: [id],
            script: `const done = arguments[arguments.length - 1];
                (async () => {
                    const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
                    const addon = await AddonManager.getAddonByID(arguments[0]);
                    await addon.uninstall();
                })().then(() => done(true), (error) => done(String(error)));`
        });
        await until(
            'the add-on to be gone',
            async () => !(await third.state(id))
        );
        await third.quit();

        const fourth = await open();
        assert.equal(
            await fourth.state(id),
            null,
            'back after uninstall and restart'
        );
        record(
            'uninstalled and still gone after a restart',
            `${id} is not installed`
        );
        await fourth.quit();

        const output = fileURLToPath(
            new URL(
                '../../artifacts/extension-persistence-firefox/',
                import.meta.url
            )
        );
        mkdirSync(output, { recursive: true });
        writeFileSync(
            `${output}result.json`,
            `${JSON.stringify(
                {
                    archive: path.basename(archive),
                    browser,
                    checks,
                    suite: 'persistence'
                },
                null,
                4
            )}\n`
        );
    } finally {
        for (const running of sessions) running.kill();
        rmSync(profile, { force: true, maxRetries: 5, recursive: true });
    }
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
