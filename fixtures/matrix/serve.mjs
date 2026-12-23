/**
 * Builds and serves the React fixtures of the real-app matrix.
 * Usage: node fixtures/matrix/serve.mjs [port]
 */
import http from 'node:http';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const port = Number(process.argv[2] ?? 9070);

async function bundle(entry, { mode, minify = false, keepNames = false }) {
    const result = await build({
        entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
        bundle: true,
        write: false,
        platform: 'browser',
        format: 'iife',
        jsx: 'automatic',
        minify,
        keepNames,
        define: { 'process.env.NODE_ENV': JSON.stringify(mode) }
    });

    return result.outputFiles[0].text;
}

const bundles = {
    // keepNames stops esbuild renaming `function MemoBadge` to `MemoBadge2`.
    '/development.js': await bundle('app.tsx', {
        mode: 'development',
        keepNames: true
    }),
    '/production.js': await bundle('app.tsx', {
        mode: 'production',
        minify: true,
        keepNames: true
    }),
    '/mangled.js': await bundle('app.tsx', {
        mode: 'production',
        minify: true
    }),
    '/panel.js': await bundle('panel.tsx', {
        mode: 'development',
        keepNames: true
    }),
    '/stores.js': await bundle('stores.tsx', {
        mode: 'development',
        keepNames: true
    }),
    '/empty-root.js': await bundle('empty-root.tsx', { mode: 'development' })
};

const scripts = {
    '/react-development': '/development.js',
    '/react-production': '/production.js',
    '/react-production-mangled': '/mangled.js',
    '/incompatible-hook': '/development.js',
    '/csp': '/development.js',
    '/panel': '/panel.js',
    '/stores': '/stores.js',
    '/empty-root': '/empty-root.js',
    '/no-react': null
};

/** No inline script, no eval, nothing from another origin. */
const restrictiveCsp =
    "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'";

http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    // An empty icon keeps the browser's own request out of the error log.
    if (pathname === '/favicon.ico') {
        response.statusCode = 204;
        response.end();
        return;
    }
    if (pathname in bundles) {
        response.setHeader('Content-Type', 'application/javascript');
        response.end(bundles[pathname]);
        return;
    }
    if (!(pathname in scripts)) {
        response.statusCode = 404;
        response.end('Unknown fixture');
        return;
    }
    const script = scripts[pathname];
    if (pathname === '/csp')
        response.setHeader('Content-Security-Policy', restrictiveCsp);
    response.setHeader('Content-Type', 'text/html');
    response.end(
        `<!doctype html><html><head><title>Matrix ${pathname.slice(1)}</title></head><body>` +
            (script
                ? `<div id="root"></div><div id="secondary"></div><script src="${script}"></script>`
                : '<h1>No React here</h1>') +
            '</body></html>'
    );
}).listen(port, '127.0.0.1', () =>
    console.log(`Matrix fixtures: http://127.0.0.1:${port}`)
);
