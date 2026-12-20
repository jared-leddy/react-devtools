import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        cssCodeSplit: false,
        lib: {
            entry: {
                index: resolve(__dirname, 'src/index.ts'),
                'kit/index': resolve(__dirname, 'src/kit/index.ts')
            },
            formats: ['es']
        },
        rollupOptions: {
            external: [
                /^react(\/|$)/,
                /^react-dom(\/|$)/,
                /^shiki(\/|$)/,
                /^@floating-ui\//
            ],
            output: {
                assetFileNames: 'style[extname]',
                entryFileNames: '[name].js',
                preserveModules: true,
                preserveModulesRoot: 'src'
            }
        }
    },
    plugins: [react(), tailwindcss()]
});
