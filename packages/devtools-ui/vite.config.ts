import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        cssCodeSplit: false,
        lib: {
            entry: {
                'devtools-ui': resolve(__dirname, 'src/index.ts'),
                kit: resolve(__dirname, 'src/kit/index.ts')
            },
            fileName: (_format, name) => `${name}.js`,
            formats: ['es']
        },
        rollupOptions: {
            external: ['react', 'react-dom', 'react/jsx-runtime', 'shiki'],
            output: {
                assetFileNames: 'style[extname]'
            }
        }
    },
    plugins: [react(), tailwindcss()]
});
