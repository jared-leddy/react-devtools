import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };
import { browserBoundaryPlugin } from '../../scripts/bundle-checks.mjs';

export default defineConfig({
    define: { __DEVTOOLS_VERSION__: JSON.stringify(pkg.version) },
    build: {
        cssCodeSplit: false,
        emptyOutDir: true,
        lib: {
            entry: resolve(__dirname, 'src/index.ts'),
            fileName: () => 'devtools-client.js',
            formats: ['es']
        },
        outDir: 'dist/library',
        rollupOptions: {
            external: [
                '@devtools/core/browser',
                '@devtools/api',
                '@devtools/kit',
                '@devtools/ui',
                '@devtools/ui/kit',
                '@devtools/ui/style.css',
                'react',
                'react-dom',
                'react-dom/client',
                'react/jsx-runtime',
                'react-router'
            ],
            output: {
                assetFileNames: 'style[extname]'
            }
        }
    },
    plugins: [react(), tailwindcss(), browserBoundaryPlugin()]
});
