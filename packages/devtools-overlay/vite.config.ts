import {
    officialHookSource,
    officialHookNotices
} from '../../scripts/official-hook.mjs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { browserBoundaryPlugin } from '../../scripts/bundle-checks.mjs';
import { extensionClassicScripts } from '../../scripts/extension-classic-scripts.mjs';

export default defineConfig({
    build: {
        cssCodeSplit: false,
        lib: {
            entry: resolve(__dirname, 'src/main.tsx'),
            name: 'devtoolsOverlay',
            fileName: () => 'devtools-overlay.js',
            formats: ['iife']
        },
        rollupOptions: {
            output: {
                assetFileNames: 'devtools-overlay.[ext]'
            }
        }
    },
    define: {
        'process.env.NODE_ENV': JSON.stringify(
            process.env.NODE_ENV ?? 'development'
        )
    },
    plugins: [
        react(),
        browserBoundaryPlugin(),
        officialHookNotices(),
        extensionClassicScripts(
            {
                prepare: resolve(
                    __dirname,
                    '../devtools-chrome-extension/src/content/prepare.ts'
                )
            },
            { prepend: { prepare: () => officialHookSource('firefox') } }
        )
    ]
});
