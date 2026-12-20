import http from 'node:http';
import { build } from 'esbuild';

const bundles = new Map();
for (const mode of ['development', 'production']) {
    const result = await build({
        entryPoints: [new URL('fixture.tsx', import.meta.url).pathname],
        bundle: true,
        write: false,
        platform: 'browser',
        format: 'iife',
        jsx: 'automatic',
        minify: mode === 'production',
        define: { 'process.env.NODE_ENV': JSON.stringify(mode) }
    });
    bundles.set(`/${mode}.js`, result.outputFiles[0].text);
}
http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1:9059');
    const bundle = bundles.get(url.pathname);
    if (bundle) {
        response.setHeader('Content-Type', 'application/javascript');
        response.end(bundle);
        return;
    }
    const mode = url.pathname.includes('production')
        ? 'production'
        : 'development';
    response.setHeader('Content-Type', 'text/html');
    response.end(
        `<!doctype html><html><head><title>R10 ${mode}</title></head><body><script>window.__r10Errors=[];window.addEventListener("error",event=>window.__r10Errors.push(event.message));window.addEventListener("unhandledrejection",event=>window.__r10Errors.push(String(event.reason)));</script><div id="app"></div><script src="/${mode}.js"></script></body></html>`
    );
}).listen(
    Number(process.env.REACT_DEVTOOLS_FIXTURE_PORT ?? 9059),
    '127.0.0.1',
    () => console.log('R10 fixture http://127.0.0.1:9059')
);
