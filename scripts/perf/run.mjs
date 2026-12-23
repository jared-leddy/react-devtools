/**
 * Starts the Vite playground, measures it and checks the budgets.
 * Needs a prior `npx turbo build` and Chromium for Playwright.
 * Usage: node scripts/perf/run.mjs [--sizes 1000,10000] [--out results.json]
 */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const port = 9021;
const args = process.argv.slice(2);
const out = args.includes('--out')
    ? args[args.indexOf('--out') + 1]
    : 'perf-results.json';
const passthrough = args.filter(
    (_, i, all) => all[i - 1] !== '--out' && all[i] !== '--out'
);

const server = spawn(
    'npx',
    ['vite', '--port', String(port), '--strictPort', '--force'],
    { cwd: `${root}apps/vite-playground`, stdio: 'ignore' }
);

async function ready() {
    for (let attempt = 0; attempt < 120; attempt++) {
        try {
            const response = await fetch(`http://localhost:${port}/`);
            if (response.ok) return;
        } catch {
            /* the server is still starting */
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('The playground did not start.');
}

let status = 1;
try {
    await ready();
    const measured = spawnSync(
        process.execPath,
        [
            `${root}scripts/perf/measure.mjs`,
            '--url',
            `http://localhost:${port}/`,
            '--out',
            out,
            ...passthrough
        ],
        { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] }
    );
    if (measured.status === 0)
        status =
            spawnSync(
                process.execPath,
                [`${root}scripts/perf/check-budgets.mjs`, out],
                { cwd: root, stdio: 'inherit' }
            ).status ?? 1;
} finally {
    server.kill();
}
process.exit(status);
