import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

/**
 * Fails when built extension files load anything from the network: remote
 * stylesheets, fonts, scripts, images or icon APIs, or code that fetches a
 * literal remote URL. Plain links and XML namespaces are allowed.
 * Usage: node scripts/check-no-external-requests.mjs <dir>...
 */
const forbiddenHosts =
    /(?:fonts\.(?:googleapis|gstatic)\.com|api\.(?:iconify|simplesvg|unisvg)\.\w+|cdn\.[\w.-]+|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com)/;

export function findExternalRequests(file, text) {
    const problems = [];
    const rules = [];
    if (file.endsWith('.css')) {
        rules.push(
            [/@import\s+(?:url\()?['"]?https?:\/\//g, 'remote @import'],
            [/url\(\s*['"]?https?:\/\//g, 'remote url()']
        );
    }
    if (file.endsWith('.html')) {
        rules.push([
            /<(?:script|link|img|iframe|source)\b[^>]*\b(?:src|href)=["']https?:\/\//gi,
            'remote resource in HTML'
        ]);
    }
    if (file.endsWith('.js')) {
        rules.push(
            [/\bfetch\(\s*["'`]https?:\/\//g, 'fetch of a remote URL'],
            [
                /\bimport\(\s*["'`]https?:\/\//g,
                'dynamic import of a remote URL'
            ],
            [
                /new\s+(?:XMLHttpRequest|WebSocket)\([^)]*https?:\/\//g,
                'remote socket or XHR'
            ]
        );
    }
    for (const [pattern, label] of rules) {
        for (const match of text.matchAll(pattern)) {
            problems.push({ file, label, sample: match[0].slice(0, 80) });
        }
    }
    const host = forbiddenHosts.exec(text);
    if (host) problems.push({ file, label: 'forbidden host', sample: host[0] });
    return problems;
}

function walk(dir) {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return walk(full);
        return /\.(css|html|js)$/.test(name) ? [full] : [];
    });
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const dirs = process.argv.slice(2);
    if (!dirs.length) throw new Error('Provide at least one directory');
    const problems = dirs.flatMap((dir) =>
        walk(dir).flatMap((file) =>
            findExternalRequests(file, readFileSync(file, 'utf8'))
        )
    );
    for (const problem of problems) {
        console.error(`${problem.file}: ${problem.label}: ${problem.sample}`);
    }
    if (problems.length) process.exit(1);
    console.log(`No external requests in ${dirs.join(', ')}`);
}
