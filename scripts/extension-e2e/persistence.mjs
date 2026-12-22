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

/** One file of a zip or XPI, read through its central directory. */
function readArchiveFile(archive, name) {
    const zip = readFileSync(archive);
    const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    assert(end >= 0, `${archive} is not a zip`);
    let offset = zip.readUInt32LE(end + 16);
    for (let index = zip.readUInt16LE(end + 10); index > 0; index -= 1) {
        const nameLength = zip.readUInt16LE(offset + 28);
        const extraLength = zip.readUInt16LE(offset + 30);
        const commentLength = zip.readUInt16LE(offset + 32);
        const entry = zip.toString(
            'utf8',
            offset + 46,
            offset + 46 + nameLength
        );
        if (entry === name) {
            const local = zip.readUInt32LE(offset + 42);
            const start =
                local +
                30 +
                zip.readUInt16LE(local + 26) +
                zip.readUInt16LE(local + 28);
            const size = zip.readUInt32LE(offset + 20);
            const data = zip.subarray(start, start + size);

            return (
                zip.readUInt16LE(offset + 10) === 0
                    ? data
                    : inflateRawSync(data)
            ).toString('utf8');
        }
        offset += 46 + nameLength + extraLength + commentLength;
    }

    return assert.fail(`${name} is not in ${archive}`);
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
    try {
        const first = await session(executable, profile, requireSigned);
        sessions.push(first);
        await first.command('Addon:Install', {
            path: archive,
            temporary: false
        });
        const installed = await until('the add-on to be installed', () =>
            first.state(id).then((state) => state?.installed && state)
        );
        assert.equal(installed.temporary, false, 'installed as temporary');
        assert.equal(installed.version, manifest.version);
        assert.equal(installed.active, true, 'not active after install');
        await first.quit();

        const second = await session(executable, profile, requireSigned);
        sessions.push(second);
        const restarted = await until('the add-on after restart', () =>
            second.state(id).then((state) => state?.active && state)
        );
        assert.equal(restarted.temporary, false);
        assert.equal(restarted.version, manifest.version);
        const detail = `${id} ${restarted.version} stayed installed and active after a restart (signedState ${restarted.signedState})`;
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
                    browser: second.browser,
                    checks: [
                        {
                            check: 'installed as a regular add-on and kept across a restart',
                            detail,
                            ok: true
                        }
                    ],
                    suite: 'persistence'
                },
                null,
                4
            )}\n`
        );
        console.log(
            `ok: ${id} ${restarted.version} stayed installed and active after a restart (signedState ${restarted.signedState})`
        );
        await second.quit();
    } finally {
        for (const open of sessions) open.kill();
        rmSync(profile, { force: true, maxRetries: 5, recursive: true });
    }
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
