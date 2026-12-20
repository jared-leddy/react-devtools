import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };
import { browserBoundaryPlugin } from '../../scripts/bundle-checks.mjs';

export default defineConfig({
    define: { __DEVTOOLS_VERSION__: JSON.stringify(pkg.version) },
    base: './',
    build: {
        emptyOutDir: true,
        outDir: 'dist/standalone'
    },
    plugins: [react(), tailwindcss(), browserBoundaryPlugin()]
});
